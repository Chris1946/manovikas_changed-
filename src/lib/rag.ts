/**
 * Manovikas on-device RAG (Retrieval-Augmented Generation) pipeline
 * -----------------------------------------------------------------
 * 100% offline and browser/Electron friendly:
 *
 *   1. INGEST   – activities, question sets, text learning materials and
 *                 teacher notes are turned into plain-text documents.
 *   2. CHUNK    – documents are split into ~480 character chunks with overlap.
 *   3. EMBED    – each chunk gets a 384-dimensional hashed TF vector
 *                 (feature hashing, unigrams + bigrams, L2 normalised).
 *   4. STORE    – documents + vectors are kept in IndexedDB ("manovikas_rag").
 *   5. RETRIEVE – hybrid search: cosine similarity + query-term coverage +
 *                 exact-phrase bonus.
 *   6. GENERATE – an extractive answer is composed from the top chunks by
 *                 default. A custom generator (e.g. a local LLM) can be
 *                 plugged in via `answerQuestion(query, { generator })`.
 *
 * Nothing in this module makes network requests.
 */
import projectStateText from '../../PROJECT_STATE.md?raw';

import {
  CHUNK_MAX_CHARS,
  CHUNK_OVERLAP_CHARS,
  EMBED_DIM,
  chunkText,
  contentHash,
  cosineSimilarity,
  embed,
  tokenize,
} from './ragCore';

export {
  CHUNK_MAX_CHARS,
  CHUNK_OVERLAP_CHARS,
  EMBED_DIM,
  chunkText,
  contentHash,
  cosineSimilarity,
  embed,
  tokenize,
};



export type RagKind = 'activity' | 'question-set' | 'material' | 'note' | 'custom';

export type RagChunk = {
  id: string;
  index: number;
  text: string;
  vector: number[];
};

export type RagDoc = {
  id: string;
  title: string;
  source: string;
  kind: RagKind;
  text: string;
  hash: string;
  updatedAt: string;
  chunks: RagChunk[];
};

export type RagDocumentInput = {
  id: string;
  title: string;
  source?: string;
  kind: RagKind;
  text: string;
};

export type RagSearchResult = {
  chunkId: string;
  docId: string;
  title: string;
  source: string;
  kind: RagKind;
  text: string;
  snippet: string;
  score: number;
  cosine: number;
  overlap: number;
};

export type RagSource = {
  docId: string;
  title: string;
  source: string;
  kind: RagKind;
  score: number;
};

export type RagAnswer = {
  answer: string;
  contexts: RagSearchResult[];
  sources: RagSource[];
};

/** Optional pluggable generator, e.g. call a local LLM with the retrieved contexts. */
export type RagGenerator = (
  prompt: string,
  contexts: { title: string; text: string; source: string }[],
) => Promise<string> | string;

function makeSnippet(text: string, queryTokens: string[], maxLen = 280): string {
  const lower = text.toLowerCase();
  let pos = -1;
  for (const t of queryTokens) {
    const p = lower.indexOf(t.toLowerCase());
    if (p >= 0 && (pos < 0 || p < pos)) pos = p;
  }
  if (pos < 0) return text.length > maxLen ? text.slice(0, maxLen).trim() + '…' : text;
  const start = Math.max(0, pos - 80);
  const end = Math.min(text.length, start + maxLen);
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
}

// ---------------------------------------------------------------------------
// IndexedDB storage ("manovikas_rag" / store "docs")
// ---------------------------------------------------------------------------
const RAG_DB_NAME = 'manovikas_rag';
const RAG_DB_VERSION = 1;
const RAG_STORE = 'docs';

let ragDbPromise: Promise<IDBDatabase> | null = null;
let docsCache: RagDoc[] | null = null;

function openRagDb(): Promise<IDBDatabase> {
  if (ragDbPromise) return ragDbPromise;
  ragDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment'));
      return;
    }
    const req = indexedDB.open(RAG_DB_NAME, RAG_DB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(RAG_STORE)) idb.createObjectStore(RAG_STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return ragDbPromise;
}

