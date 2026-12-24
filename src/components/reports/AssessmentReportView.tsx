import React, { useEffect, useMemo, useState } from 'react';
import type { AssessmentReportData, ReportQuestion } from '../../types';
import { fmtDate, fmtDuration } from '../../lib/format';
import { colourHexFor } from '../../lib/colors';
import './report.css';

export function categoryEmoji(category: string) {
  const c = String(category || '').toLowerCase();
  if (c.includes('colour') || c.includes('color')) return '🎨';
  if (c.includes('mouse')) return '🖱️';
  if (c.includes('keyboard')) return '⌨️';
  if (c.includes('number')) return '🔢';
  if (c.includes('letter') || c.includes('word')) return '🔤';
  if (c.includes('picture')) return '🖼️';
  if (c.includes('draw')) return '✏️';
  if (c.includes('computer')) return '🖥️';
  return '🧩';
}

export function summariseQuestion(q: ReportQuestion): string {
  const takes = q.attempts || [];
  if (takes.length === 0) return 'No response recorded yet';
  const last = takes[takes.length - 1];
  if (last.response_text && last.response_text.trim() && last.response_text !== '[Drawing saved]') {
    return last.response_text;
  }
  if (last.drawing_path) return 'Drawing saved 🖼️';
  if (last.response_json) {
    try {
      const obj = JSON.parse(last.response_json);
      if (obj.selected !== undefined) return `Selected: ${Array.isArray(obj.selected) ? obj.selected.join(', ') : obj.selected}`;
      if (obj.matched) return `Matched ${Array.isArray(obj.matched) ? obj.matched.length : ''} pairs`;
      if (obj.ordered) return `Order: ${Array.isArray(obj.ordered) ? obj.ordered.join(' → ') : obj.ordered}`;
      if (obj.shapeColor) return `Colour chosen: ${obj.shapeColor}`;
      if (obj.text !== undefined) return `Typed: ${obj.text || '(blank)'}`;
      if (obj.clicks !== undefined) return `Clicks: ${obj.clicks}`;
    } catch {
      /* ignore */
    }
  }
  return 'Response saved';
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    completed: { label: 'Completed', cls: 'ok' },
    attempted: { label: 'Answered', cls: 'info' },
    in_progress: { label: 'In progress', cls: 'warn' },
    skipped: { label: 'Skipped', cls: 'skip' },
    pending: { label: 'Waiting', cls: 'wait' },
  };
  const s = map[status] || { label: status, cls: 'wait' };
  return <span className={`report-pill ${s.cls}`}>{s.label}</span>;
}

function ColourChips({ text }: { text: string }) {
  const words = String(text || '').split(/[^a-zA-Z]+/).filter(Boolean);
  const colours = Array.from(new Set(words.map(w => colourHexFor(w)).filter(Boolean))) as string[];
  if (colours.length === 0) return null;
  return (
    <span className="report-chips">
      {colours.map((c) => <span key={c} className="report-chip" style={{ background: c }} />)}
    </span>
  );
}

type Props = {
  assessmentId?: string;
  data?: AssessmentReportData | null;
  compact?: boolean;
};

