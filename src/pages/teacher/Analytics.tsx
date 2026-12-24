import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import type { Student, Assessment, LearningSessionRow } from '../../types';
import {
  practiceReport,
  catalogue,
} from '../../learning-engine/analytics/practiceReport';
import './analytics.css';
const db = () => window.manovikas.adaptive;
const date = (v: string) =>
  new Date(v).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const ratio = (a: number, b: number) => (b ? a + ' / ' + b : '—');
export default function Analytics() {
  const [students, set] = useState<Student[]>([]),
    [id, choose] = useState(''),
    [error, fail] = useState(''),
    [ready, loaded] = useState(false);
  useEffect(() => {
    window.manovikas.students
      .list({})
      .then(set)
      .catch(() => fail('Could not load student list.'))
      .finally(() => loaded(true));
  }, []);
  return (
    <div className="insights">
      <header>
        <div>
          <small>TEACHER WORKSPACE</small>
          <h1>Learning Insights</h1>
        </div>
        <label>
          Student
          <select
            className="select"
            value={id}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Choose a student</option>
            {students.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name} · {s.id}
              </option>
            ))}
          </select>
        </label>
      </header>
      {error ? (
        <p role="alert">{error}</p>
      ) : id ? (
        <StudentInsights key={id} id={id} />
      ) : (
        <section>
          <h2>{ready ? 'Choose a student to begin' : 'Loading students…'}</h2>
          <p>
            Review lesson progress, classroom observations and assessment
            results for one student at a time.
          </p>
          {ready && !students.length && (
            <Link to="/students">Add a student →</Link>
          )}
        </section>
      )}
    </div>
  );
}
function StudentInsights({ id }: { id: string }) {
  const [history, load] = useState<LearningSessionRow[]>([]),
    [tests, assess] = useState<Assessment[]>([]),
    [state, status] = useState('loading'),
    [refresh, reload] = useState(0);
  const [tab, select] = useState('Practice'),
    [days, period] = useState(0),
    [mod, filter] = useState(0);
  useEffect(() => {
    let live = true;
    status('loading');
    Promise.all([
      db().getSessionHistory(id, 500),
      window.manovikas.assessments.listByStudent(id),
    ])
      .then(([a, b]) => {
        if (live) {
          load(a);
          assess(b);
          status('ready');
        }
      })
      .catch(() => {
        if (live) status('error');
      });
    return () => {
      live = false;
    };
  }, [id, refresh]);
  const from = days ? Date.now() - days * 86400000 : 0;
  const report = practiceReport(history, id, from, mod);
  const {
    runs,
    latest,
    recent,
    lessons,
    attempts,
    first,
    total,
    retries,
    median,
    replays,
  } = report;
  const exams = tests.filter(
    (a) =>
      a.student_id === id &&
      a.status === 'completed' &&
      (!days || Date.parse(a.started_at || a.created_at || '') >= from),
  );
  const correct = exams.reduce((s, a) => s + (a.correct_count || 0), 0),
    graded = exams.reduce((s, a) => s + (a.graded_count || 0), 0);
  const suggest = recent.find((r) => r.plan.choices || r.plan.slow);
  const objective =
    latest.find((o) => o.result === 'Try later') ??
    latest.find((o) => o.result === 'With support');
  const next =
    suggest?.lesson ??
    lessons.find((l) => objective?.id.startsWith(l.id + '-')) ??
    lessons.find((l) => !recent.some((r) => r.lesson.id === l.id));
  const percent = (a: number, b: number) =>
    b ? Math.round((100 * a) / b) + '%' : '—';
  return (
    <>
      <nav aria-label="Insight sections">
        {['Practice', 'Skills', 'Assessments'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>
            {t}
          </button>
        ))}
      </nav>

      <>
        <div className="ins-tools">
          <label>
            Period
            <select
              aria-label="Period"
              value={days}
              onChange={(e) => period(+e.target.value)}
            >
              <option value="0">All available</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          {tab !== 'Assessments' && (
            <label>
              Module
              <select
                aria-label="Module"
                value={mod}
                onChange={(e) => filter(+e.target.value)}
              >
                <option value="0">All modules</option>
                {catalogue.modules.map((m) => (
                  <option key={m.moduleId} value={m.moduleId}>
                    {m.nameEn}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => reload((n) => n + 1)}
          >
            Refresh
          </button>
        </div>
        {state !== 'ready' ? (
          <p role="status">
            {state === 'error'
              ? 'Could not read local records. Try Refresh.'
              : 'Reading local records…'}
          </p>
        ) : tab === 'Assessments' ? (
          <>
            <div className="ins-metrics">
              <Metric label="Completed assessments" value={exams.length} />
              <Metric
                label="Correct / graded attempts"
                value={ratio(correct, graded)}
              />
              <Metric label="Accuracy" value={percent(correct, graded)} />
            </div>
            <section>
              <h2>Assessment history</h2>
              <p>
                Only graded attempts in completed assessments count toward
                accuracy.
              </p>
              {!exams.length && <p>No completed assessments in this period.</p>}
              {exams.map((a) => (
                <div className="ins-row" key={a.id}>
                  <span>
                    {date(a.started_at || a.created_at || '')} ·{' '}
                    {a.question_set_name || 'Assessment'}
                  </span>
                  <b>{ratio(a.correct_count || 0, a.graded_count || 0)}</b>
                </div>
              ))}
              <Link to="/reports">Open report library →</Link>
            </section>
          </>
        ) : !runs.length ? (
          <section>
            <h2>No completed practice in this selection</h2>
            <p>
              Finish a lesson with a student selected. Previews and cancelled
              sessions are excluded.
            </p>
            <Link to="/learn" state={{ learner: id }}>
              Start Learning →
            </Link>
          </section>
        ) : tab === 'Skills' ? (
          <>
            <div className="ins-metrics">
              {['Independent', 'With support', 'Try later'].map((t) => (
                <Metric
                  key={t}
                  label={t}
                  value={latest.filter((o) => o.result === t).length}
                />
              ))}
            </div>
            <section>
              <h2>Teacher observations</h2>
              <p>
                Latest recorded result per objective within these filters. A
                single observation does not establish mastery.
              </p>
              {!latest.length && <p>No observations recorded yet.</p>}
              {latest.map((o) => (
                <div className="ins-row" key={o.id}>
                  <span>
                    {o.name}
                    <small>{o.id}</small>
                  </span>
                  <b>{o.result}</b>
                </div>
              ))}
            </section>
          </>
        ) : (
          <>
            <div className="ins-metrics">
              <Metric
                label="Lessons visited"
                value={ratio(recent.length, lessons.length)}
              />
              <Metric label="Completed sessions" value={runs.length} />
              <Metric
                label="Correct on first try"
                value={ratio(first, total)}
              />
              <Metric
                label="Median response"
                value={median === null ? '—' : median.toFixed(1) + ' s'}
              />
            </div>
            {next && (
              <section className="ins-next">
                <div>
                  <small>NEXT LESSON IDEA</small>
                  <h2>{next.titleEn}</h2>
                  <p>
                    {suggest
                      ? [
                          suggest.plan.choices
                            ? 'Try ' + suggest.plan.choices + ' choices.'
                            : '',
                          suggest.plan.slow ? 'Try slower narration.' : '',
                          'Based on the last two eligible sessions in this selection.',
                        ].join(' ')
                      : objective
                        ? 'Revisit this skill · ' + objective.name
                        : 'Explore a lesson without a completed session in this selection.'}
                  </p>
                </div>
                <Link state={{ learner: id }} to={'/learn?activity=' + next.id}>
                  Review lesson →
                </Link>
              </section>
            )}
            <div className="ins-grid">
              <section>
                <h2>First try by session</h2>
                <p>
                  Up to eight recent sessions, oldest first. Skips and creative
                  play are excluded.
                </p>
                {runs
                  .slice(0, 8)
                  .reverse()
                  .map((r) => (
                    <div key={r.id} className="ins-bar">
                      <span>
                        {r.lesson.titleEn}
                        <small>{date(r.at)}</small>
                      </span>
                      <div>
                        <i
                          style={{
                            width: r.total ? percent(r.correct, r.total) : '0%',
                          }}
                        />
                      </div>
                      <b>{ratio(r.correct, r.total)}</b>
                    </div>
                  ))}
              </section>
              <section>
                <h2>Support during practice</h2>
                <p>Across {attempts.length} scored attempts</p>
                {[
                  ['Retries', retries],
                  ['Replay requests', replays],
                  [
                    'Activities practised',
                    runs.filter((r) => r.activity).length,
                  ],
                ].map(([key, n]) => (
                  <div className="ins-row" key={key}>
                    <span>{key}</span>
                    <b>{n}</b>
                  </div>
                ))}
                <h3>Correct with support</h3>
                {Object.entries({
                  two: 'Reduced choices',
                  slow: 'Slower replay',
                  clue: 'Model shown',
                }).map(([key, label]) => {
                  const items = attempts.filter(
                    (e) =>
                      Array.isArray(e.supports) && e.supports.includes(key),
                  );
                  return (
                    <div key={key} className="ins-row">
                      <span>{label}</span>
                      <b>
                        {ratio(
                          items.filter((e) => e.result === 'Correct').length,
                          items.length,
                        )}
                      </b>
                    </div>
                  );
                })}
                <p>
                  Supports can overlap. These counts cannot tell us what caused
                  a correct answer.
                </p>
              </section>
            </div>
            <section>
              <h2>Practice details</h2>
              {runs.map((r) => (
                <details key={r.id}>
                  <summary>
                    {date(r.at)} · {r.lesson.titleEn} ·{' '}
                    {ratio(r.correct, r.total)} first try
                  </summary>
                  {r.entries.map((e, i) => (
                    <div key={i} className="ins-row">
                      <span>{e.step}</span>
                      <b>
                        {e.result}
                        {e.assisted ? ' · supported' : ''}
                      </b>
                    </div>
                  ))}
                </details>
              ))}
            </section>
          </>
        )}
        {tab !== 'Assessments' && history.length >= 500 && (
          <p>Practice is limited to the latest 500 learning sessions.</p>
        )}
      </>
    </>
  );
}
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <article>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}