function ragTx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openRagDb().then(idb => new Promise<T>((resolve, reject) => {
    const tx = idb.transaction(RAG_STORE, mode);
    const req = fn(tx.objectStore(RAG_STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

async function loadDocs(force = false): Promise<RagDoc[]> {
  if (docsCache && !force) return docsCache;
  const docs = await ragTx<RagDoc[]>('readonly', store => store.getAll() as IDBRequest<RagDoc[]>);
  docsCache = docs || [];
  return docsCache;
}

export type RagDocSummary = {
  id: string;
  title: string;
  source: string;
  kind: RagKind;
  hash: string;
  updatedAt: string;
  chunkCount: number;
};

export async function listDocuments(): Promise<RagDocSummary[]> {
  const docs = await loadDocs(true);
  return docs.map(d => ({
    id: d.id,
    title: d.title,
    source: d.source,
    kind: d.kind,
    hash: d.hash,
    updatedAt: d.updatedAt,
    chunkCount: d.chunks.length,
  }));
}

export async function getIndexStats(): Promise<{ documents: number; chunks: number; kinds: Record<string, number> }> {
  const docs = await loadDocs();
  const kinds: Record<string, number> = {};
  let chunks = 0;
  for (const d of docs) {
    chunks += d.chunks.length;
    kinds[d.kind] = (kinds[d.kind] || 0) + 1;
  }
  return { documents: docs.length, chunks, kinds };
}

// ---------------------------------------------------------------------------
// Indexing
// ---------------------------------------------------------------------------
export function buildChunks(docId: string, text: string): RagChunk[] {
  return chunkText(text).map((chunk, index) => ({
    id: `${docId}#${index}`,
    index,
    text: chunk,
    vector: embed(chunk),
  }));
}

export async function indexDocument(
  input: RagDocumentInput,
  opts: { force?: boolean } = {},
): Promise<{ id: string; updated: boolean; chunks: number }> {
  const text = String(input.text || '').trim();
  if (!text) return { id: input.id, updated: false, chunks: 0 };
  const hash = contentHash(text);
  const docs = await loadDocs();
  const existing = docs.find(d => d.id === input.id);
  if (existing && existing.hash === hash && !opts.force) {
    return { id: input.id, updated: false, chunks: existing.chunks.length };
  }
  const doc: RagDoc = {
    id: input.id,
    title: input.title || input.id,
    source: input.source || '',
    kind: input.kind,
    text,
    hash,
    updatedAt: new Date().toISOString(),
    chunks: buildChunks(input.id, text),
  };
  await ragTx('readwrite', store => store.put(doc));
  docsCache = null;
  return { id: doc.id, updated: true, chunks: doc.chunks.length };
}

export async function removeDocument(id: string): Promise<void> {
  await ragTx('readwrite', store => store.delete(id));
  docsCache = null;
}

export async function clearIndex(opts: { keepNotes?: boolean } = {}): Promise<void> {
  const docs = await loadDocs(true);
  for (const d of docs) {
    if (opts.keepNotes && d.kind === 'note') continue;
    await ragTx('readwrite', store => store.delete(d.id));
  }
  docsCache = null;
}

// ---------------------------------------------------------------------------
// Retrieval
// ---------------------------------------------------------------------------
export async function search(query: string, opts: { topK?: number } = {}): Promise<RagSearchResult[]> {
  const topK = opts.topK ?? 5;
  const q = String(query || '').trim();
  if (!q) return [];
  const qTokens = tokenize(q);
  if (!qTokens.length) return [];

  const docs = await loadDocs();
  if (!docs.length) return [];

  const qVec = embed(q);
  const qSet = Array.from(new Set(qTokens));
  const qLower = q.toLowerCase();
  const results: RagSearchResult[] = [];

  for (const doc of docs) {
    for (const chunk of doc.chunks) {
      const cosine = cosineSimilarity(qVec, chunk.vector);
      const chunkTokens = new Set(tokenize(chunk.text));
      let matched = 0;
      for (const t of qSet) if (chunkTokens.has(t)) matched++;
      const overlap = matched / qSet.length;
      const phraseBonus = qLower.length > 3 && chunk.text.toLowerCase().includes(qLower) ? 0.25 : 0;
      const titleLower = doc.title.toLowerCase();
      const titleBonus = qSet.some(t => titleLower.includes(t)) ? 0.08 : 0;
      const score = 0.6 * cosine + 0.32 * overlap + phraseBonus + titleBonus;
      if (score <= 0.03) continue;
      results.push({
        chunkId: chunk.id,
        docId: doc.id,
        title: doc.title,
        source: doc.source,
        kind: doc.kind,
        text: chunk.text,
        snippet: makeSnippet(chunk.text, qTokens),
        score: Number(score.toFixed(4)),
        cosine: Number(cosine.toFixed(4)),
        overlap: Number(overlap.toFixed(3)),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  // Keep at most 2 chunks per document so one long doc does not crowd out the rest.
  const perDoc = new Map<string, number>();
  const picked: RagSearchResult[] = [];
  for (const r of results) {
    const count = perDoc.get(r.docId) || 0;
    if (count >= 2) continue;
    perDoc.set(r.docId, count + 1);
    picked.push(r);
    if (picked.length >= topK) break;
  }
  return picked;
}

/** Build the prompt that would be sent to a generator (useful for plugging in an LLM). */
export function buildRagPrompt(query: string, contexts: RagSearchResult[]): string {
  const ctx = contexts
    .map((c, i) => `[${i + 1}] ${c.title}${c.source ? ` (${c.source})` : ''}\n${c.text}`)
    .join('\n\n');
  return [
    'You are a helpful teaching assistant for Manovikas Special School.',
    'Answer the teacher\'s question using ONLY the context below. If the context does not contain the answer, say so.',
    '',
    'Context:',
    ctx || '(no context retrieved)',
    '',
    `Question: ${query}`,
    'Answer:',
  ].join('\n');
}

function splitSentences(text: string): string[] {
  return (text.match(/[^.!?।\n]+[.!?।]*/g) || [text]).map(s => s.trim()).filter(s => s.length > 2);
}

/**
 * Retrieve relevant chunks and compose an answer.
 * By default the answer is extractive (no LLM needed, works offline).
 * Pass `generator` to hand the retrieved context to your own model.
 */
export async function answerQuestion(
  query: string,
  opts: { topK?: number; generator?: RagGenerator; maxSentences?: number } = {},
): Promise<RagAnswer> {
  const contexts = await search(query, { topK: opts.topK ?? 4 });
  const sources: RagSource[] = [];
  const seen = new Set<string>();
  for (const c of contexts) {
    if (seen.has(c.docId)) continue;
    seen.add(c.docId);
    sources.push({ docId: c.docId, title: c.title, source: c.source, kind: c.kind, score: c.score });
  }

  if (contexts.length === 0) {
    return {
      answer: 'No relevant information was found in the indexed activities, materials or notes. Try different words, or add a knowledge note first.',
      contexts,
      sources,
    };
  }

  if (opts.generator) {
    const prompt = buildRagPrompt(query, contexts);
    const generated = await opts.generator(
      prompt,
      contexts.map(c => ({ title: c.title, text: c.text, source: c.source })),
    );
    return { answer: generated, contexts, sources };
  }

  // Extractive answer: pick the sentences that best match the query.
  const qTokens = Array.from(new Set(tokenize(query)));
  const scored: { text: string; score: number; rank: number }[] = [];
  contexts.forEach((c, rank) => {
    for (const s of splitSentences(c.text)) {
      const sTokens = new Set(tokenize(s));
      let matched = 0;
      for (const t of qTokens) if (sTokens.has(t)) matched++;
      const score = matched / Math.max(1, qTokens.length) + (0.15 / (rank + 1));
      if (matched > 0) scored.push({ text: s, score, rank });
    }
  });
  scored.sort((a, b) => b.score - a.score);
  const maxSentences = opts.maxSentences ?? 3;
  // Only keep sentences that are genuinely relevant to the query, so unrelated
  // text from lower-ranked documents does not leak into the answer.
  const topScore = scored[0]?.score ?? 0;
  const minScore = Math.max(topScore * 0.6, 0.3);
  const picked: string[] = [];
  for (const s of scored) {
    if (picked.length >= maxSentences) break;
    if (s.score < minScore) continue;
    if (picked.some(p => p === s.text)) continue;
    picked.push(s.text);
  }
  const answer = picked.length
    ? picked.join(' ')
    : `Closest matches: ${contexts.slice(0, 2).map(c => c.title).join(', ')}.`;
  return { answer, contexts, sources };
}

// ---------------------------------------------------------------------------
// Syncing app content into the index
// ---------------------------------------------------------------------------
function flattenStrings(value: any, out: string[] = [], depth = 0): string[] {
  if (depth > 5 || value === null || value === undefined) return out;
  if (typeof value === 'string') {
    const t = value.trim();
    if (t) out.push(t);
  } else if (typeof value === 'number' || typeof value === 'boolean') {
    out.push(String(value));
  } else if (Array.isArray(value)) {
    for (const v of value) flattenStrings(v, out, depth + 1);
  } else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'color' || k === 'leftColor' || k === 'rightColor') continue;
      flattenStrings(v, out, depth + 1);
    }
  }
  return out;
}

function stripHtml(html: string): string {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTextMaterial(m: any): boolean {
  const name = String(m.file_name || m.stored_path || '').toLowerCase();
  const type = String(m.type || '').toLowerCase();
  if (['txt', 'text', 'note', 'notes', 'md', 'markdown', 'csv', 'json', 'html'].includes(type)) return true;
  return /\.(txt|md|markdown|csv|json|html?|xml|log)$/.test(name);
}

let syncing: Promise<SyncResult> | null = null;
export type SyncResult = { indexed: number; skipped: number; removed: number; total: number };

/**
 * Index activities, question sets and text-based learning materials from the
 * app database into the RAG index, and drop stale auto-generated entries.
 * Teacher notes are kept untouched.
 */
export function syncAppContent(): Promise<SyncResult> {
  if (syncing) return syncing;
  syncing = (async () => {
    const m = (window as any).manovikas;
    const wanted = new Set<string>();
    let indexed = 0;
    let skipped = 0;
    let removed = 0;

    const upsert = async (input: RagDocumentInput) => {
      wanted.add(input.id);
      const res = await indexDocument(input);
      if (res.updated) indexed++;
      else skipped++;
    };

    if (m) {
      // Activities
      try {
        const activities = await m.activities.list({});
        for (const a of activities || []) {
          const cfg = a.config || {};
          const configText = flattenStrings(cfg).join(' ');
          await upsert({
            id: `activity:${a.id}`,
            title: a.title || 'Activity',
            source: `Activity Library › ${a.category || 'General'}`,
            kind: 'activity',
            text: [
              a.title,
              a.category ? `Category: ${a.category}` : '',
              a.instructions,
              a.instructions_ml,
              configText,
            ].filter(Boolean).join('\n'),
          });
        }
      } catch (e) {
        console.warn('RAG: could not index activities', e);
      }

      // Question sets
      try {
        const sets = await m.questionSets.list();
        for (const s of sets || []) {
          const full = await m.questionSets.get(s.id);
          if (!full) continue;
          const itemsText = (full.items || [])
            .map((it: any, i: number) => `${i + 1}. ${it.activity_title || it.activity_id}${it.activity_category ? ` (${it.activity_category})` : ''}${it.instructions_override ? ` — ${it.instructions_override}` : ''}`)
            .join('\n');
          await upsert({
            id: `questionset:${s.id}`,
            title: full.name || 'Question Set',
            source: 'Question Sets',
            kind: 'question-set',
            text: [full.name, full.description, `Number of rounds: ${(full.items || []).length}`, itemsText].filter(Boolean).join('\n'),
          });
        }
      } catch (e) {
        console.warn('RAG: could not index question sets', e);
      }

      // Text-based learning materials
      try {
        const materials = await m.materials.list();
        for (const mat of materials || []) {
          if (!isTextMaterial(mat)) continue;
          let text = '';
          try {
            text = await m.fs.readTextFile(mat.stored_path);
          } catch {
            text = '';
          }
          if (!text || typeof text !== 'string') continue;
          const ext = String(mat.file_name || '').toLowerCase();
          if (/\.(html?|xml)$/.test(ext)) text = stripHtml(text);
          await upsert({
            id: `material:${mat.id}`,
            title: mat.title || mat.file_name || 'Learning Material',
            source: `Learning Materials › ${mat.subject || 'General'}`,
            kind: 'material',
            text: [mat.title, mat.subject, mat.topic, text].filter(Boolean).join('\n'),
          });
        }
      } catch (e) {
        console.warn('RAG: could not index materials', e);
      }
    }

    // Project state / handoff document (kept vectorised so any LLM or teacher
    // can ask "where did we stop?" and retrieve the latest status).
    try {
      await upsert({
        id: 'project:state',
        title: 'Project State & Handoff (where work stopped)',
        source: 'Project documentation (PROJECT_STATE.md)',
        kind: 'custom',
        text: projectStateText,
      });
    } catch (e) {
      console.warn('RAG: could not index project state', e);
    }

    // Drop stale auto-generated docs (notes are never removed here).
    const docs = await loadDocs(true);
    for (const d of docs) {
      if (d.kind === 'note' || d.kind === 'custom') continue;
      if (!wanted.has(d.id)) {
        await removeDocument(d.id);
        removed++;
      }
    }

    const stats = await getIndexStats();
    return { indexed, skipped, removed, total: stats.documents };
  })();

  return syncing.finally(() => { syncing = null; });
}

/** Full-text reload helper for the UI search page. */
export async function getDocumentText(id: string): Promise<string | null> {
  const docs = await loadDocs();
  return docs.find(d => d.id === id)?.text ?? null;
}
