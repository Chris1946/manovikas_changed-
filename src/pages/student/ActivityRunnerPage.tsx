import {getFeedbackPolicy} from '../../lib/activityValidation';
import {observeClip} from '../../learning-engine/audio-analysis/AudioPlaybackTracker';
import { Brand, Progress, Icon } from './Focus';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type {
  Assessment,
  AssessmentQuestion,
  Student,
  Attempt,
} from '../../types';
import { fmtDuration } from '../../lib/format';
import ActivityRenderer, {
  ActivityRendererHandle,
  ActivityResult,
} from '../../components/activities/ActivityRenderer';
import { audio } from '../../lib/audio';
import {
  PHRASES,
  roundNarration,
  roundTitle,
  clipBaseFor,
  hasRoundClip,
} from '../../lib/narration';
import type { NarrationLine, NarrationMode } from '../../lib/audio';
import '../student/student.css';
import { useApp } from '../../state/AppContext';
import { useCameraObservation } from './useCameraObservation';
import type { CameraObservationApi } from './useCameraObservation';

import {
  RunnerCapture,
  captureSafely,
} from '../../learning-engine/events/RunnerCapture';
import { sampleWorkspace } from '../../learning-engine/events/visual';

import {
  LiveSession,
  fallback,
  label,
  type LivePlan,
} from '../../learning-engine/services/LiveSession';
import {
  ReplayPolicy,
  replayEligibility,
  type ReplayPolicyContext,
} from '../../learning-engine/services/replayPolicy';
import { DEFAULT_DECISION_RULE_CONFIG } from '../../learning-engine/decision/DecisionRuleConfig';
import type { AssistanceType } from '../../learning-engine/types/PerformanceRecord';
const CONFETTI_COLOURS = [
  '#F2D266',
  '#E86C6C',
  '#5B8DEF',
  '#6CCB8A',
  '#F2A65A',
  '#8E7CC3',
  '#F49AC1',
  '#7FD3E8',
];

const CONFETTI = Array.from({ length: 38 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: ((i * 7) % 12) * 0.09,
  duration: 2.4 + ((i * 13) % 18) / 10,
  colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
  rotate: (i * 53) % 360,
  size: 8 + ((i * 5) % 12),
}));

