import {
  list as spoken,
  choices,
  label,
} from '../../lib/lessonSpeech';
import { ChapterReader } from './ChapterReader';
import { chapter } from '../../learning-engine/curriculum/chapters';
import { scheduleCue } from '../../lib/malayalam';
import Everyday from './Everyday';
import { PaintStudio } from '../../components/activities/PaintStudio';
import {
  playLine,
  stopMalayalam,
  speakPlayable,
  prepareSpeech,
} from '../../lib/malayalam';
import Play from './Play';
import { activities } from '../../learning-engine/play/activities';
import { readForm } from '../../learning-engine/preferences/profile';
import {
  recommend,
  retrySupport,
  replaySpeed,
  reasons,
  type Outcome,
  type Support,
} from '../../learning-engine/adaptations/practiceSupport';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { useApp } from '../../state/AppContext';
import { practice } from '../../learning-engine/curriculum/practice';
import rows from '../../learning-engine/curriculum/handbook.json';
import { handbookDraft } from '../../learning-engine/curriculum/handbook';
import { useCameraObservation } from '../student/useCameraObservation';
import type { Student } from '../../types';
import type {
  LearningSessionRow,
  LearningProfileRow,
  ConsentRecordRow,
  VisionObservationRow,
} from '../../../electron/lib/adaptiveRepositoryTypes';
import './learning.css';
const book = handbookDraft();
const uid = () => crypto.randomUUID();
const iso = () => new Date().toISOString();
type Lesson = (typeof rows)[number];
type Entry = Outcome & {
  step: string;
  result: string;
  time: string;
  assisted: boolean;
  ms: number;
};
type Launch = {
  lesson: Lesson;
  student: string;
  clips: Record<string, File>;
  video?: File;
  cue: number;
  simple: boolean;
  adaptive: boolean;
  slow: boolean;
  contrast: boolean;
  large: boolean;
  voice: boolean;
  sessionId: string;
  startedAt: string;
  preview: boolean;
};
const api = () => window.manovikas.adaptive;
function shuffle(a: string[]) {
  const copy = [...a];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export default function Learning() {
  const [params, change] = useSearchParams();
  const id = params.get('activity');
  const [clips, attach] = useState<Record<string, File>>({});
  const [paint, setPaint] = useState(false);
  const lesson = rows.find((r) => r.id === id);
  const location = useLocation();
  const [students, list] = useState<Student[]>([]),
    [student, choose] = useState<string>(location.state?.learner ?? ''),
    [session, start] = useState<Launch>(),
    [history, show] = useState<LearningSessionRow[]>([]);
  const [video, file] = useState<File>(),
    [cue, at] = useState(10),
    [simple, simplify] = useState(false),
    [voice, sound] = useState(true);
  const [checked, confirmReview] = useState(false),
    [loading, wait] = useState(false),
    [error, warn] = useState('');
  const [adaptive, adapt] = useState(true),
    [slow, slower] = useState(false);

  const { settings, updateSetting } = useApp();
  useEffect(() => {
    if (!paint || !settings.voiceNarration || session) return;
    const timer = scheduleCue(() =>
      speakPlayable(
        'ഒരു ചിത്രം തിരഞ്ഞെടുക്കാം. ബ്രഷ് എടുക്കാം. ഒരു നിറം തിരഞ്ഞെടുക്കാം. ഇഷ്ടമുള്ളത് വരയ്ക്കാം.',
      ),
    );
    return () => {
      clearTimeout(timer);
      stopMalayalam();
    };
  }, [paint, settings.voiceNarration, session]);
  useEffect(() => {
    window.manovikas.students
      .list({})
      .then((items: Student[]) => {
        list(items);
        choose((prev) => (items.some((x) => x.id === prev) ? prev : ''));
      })
      .catch(() => warn('Could not load students.'));
  }, []);
  useEffect(() => {
    file(undefined);
    attach({});
    simplify(false);
    slower(false);
    adapt(true);
    sound(true);
    confirmReview(false);
    warn('');
  }, [id, student]);
  useEffect(() => {
    let ok = true;
    show([]);
    if (student && !session)
      api()
        .getSessionHistory(student, 500)
        .then((all: LearningSessionRow[]) => {
          if (ok) show(all.filter((s) => s.mode === 'HANDBOOK_PRACTICE'));
        })
        .catch(() => warn('History unavailable.'));
    return () => {
      ok = false;
    };
  }, [session, student]);
  async function open(preview: boolean) {
    if (!lesson || loading || (!preview && (!checked || !student))) return;
    stopMalayalam();
    if (voice && settings.voiceNarration) prepareSpeech();
    wait(true);
    warn('');
    try {
      const profile: LearningProfileRow | null = preview
        ? null
        : await api().getLearningProfile(student);
      const sessionId = uid(),
        startedAt = iso();
      const form = readForm(profile);
      const options = {
        adaptive,
        slow,
        contrast: !!profile?.teacherVerified && form.contrast === 'high',
        large: !!profile?.teacherVerified && form.largeTargets === 'yes',
        lesson,
        student,
        clips,
        video,
        cue,
        simple,
        voice:
          voice &&
          settings.voiceNarration &&
          profile?.narrationEnabled !== false,
        sessionId,
        startedAt,
        preview,
      };
      if (!preview)
        await api().saveSession({
          id: sessionId,
          studentId: student,
          startedAt,
          mode: 'HANDBOOK_PRACTICE',
          state: 'ACTIVE',
          activityIds: [lesson.id],
          config: { simple, adaptive, slow, voice: options.voice },
        });
      start(options);
    } catch {
      warn('Could not start this lesson. Check local storage.');
    } finally {
      wait(false);
    }
  }
  const prior = history.find(
    (s) => s.studentId === student && s.activityIds.includes(lesson?.id ?? ''),
  );
  const plan = recommend(history, student, id ?? '');
  const review = prior?.resumeState as { entries?: Entry[] } | undefined;
  return (
    <div className="learn-home">
      <header>
        <div>
          <small>MANOVIKAS / PRACTICE</small>
          <h1>Start Learning</h1>
        </div>
        <button className="btn btn-secondary" onClick={() => setPaint(!paint)}>
          {paint ? 'Close painting' : '🎨 Free painting'}
        </button>
        <label>
          Student
          <select
            className="select"
            disabled={loading}
            value={student}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Preview without a student</option>
            {students.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name} · {s.id}
              </option>
            ))}
          </select>
        </label>
      </header>
      {paint && (
        <section className="card card-pad">
          <p>
            Free painting · Use PNG to keep your drawing before closing. This
            practice is ungraded.
          </p>
          <PaintStudio
            standalone
            speak={
              settings.voiceNarration
                ? (text) => speakPlayable(text)
                : undefined
            }
          />
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {!lesson ? (
        <>
          <Everyday />
          <p>9 modules · 27 lessons · Malayalam practice</p>
          <div className="lesson-grid">
            {book.modules.map((m) => (
              <section key={m.moduleId}>
                <small>MODULE {String(m.moduleId).padStart(2, '0')}</small>
                <h2>{m.nameEn}</h2>
                {rows
                  .filter((a) => a.moduleId === m.moduleId)
                  .map((a) => (
                    <button
                      key={a.id}
                      data-lesson={a.id}
                      onClick={() => change({ activity: a.id })}
                    >
                      <span aria-hidden>{practice(a.id).icon}</span>
                      <span lang="ml">
                        {a.titleMl}
                        <small lang="en">{a.titleEn}</small>
                      </span>
                      <b>
                        {history.some(
                          (h) =>
                            h.activityIds.includes(a.id) &&
                            h.state === 'COMPLETED',
                        )
                          ? '✓'
                          : '›'}
                      </b>
                    </button>
                  ))}
              </section>
            ))}
          </div>
        </>
      ) : (
        <>
          <button className="btn btn-ghost" onClick={() => change({})}>
            ← All lessons
          </button>
          <div className="lesson-plan">
            <section>
              <small>{lesson.id} · Practice only</small>
              <h2>
                {practice(lesson.id).icon} {lesson.titleEn}
              </h2>
              <ChapterReader key={lesson.id} id={lesson.id} />
              <p lang="ml">{practice(lesson.id).intro}</p>
              <ol>
                {book.objectives
                  .filter((o) => o.id.startsWith(lesson.id + '-'))
                  .map((o) => (
                    <li key={o.id}>{o.titleEn}</li>
                  ))}
              </ol>
              <Link
                to={
                  '/curriculum?module=' +
                  lesson.moduleId +
                  '&activity=' +
                  lesson.id
                }
              >
                Teaching guide and materials →
              </Link>
              <details>
                <summary>Preview prompts and answers</summary>
                <p>
                  {activities[lesson.id].name} ·{' '}
                  {activities[lesson.id].rounds[0].cue}
                </p>
                {practice(lesson.id).questions.map((q) => (
                  <p key={q.prompt}>
                    {q.prompt} · {q.answer}
                  </p>
                ))}
                <p>{practice(lesson.id).order?.join(' • ')}</p>
              </details>
              {prior && (
                <details open>
                  <summary>Latest practice · {prior.state}</summary>
                  {review?.entries?.map((e, i) => (
                    <p key={i}>
                      {e.step} · {e.result}
                      {e.assisted ? ' · supported' : ''}
                      {e.supports?.length ? ' · ' + e.supports.join(', ') : ''}
                      {e.replays ? ' · replays ' + e.replays : ''}
                    </p>
                  ))}
                </details>
              )}
            </section>
            <section>
              <h2>Lesson setup</h2>
              <p>
                <strong>{activities[lesson.id].name}</strong>
                <br />
                Play first, then answer questions and practise with a teacher.
              </p>
              {plan.sessions > 0 && (
                <div className="support-history" data-support-history>
                  <b>Recent practice · {plan.sessions} completed</b>
                  <p>
                    Median response time{' '}
                    {Math.round((plan.medianMs ?? 0) / 100) / 10} s · no time
                    limit
                  </p>
                  {plan.stats.map((t) => (
                    <p key={t.key}>
                      {
                        {
                          two: 'Reduced choices',
                          clue: 'Model shown',
                          slow: 'Slower narration',
                        }[t.key]
                      }{' '}
                      · {t.correct}/{t.attempts} correct
                    </p>
                  ))}
                  <small>
                    Supports may overlap. Counts describe attempts, not the
                    cause of success.
                  </small>
                  {plan.choices === 2 && (
                    <p>
                      Correct after narrowing options in both recent lessons.
                    </p>
                  )}
                  {plan.choices === 3 && (
                    <p>
                      Both questions correct on first try with two options in
                      both lessons.
                    </p>
                  )}
                  {plan.slow && (
                    <p>Repeated replay requests in both recent lessons.</p>
                  )}
                  {plan.choices || plan.slow ? (
                    <button
                      data-apply-support
                      className="btn btn-secondary"
                      onClick={() => {
                        if (plan.choices) simplify(plan.choices === 2);
                        if (plan.slow) slower(true);
                      }}
                    >
                      Try {plan.choices ? plan.choices + ' choices ' : ''}
                      {plan.slow ? 'with slower voice' : ''}
                    </button>
                  ) : (
                    <p>No suggested change yet.</p>
                  )}
                </div>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={adaptive}
                  onChange={(e) => adapt(e.target.checked)}
                />{' '}
                Adapt retries and replays
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={slow}
                  onChange={(e) => slower(e.target.checked)}
                />{' '}
                Start with slower narration
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={simple}
                  onChange={(e) => simplify(e.target.checked)}
                />{' '}
                Start with two choices
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={voice && !!settings.voiceNarration}
                  disabled={!settings.voiceNarration}
                  onChange={(e) => sound(e.target.checked)}
                />{' '}
                {settings.voiceNarration
                  ? 'Automatic Malayalam narration'
                  : 'Narration off in Settings'}
              </label>
              {!settings.voiceNarration && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => updateSetting('voiceNarration', true)}
                >
                  Turn on narration
                </button>
              )}
              <details>
                <summary>Use teacher voice clips</summary>
                <p>
                  Optional. Replace a line for this lesson with an authorised
                  MP3 or WAV. All other lines play automatically.
                </p>
                {[
                  ...new Set([
                    ...activities[lesson.id].rounds.map((r) => r.cue),
                    activities[lesson.id].closing,
                    practice(lesson.id).intro,
                    ...practice(lesson.id).questions.map((q) => q.prompt),
                    'വളരെ നന്നായി!',
                    'ഒന്നുകൂടി ശ്രമിക്കാം',
                  ]),
                ].map((line) => (
                  <label
                    style={{ display: 'block', marginBottom: 12 }}
                    key={id + student + line}
                  >
                    {line}
                    <input
                      type="file"
                      accept="audio/mpeg,audio/wav"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        const copy = { ...clips };
                        if (f) copy[line] = f;
                        else delete copy[line];
                        attach(copy);
                      }}
                    />
                  </label>
                ))}
              </details>
              <details>
                <summary>Attach a local video</summary>
                <p>
                  Choose a clip you have permission to use. It stays on this
                  device for this lesson.
                </p>
                <input
                  key={id + student}
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => file(e.target.files?.[0])}
                />
                <label>
                  Pause for question one after seconds
                  <input
                    type="number"
                    min="1"
                    max="3600"
                    value={cue}
                    onChange={(e) =>
                      at(Math.min(3600, Math.max(1, Number(e.target.value))))
                    }
                  />
                </label>
              </details>
              <button
                className="btn btn-secondary"
                disabled={loading}
                onClick={() => open(true)}
              >
                Preview lesson
              </button>
              {student ? (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => confirmReview(e.target.checked)}
                    />{' '}
                    I reviewed this draft for supervised practice with this
                    student.
                  </label>
                  <p>
                    With recorded camera permission, observation starts
                    automatically. Use Stop camera at any time.
                  </p>
                  <button
                    className="btn btn-primary"
                    disabled={!checked || loading}
                    onClick={() => open(false)}
                  >
                    Start lesson
                  </button>
                </>
              ) : (
                <p>
                  Choose a student above or{' '}
                  <Link to="/students">add a profile</Link>.
                </p>
              )}
            </section>
          </div>
        </>
      )}
      {session &&
        createPortal(
          <Player
            key={session.sessionId}
            run={session}
            leave={() => start(undefined)}
          />,
          document.body,
        )}
    </div>
  );
}
function Player({ run, leave }: { run: Launch; leave: () => void }) {
  const { lesson, student, preview, sessionId, startedAt } = run;
  const [data] = useState(() => practice(lesson.id));
  const goals = book.objectives.filter((o) => o.id.startsWith(lesson.id + '-'));
  const [cards] = useState(() =>
    data.questions.map((q) => shuffle(q.choices.slice(0, run.simple ? 2 : 3))),
  );
  const [words] = useState(() => {
    const w = shuffle(data.order ?? []);
    return w.join() === data.order?.join() ? [...w.slice(1), w[0]] : w;
  });
  const [step, go] = useState(-1),
    [paused, pause] = useState(false),
    [feedback, set] = useState(''),
    [hidden, hide] = useState(''),
    [answer, arrange] = useState<string[]>([]),
    [voice, sound] = useState(run.voice);
  const [movie, play] = useState(false),
    [src, url] = useState(''),
    [message, notice] = useState(''),
    [failure, fail] = useState(false);
  const [trialId, trial] = useState(uid),
    [busy, lock] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    offset = useRef(0),
    cut = useRef(false);
  const failed = useRef(false),
    lastChoice = useRef('');
  const attempts = useRef<Entry[]>([]),
    queue = useRef(Promise.resolve()),
    start = useRef(iso()),
    guard = useRef(false);
  const base = {
    studentId: student,
    sessionId,
    activityId: lesson.id,
    trialId,
  };
  const camera = useCameraObservation(preview ? {} : base);
  const question = data.questions[step - 1],
    sequence = !!data.order && step === 3;
  const practiceEnd = data.order ? 4 : 3;
  const goal = goals[step - practiceEnd],
    done = step >= practiceEnd + goals.length;
  const playing = step === -1;
  const prompt = playing
    ? activities[lesson.id].rounds[0].cue
    : step === 0
      ? data.intro
      : (question?.prompt ??
        (sequence
          ? 'ക്രമത്തിൽ തൊടൂ'
          : (goal?.titleMl ?? 'നന്നായി പരിശ്രമിച്ചു!')));
  const [quiet, calm] = useState(run.contrast);
  const [hint, setHint] = useState(false);
  const [rate, setRate] = useState(run.slow ? 0.75 : 0.9);
  const requests = useRef(0),
    misses = useRef(0),
    pausedAt = useRef(0),
    pauseMs = useRef(0);
  const decisions = useRef(new Map<Support, string>());
  const supported = useRef(new Set<Support>());
  function apply(key: Support, reason = reasons[key]) {
    if (supported.current.has(key)) return;
    supported.current.add(key);
    const decisionId = uid();
    decisions.current.set(key, decisionId);
    const row = {
      ...base,
      decisionId,
      ruleId: 'PRACTICE_' + key.toUpperCase(),
      ruleVersion: '1',
      priority: 1,
      recommendedAction: key,
      reason,
      evidence: {
        step: tag,
        misses: misses.current,
        replayRequests: requests.current,
      },
      requiresTeacherApproval: false,
      decisionStatus: 'APPLIED',
      timestamp: iso(),
    };
    write(() => api().saveDecision(row));
  }
  function settle(result: string) {
    for (const [key, decisionId] of decisions.current) {
      const row = {
        decisionId,
        outcomeStatus:
          result === 'Correct' || result === 'Retry' ? 'OBSERVED' : 'UNSCORED',
        observedEffect: { step: tag, key, result },
        dedupeKey: decisionId,
      };
      write(() => api().saveDecisionOutcome(row));
    }
    decisions.current.clear();
  }
  const visibleChoices = question
    ? cards[step - 1].filter((c) => c !== hidden)
    : sequence
      ? words.filter((w) => !answer.includes(w))
      : [];
  const detail = done
    ? spoken(lesson.followUpMl, lesson.familyMl, 'പാഠം പൂർത്തിയാക്കാം')
    : step === 0
      ? spoken(data.icon)
      : spoken(
          choices(visibleChoices),
          hint
            ? spoken('സൂചന', sequence ? data.order?.[0] : question?.answer)
            : '',
          sequence && answer.length
            ? spoken('തിരഞ്ഞെടുത്ത ക്രമം', ...answer)
            : '',
        );
  const resultText =
    feedback === 'correct' ? 'വളരെ നന്നായി!' : 'ഒന്നുകൂടി ശ്രമിക്കാം';
  function replay(text = spoken(prompt, detail)) {
    const speed = replaySpeed(requests.current + 1, run.adaptive, run.slow);
    if (!say(text, speed)) return;
    requests.current++;
    if (speed < rate) {
      setRate(speed);
      apply('slow');
    }
  }

  const tag = playing
    ? activities[lesson.id].name
    : movie
      ? 'Video'
      : step === 0
        ? 'Introduction'
        : question
          ? 'Question ' + step
          : sequence
            ? 'Sequence'
            : (goal?.id ?? 'Review');
  const board = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = document.getElementById('root');
    if (root) root.inert = true;
    const file = run.video ? URL.createObjectURL(run.video) : '';
    url(file);
    return () => {
      if (root) root.inert = false;
      if (file) URL.revokeObjectURL(file);
      stopMalayalam();
    };
  }, []);
  function say(line: string, speed = rate, extra = '') {
    if (!voice || paused || movie) return false;
    return run.clips[line]
      ? playLine(run.clips[line], line, speed, notice, () => {
          if (extra) speakPlayable(extra, speed, notice);
        })
      : speakPlayable(spoken(line, extra), speed, notice);
  }
  useEffect(() => {
    if (playing || paused || movie || !voice) return;
    const timer = scheduleCue(
      () => {
        if (feedback)
          say(
            resultText,
            rate,
            feedback === 'correct' ? 'അടുത്തത്' : 'വീണ്ടും',
          );
        else say(prompt, rate, detail);
      },
      feedback ? 20 : 250,
    );
    return () => {
      clearTimeout(timer);
      stopMalayalam();
    };
  }, [playing, step, movie, paused, voice, feedback, detail]);
  function readEverything() {
    prepareSpeech();
    say(spoken(feedback && resultText, prompt, detail, ...answer));
  }
  function write(fn: () => Promise<unknown>) {
    if (preview) return;
    queue.current = queue.current
      .then(async () => {
        await fn();
      })
      .catch(() => {
        failed.current = true;
        fail(true);
      });
  }
  function session(state: string) {
    const snapshot = { version: 2, entries: [...attempts.current], step };
    write(() =>
      api().saveSession({
        id: sessionId,
        studentId: student,
        mode: 'HANDBOOK_PRACTICE',
        state,
        startedAt,
        activityIds: [lesson.id],
        objectiveIds: goals.map((g) => g.id),
        resumeState: snapshot,
        config: {
          simple: run.simple,
          voice: run.voice,
          adaptive: run.adaptive,
          slow: run.slow,
        },
        endedAt: ['COMPLETED', 'CANCELLED'].includes(state) ? iso() : null,
      }),
    );
  }
  function saveTrial(status: string, outcome?: string) {
    const record = {
      ...base,
      id: trialId,
      objectiveId: goal?.id,
      phase: goal
        ? 'REAL_WORLD_OBSERVATION'
        : step
          ? 'GUIDED_PRACTICE'
          : 'DEMONSTRATION',
      status,
      outcome,
      startedAt: start.current,
      endedAt: outcome ? iso() : undefined,
      metadata: { tag, practiceOnly: true },
    };
    write(() => api().saveTrial(record));
  }
  useEffect(() => {
    if (done) {
      camera.stop();
      return;
    }
    start.current = iso();
    pauseMs.current = 0;
    saveTrial('IN_PROGRESS');
  }, [trialId]);
  useEffect(() => {
    if (preview || paused || done || !board.current) return;
    const el = board.current,
      css = getComputedStyle(el);
    const controls = Array.from(el.querySelectorAll('button')).map((b) => {
      const r = b.getBoundingClientRect();
      const style = getComputedStyle(b);
      return {
        label: b.textContent,
        colour: style.color,
        background: style.backgroundColor,
        width: r.width,
        height: r.height,
        x: r.x,
        y: r.y,
      };
    });
    const record = {
      ...base,
      id: uid(),
      objectiveId: goal?.id,
      stimulusType: movie ? 'VIDEO' : 'VISUAL',
      language: 'ml',
      presentedAt: iso(),
      content: {
        tag,
        prompt: movie ? undefined : prompt,
        background: css.backgroundColor,
        colour: css.color,
        controls,
        quiet,
        hint,
        rate,
        videoSeconds: offset.current,
      },
    };
    write(() => api().saveStimulusEvents([record]));
  }, [step, trialId, movie, paused, quiet, hidden, hint, rate]);
  function move(action: string, value: string, n: number) {
    if (preview || paused || !playing) return;
    const input = {
      id: uid(),
      studentId: student,
      sessionId,
      trialId,
      eventType: 'PLAY_ACTION',
      occurredAt: iso(),
      payload: { activityId: lesson.id, action, value, index: n },
    };
    write(() => api().saveInteractionEvents([input]));
  }
  function record(result: string, selection?: string, playSupport = false) {
    const entry = {
      step: tag,
      result,
      time: iso(),
      assisted: playSupport || !!hidden || hint || result === 'With support',
      supports: [...supported.current],
      replays: requests.current,
      choices: question ? cards[step - 1].length - Number(!!hidden) : 0,
      ms: Math.max(0, Date.now() - Date.parse(start.current) - pauseMs.current),
    };
    attempts.current.push(entry);
    settle(result);
    requests.current = 0;
    const e = {
      id: uid(),
      studentId: student,
      sessionId,
      trialId,
      objectiveId: goal?.id,
      eventType: goal ? 'TEACHER_OBSERVATION' : 'PRACTICE_RESPONSE',
      occurredAt: entry.time,
      payload: { ...entry, selection, videoSeconds: offset.current },
    };
    write(() => api().saveInteractionEvents([e]));
    saveTrial(result === 'Skipped' ? 'CANCELLED' : 'COMPLETED', result);
    session('ACTIVE');
  }
  function advance() {
    stopMalayalam();
    misses.current = 0;
    requests.current = 0;
    setHint(false);
    supported.current.clear();
    setRate(run.slow ? 0.75 : 0.9);
    board.current?.parentElement?.scrollTo(0, 0);
    go((n) => n + 1);
    trial(uid());
    set('');
    hide('');
    arrange([]);
    guard.current = false;
  }
  function respond(ok: boolean, label: string) {
    if (guard.current || feedback || paused) return;
    guard.current = true;
    lastChoice.current = label;
    record(ok ? 'Correct' : 'Retry', label);
    set(ok ? 'correct' : 'retry');
    stopMalayalam();
  }
  function next() {
    stopMalayalam();
    if (step === 0) record('Introduced');
    if (feedback === 'retry') {
      const action = retrySupport(
        ++misses.current,
        question && !hidden ? cards[step - 1].length : 0,
        hint,
      );
      if (run.adaptive && action) {
        if (action === 'two') hide(lastChoice.current);
        if (action === 'clue') setHint(true);
        apply(action);
      }
      set('');
      arrange([]);
      guard.current = false;
      trial(uid());
      return;
    }
    if (src && (step === 0 || (step === 1 && cut.current))) {
      set('');
      play(true);
      trial(uid());
      return;
    }
    advance();
  }
  function movieEnd() {
    if (!video.current || video.current.dataset.closed) return;
    video.current.dataset.closed = 'yes';
    video.current.pause();
    saveTrial('COMPLETED', 'Video segment ended');
    play(false);
    advance();
  }
  async function finish() {
    if (busy) return;
    lock(true);
    if (board.current) board.current.inert = true;
    camera.stop();
    video.current?.pause();
    stopMalayalam();
    if (!done && !feedback) saveTrial('CANCELLED', 'Stopped');
    settle('Stopped');
    session(done ? 'COMPLETED' : 'CANCELLED');
    await queue.current;
    if (!failed.current) leave();
    else {
      lock(false);
      if (board.current) board.current.inert = false;
    }
  }
  function toggle() {
    if (!paused) {
      pausedAt.current = Date.now();
      camera.pause();
      video.current?.pause();
      stopMalayalam();
    } else {
      pauseMs.current += Date.now() - pausedAt.current;
      camera.resume();
    }
    pause(!paused);
    session(paused ? 'ACTIVE' : 'PAUSED');
  }
  return (
    <div
      className={
        'lesson-player' +
        (run.large ? ' large-targets' : '') +
        (quiet ? ' quiet' : '')
      }
      role="dialog"
      aria-modal="true"
      onFocusCapture={(event) => {
        const el = event.target;
        if (
          voice &&
          !paused &&
          !movie &&
          el instanceof HTMLButtonElement &&
          el.matches(':focus-visible') &&
          !el.closest('.observe') &&
          !el.classList.contains('stop-cam') &&
          !el.textContent?.includes('camera')
        ) {
          const text =
            el.dataset.spoken ||
            label((el.textContent || '').replace(/^[←↺▶↶♫]\s*/, ''));
          if (text) say(text);
        }
      }}
      aria-label={lesson.titleEn}
    >
      <header>
        <button onClick={finish} disabled={busy}>
          ← {done ? 'Finish' : 'Exit'}
        </button>
        <span>
          {preview ? 'Preview · ' : ''}
          {lesson.titleMl}
        </span>
        {!preview && !paused && !done && !camera.status && (
          <button onClick={() => camera.setActivated(true)}>
            Start camera
          </button>
        )}
        {camera.status && !camera.cameraActive && (
          <span role="status" className="camera-state">
            Starting camera…
          </span>
        )}
        {camera.status && (
          <button className="stop-cam" onClick={camera.stop}>
            ● Stop camera
          </button>
        )}
        {!done && (
          <button onClick={toggle}>{paused ? 'തുടരാം' : 'ഇടവേള'}</button>
        )}
      </header>
      {camera.error && (
        <p role="alert" className="camera-alert">
          <span>{camera.error}</span>
          {!preview && !done && (
            <button type="button" onClick={() => camera.setActivated(true)}>
              Retry camera
            </button>
          )}
        </p>
      )}
      {failure && (
        <p role="alert">
          Some practice records could not be saved.{' '}
          <button onClick={leave}>Exit anyway</button>
        </p>
      )}
      <main ref={board} lang="ml">
        <progress value={step + 2} max={practiceEnd + goals.length + 2} />
        {playing && (
          <Play
            id={lesson.id}
            paused={paused}
            voice={voice}
            adaptive={run.adaptive}
            simple={run.simple}
            readChapter={() => {
              prepareSpeech();
              speakPlayable(chapter(lesson.id), rate, notice);
            }}
            say={say}
            replay={replay}
            onMove={move}
            finish={(result, items, help) => {
              if (guard.current || paused) return;
              guard.current = true;
              record(result, items.join(' | '), help);
              advance();
            }}
          />
        )}
        {paused ? (
          <>
            <h1>ഇടവേള</h1>
            <button onClick={toggle}>തുടരാം</button>
          </>
        ) : (
          <>
            {movie && (
              <video
                ref={video}
                src={src}
                controls
                autoPlay
                muted={!voice}
                onLoadedMetadata={(e) => {
                  e.currentTarget.currentTime = offset.current;
                }}
                onTimeUpdate={(e) => {
                  offset.current = e.currentTarget.currentTime;
                  if (
                    !cut.current &&
                    offset.current >= run.cue &&
                    offset.current < e.currentTarget.duration - 0.15
                  ) {
                    cut.current = true;
                    movieEnd();
                  }
                }}
                onEnded={() => {
                  cut.current = false;
                  movieEnd();
                }}
                onError={() => {
                  notice('Video unavailable');
                  cut.current = false;
                  movieEnd();
                }}
              />
            )}
            {playing ? null : movie ? (
              <button
                onClick={() => {
                  cut.current = false;
                  movieEnd();
                }}
              >
                വീഡിയോ ഒഴിവാക്കാം
              </button>
            ) : (
              <>
                {step === 0 && <div className="lesson-icon">{data.icon}</div>}
                <h1>{prompt}</h1>
                {hint && !feedback && (
                  <aside role="status" className="lesson-clue">
                    {sequence
                      ? 'ആദ്യം → ' + data.order?.[0]
                      : 'നോക്കൂ → ' + question?.answer}
                  </aside>
                )}
                {step === 0 && (
                  <button className="primary" onClick={next}>
                    തുടങ്ങാം →
                  </button>
                )}
                {question && (
                  <div className="lesson-options">
                    {cards[step - 1]
                      .filter((c) => c !== hidden)
                      .map((c) => (
                        <button
                          disabled={!!feedback}
                          key={c}
                          data-spoken={label(c)}
                          onClick={() => respond(c === question.answer, c)}
                        >
                          {c}
                        </button>
                      ))}
                  </div>
                )}
                {sequence && (
                  <>
                    <p>{answer.join(' → ') || '…'}</p>
                    <div className="lesson-options">
                      {words.map((w) => (
                        <button
                          data-spoken={label(w)}
                          disabled={!!feedback || answer.includes(w)}
                          key={w}
                          onClick={() => {
                            const a = [...answer, w];
                            arrange(a);
                            if (a.length === words.length)
                              respond(
                                a.join('|') === data.order?.join('|'),
                                a.join('|'),
                              );
                          }}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                    {!feedback && (
                      <button onClick={() => arrange([])}>മായ്ക്കാം</button>
                    )}
                  </>
                )}
                {feedback && (
                  <div role="status" data-answer={feedback}>
                    <h2>
                      {feedback === 'correct'
                        ? 'വളരെ നന്നായി!'
                        : 'ഒന്നുകൂടി ശ്രമിക്കാം'}
                    </h2>
                    <button className="primary" onClick={next}>
                      {feedback === 'correct' ? 'അടുത്തത് →' : 'വീണ്ടും'}
                    </button>
                    <button
                      type="button"
                      data-replay-question
                      title="Replay the question and choices for the student"
                      onClick={() => replay()}
                    >
                      🔊 ചോദ്യം വീണ്ടും കേൾക്കാം · Replay question
                    </button>
                  </div>
                )}
                {(question || sequence) && !feedback && (
                  <button
                    onClick={() => {
                      record('Skipped');
                      advance();
                    }}
                  >
                    ഒഴിവാക്കാം
                  </button>
                )}
                {goal && (
                  <section className="observe" lang="en">
                    <b>Teacher observation · {goal.titleEn}</b>
                    <p>{goal.observableCriteria.join(' ')}</p>
                    <p>{goal.realWorldApplication}</p>
                    <details>
                      <summary>Materials and demonstration</summary>
                      <p>{lesson.materials.join(' · ')}</p>
                      {lesson.steps.map((s) => (
                        <p key={s}>{s}</p>
                      ))}
                    </details>
                    {['Independent', 'With support', 'Try later'].map(
                      (label) => (
                        <button
                          key={label}
                          onClick={() => {
                            record(label);
                            advance();
                          }}
                        >
                          {label}
                        </button>
                      ),
                    )}
                  </section>
                )}
                {done && (
                  <>
                    <p>{lesson.followUpMl}</p>
                    <p>{lesson.familyMl}</p>
                    {voice && (
                      <button data-listen-all onClick={readEverything}>
                        എല്ലാം കേൾക്കാം
                      </button>
                    )}
                    <small role="status">{message}</small>
                    <button
                      className="primary"
                      onClick={finish}
                      disabled={busy}
                    >
                      Finish lesson
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </main>
      {!paused && !done && (
        <footer>
          {!movie && !playing && (
            <button
              data-replay-teacher
              title="Replay the prompt and choices for the student"
              disabled={!voice}
              onClick={() => replay()}
            >
              ↺ വീണ്ടും കേൾക്കാം {rate < 0.9 ? ' · പതുക്കെ' : ''}
            </button>
          )}
          <button
            onClick={() => {
              stopMalayalam();
              sound(!voice);
              notice('');
            }}
            disabled={!run.voice}
          >
            {voice ? 'Mute' : 'Unmute'}
          </button>
          {!playing &&
            !movie &&
            !feedback &&
            !hint &&
            (question || sequence) && (
              <button
                onClick={() => {
                  setHint(true);
                  apply('clue', 'Learner requested a demonstration.');
                }}
              >
                സഹായം
              </button>
            )}
          <button aria-pressed={quiet} onClick={() => calm(!quiet)}>
            Contrast
          </button>
          {voice && !movie && !playing && (
            <button data-listen-all onClick={readEverything}>
              എല്ലാം കേൾക്കാം
            </button>
          )}
          <small role="status">{message}</small>
        </footer>
      )}
    </div>
  );
}
