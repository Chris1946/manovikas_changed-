import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader';
import {
  answerQuestion,
  indexDocument,
  listDocuments,
  removeDocument,
  syncAppContent,
  getIndexStats,
  type RagAnswer,
  type RagDocSummary,
  type RagKind,
} from '../../lib/rag';
import { fmtDate } from '../../lib/format';
import './smart-search.css';

type DocSummary = RagDocSummary;

const KIND_LABELS: Record<RagKind, string> = {
  activity: 'Activity',
  'question-set': 'Question set',
  material: 'Material',
  note: 'Teacher note',
  custom: 'Project doc',
};

const SUGGESTIONS = [
  'Which activity practises colours?',
  'How many rounds are in the Everyday Skills set?',
  'What is the current project state?',
];

export default function SmartSearchPage() {
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState<RagAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [stats, setStats] = useState<{ documents: number; chunks: number; kinds: Record<string, number> }>({ documents: 0, chunks: 0, kinds: {} });
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteMsg, setNoteMsg] = useState('');
  const [searched, setSearched] = useState(false);

  const refresh = useCallback(async () => {
    const [list, s] = await Promise.all([listDocuments(), getIndexStats()]);
    setDocs(list);
    setStats(s);
  }, []);

  const sync = useCallback(async (announce = true) => {
    setSyncing(true);
    if (announce) setSyncMsg('');
    try {
      const res = await syncAppContent();
      await refresh();
      if (announce) {
        setSyncMsg(`Index up to date — ${res.total} documents (${res.indexed} updated, ${res.skipped} unchanged${res.removed ? `, ${res.removed} removed` : ''}).`);
      }
    } catch (e: any) {
      if (announce) setSyncMsg(e?.message || 'Could not update the index.');
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  useEffect(() => {
    (async () => {
      await refresh();
      await sync(false);
      setSyncMsg('Index synced with the library. Everything runs on this device.');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runSearch = async (q: string) => {
    const text = q.trim();
    if (!text) return;
    setBusy(true);
    setSearched(true);
    setQuery(text);
    try {
      const a = await answerQuestion(text, { topK: 5 });
      setAnswer(a);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteText.trim()) {
      setNoteMsg('Please add a title and some text for the note.');
      return;
    }
    const id = `note:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await indexDocument({
      id,
      title: noteTitle.trim(),
      source: 'Teacher knowledge notes',
      kind: 'note',
      text: `${noteTitle.trim()}\n${noteText.trim()}`,
    });
    setNoteTitle('');
    setNoteText('');
    setNoteMsg('Note added to the knowledge index.');
    await refresh();
  };

  const deleteNote = async (id: string) => {
    if (!confirm('Remove this note from the knowledge index?')) return;
    await removeDocument(id);
    setNoteMsg('Note removed.');
    await refresh();
  };

  const notes = useMemo(() => docs.filter(d => d.kind === 'note').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), [docs]);
  const kindCounts = stats.kinds;

  return (
    <div>
      <PageHeader
        title="Smart Search"
        subtitle="Ask a question and find answers from activities, question sets, text materials and teacher notes — using an offline RAG pipeline (retrieval + local answer)."
        action={
          <button className="btn btn-secondary" onClick={() => sync(true)} disabled={syncing}>
            {syncing ? 'Indexing…' : '↻ Re-index library'}
          </button>
        }
      />

      <div className="rag-stats">
        <div className="rag-stat">
          <div className="rag-stat-num">{stats.documents}</div>
          <div className="rag-stat-label">Documents indexed</div>
        </div>
        <div className="rag-stat">
          <div className="rag-stat-num">{stats.chunks}</div>
          <div className="rag-stat-label">Vector chunks ({384}-d hashed TF)</div>
        </div>
        <div className="rag-stat">
          <div className="rag-stat-num">{kindCounts.activity || 0}</div>
          <div className="rag-stat-label">Activities</div>
        </div>
        <div className="rag-stat">
          <div className="rag-stat-num">{notes.length}</div>
          <div className="rag-stat-label">Teacher notes</div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <form className="rag-search-bar" onSubmit={onSubmit}>
          <input
            className="input"
            placeholder="e.g. Which activity practises red colour? / What is the current project state?"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Search the knowledge index"
          />
          <button className="btn btn-primary btn-lg" type="submit" disabled={busy || !query.trim()}>
            {busy ? 'Searching…' : '🔎 Search'}
          </button>
        </form>
        <div className="row wrap" style={{ marginTop: 12 }}>
          {SUGGESTIONS.map(s => (
            <button key={s} type="button" className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: 14 }} onClick={() => void runSearch(s)}>
              {s}
            </button>
          ))}
        </div>
        {syncMsg && <div className="notice" style={{ marginTop: 14, marginBottom: 0 }}>{syncMsg}</div>}
      </div>

      {searched && answer && (
        <div className="card card-pad" style={{ marginBottom: 20 }}>
          <div className="rag-answer" style={{ marginTop: 0 }}>
            <h3>Answer</h3>
            <div className="rag-answer-text">{answer.answer}</div>
            {answer.sources.length > 0 && (
              <div className="rag-answer-sources">
                {answer.sources.map((s, i) => (
                  <span className="rag-cite" key={s.docId}>[{i + 1}] {s.title}</span>
                ))}
              </div>
            )}
          </div>

          {answer.contexts.length > 0 && (
            <>
              <h3 style={{ margin: '20px 0 0 0', color: '#2F5F5B', fontSize: 17 }}>Retrieved context</h3>
              <div className="rag-results">
                {answer.contexts.map(c => (
                  <div className="rag-result" key={c.chunkId}>
                    <div className="rag-result-head">
                      <span className="rag-result-title">{c.title}</span>
                      <span className={`rag-kind rag-kind-${c.kind}`}>{KIND_LABELS[c.kind] || c.kind}</span>
                      {c.source && <span className="rag-result-source">{c.source}</span>}
                      <span className="rag-result-score">score {c.score.toFixed(3)}</span>
                    </div>
                    <div className="rag-result-snippet">{c.snippet}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="grid-2">
        <div className="card card-pad">
          <h3 style={{ marginTop: 0, color: '#2F5F5B' }}>Add a knowledge note</h3>
          <p className="page-subtitle" style={{ marginTop: 0 }}>
            Notes are chunked, vectorised and searched together with the activity library. Only text-based materials
            (.txt, .md, .csv, .json, .html) are indexed automatically.
          </p>
          <form onSubmit={addNote}>
            <div className="field">
              <label htmlFor="rag-note-title">Title</label>
              <input id="rag-note-title" className="input" value={noteTitle} onChange={e => setNoteTitle(e.target.value)} placeholder="e.g. Calming strategies for circle time" />
            </div>
            <div className="field">
              <label htmlFor="rag-note-text">Note</label>
              <textarea id="rag-note-text" className="textarea" rows={5} value={noteText} onChange={e => setNoteText(e.target.value)} placeholder="Write what you want the search to remember…" />
            </div>
            <button className="btn btn-primary" type="submit" disabled={!noteTitle.trim() || !noteText.trim()}>+ Add note to index</button>
            {noteMsg && <div className="notice" style={{ marginTop: 12, marginBottom: 0 }}>{noteMsg}</div>}
          </form>
        </div>

        <div className="card card-pad">
          <h3 style={{ marginTop: 0, color: '#2F5F5B' }}>Teacher notes ({notes.length})</h3>
          {notes.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 10px' }}>
              <div className="empty-icon">🗒️</div>
              <h3>No notes yet</h3>
              <p>Add a note and it becomes searchable straight away.</p>
            </div>
          ) : (
            <div className="rag-notes-list">
              {notes.map(n => (
                <div className="rag-note" key={n.id}>
                  <div className="rag-note-head">
                    <span className="rag-note-title">{n.title}</span>
                    <span className="rag-result-source" style={{ marginLeft: 'auto' }}>{fmtDate(n.updatedAt)} · {n.chunkCount} chunk{n.chunkCount === 1 ? '' : 's'}</span>
                    <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 13 }} onClick={() => deleteNote(n.id)}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 20 }}>
        <h3 style={{ marginTop: 0, color: '#2F5F5B' }}>Everything in the index</h3>
        <div className="row wrap" style={{ gap: 8 }}>
          {docs.length === 0 && <span className="page-subtitle">Nothing indexed yet.</span>}
          {docs
            .slice()
            .sort((a, b) => (a.kind === b.kind ? (a.title < b.title ? -1 : 1) : a.kind < b.kind ? -1 : 1))
            .map(d => (
              <span key={d.id} className={`rag-kind rag-kind-${d.kind}`} title={`${d.source} · ${d.chunkCount} chunks`}>
                {KIND_LABELS[d.kind] || d.kind}: {d.title}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}
