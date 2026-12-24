import React, { useEffect, useState } from 'react';
import { useApp } from '../../state/AppContext';
import {
  choices,
  listFields,
  loadProfile,
  saveProfile,
  effectiveDefaults,
  readForm,
  type Snapshot,
  type ProfileForm,
  type ChoiceKey,
} from '../../learning-engine/preferences/profile';
import './learning-profile.css';

const labels: Record<keyof ProfileForm, string> = {
  communicationMethod: 'Communication method',
  instructionLanguage: 'Instruction language',
  narrationEnabled: 'Spoken instructions',
  narrationLanguage: 'Narration language',
  musicPreference: 'Background music',
  soundPreference: 'Sound effects',
  motionPreference: 'Motion',
  contrast: 'Contrast',
  spacing: 'Space between targets',
  interaction: 'Preferred input',
  largeTargets: 'Larger targets',
  singleTapAlternative: 'Single tap instead of dragging',
  extendedResponseTime: 'More time to respond',
  repeatInstructions: 'Repeat instructions',
  visualDemonstration: 'Show a demonstration',
  prefersTimerHidden: 'Hide the timer',
  iconSupport: 'Use picture cues',
  calmMode: 'Calm presentation',
  breaks: 'Breaks',
  prompt: 'Preferred prompt',
  preferredColours: 'Preferred colours',
  preferredSounds: 'Preferred sounds',
  preferredPictures: 'Preferred pictures',
  preferredReinforcers: 'Encouragement or rewards',
  notes: 'Teacher notes',
};
const names: Record<string, string> = {
  UNSPECIFIED: 'Not set',
  VERBAL: 'Speech',
  AIDED: 'Aided communication / AAC',
  NON_VERBAL: 'Non-speaking communication',
  ml: 'Malayalam',
  en: 'English',
  both: 'Malayalam and English',
  yes: 'Yes',
  no: 'No',
  LIKES: 'Likes',
  DISLIKES: 'Dislikes',
  NEUTRAL: 'Neutral',
  REDUCED: 'Reduced',
  NORMAL: 'Standard',
  standard: 'Standard',
  high: 'High',
  soft: 'Soft',
  wide: 'Wide',
  tap: 'Tap',
  drag: 'Drag',
  keyboard: 'Keyboard',
  point: 'Point',
  switch: 'Switch',
  other: 'Other',
  onRequest: 'On request',
  scheduled: 'Scheduled',
  verbal: 'Spoken prompt',
  visual: 'Visual prompt',
  demonstration: 'Demonstration',
  none: 'No prompt',
};
const sections: [string, ChoiceKey[]][] = [
  [
    'Communication and language',
    [
      'communicationMethod',
      'instructionLanguage',
      'narrationEnabled',
      'narrationLanguage',
    ],
  ],
  [
    'Sound and display',
    [
      'musicPreference',
      'soundPreference',
      'motionPreference',
      'contrast',
      'calmMode',
      'prefersTimerHidden',
    ],
  ],
  [
    'Input and movement',
    [
      'interaction',
      'largeTargets',
      'spacing',
      'singleTapAlternative',
      'extendedResponseTime',
    ],
  ],
  [
    'Prompts and breaks',
    [
      'prompt',
      'repeatInstructions',
      'visualDemonstration',
      'iconSupport',
      'breaks',
    ],
  ],
];
export default function LearningProfilePanel({
  studentId,
}: {
  studentId: string;
}) {
  const { settings } = useApp();
  const d = effectiveDefaults(settings);
  const defaults: Partial<Record<ChoiceKey, string>> = {
    instructionLanguage: names[d.instructionLanguage],
    narrationLanguage: names[d.narrationLanguage],
    narrationEnabled: d.narrationEnabled ? 'On' : 'Off',
    motionPreference: d.reduceMotion ? 'Reduced' : 'Standard',
  };
  const [saved, setSaved] = useState<Snapshot>();
  const [form, setForm] = useState<ProfileForm>(() => readForm(null));
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    let current = true;
    setSaved(undefined);
    setError('');
    setMessage('');
    setConfirmed(false);
    loadProfile(window.manovikas.adaptive, studentId)
      .then((data) => {
        if (current) {
          setSaved(data);
          setForm(data.form);
        }
      })
      .catch(() => {
        if (current)
          setError('Could not load this profile. Existing data is unchanged.');
      });
    return () => {
      current = false;
    };
  }, [studentId, retry]);
  const dirty = !!saved && JSON.stringify(saved.form) !== JSON.stringify(form);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function change(next: ProfileForm) {
    setForm(next);
    setConfirmed(false);
    setMessage('');
    setError('');
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!saved || saved.studentId !== studentId || !confirmed || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await saveProfile(
        window.manovikas.adaptive,
        saved,
        form,
        settings,
        confirmed,
      );
      setSaved(next);
      setForm(next.form);
      setConfirmed(false);
      setMessage('Learning profile saved on this device.');
    } catch {
      setError(
        'Could not save. Check whether the profile changed elsewhere. Your edits are still here.',
      );
    } finally {
      setBusy(false);
    }
  }
  const verified = saved?.row?.teacherVerified;
  return (
    <section className="card card-pad lp" aria-label="Learning Profile">
      <div className="lp-top">
        <div>
          <h2>Learning Profile</h2>
          <p>
            {dirty
              ? 'Unsaved changes'
              : !saved
                ? error
                  ? 'Profile unavailable'
                  : 'Loading…'
                : verified
                  ? 'Teacher confirmed · ' +
                    new Date(saved.row!.updatedAt).toLocaleDateString()
                  : saved.row
                    ? 'Awaiting teacher review'
                    : 'No preferences saved'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!saved || busy}
          aria-expanded={open}
          aria-controls="lp-form"
          onClick={() => setOpen(!open)}
        >
          {open
            ? 'Collapse'
            : dirty
              ? 'Continue editing'
              : verified
                ? 'Edit profile'
                : 'Set preferences'}
        </button>
      </div>
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => {
              if (
                !dirty ||
                window.confirm(
                  'Discard these edits and reload the saved profile?',
                )
              )
                setRetry((n) => n + 1);
            }}
          >
            Reload profile
          </button>
        </div>
      )}
      <div role="status">{message}</div>
      {saved && open && (
        <form id="lp-form" onSubmit={submit}>
          <div className="lp-info">
            Record what the student communicates or what you have observed.
            Leave uncertain choices unset. Communication methods and access
            supports do not indicate ability. These preferences do not change
            activities yet.
          </div>
          <fieldset disabled={busy}>
            {sections.map(([title, fields]) => (
              <div key={title} className="lp-section">
                <h3>{title}</h3>
                {title === 'Sound and display' && (
                  <p>
                    App defaults • Music {d.music ? 'on' : 'off'} · Sound
                    effects {d.sounds ? 'on' : 'off'}
                  </p>
                )}
                <div className="lp-fields">
                  {fields.map((k) => (
                    <div key={k} className="field">
                      <label htmlFor={'lp-' + k}>{labels[k]}</label>
                      <select
                        className="select"
                        id={'lp-' + k}
                        value={form[k]}
                        onChange={(e) =>
                          change({ ...form, [k]: e.target.value })
                        }
                      >
                        {choices[k].map((v) => (
                          <option key={v} value={v}>
                            {!v || v === 'UNSPECIFIED'
                              ? defaults[k]
                                ? 'Use app default · ' + defaults[k]
                                : 'Not set'
                              : k === 'breaks' && v === 'both'
                                ? 'Scheduled and on request'
                                : names[v]}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="lp-section">
              <h3>Interests and encouragement</h3>
              <p>
                Separate items with commas. Malayalam and English are supported.
              </p>
              <div className="lp-fields">
                {listFields.map((k) => (
                  <div key={k} className="field">
                    <label htmlFor={'lp-' + k}>{labels[k]}</label>
                    <input
                      className="input"
                      id={'lp-' + k}
                      value={form[k]}
                      maxLength={400}
                      placeholder="Not set"
                      onChange={(e) => change({ ...form, [k]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
              <div className="field">
                <label htmlFor="lp-notes">Teacher notes</label>
                <textarea
                  className="textarea"
                  id="lp-notes"
                  rows={3}
                  maxLength={1500}
                  value={form.notes}
                  onChange={(e) => change({ ...form, notes: e.target.value })}
                  placeholder="What helps during a session? Leave out names and medical details."
                />
              </div>
            </div>
            <label className="lp-confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I have reviewed these choices for this student.
            </label>
            <div className="lp-actions">
              <button
                className="btn btn-primary"
                disabled={!confirmed || (!dirty && verified)}
              >
                {busy ? 'Saving…' : 'Save learning profile'}
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => {
                  change(saved.form);
                  setOpen(false);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => change(readForm(null))}
              >
                Clear form
              </button>
            </div>
            {dirty && (
              <p>
                Save before leaving this page. Cancel restores the saved
                choices.
              </p>
            )}
            {message && <p role="status">{message}</p>}
            {error && <p role="alert">{error} See reload above.</p>}
          </fieldset>
        </form>
      )}
    </section>
  );
}
