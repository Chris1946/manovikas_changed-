import { useEffect, useState } from 'react';
import { handbookDraft } from '../../learning-engine/curriculum/handbook';
import { readForm } from '../../learning-engine/preferences/profile';
import type { LearningSessionRow } from '../../types';
const book = handbookDraft();
const places = ['Classroom', 'Home', 'Community'];
const outcomes = ['Independent', 'With support', 'Try later'];
export default function Passport({ id }: { id: string }) {
  const [goal, pick] = useState(''),
    [place, where] = useState(places[0]),
    [result, rate] = useState(''),
    [msg, status] = useState(''),
    [runs, list] = useState<LearningSessionRow[]>([]),
    [busy, wait] = useState(false),
    [prefs, show] = useState('');
  const api = window.manovikas.adaptive;
  async function load() {
    const [profile, rows] = await Promise.all([
      api.getLearningProfile(id),
      api.getSessionHistory(id, 500),
    ]);
    const form = readForm(profile);
    show(
      profile?.teacherVerified
        ? [
            form.communicationMethod,
            form.interaction,
            form.largeTargets === 'yes' ? 'Large targets' : '',
            form.preferredPictures,
            form.preferredReinforcers,
          ]
            .filter((s) => s && s !== 'UNSPECIFIED')
            .join(' · ')
        : '',
    );
    list(rows.filter((r: LearningSessionRow) => r.mode === 'FIELD_PRACTICE'));
  }
  useEffect(() => {
    load().catch(() => status('Could not load passport.'));
  }, [id]);
  async function record() {
    if (!goal || !result || busy) return;
    wait(true);
    const at = new Date().toISOString();
    try {
      await api.saveSession({
        id: crypto.randomUUID(),
        studentId: id,
        mode: 'FIELD_PRACTICE',
        state: 'COMPLETED',
        objectiveIds: [goal],
        startedAt: at,
        endedAt: at,
        resumeState: { place, result },
      });
      rate('');
      status('Observation recorded.');
      await load();
    } catch {
      status('Could not confirm the observation. Refresh before trying again.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card card-pad">
      <h2>Learning passport</h2>
      <p>
        {prefs || 'Select preferences below and verify the learning profile.'}
      </p>
      <details
        onToggle={(e) => {
          if (e.currentTarget.open)
            void load().catch(() => status('Refresh failed.'));
        }}
      >
        <summary>Real-world skills · {runs.length} observations</summary>
        <p>
          Record an observed everyday task separately from digital scores.
          Choose Try later when a skill was not observed.
        </p>
        <label>
          Handbook skill
          <select
            className="select"
            value={goal}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Choose a skill</option>
            {book.objectives.map((o) => (
              <option key={o.id} value={o.id}>
                {o.id} · {o.titleMl}
              </option>
            ))}
          </select>
        </label>
        <div className="row wrap">
          <label>
            Setting
            <select
              className="select"
              value={place}
              onChange={(e) => where(e.target.value)}
            >
              {places.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Observed outcome
            <select
              className="select"
              value={result}
              onChange={(e) => rate(e.target.value)}
            >
              <option value="">Choose outcome</option>
              {outcomes.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <button
            disabled={busy || !goal || !result}
            className="btn btn-primary"
            onClick={record}
          >
            Save observation
          </button>
        </div>
        <p role="status">{msg}</p>
        {runs.slice(0, 12).map((r) => {
          const v = r.resumeState as { place: string; result: string };
          return (
            <p key={r.id}>
              {r.startedAt?.slice(0, 10)} · {r.objectiveIds?.[0]} · {v.place} ·{' '}
              <strong>{v.result}</strong>
            </p>
          );
        })}
        <small>Latest 12 observations from the most recent 500 sessions.</small>
      </details>
    </section>
  );
}
