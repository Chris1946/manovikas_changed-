/**
 * Pure text-processing core for the Manovikas RAG pipeline.
 *
 * This module has no DOM, IndexedDB or app imports, so it can be bundled and
 * reused by the browser/Electron app *and* by the Node vectorisation script
 * (`scripts/vectorize.mjs`). Keep it dependency-free.
 */

export const EMBED_DIM = 384;
export const CHUNK_MAX_CHARS = 480;
export const CHUNK_OVERLAP_CHARS = 80;

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are',
  'was', 'were', 'be', 'been', 'by', 'at', 'it', 'its', 'this', 'that', 'these', 'those',
  'as', 'from', 'but', 'not', 'i', 'you', 'we', 'they', 'he', 'she', 'my', 'your', 'our',
  'their', 'what', 'which', 'how', 'can', 'do', 'does', 'did', 'me', 'please', 'about',
  'into', 'than', 'then', 'so', 'if', 'all', 'any', 'each', 'have', 'has', 'had', 'will',
  'would', 'should', 'could', 'there', 'here', 'when', 'where', 'who', 'whom', 'why',
]);

/** Unicode-aware tokenizer (handles English and Malayalam). */
export function tokenize(text: string): string[] {
  const raw = String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const filtered = raw.filter(t => t.length > 1 && !STOPWORDS.has(t));
  return filtered.length ? filtered : raw;
}

function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Stable content hash used to skip re-indexing unchanged documents. */
export function contentHash(text: string): string {
  const a = hashString(text);
  const b = hashString(text.split('').reverse().join('') + '|' + text.length);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** Hashed bag-of-words embedding (unigrams + bigrams), L2 normalised. */
export function embed(text: string): number[] {
  const tokens = tokenize(text);
  const vec = new Array<number>(EMBED_DIM).fill(0);
  if (tokens.length === 0) return vec;

  const add = (feature: string, weight: number) => {
    const h = hashString(feature);
    const idx = h % EMBED_DIM;
    const sign = (hashString(feature + '#s') & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  };

  const counts = new Map<string, number>();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
  for (const [term, count] of counts) add('w:' + term, 1 + Math.log(count));
  for (let i = 0; i < tokens.length - 1; i++) add('b:' + tokens[i] + '_' + tokens[i + 1], 0.6);

  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] = Number((vec[i] / norm).toFixed(5));
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot;
}

/** Split text into overlapping chunks, preferring sentence boundaries. */
export function chunkText(
  text: string,
  maxChars: number = CHUNK_MAX_CHARS,
  overlapChars: number = CHUNK_OVERLAP_CHARS,
): string[] {
  const clean = String(text || '').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = (clean.match(/[^.!?।\n]+[.!?।]*\s*/g) || [clean]).map(s => s.trim()).filter(Boolean);
  const pieces: string[] = [];
  for (const s of sentences) {
    if (s.length <= maxChars) {
      pieces.push(s);
    } else {
      // Long sentence: split on word boundaries.
      const words = s.split(/\s+/);
      let buf = '';
      for (const w of words) {
        if ((buf + ' ' + w).trim().length > maxChars && buf) {
          pieces.push(buf.trim());
          buf = w;
        } else {
          buf = (buf + ' ' + w).trim();
        }
      }
      if (buf.trim()) pieces.push(buf.trim());
    }
  }

  const chunks: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  const flush = () => {
    if (!current.length) return;
    chunks.push(current.join(' ').trim());
    // Carry trailing sentences into the next chunk as overlap.
    const carry: string[] = [];
    let carryLen = 0;
    for (let i = current.length - 1; i >= 0; i--) {
      const len = current[i].length + 1;
      if (carryLen + len > overlapChars) break;
      carry.unshift(current[i]);
      carryLen += len;
    }
    // Avoid an infinite loop when a single sentence is larger than overlapChars.
    current = carry.length < current.length ? carry : [];
    currentLen = current.reduce((sum, s) => sum + s.length + 1, 0);
  };

  for (const p of pieces) {
    if (currentLen + p.length + 1 > maxChars && current.length) flush();
    current.push(p);
    currentLen += p.length + 1;
  }
  if (current.length) chunks.push(current.join(' ').trim());

  // De-duplicate consecutive identical chunks.
  return chunks.filter((c, i) => c && c !== chunks[i - 1]);
}
