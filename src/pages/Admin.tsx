import { useEffect, useState, useRef } from 'react';
import type { Student } from '../types';
import { useApp } from '../state/AppContext';
import Research from './Research';
import CameraObservationPanel from './teacher/CameraObservationPanel';
import AudioPanel from './teacher/AudioPanel';
import './admin.css';
const tabs = [
  'Overview',
  'Camera',
  'Audio',
  'Research',
  'Model data',
  'Backups',
];
const app = () => window.manovikas;
type Report = Awaited<ReturnType<ReturnType<typeof app>['admin']['preview']>>;
function Model({ id, overview }: { id: string; overview: boolean }) {
  const [report, set] = useState<Report>(),
    [confirm, check] = useState(false),
    [password, enter] = useState(''),
    [message, notify] = useState(''),
    [busy, wait] = useState(false);
  const mounted = useRef(true);
  const { teacher } = useApp();
  async function refresh() {
    const result = await app().admin.preview(id);
    if (mounted.current) set(result);
    return result;
  }
  useEffect(() => {
    mounted.current = true;
    const read = () =>
      refresh().catch(() => {
        set(undefined);
        notify('Access unavailable. Refresh to retry.');
      });
    void read();
    const t = setInterval(read, 10000);
    return () => {
      mounted.current = false;
      clearInterval(t);
    };
  }, [id]);
  async function change(granted: boolean) {
    if (busy || (granted && !confirm)) return;
    wait(true);
    notify('');
    try {
      await app().adaptive.saveConsentRecord({
        studentId: id,
        consentType: 'MODEL_RESEARCH',
        granted,
        grantedBy: teacher!.id,
        withdrawnAt: granted ? null : new Date().toISOString(),
      });
      await refresh();
      notify(
        granted
          ? 'Permission recorded. Only new windows can qualify.'
          : 'Permission withdrawn. Manage previous downloads separately.',
      );
    } catch {
      notify('Could not verify the change.');
    } finally {
      wait(false);
      check(false);
      enter('');
    }
  }
  async function save() {
    if (busy || !password || !confirm) return;
    wait(true);
    notify('');
    try {
      const file = await app().admin.vectors(id, password, confirm);
      if (!(await refresh()).grants.every(Boolean) || !mounted.current) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(
        new Blob([file], { type: 'application/x-ndjson' }),
      );
      link.download = 'mv-windows-' + crypto.randomUUID() + '.jsonl';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 6000);
      notify('Local download requested. Keep the file in approved storage.');
    } catch {
      notify(
        'Export blocked. Check password, permissions and eligible records.',
      );
    } finally {
      wait(false);
      enter('');
      check(false);
    }
  }
  if (!report) return <p>{message || 'Checking local records…'}</p>;
  const eligible = report.grants.every(Boolean) && report.eligible > 0;
  return (
    <>
      <div className="lab-cards">
        {[
          'Camera windows',
          'Eligible windows',
          'Valid windows',
          'CNN outputs',
        ].map((label, i) => (
          <article key={label}>
            <small>{label}</small>
            <b>
              {
                [report.total, report.eligible, report.valid, report.features][
                  i
                ]
              }
            </b>
          </article>
        ))}
      </div>
      <section className="card card-pad">
        <h2>Permission checks</h2>
        {['Camera observation', 'Research export', 'Model research'].map(
          (v, i) => (
            <div className="access-row" key={v}>
              {v}
              <strong>{report.grants[i] ? 'Active' : 'Off'}</strong>
            </div>
          ),
        )}
        <p>
          Latest 2,000 windows at most. Only windows collected after all three
          current grants qualify. Camera totals are hidden without camera
          permission.
        </p>
        {!overview && (
          <>
            {report.grants[2] ? (
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => change(false)}
              >
                Withdraw model permission
              </button>
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={confirm}
                    onChange={(e) => check(e.target.checked)}
                  />{' '}
                  I verified documented permission for this learner’s camera
                  summaries to be used for model research.
                </label>
                <button
                  className="btn btn-primary"
                  disabled={!confirm || busy}
                  onClick={() => change(true)}
                >
                  Record model permission
                </button>
              </>
            )}
            {eligible && (
              <div className="lab-save">
                <label>
                  <input
                    type="checkbox"
                    checked={confirm}
                    onChange={(e) => check(e.target.checked)}
                  />{' '}
                  I confirm this sensitive, pseudonymous export is authorised.
                </label>
                <label>
                  Admin password
                  <input
                    className="input"
                    autoComplete="off"
                    type="password"
                    value={password}
                    onChange={(e) => enter(e.target.value)}
                  />
                </label>
                <button
                  className="btn btn-primary"
                  disabled={busy || !confirm || !password}
                  onClick={save}
                >
                  Download JSONL
                </button>
              </div>
            )}
          </>
        )}
        <p role="status">{message}</p>
      </section>
      <section className="card card-pad">
        <h2>Tracking signal</h2>
        <p>
          The experimental CNN reads four consecutive seconds of sample
          availability. It was trained on simulations. No learning, emotion or
          attention predictions.
        </p>
        {!report.latest.length ? (
          <p>
            No eligible observations yet. Review permissions and run a student
            lesson.
          </p>
        ) : (
          <>
            <div className="lab-bars">
              {[...report.latest].reverse().map((r) => (
                <div key={r.sequence} title={r.quality}>
                  <i
                    style={{
                      height: Math.round((r.values[5] ?? 0) * 100) + '%',
                    }}
                  />
                </div>
              ))}
            </div>
            <small>
              Valid sample fraction · oldest to newest · missing or unavailable
              windows show an empty bar
            </small>
            {report.latest.map((r) => (
              <details key={r.sequence}>
                <summary>
                  {r.session} · Window {r.sequence} · {r.quality} ·{' '}
                  {r.model?.pattern ?? 'No four-second output'}
                </summary>
                <p>{r.summary}</p>
                {report.fields.map((field, i) => (
                  <div className="access-row" key={field}>
                    {field}
                    <b>{r.values[i] ?? 'Unavailable'}</b>
                  </div>
                ))}
                {r.model && (
                  <p>18 CNN features · {r.model.embedding.join(' · ')}</p>
                )}
              </details>
            ))}
          </>
        )}
      </section>
    </>
  );
}
export default function Admin() {
  const { setTeacher } = useApp();
  const [tab, open] = useState('Overview'),
    [students, set] = useState<Student[]>([]),
    [id, choose] = useState(''),
    [msg, notify] = useState('');
  useEffect(() => {
    app()
      .students.list({})
      .then(set)
      .catch(() => notify('Student list unavailable.'));
  }, []);
  const personal = ['Overview', 'Research', 'Model data'].includes(tab);
  return (
    <div className="lab">
      <aside>
        <div className="lab-mark">M</div>
        <h2>Manovikas</h2>
        <small>ADMINISTRATION</small>
        <nav>
          {tabs.map((t, i) => (
            <button
              key={t}
              aria-pressed={t === tab}
              onClick={() => {
                open(t);
                notify('');
              }}
            >
              <span>0{i + 1}</span>
              {t}
            </button>
          ))}
        </nav>
        <button
          onClick={async () => {
            await app().auth.logout();
            setTeacher(null);
          }}
        >
          Log out
        </button>
      </aside>
      <main className="insights">
        <header>
          <div>
            <small>LOCAL WORKSPACE / ADMIN</small>
            <h1>{tab}</h1>
          </div>
          {personal && (
            <label>
              Research participant
              <select
                className="select"
                value={id}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Choose a student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.id}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        {personal && !id && (
          <section className="card card-pad">
            <h2>
              {students.length
                ? 'Choose one student to begin'
                : 'No student selected'}
            </h2>
            <p>
              Teachers add students in their workspace. Camera access,
              educational research downloads and model data each require
              separate permission.
            </p>
            <div className="lab-steps">
              {['Camera', 'Research', 'Model data'].map((t, i) => (
                <button key={t} onClick={() => open(t)}>
                  <small>0{i + 1}</small>
                  <b>{t} →</b>
                  <p>
                    {
                      [
                        'Test video and manage permission',
                        'Review learning records for export',
                        'Inspect signal quality and vectors',
                      ][i]
                    }
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
        {id &&
          personal &&
          (tab === 'Research' ? (
            <Research key={id} id={id} />
          ) : (
            <Model key={id + tab} id={id} overview={tab === 'Overview'} />
          ))}
        {tab === 'Camera' && <CameraObservationPanel />}
        {tab === 'Audio' && <AudioPanel />}
        {tab === 'Backups' && (
          <section className="card card-pad">
            <h2>Full local backup</h2>
            <p>
              This includes identifiable records and account hashes. Use a
              protected storage location. Never use a backup as a research
              dataset.
            </p>
            <button
              className="btn btn-primary"
              onClick={async () => {
                try {
                  const dest = await app().backup.export();
                  notify(dest ? 'Backup requested.' : 'Cancelled.');
                } catch {
                  notify('Backup failed.');
                }
              }}
            >
              Create backup copy
            </button>
          </section>
        )}
        <p role="status">{msg}</p>
      </main>
    </div>
  );
}