export default function AssessmentReportView({ assessmentId, data: provided, compact }: Props) {
  const [data, setData] = useState<AssessmentReportData | null>(provided || null);
  const [loading, setLoading] = useState(!provided);
  const [error, setError] = useState('');
  const [openQ, setOpenQ] = useState<string | null>(null);

  useEffect(() => {
    if (provided) { setData(provided); setLoading(false); return; }
    if (!assessmentId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    window.manovikas.assessments.getReport(assessmentId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e?.message || 'Could not load report.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [assessmentId, provided]);

  const stats = useMemo(() => {
    if (!data) return null;
    const total = data.questions.length;
    const completed = data.questions.filter(q => q.status === 'completed' || (q.attempts && q.attempts.length > 0)).length;
    const attemptCount = data.questions.reduce((sum, q) => sum + (q.attempts?.length || 0), 0);
    const graded = data.questions.flatMap(q => (q.attempts || []).filter(a => a.is_correct === 0 || a.is_correct === 1));
    const correct = graded.filter(a => a.is_correct === 1).length;
    const accuracy = graded.length ? Math.round((correct / graded.length) * 100) : null;
    const totalMs = data.questions.reduce((sum, q) => sum + (q.total_active_ms || 0), 0);
    const percent = total ? Math.round((completed / total) * 100) : 0;
    return { total, completed, attemptCount, graded: graded.length, correct, accuracy, totalMs, percent };
  }, [data]);

  if (loading) return <div className="report-loading">Loading assessment report…</div>;
  if (error) return <div className="notice notice-danger">{error}</div>;
  if (!data || !stats) return <div className="report-loading">No report data available yet.</div>;

  const { assessment, student, questions, observations } = data;
  const last = questions[questions.length - 1];
  const canOpenDocx = !!assessment.folder_path;

  return (
    <div className={`report-view ${compact ? 'compact' : ''}`}>
      <div className="report-hero">
        <div className="report-hero-left">
          <div className="report-avatar">🧒</div>
          <div>
            <div className="report-eyebrow">ASSESSMENT REPORT</div>
            <h2 className="report-name">{student?.name || 'Student'}</h2>
            <div className="report-sub">
              {assessment.id} • {assessment.question_set_name || 'Question set'} • {fmtDate(assessment.started_at || assessment.created_at)}
            </div>
            <div className="report-tagline">
              {stats.completed} of {stats.total} activities completed
              {stats.accuracy !== null ? ` • ${stats.accuracy}% correct choices` : ''}
            </div>
          </div>
        </div>
        <div className="report-ring-wrap">
          <div className="report-ring" style={{ background: `conic-gradient(#4F9D94 ${stats.percent * 3.6}deg, #E6EFEC 0deg)` }}>
            <div className="report-ring-inner">
              <strong>{stats.percent}%</strong>
              <span>done</span>
            </div>
          </div>
          <StatusPill status={assessment.status} />
        </div>
      </div>

      <div className="report-stats">
        <div className="report-stat">
          <span className="report-stat-icon">✅</span>
          <div><strong>{stats.completed}/{stats.total}</strong><span>Activities completed</span></div>
        </div>
        <div className="report-stat">
          <span className="report-stat-icon">🎯</span>
          <div><strong>{stats.accuracy === null ? '—' : `${stats.accuracy}%`}</strong><span>Correct choices</span></div>
        </div>
        <div className="report-stat">
          <span className="report-stat-icon">🔁</span>
          <div><strong>{stats.attemptCount}</strong><span>Attempts recorded</span></div>
        </div>
        <div className="report-stat">
          <span className="report-stat-icon">⏱️</span>
          <div><strong>{fmtDuration(stats.totalMs)}</strong><span>Active learning time</span></div>
        </div>
      </div>

      <h3 className="report-section-title">Activity by activity</h3>
      <div className="report-rounds">
        {questions.map((q) => {
          const attempts = q.attempts || [];
          const lastAttempt = attempts[attempts.length - 1];
          const isOpen = openQ === q.id;
          return (
            <div key={q.id} className={`report-round ${q.status}`}>
              <button className="report-round-head" onClick={() => setOpenQ(isOpen ? null : q.id)}>
                <span className="report-round-emoji">{categoryEmoji(q.activity_category)}</span>
                <span className="report-round-main">
                  <span className="report-round-title">{q.question_number}. {q.activity_title}</span>
                  <span className="report-round-cat">{q.activity_category}</span>
                  <span className="report-round-summary"><ColourChips text={summariseQuestion(q)} /> {summariseQuestion(q)}</span>
                </span>
                <span className="report-round-side">
                  <StatusPill status={q.status} />
                  <span className="report-round-time">⏱ {fmtDuration(q.total_active_ms || 0)}</span>
                  <span className="report-round-tries">{attempts.length} attempt{attempts.length === 1 ? '' : 's'}</span>
                  <span className={`report-caret ${isOpen ? 'open' : ''}`}>⌄</span>
                </span>
              </button>
              {isOpen && (
                <div className="report-round-body">
                  <div className="report-round-ml">{q.activity_instructions_ml || '—'}</div>
                  <div className="report-round-en">{q.activity_instructions || '—'}</div>
                  {attempts.length === 0 ? (
                    <p className="muted">No attempts saved for this activity.</p>
                  ) : (
                    <table className="report-table">
                      <thead><tr><th>#</th><th>Time taken</th><th>Response</th><th>Result</th></tr></thead>
                      <tbody>
                        {attempts.map((a) => (
                          <tr key={a.id}>
                            <td>{a.attempt_number}</td>
                            <td>{fmtDuration(a.duration_ms || 0)}</td>
                            <td>{summariseAttempt(a.response_text, a.response_json)}</td>
                            <td>{a.is_correct === 1 ? '✅ Correct' : a.is_correct === 0 ? '🟡 Try again' : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <h3 className="report-section-title">Teacher observations</h3>
      {observations.length === 0 ? (
        <p className="muted">No teacher observations recorded for this session.</p>
      ) : (
        <div className="report-observations">
          {observations.map((o) => (
            <div key={o.id} className="report-observation">
              <span className="report-obs-badge">{o.observation_type || o.assistance_level || 'Note'}</span>
              <span>{o.notes || '(no note)'}</span>
              <span className="muted report-obs-time">{fmtDate(o.created_at)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="report-footer">
        {last && <span className="muted">Last activity: {last.activity_title}</span>}
        <span className="grow" />
        {canOpenDocx && (
          <button className="btn btn-secondary" onClick={() => window.manovikas.openPath(assessment.folder_path)}>📁 Open folder</button>
        )}
        <button
          className="btn btn-primary"
          onClick={async () => {
            const p = await window.manovikas.reports.generateDocx(assessment.id);
            await window.manovikas.openPath(p);
          }}
        >
          ⬇ Open DOCX report
        </button>
      </div>
    </div>
  );
}

function summariseAttempt(text?: string, json?: string) {
  if (text && text.trim() && text !== '[Drawing saved]') return text;
  if (json) {
    try {
      const obj = JSON.parse(json);
      if (obj.selected !== undefined) return `Selected: ${Array.isArray(obj.selected) ? obj.selected.join(', ') : obj.selected}`;
      if (obj.matched) return `Matched ${Array.isArray(obj.matched) ? obj.matched.length : ''} pairs`;
      if (obj.ordered) return `Order: ${Array.isArray(obj.ordered) ? obj.ordered.join(' → ') : obj.ordered}`;
      if (obj.text !== undefined) return `Typed: ${obj.text || '(blank)'}`;
    } catch { /* ignore */ }
  }
  return 'Drawing / response saved';
}