function categoryEmoji(category: string) {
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

export default function ActivityRunnerPage() {
  const { assessmentId } = useParams();
  const nav = useNavigate();
  const { settings, updateSetting, teacher } = useApp();

  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [currentAttempt, setCurrentAttempt] = useState<Attempt | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [obsType, setObsType] = useState('Independent');
  const [obsNote, setObsNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [message, setMessage] = useState('');
  const [teacherOpen, setTeacherOpen] = useState(false);
  const [splash, setSplash] = useState<{
    title: NarrationLine;
    line: NarrationLine;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const [celebration, setCelebration] = useState<{
    praise: NarrationLine;
    isLast: boolean;
    correct?: boolean;
  } | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [autoReplayOptIn, setAutoReplayOptIn] = useState(false);
  const [autoReplayActive, setAutoReplayActive] = useState(false);
  const [autoReplayWaiting, setAutoReplayWaiting] = useState(false);

  // One continuous stream per authorised session, independent of question changes.
  const capture = useRef<RunnerCapture | null>(null);
  const cameraObservation = useCameraObservation({
    sessionId: capture.current?.assessmentId===assessmentId && capture.current?.studentId===student?.id ? capture.current?.sessionId:undefined,
    trialId:capture.current?.current?.trialId,activityId:capture.current?.current?.meta.activityId,
    studentId: student?.id,
  });
  const cameraObservationRef = useRef<CameraObservationApi | null>(null);
  cameraObservationRef.current = cameraObservation;

  const rendererRef = useRef<ActivityRendererHandle>(null);
  const tickRef = useRef<number | null>(null);
  const initRef = useRef('');
  const advancingRef = useRef(false);
  const startingRef = useRef(false);
  const pendingStart = useRef<Promise<void> | undefined>(undefined);
  const finishingRef = useRef(false);
  const transitionRef = useRef(false);
  const currentAttemptRef = useRef<Attempt | null>(null);
  const attemptStartRef = useRef<number | null>(null);
  const pauseAccumRef = useRef(0);
  const pauseStartedRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const splashTimer = useRef<number | null>(null);
  const advanceTimer = useRef<number | null>(null);

  const q = questions[index];
  const engine = useRef<LiveSession | undefined>(undefined);
  const [plan, setPlan] = useState<LivePlan>();
  const [quiet, setQuiet] = useState(false);
  const quietRef = useRef(false);
  const [locked, setLocked] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [why, setWhy] = useState('');
  const [choice, setChoice] = useState(0);
  const [reviewError, setReviewError] = useState('');
  const replay = useRef(false);
  const assistance = useRef<AssistanceType>('NONE');
  const deferred = useRef<ActivityResult | null>(null);
  const introTimer = useRef<number | undefined>(undefined);
  // Task 8A auto-replay guards and state (session-local, never persisted).
  const planRef = useRef<LivePlan | undefined>(undefined);
  const qRef = useRef<AssessmentQuestion | undefined>(undefined);
  const trialKeyRef = useRef('');
  const teacherOpenRef = useRef(false);
  const reviewingRef = useRef(false);
  const touchedRef = useRef(false);
  const introCompletedRef = useRef(false);
  const malayalamAudioRef = useRef(false);
  const splashRef = useRef(false);
  const autoReplayOptInRef = useRef(false);
  const autoReplayActiveRef = useRef(false);
  const autoReplayGenerationRef = useRef(0);
  const autoReplayHandlerRef = useRef<(key: string) => void>(() => {});
  const syncReplayRef = useRef<() => void>(() => {});
  const cancelAutoRef = useRef<() => void>(() => {});
  const resetAutoSessionRef = useRef<() => void>(() => {});
  const previousStudentRef = useRef<string | undefined>(undefined);
  const replayPolicyRef = useRef<ReplayPolicy | null>(null);
  if (!replayPolicyRef.current) {
    replayPolicyRef.current = new ReplayPolicy({
      waitingPeriodMs: DEFAULT_DECISION_RULE_CONFIG.inactivity.waitingPeriodMs,
      onPlay: (key) => autoReplayHandlerRef.current(key),
    });
  }
  const ready = plan?.questionId === q?.id && !!plan;
  const voice = !quiet && !plan?.flags.muted && !!plan?.voice && settings.voiceNarration;
  const music =
    !quiet && !!plan?.music && !plan?.flags.calm && !plan?.flags.muted;
  const toggleQuiet = () => {
    window.clearTimeout(introTimer.current);
    audio.cancelSpeech();
    quietRef.current = !quietRef.current;
    setQuiet(quietRef.current);
    cancelAutoRef.current();
    track((l) => l.audioPreference(quietRef.current));
    syncReplayRef.current();
  };
  const workspace = useRef<HTMLDivElement>(null);
  const lifecycle = useRef(0);
  useEffect(() => {
    const generation = ++lifecycle.current;
    const stop = () => {
      window.clearTimeout(introTimer.current);
      cancelAutoRef.current();
      audio.cancelSpeech();
      captureSafely(() => capture.current?.end());
    };
    const hide = () => {
      if (document.hidden) {
        window.clearTimeout(introTimer.current);
        cancelAutoRef.current();
        audio.cancelSpeech();
        void capture.current?.flush();
      }
      syncReplayRef.current();
    };
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', hide);
      // React StrictMode immediately re-attaches effects on a simulated unmount.
      queueMicrotask(() => {
        if (generation === lifecycle.current) {
          window.clearTimeout(introTimer.current);
          audio.cancelSpeech();
          stop();
          resetAutoSessionRef.current();
        }
      });
    };
  }, []);

  useEffect(() => {
    audio.configure({
      effects: settings.soundEffects && !quiet && !plan?.flags.muted,
      voice: settings.voiceNarration && !quiet && (!plan || plan.voice),
    });
    audio.allowMusic(ready && music && !paused && settings.musicEnabled);
    return () => {
      audio.allowMusic(false);
      audio.configure({
        effects: settings.soundEffects,
        voice: settings.voiceNarration,
      });
    };
  }, [
    ready,
    music,
    paused,
    settings.musicEnabled,
    quiet,
    plan,
    settings.soundEffects,
    settings.voiceNarration,
  ]);
  useEffect(() => {
    if (!ready || !q || !plan || !workspace.current) return;
    const line = roundNarration(q);
    const opts = plan.config.options;
    const options = Array.isArray(opts)
      ? opts.map((o) =>
          typeof o === 'object' ? (o?.label ?? o?.name ?? null) : o,
        )
      : [];
    captureSafely(() =>
      capture.current?.current?.present(
        plan.config,
        {
          ...settings,
          voiceNarration: voice,
          narrationLanguage: plan.language,
          musicEnabled: music && settings.musicEnabled,
          soundEffects: settings.soundEffects && !plan.flags.muted,
        },
        {
          prompt: line,
          options,
          aids: plan.actions,
          language: plan.language,
          voice,
          decisionIds: plan.applied,
        },
      ),
    );
  }, [plan, ready]);
  useEffect(() => {
    if (!ready || !q || splash || paused || advancing || !workspace.current)
      return;
    const frame = requestAnimationFrame(() =>
      captureSafely(() => {
        const level = capture.current?.current;
        if (!workspace.current || level?.q.id !== q.id) return;
        const sample = sampleWorkspace(workspace.current);
        if (sample) level.visual(...sample);
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [q?.id, splash, paused, advancing, plan]);

  const track = (fn: (level: NonNullable<RunnerCapture['current']>) => void) =>
    captureSafely(() => {
      const level = capture.current?.current;
      if (
        level &&
        level.q.id === q?.id &&
        capture.current?.assessmentId === assessmentId
      )
        fn(level);
    });

  // -------------------------------------------- Task 8A auto-replay policy
  const buildReplayContext = (): ReplayPolicyContext | null => {
    const key = trialKeyRef.current;
    const currentPlan = planRef.current;
    const question = qRef.current;
    if (!key || !currentPlan || !question) return null;
    const level = capture.current?.current;
    const line = roundNarration(question);
    const muted = quietRef.current || !!currentPlan.flags.muted;
    return {
      key,
      live: !!level && level.trialId === key && !level.closed,
      visible: typeof document === 'undefined' ? true : !document.hidden,
      splashOpen: splashRef.current,
      paused: pausedRef.current,
      teacherOpen: teacherOpenRef.current,
      reviewing: reviewingRef.current,
      advancing:
        advancingRef.current || finishingRef.current || transitionRef.current,
      muted,
      voiceEnabled:
        !quietRef.current &&
        !!currentPlan.voice &&
        settings.voiceNarration &&
        !currentPlan.flags.muted,
      language: currentPlan.language,
      hasMalayalamInstruction: !!line.ml.trim(),
      malayalamAudioAvailable: malayalamAudioRef.current,
      originalCompleted: introCompletedRef.current,
      verifiedRepeat: !!currentPlan.repeatVerified,
      touched: touchedRef.current,
      manualReplay: replay.current,
    };
  };

  const syncAutoReplay = () => {
    const context = buildReplayContext();
    if (context) {
      replayPolicyRef.current?.sync(context);
      setAutoReplayWaiting(
        !!replayPolicyRef.current?.isWaiting(context.key),
      );
    }
  };

  const cancelAutoNarration = () => {
    const key = trialKeyRef.current;
    if (key) replayPolicyRef.current?.cancel(key);
    setAutoReplayWaiting(false);
    if (autoReplayActiveRef.current) {
      autoReplayActiveRef.current = false;
      autoReplayGenerationRef.current++;
      setAutoReplayActive(false);
      captureSafely(() => capture.current?.current?.interruptAutoReplay());
      audio.cancelSpeech();
    }
  };

  const blockAutoReplay = () => {
    if (trialKeyRef.current)
      replayPolicyRef.current?.block(trialKeyRef.current);
    setAutoReplayWaiting(false);
  };

  const stopAutoReplay = () => {
    // Stopping automatic speech (or a pending automatic replay) also turns the
    // session-local opt-in back off and permanently blocks this trial. Manual
    // replay stays available.
    if (trialKeyRef.current)
      replayPolicyRef.current?.block(trialKeyRef.current);
    cancelAutoNarration();
    audio.cancelSpeech();
    autoReplayOptInRef.current = false;
    setAutoReplayOptIn(false);
    replayPolicyRef.current?.setOptIn(false);
    syncReplayRef.current();
  };

  const resetAutoReplaySession = () => {
    cancelAutoNarration();
    audio.cancelSpeech();
    autoReplayGenerationRef.current++;
    autoReplayActiveRef.current = false;
    setAutoReplayActive(false);
    setAutoReplayWaiting(false);
    autoReplayOptInRef.current = false;
    setAutoReplayOptIn(false);
    replayPolicyRef.current?.reset();
  };

  const toggleAutoReplayOptIn = () => {
    if (!teacher) return;
    const next = !autoReplayOptInRef.current;
    autoReplayOptInRef.current = next;
    setAutoReplayOptIn(next);
    if (!next) cancelAutoNarration();
    replayPolicyRef.current?.setOptIn(next);
    syncReplayRef.current();
  };

  const setTeacherTools = (open: boolean) => {
    teacherOpenRef.current = open;
    if (open) {
      window.clearTimeout(introTimer.current);
      cancelAutoNarration();
      audio.cancelSpeech();
    }
    setTeacherOpen(open);
    syncReplayRef.current();
  };

  const handleAutoReplay = (key: string) => {
    // Re-check trial identity and every guard at playback time.
    if (key !== trialKeyRef.current) return;
    const context = buildReplayContext();
    const currentPlan = planRef.current;
    const question = qRef.current;
    const level = capture.current?.current;
    if (!context || !currentPlan || !question || !level) return;
    if (level.trialId !== key || level.closed) return;
    if (replayEligibility(context, autoReplayOptInRef.current) !== null)
      return;
    if (audio.isNarrating()) return;
    const line = roundNarration(question);
    if (!line.ml.trim()) return;
    const generation = ++autoReplayGenerationRef.current;
    setAutoReplayWaiting(false);
    autoReplayActiveRef.current = true;
    setAutoReplayActive(true);
    const playback = audio.narrateWithResult(
      line,
      'ml',
      clipBaseFor(question.activity_id), observeClip(capture.current?.current?.meta,'AUTOMATIC_REPLAY'),
    );
    // Only a confirmed Malayalam playback may be recorded as a completed
    // automatic-replay audio stimulus. Unconfirmed playback is marked
    // interrupted by the existing capture pipeline, never as completion.
    const observed = playback.then((result) => {
      if (!result.completed) throw new Error('Automatic replay not confirmed');
    });
    void observed.catch(() => undefined);
    track((l) => l.autoReplay(observed, 'ml', true));
    void playback
      .then(() => {
        if (autoReplayGenerationRef.current !== generation) return;
        autoReplayActiveRef.current = false;
        setAutoReplayActive(false);
        syncReplayRef.current();
      })
      .catch(() => {
        if (autoReplayGenerationRef.current !== generation) return;
        autoReplayActiveRef.current = false;
        setAutoReplayActive(false);
      });
  };

  const refreshMalayalamAvailability = async (
    question: AssessmentQuestion,
    key: string,
  ) => {
    const line = roundNarration(question);
    let available =
      hasRoundClip(question.activity_id, 'ml') ||
      audio.hasMalayalamClip(line.ml);
    if (!available && line.ml.trim()) {
      available = await audio.canSpeakMalayalam(line.ml, line.roman);
    }
    if (trialKeyRef.current !== key) return;
    malayalamAudioRef.current = available;
    syncReplayRef.current();
  };

  // Keep callback refs current for effects and the policy timer.
  cancelAutoRef.current = cancelAutoNarration;
  syncReplayRef.current = syncAutoReplay;
  resetAutoSessionRef.current = resetAutoReplaySession;
  autoReplayHandlerRef.current = handleAutoReplay;

  useEffect(() => {
    teacherOpenRef.current = teacherOpen;
    if (teacherOpen) {
      cancelAutoNarration();
      audio.cancelSpeech();
    }
    syncAutoReplay();
  }, [teacherOpen]);

  useEffect(() => {
    const id = student?.id;
    if (previousStudentRef.current !== undefined && previousStudentRef.current !== id) {
      window.clearTimeout(introTimer.current);
      resetAutoReplaySession();
    }
    previousStudentRef.current = id;
  }, [student?.id]);

  useEffect(() => {
    splashRef.current = !!splash;
    syncAutoReplay();
  }, [splash]);

  useEffect(() => {
    syncAutoReplay();
  }, [
    plan,
    quiet,
    paused,
    teacherOpen,
    reviewing,
    locked,
    autoReplayOptIn,
    settings.voiceNarration,
  ]);

  const setAttempt = (at: Attempt | null) => {
    currentAttemptRef.current = at;
    setCurrentAttempt(at);
  };

  const load = async () => {
    if (!assessmentId) return;
    const a = await window.manovikas.assessments.get(assessmentId);
    setAssessment(a);
    if (a) {
      const [s, qs] = await Promise.all([
        window.manovikas.students.get(a.student_id),
        window.manovikas.assessments.getQuestions(a.id),
      ]);
      setStudent(s);
      setQuestions(qs);
      const firstIncomplete = qs.findIndex(
        (x: AssessmentQuestion) =>
          x.status !== 'completed' && x.status !== 'skipped',
      );
      setIndex(
        firstIncomplete >= 0 ? firstIncomplete : Math.max(0, qs.length - 1),
      );
    }
  };

  useEffect(() => {
    void load();
  }, [assessmentId]);

  const loadAttempts = async (questionId?: string) => {
    const id = questionId || q?.id;
    if (!id) return [];
    const list = await window.manovikas.attempts.list(id);
    setAttempts(list);
    return list;
  };

  const resetClock = () => {
    attemptStartRef.current = null;
    pauseAccumRef.current = 0;
    pauseStartedRef.current = null;
    setElapsedMs(0);
    setPaused(false);
    pausedRef.current = false;
  };

  // ------------------------------------------------------- auto level setup
  useEffect(() => {
    if (
      !q ||
      !assessment ||
      assessment.id !== assessmentId ||
      q.assessment_id !== assessment.id
    )
      return;
    const key = `${assessment.id}:${q.id}:${index}:${retry}`;
    const isNewLevel = initRef.current !== key;

    if (isNewLevel) {
      initRef.current = key;
      cancelAutoNarration();
      autoReplayGenerationRef.current++;
      autoReplayActiveRef.current = false;
      setAutoReplayActive(false);
      setAutoReplayWaiting(false);
      captureSafely(() => {
        if (
          !window.manovikas.adaptive ||
          assessment.id !== assessmentId ||
          q.assessment_id !== assessment.id
        )
          return;
        if (capture.current?.assessmentId !== assessment.id) {
          capture.current?.end();
          capture.current = new RunnerCapture(
            window.manovikas.adaptive,
            assessment.student_id,
            assessment.id,
          );
          engine.current = new LiveSession(
            window.manovikas.adaptive,
            capture.current,
          );
        }
        capture.current.begin(q, settings, retry > 0);
      });
      qRef.current = q;
      planRef.current = undefined;
      trialKeyRef.current = capture.current?.current?.trialId || key;
      teacherOpenRef.current = false;
      reviewingRef.current = false;
      touchedRef.current = false;
      introCompletedRef.current = false;
      malayalamAudioRef.current = false;
      splashRef.current = false;
      advancingRef.current = false;
      startingRef.current = false;
      transitionRef.current = false;
      setAdvancing(false);
      setCelebration(null);
      setMessage('');
      setAttempt(null);
      resetClock();
      setAttempts([]);
      void loadAttempts(q.id);

      setLocked(false);
      setWhy('');
      setChoice(0);
      setReviewError('');
      setTeacherOpen(false);
      assistance.current = 'NONE';
      replay.current = false;
      deferred.current = null;
      audio.cancelSpeech();
      window.clearTimeout(introTimer.current);
      const l = capture.current?.current;
      const preparation =
        l && engine.current
          ? engine.current.prepare(q, l, settings)
          : Promise.resolve(fallback(q, settings));
      void preparation
        .catch(() =>
          fallback(q, {
            ...settings,
            voiceNarration: false,
            musicEnabled: false,
          }),
        )
        .then((next) => {
          if (initRef.current !== key || l?.closed || finishingRef.current)
            return;
          planRef.current = next;
          setPlan(next);
          const title = roundTitle(q),
            line = roundNarration(q);
          splashRef.current = true;
          setSplash({ title, line });
          if (next.decisionId && !quietRef.current && !next.flags.muted) audio.sfx('whoosh');
          void audio.unlock();
          void autoStartAttempt(q);
          void refreshMalayalamAvailability(q, trialKeyRef.current);
          syncReplayRef.current();
          splashTimer.current = window.setTimeout(() => {
            splashRef.current = false;
            setSplash(null);
            syncReplayRef.current();
          }, 300);
          introTimer.current = window.setTimeout(() => {
            if (
              initRef.current === key &&
              !pausedRef.current &&
              !advancingRef.current &&
              !finishingRef.current &&
              !quietRef.current &&
              !teacherOpenRef.current &&
              (typeof document === 'undefined' || !document.hidden) &&
              next.voice &&
              settings.voiceNarration
            ) {
              const introTrial = trialKeyRef.current;
              const playing = audio.narrateWithResult(
                line,
                next.language,
                clipBaseFor(q.activity_id), observeClip(capture.current?.current?.meta,'INITIAL_INSTRUCTION'),
              );
              const observed = playing.then(() => undefined);
              track((level) =>
                level.narration(observed, next.language, true, 'intro'),
              );
              void playing
                .then((result) => {
                  if (
                    initRef.current !== key ||
                    trialKeyRef.current !== introTrial ||
                    finishingRef.current ||
                    advancingRef.current ||
                    result.cancelled ||
                    !result.completed
                  )
                    return;
                  introCompletedRef.current = true;
                  syncReplayRef.current();
                })
                .catch(() => {
                  // Unconfirmed playback keeps automatic replay off; manual
                  // replay controls remain available.
                });
            }
          }, 550);
        });
    }
  }, [q?.id, index, assessment?.id, retry]);

  const review = async (kind: 'APPROVED' | 'REJECTED' | 'OVERRIDE') => {
    const l = capture.current?.current;
    if (
      !plan ||
      !l ||
      !teacher ||
      !engine.current ||
      locked ||
      reviewing ||
      pausedRef.current ||
      advancingRef.current
    )
      return;
    reviewingRef.current = true;
    window.clearTimeout(introTimer.current);
    cancelAutoNarration();
    audio.cancelSpeech();
    setReviewing(true);
    setReviewError('');
    syncReplayRef.current();
    try {
      const next = await engine.current.review(
        plan,
        q,
        l,
        teacher.id,
        kind,
        why.trim() ||
          (kind === 'OVERRIDE' ? '' : 'Teacher ' + kind.toLowerCase()),
        plan.choices[choice],
      );
      if (!l.closed && capture.current?.current === l) {
        audio.cancelSpeech();
        planRef.current = next;
        setPlan(next);
      }
    } catch {
      setReviewError('Could not confirm this change. Check the session log.');
    } finally {
      reviewingRef.current = false;
      setReviewing(false);
      syncReplayRef.current();
    }
  };

  const dismissSplash = () => {
    if (!q) return;
    if (splashTimer.current) window.clearTimeout(splashTimer.current);
    splashTimer.current = null;
    splashRef.current = false;
    setSplash(null);
    syncReplayRef.current();
    void autoStartAttempt(q);
  };

  // timer tick
  useEffect(() => {
    if (attemptStartRef.current && !paused) {
      tickRef.current = window.setInterval(() => {
        const now = Date.now();
        setElapsedMs(
          now - (attemptStartRef.current || now) - pauseAccumRef.current,
        );
      }, 250);
    }
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, [currentAttempt, paused]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      // Task 8B.1: pausing stops camera frame capture and releases camera
      // resources; resuming revalidates consent inside the session.
      cameraObservationRef.current?.pause();
      cancelAutoRef.current();
      audio.cancelSpeech();
      audio.duckMusic(true);
    } else {
      cameraObservationRef.current?.resume();
      audio.duckMusic(false);
    }
    syncReplayRef.current();
  }, [paused]);

  useEffect(
    () => () => {
      window.clearTimeout(introTimer.current);
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (splashTimer.current) window.clearTimeout(splashTimer.current);
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
      audio.cancelSpeech();
    },
    [],
  );

  const autoStartAttempt = (question: AssessmentQuestion) => {
    if (startingRef.current) return pendingStart.current;
    return (pendingStart.current = startAttempt(question));
  };
  const startAttempt = async (question: AssessmentQuestion) => {
    if (
      currentAttemptRef.current ||
      startingRef.current ||
      pausedRef.current ||
      finishingRef.current
    )
      return;
    startingRef.current = true;
    try {
      const list = await window.manovikas.attempts.list(question.id);
      const open = list.find((a: Attempt) => !a.completed_at);
      if (finishingRef.current || qRef.current?.id !== question.id) return;
      const at =
        open ||
        (await window.manovikas.attempts.start({
          assessment_question_id: question.id,
          started_at: new Date().toISOString(),
        }));
      if (
        qRef.current?.id !== question.id ||
        pausedRef.current ||
        currentAttemptRef.current ||
        finishingRef.current
      )
        return;
      setAttempt(at);
      track((l) => l.beginAttempt(at, !!open));
      const started = at.started_at
        ? new Date(at.started_at).getTime()
        : Date.now();
      attemptStartRef.current = started;
      pauseAccumRef.current = 0;
      setElapsedMs(Math.max(0, Date.now() - started));
    } catch (e) {
      console.error(e);
      setMessage(
        'Could not start the timer. Please press “I’m done” after the activity.',
      );
    } finally {
      startingRef.current = false;
    }
  };

  const ensureAttempt = async () => {
    if (currentAttemptRef.current) return currentAttemptRef.current;
    const at = await window.manovikas.attempts.start({
      assessment_question_id: q!.id,
      started_at: new Date().toISOString(),
    });
    setAttempt(at);
    track((l) => l.beginAttempt(at, false));
    attemptStartRef.current = Date.now();
    pauseAccumRef.current = 0;
    setElapsedMs(0);
    return at;
  };

  const elapsedNow = () => {
    const start = attemptStartRef.current;
    if (!start) return 0;
    const extraPause =
      pausedRef.current && pauseStartedRef.current
        ? Date.now() - pauseStartedRef.current
        : 0;
    return Math.max(0, Date.now() - start - pauseAccumRef.current - extraPause);
  };

  const saveResult = async (result: ActivityResult, skipped = false) => {
    if (!q) return;
    if (startingRef.current) await pendingStart.current;
    const at = currentAttemptRef.current || (await ensureAttempt());
    const durationMs = elapsedNow();
    await window.manovikas.attempts.complete({
      attempt_id: at.id,
      assessment_question_id: q.id,
      attempt_number: at.attempt_number,
      completed_at: new Date().toISOString(),
      duration_ms: durationMs,
      ...result,
      response_json:{...result.response_json,attempt_number:at.attempt_number,
        answer_status:skipped?'SKIPPED':result.response_json?.answer_status??(result.is_correct===true?'CORRECT':result.is_correct===false?'INCORRECT':'PENDING_TEACHER_REVIEW')},
    });
    track((l) => l.attemptDone(durationMs));
    setAttempt(null);
    attemptStartRef.current = null;
    pauseAccumRef.current = 0;
    pauseStartedRef.current = null;
    setPaused(false);
    pausedRef.current = false;
    setElapsedMs(0);
    const saved = (await loadAttempts(q.id)).find(
      (item: Attempt) => item.id === at.id,
    );
    const level = capture.current?.current;
    track((l) => l.finish(skipped,result.is_correct));
    if (level && plan && saved && engine.current) {
      try {
        await engine.current.close(
          plan,
          level,
          assessment!,
          q,
          saved,
          skipped,
          replay.current,
          assistance.current,
        );
      } catch {
        console.warn(
          'Adaptive summary unavailable. The original attempt was saved.',
        );
      }
    }
  };

  const togglePause = () => {
    if (!currentAttemptRef.current || advancingRef.current || reviewing) return;
    if (!pausedRef.current) {
      window.clearTimeout(introTimer.current);
      cancelAutoNarration();
      setPaused(true);
      pauseStartedRef.current = Date.now();
      pausedRef.current = true;
      captureSafely(() => capture.current?.pause(true));
      audio.cancelSpeech();
      syncReplayRef.current();
    } else {
      setPaused(false);
      captureSafely(() => capture.current?.pause(false));
      if (pauseStartedRef.current)
        pauseAccumRef.current += Date.now() - pauseStartedRef.current;
      pauseStartedRef.current = null;
      pausedRef.current = false;
      syncReplayRef.current();
      const pending = deferred.current;
      deferred.current = null;
      if (pending) void completeLevel(pending);
    }
  };

  const saveObservation = async () => {
    if (!assessment || !q) return;
    setSavingNote(true);
    try {
      await window.manovikas.assessments.saveObservation({
        assessment_id: assessment.id,
        assessment_question_id: q.id,
        observation_type: obsType,
        assistance_level: obsType,
        notes: obsNote.trim(),
      });
      track((l) => l.observation());
      if (obsType === 'Visual demonstration')
        assistance.current = 'DEMONSTRATION';
      if (obsType === 'Physical assistance')
        assistance.current = 'DIRECT_ASSISTANCE';
      if (
        [
          'Verbal assistance',
          'Repeated instruction',
          'Audio instruction',
          'Teacher guidance',
        ].includes(obsType)
      )
        assistance.current = 'VERBAL_PROMPT';
      setObsNote('');
      setMessage('Observation saved.');
    } catch {
      setMessage('Unable to save this observation. Please retry.');
    } finally {
      setSavingNote(false);
    }
  };

  // ---------------------------------------------- automatic level transition
  const completeLevel = async (result: ActivityResult) => {
    if (!q || qRef.current?.id !== q.id || !assessment || advancingRef.current || finishingRef.current)
      return;
    if (pausedRef.current) {
      deferred.current = result;
      return;
    }
    window.clearTimeout(introTimer.current);
    touchedRef.current = true;
    blockAutoReplay();
    cancelAutoNarration();
    audio.cancelSpeech();
    advancingRef.current = true;
    setAdvancing(true);
    splashRef.current = false;
    setSplash(null);
    syncReplayRef.current();
    try {
      const trial = trialKeyRef.current;
      await saveResult(result);
      if (finishingRef.current || trial !== trialKeyRef.current) return;
      const policy=getFeedbackPolicy(q.config);
      const canRetry=policy.allowRetry && (!policy.maxAttempts || retry+1<policy.maxAttempts);
      const correct = !policy.showFeedback || (result.is_correct===false && !canRetry) ? undefined : result.is_correct;
      const isLast = index >= questions.length - 1;
      const needsRetry = correct === false;
      if (!needsRetry) {
        await window.manovikas.assessments.markQuestionStatus({
          assessment_id: assessment.id,
          assessment_question_id: q.id,
          status: 'completed',
        });
        setQuestions(prev => prev.map(x => x.id === q.id ? { ...x, status: 'completed' } : x));
      }
      if (finishingRef.current || trial !== trialKeyRef.current) return;
      const praise = needsRetry ? PHRASES.tryAgain
        : correct === true ? PHRASES.greatJob
        : { ml: 'മറുപടി സൂക്ഷിച്ചു', en: 'Response saved' };
      if (correct === true && !quietRef.current && !plan?.flags.muted) audio.sfx('correct');
      if (voice && plan && !quietRef.current && correct !== undefined) {
        const playing = audio.narrate(praise, plan.language,undefined,observeClip(capture.current?.current?.meta,correct?'CORRECT_FEEDBACK':'RETRY_FEEDBACK'));
        track(l => l.narration(playing, plan.language, true, 'feedback'));
      }
      setTeacherOpen(false);
      teacherOpenRef.current = false;
      setCelebration({ praise, isLast, correct });
      setMessage('');
      if (!needsRetry && settings.autoAdvance) {
        advanceTimer.current = window.setTimeout(() => {
          if (trial === trialKeyRef.current && !document.hidden && !finishingRef.current)
            void moveToNext();
        }, isLast ? 3200 : 2600);
      }
    } catch (e) {
      console.error(e);
      rendererRef.current?.reset();
      setMessage(
        'Something went wrong while saving. Please try again.',
      );
      advancingRef.current = false;
      setAdvancing(false);
    }
  };

  const finishAssessment = async (manual = false): Promise<void> => {
    if (!assessment || finishingRef.current) return;
    finishingRef.current = true;
    // Activity completion: finalize eligible camera observations and
    // release the camera/worker resources.
    cameraObservationRef.current?.stop();
    cancelAutoNarration();
    resetAutoReplaySession();
    window.clearTimeout(introTimer.current);
    audio.cancelSpeech();
    if (!quietRef.current && !pausedRef.current && !plan?.flags.muted && !manual) audio.sfx('cheer');
    try {
      await window.manovikas.assessments.updateStatus({
        id: assessment.id,
        status: 'completed',
        ended_at: new Date().toISOString(),
      });
      captureSafely(() => capture.current?.end(true, manual));
      await capture.current?.flush();
      try {
        await window.manovikas.reports.generateDocx(assessment.id);
      } catch (e) {
        console.error(e);
      }
      nav(`/student/complete/${assessment.id}`);
    } catch (e) {
      console.error(e);
      finishingRef.current = false;
      transitionRef.current = false;
      setMessage(
        'Could not finish the assessment. Please check that the app is still running.',
      );
    }
  };

  const moveToNext = async () => {
    if (transitionRef.current || finishingRef.current) return;
    transitionRef.current = true;
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    setCelebration(null);
    splashRef.current = false;
    setSplash(null);
    if (index < questions.length - 1) {
      advancingRef.current = false;
      setAdvancing(false);
      setIndex(index + 1);
    } else {
      await finishAssessment();
    }
  };

  const retryQuestion = () => {
    if (celebration?.correct !== false || transitionRef.current) return;
    transitionRef.current = true;
    audio.cancelSpeech();
    setPlan(undefined);
    setRetry(n => n + 1);
  };

  const manualDone = async () => {
    if (advancingRef.current || rendererRef.current?.isDone()) return;
    const result = rendererRef.current?.getResult() || {
      response_text: '[Completed by student]',
    };
    if (!result.response_text?.trim() && !result.drawing_data_url) {
      setMessage(ml ? 'ആദ്യം ഉത്തരം നൽകൂ' : 'Give an answer first');
      return;
    }
    await completeLevel(result);
  };

  const skipLevel = async () => {
    if (!assessment || !q || advancingRef.current) return;
    advancingRef.current = true;
    setAdvancing(true);
    window.clearTimeout(introTimer.current);
    touchedRef.current = true;
    blockAutoReplay();
    cancelAutoNarration();
    audio.cancelSpeech();
    syncReplayRef.current();
    try {
      deferred.current = null;
      await saveResult({}, true);
      await window.manovikas.assessments.markQuestionStatus({
        assessment_id: assessment.id,
        assessment_question_id: q.id,
        status: 'skipped',
      });

      setQuestions((prev) =>
        prev.map((x, i) => (i === index ? { ...x, status: 'skipped' } : x)),
      );
      if (index < questions.length - 1) {
        setIndex(index + 1);
      } else {
        await finishAssessment();
      }
    } catch (e) {
      console.error(e);
      advancingRef.current = false;
      setAdvancing(false);
      setMessage('Could not skip this level. Please try again.');
    }
  };

  const listen = (mode?: NarrationMode) => {
    if (
      !q ||
      !plan ||
      quietRef.current ||
      !voice ||
      pausedRef.current ||
      advancingRef.current ||
      finishingRef.current ||
      reviewing
    )
      return;
    window.clearTimeout(introTimer.current);
    // Manual replay is student-requested assistance and permanently replaces
    // any pending automatic replay for this trial.
    cancelAutoNarration();
    replay.current = true;
    syncReplayRef.current();
    audio.sfx('click');
    const language = mode || plan.language;
    const playing = audio.narrate(
      roundNarration(q),
      language,
      clipBaseFor(q.activity_id), observeClip(capture.current?.current?.meta,'MANUAL_REPLAY'),
    );
    track((l) => l.narration(playing, language, true, 'replay'));
  };

  const resetRound = () => {
    if (advancingRef.current) return;
    window.clearTimeout(introTimer.current);
    cancelAutoNarration();
    audio.cancelSpeech();
    touchedRef.current = true;
    blockAutoReplay();
    rendererRef.current?.reset();
    track((l) => l.action('ROUND_RESET'));
    syncReplayRef.current();
    setMessage('');

  };

  const toggleMusic = async () => {
    const next = !settings.musicEnabled;
    await updateSetting('musicEnabled', next);
    track((l) => l.music(next));
    if (next) {
      await audio.unlock();
      audio.startMusic();
    } else audio.stopMusic();
  };

  // ------------------------------------------------------------------ views
  if (!assessment) {
    return (
      <div className="student-screen">
        <div className="student-center-card card">Loading assessment…</div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="play-shell">
        <div className="play-card simple">
          <div style={{ fontSize: 64 }}>📝</div>
          <h1>This assessment has no activities yet.</h1>
          <p className="muted">
            Ask the teacher to add activities to the question set.
          </p>
          <button className="btn btn-primary btn-xl" onClick={() => nav('/')}>
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!q || !ready || !plan) {
    return (
      <div className="student-screen">
        <div className="student-center-card card">
          Preparing the next activity…
          {cameraObservation.activated&&<button onClick={cameraObservation.stop}>Stop camera</button>}
        </div>
      </div>
    );
  }

  const renderedTrial=trialKeyRef.current;
  const lang = plan.flags.language || settings.language;
  const ml = lang !== 'en';
  const line = roundNarration(q);
  const simple =
    q.activity_id === 'builtin-pic-identify' && line.ml === 'ഏതാണ് ആപ്പിൾ?'
      ? 'ആപ്പിൾ എവിടെ?'
      : q.activity_id === 'builtin-num-recognize' &&
          line.ml === '3 എന്ന സംഖ്യ തിരഞ്ഞെടുക്കുക.'
        ? 'മൂന്നിൽ തൊടൂ'
        : line.ml;
  const instruction =
    ml && simple
      ? simple
      : line.en ||
        line.ml ||
        q.config?.prompt_ml ||
        q.config?.prompt ||
        q.activity_title;
  const automatic = [
    'identify', 'single-click', 'double-click', 'right-click', 'enter-key',
    'identify-picture',
    'identify-color',
    'identify-number',
    'identify-letter',
    'counting',
  ].includes(q.config?.mode);
  return (
    <div className="play-shell mv" data-calm={plan.flags.calm}>
      {cameraObservation.activated && (
        <button type="button" className="mv-camera-stop" onClick={cameraObservation.stop}>
          {cameraObservation.cameraActive ? (ml ? 'ക്യാമറ പ്രവർത്തിക്കുന്നു' : 'Camera active') : (ml ? 'ക്യാമറ' : 'Camera')}
          {' · '}{ml ? 'നിർത്തുക' : 'Stop camera'}
        </button>
      )}
      <header className="mv-bar" inert={!!celebration}>
        <Brand />
        <Progress i={index} n={questions.length} />
        <div className="mv-tools">
          {!plan.flags.hideTimer && (
            <span className="mv-time">{fmtDuration(elapsedMs)}</span>
          )}
          <button
            className="mv-btn icon"
            disabled={paused || advancing || plan.flags.muted}
            onClick={toggleQuiet}
            aria-label={quiet ? 'Restore session audio' : 'Mute session audio'}
          >
            <Icon name={quiet || plan.flags.muted ? 'mute' : 'sound'} />
          </button>
          <button
            className="mv-btn icon"
            aria-label="Teacher tools"
            title="Teacher tools"
            aria-expanded={teacherOpen}
            onClick={() => setTeacherTools(!teacherOpenRef.current)}
          >
            <Icon name="teacher" />
          </button>
        </div>
      </header>
      <main className="mv-stage">
        <h1 className="mv-prompt" lang={ml ? 'ml' : 'en'}>
          {instruction}
          {lang === 'both' && instruction !== line.en && (
            <small lang="en">{line.en}</small>
          )}
        </h1>
        <div
          ref={workspace}
          inert={reviewing || paused || advancing}
          className={`play-workspace ${paused ? 'is-paused' : ''}`}
        >
          <ActivityRenderer
            key={q.id + ":" + retry}
            ref={rendererRef}
            question={q}
            focusLanguage={lang}
            muteEffects={quiet || plan.flags.muted}
            adjustments={plan.actions}
            policy={plan.policy}
            onReplay={listen}
            replayDisabled={!voice}
            disabled={paused || advancing || reviewing}
            onInteractionEvent={(type, colour) => {
              touchedRef.current = true;
              blockAutoReplay();
              window.clearTimeout(introTimer.current);
              cancelAutoNarration();
              audio.cancelSpeech();
              setLocked(true);
              track((l) => l.action(type, colour));
              syncReplayRef.current();
            }}
            onInteraction={() => {
              touchedRef.current = true;
              blockAutoReplay();
              window.clearTimeout(introTimer.current);
              cancelAutoNarration();
              audio.cancelSpeech();
              setLocked(true);
              if (!currentAttemptRef.current && !pausedRef.current)
                void autoStartAttempt(q);
              syncReplayRef.current();
            }}
            onRoundComplete={(result) => {
              if (trialKeyRef.current === renderedTrial) void completeLevel(result);
            }}
          />
          {paused && (
            <div className="pause-veil">
              <div className="pause-card">
                <div style={{ fontSize: 48 }}>⏸️</div>
                <h3>{ml ? 'ഇടവേള' : 'Paused'}</h3>
              </div>
            </div>
          )}
        </div>
        {celebration ? (
          <div className="mv-feedback" data-result={celebration.correct === false ? 'retry' : celebration.correct ? 'correct' : 'saved'}>
            <div role="status" lang={ml ? 'ml' : 'en'}>
              <Icon name={celebration.correct === false ? 'again' : 'check'} />
              {ml ? celebration.praise.ml : celebration.praise.en}
            </div>
            <button autoFocus className="mv-btn primary" onClick={() => {
              if (celebration.correct === false) retryQuestion();
              else void moveToNext();
            }}>
              {celebration.correct === false ? (ml ? 'വീണ്ടും' : 'Try again')
                : celebration.isLast ? (ml ? 'കഴിഞ്ഞു' : 'Finish') : (ml ? 'അടുത്തത്' : 'Next')}
              <Icon name={celebration.correct === false ? 'again' : 'play'} />
            </button>
          </div>
        ) : (
        <div className="mv-actions">
          <button
            className="mv-btn primary"
            disabled={!voice || paused || advancing || reviewing}
            onClick={() => listen()}
          >
            <Icon name="sound" />
            {ml ? 'വീണ്ടും കേൾക്കാം' : 'Listen again'}
          </button>
          {(autoReplayActive || autoReplayWaiting) && (
            <button
              type="button"
              className="mv-btn auto-replay-stop"
              aria-label="നിർത്തുക"
              onClick={stopAutoReplay}
            >
              ⏹️ {ml ? 'നിർത്തുക' : 'Stop'}
            </button>
          )}
          <button
            className="mv-btn"
            onClick={togglePause}
            disabled={advancing || reviewing}
          >
            <Icon name={paused ? 'play' : 'pause'} />
            {paused ? (ml ? 'തുടരാം' : 'Resume') : ml ? 'ഇടവേള' : 'Pause'}
          </button>
          {!automatic && (
            <>
              <button
                className="mv-btn"
                onClick={manualDone}
                disabled={paused || advancing || reviewing}
              >
                <Icon name="check" />
                {ml ? 'കഴിഞ്ഞു' : 'Done'}
              </button>
              <button
                className="mv-btn icon"
                aria-label="Try again"
                onClick={resetRound}
                disabled={paused || advancing || reviewing}
              >
                <Icon name="again" />
              </button>
            </>
          )}
        </div>
        )}
        {!teacherOpen && message && <div role="status">{message}</div>}
      </main>

      {teacherOpen && (
        <aside className="teacher-drawer card">
          <div className="row-between">
            <h3 style={{ margin: 0, color: '#2F5F5B' }}>Teacher tools</h3>
            <button
              className="btn btn-ghost btn-icon"
              onClick={() => setTeacherTools(false)}
            >
              ✕
            </button>
          </div>
          {message && <div role="status">{message}</div>}
          <p className="side-note" style={{ marginTop: 6 }}>
            Incorrect answers stay on this question. Use Skip to move on.
          </p>
          <div className="side-stat">
            <span>Level</span>
            <strong>
              {index + 1} / {questions.length}
            </strong>
          </div>
          <div className="side-stat">
            <span>Attempts saved</span>
            <strong>{attempts.filter(a => a.completed_at).length}</strong>
          </div>
          <div className="side-stat">
            <span>This attempt</span>
            <strong>{fmtDuration(elapsedMs || 0)}</strong>
          </div>
          <div className="side-stat">
            <span>Status</span>
            <strong>{q.status}</strong>
          </div>

          <div className="side-actions">
            <button
              className="btn btn-secondary"
              onClick={toggleMusic}
              disabled={!music || paused || advancing}
            >
              {settings.musicEnabled ? 'Turn music off' : 'Turn music on'}
            </button>
            {automatic && (
              <button
                className="btn btn-secondary"
                onClick={resetRound}
                disabled={paused || advancing || reviewing}
              >
                Try again
              </button>
            )}
            <button
              className="btn btn-secondary"
              disabled={advancing || reviewing}
              onClick={togglePause}
            >
              {paused ? 'Resume' : 'Pause activity'}
            </button>
            <button
              className="btn btn-secondary"
              onClick={skipLevel}
              disabled={advancing || reviewing}
            >
              Skip to next level
            </button>
            <button
              className="btn btn-secondary"
              disabled={advancing || reviewing}
              onClick={() => {
                void finishAssessment(true);
              }}
            >
              Finish assessment now
            </button>
            <button
              className="btn btn-ghost"
              disabled={advancing || reviewing}
              onClick={() => {
                finishingRef.current = true;
                resetAutoReplaySession();
                audio.cancelSpeech();
                capture.current?.end();
                nav(`/students/${assessment.student_id}`);
              }}
            >
              Stop and exit
            </button>
          </div>

        <details className="camera-details"><summary>Camera observation{cameraObservation.activated ? " · Enabled" : " · Off"}</summary><div
          style={{
            marginTop: 14,
            borderTop: '1px solid #EFEAE3',
            paddingTop: 10,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <label>
            <input
              type="checkbox"
              disabled={paused || !capture.current?.sessionId}
              checked={cameraObservation.activated}
              onChange={(e) => cameraObservation.setActivated(e.target.checked)}
            />
            Camera observation (optional)
          </label>
          <div className="helper">
            Requires recorded permission for
            this student. Only movement summaries are saved.
            
          </div>
          {cameraObservation.status && (
            <div role="status">
              <div>
                Camera observation state:{' '}
                {cameraObservation.status.state}
                {cameraObservation.cameraActive ? ' (camera active)' : ''}
              </div>
              <div>
                Target FPS {cameraObservation.status.fps} · Valid samples{' '}
                {cameraObservation.status.validObservationCount} · Missing{' '}
                {cameraObservation.status.missingObservationCount}
                {cameraObservation.status.multipleFaceWarning
                  ? ' · Multiple faces detected'
                  : ''}
              </div>
            </div>
          )}
          {cameraObservation.error && (
            <div role="alert">{cameraObservation.error}</div>
          )}
          {cameraObservation.cameraActive && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => cameraObservation.stop()}
            >
              Stop camera observation
            </button>
          )}
        </div></details>
          <section className="live-support">
            <h4>Learning supports</h4>
            <p>
              Active ·{' '}
              {plan.actions.map(label).join(' · ') || 'Standard presentation'}
            </p>
            {!plan.link && <p>Activity only · curriculum review pending</p>}
            {paused ? (
              'Resume to review supports.'
            ) : quiet && plan.suggestion?.type === 'REPEAT_INSTRUCTION' ? (
              'Session audio is muted.'
            ) : plan.reviewed ? (
              'Teacher decision saved · ' + plan.reviewed
            ) : locked ? (
              'Answer started. Review changes before the next answer.'
            ) : !plan.decisionId ? (
              'Decision service unavailable.'
            ) : (
              <>
                <p>
                  {plan.suggestion
                    ? label(plan.suggestion)
                    : 'No pending change'}
                </p>
                <p>{plan.reason}</p>
                <fieldset disabled={reviewing || advancing || !teacher}>
                  <label>
                    Reason for change
                    <input
                      className="input"
                      maxLength={160}
                      value={why}
                      onChange={(e) => setWhy(e.target.value)}
                      placeholder="Avoid personal details"
                    />
                  </label>
                  {plan.suggestion && (
                    <div>
                      <button
                        className="btn btn-primary"
                        onClick={() => review('APPROVED')}
                      >
                        Approve
                      </button>
                      <button
                        className="btn btn-secondary"
                        onClick={() => review('REJECTED')}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                  {plan.choices.length > 0 && (
                    <>
                      <label>
                        Choose a different support
                        <select
                          className="select"
                          value={choice}
                          onChange={(e) => setChoice(Number(e.target.value))}
                        >
                          {plan.choices.map((a, i) => (
                            <option
                              key={a.type}
                              value={i}
                              disabled={quiet && a.type === 'REPEAT_INSTRUCTION'}
                            >
                              {label(a)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="btn btn-secondary"
                        disabled={
                          !why.trim() ||
                          (quiet &&
                            plan.choices[choice]?.type === 'REPEAT_INSTRUCTION')
                        }
                        onClick={() => review('OVERRIDE')}
                      >
                        Override
                      </button>
                    </>
                  )}
                </fieldset>
                {reviewError && <p role="alert">{reviewError}</p>}
              </>
            )}
          </section>
          <section className="auto-replay-panel">
            <h4>Automatic Malayalam replay</h4>
            <button
              type="button"
              role="switch"
              aria-checked={autoReplayOptIn}
              className={`btn auto-replay-toggle ${autoReplayOptIn ? 'btn-primary' : 'btn-secondary'}`}
              disabled={!teacher}
              onClick={toggleAutoReplayOptIn}
            >
              Automatic Malayalam replay (this session):{' '}
              {autoReplayOptIn ? 'On' : 'Off'}
            </button>
            <p className="side-note">
              Off by default. Plays the Malayalam instruction once after a quiet
              pause, only when both this switch and a teacher-verified
              “repeat instructions” preference are on and local Malayalam audio
              is available. A quiet pause is never recorded as confusion,
              inattention or inability. Manual replay remains available.
            </p>
            {!plan.repeatVerified && (
              <p className="side-note">
                Verified repeated-instruction preference is not recorded for
                this student, so automatic replay stays off.
              </p>
            )}
          </section>
          <div
            style={{
              marginTop: 18,
              borderTop: '1px solid #EFEAE3',
              paddingTop: 14,
            }}
          >
            <h4 style={{ margin: '0 0 10px 0', color: '#345B59' }}>
              Teacher observation
            </h4>
            <div className="field">
              <label>Assistance / note type</label>
              <select
                className="select"
                value={obsType}
                onChange={(e) => setObsType(e.target.value)}
              >
                <option>Independent</option>
                <option>Verbal assistance</option>
                <option>Repeated instruction</option>
                <option>Audio instruction</option>
                <option>Visual demonstration</option>
                <option>Physical assistance</option>
                <option>Teacher guidance</option>
                <option>Other</option>
              </select>
            </div>
            <div className="field">
              <label>Note (optional)</label>
              <textarea
                className="textarea"
                style={{ minHeight: 70 }}
                value={obsNote}
                onChange={(e) => setObsNote(e.target.value)}
                placeholder="Write an observation…"
              />
            </div>
            <button
              className="btn btn-secondary"
              onClick={saveObservation}
              disabled={savingNote}
            >
              {savingNote ? 'Saving…' : 'Save observation'}
            </button>
          </div>
        </aside>
      )}

    </div>
  );
}
