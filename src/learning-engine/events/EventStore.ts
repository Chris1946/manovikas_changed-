import type {
  InteractionEventRecord,
  StimulusEventRecord,
  LearningSessionRecord,
  ActivityTrialRecord,
  InteractionEventRow,
  StimulusEventRow,
  LearningSessionRow,
} from '../../../electron/lib/adaptiveRepositoryTypes';
import type {
  StimulusRecord,
  PresentationConfigChange,
  StimulusInteractionAssociation,
} from '../types/StimulusTracking';
import {
  toInteractionEvent,
  type TrackedInteractionEvent,
} from '../types/TrackingEvent';
import type { InteractionEventType } from '../types/InteractionEvent';
export interface EventPort {
  saveSession(s: LearningSessionRecord): unknown;
  saveTrial(t: ActivityTrialRecord): unknown;
  saveInteractionEvents(events: readonly InteractionEventRecord[]): unknown;
  saveStimulusEvents(events: readonly StimulusEventRecord[]): unknown;
}
type Meta = {
  studentId: string;
  sessionId: string;
  trialId: string;
  activityId: string;
  assessmentId: string;
  questionId: string;
  level: number;
  attemptId: string | null;
  effectiveConfigHash: string;
};
type Extra = {
  enabled?: boolean;
  colour?: string;
  durationMs?: number;
  continued?: boolean;
  language?: string;
  reason?: 'skip' | 'finish' | 'exit';
  interrupted?: boolean;
  /** Task 8A: marks an automatic replay audio stimulus, distinct from manual assistance. */
  source?: 'AUTO_REPLAY';
};
// The runner music switch is a user action, never a teacher-approved change.
type MusicChange = {
  field: 'musicEnabled' | 'presentation' | 'sessionMuted';
  previousValue: boolean | null;
  newValue: boolean | Record<string, unknown>;
  timestamp: string;
  changeId: string;
};
type Stimulus =
  | StimulusRecord
  | PresentationConfigChange
  | StimulusInteractionAssociation
  | MusicChange;
export const uid = () => crypto.randomUUID();
export const iso = () => new Date().toISOString();
export function warnCapture() {
  console.warn(
    'Local activity capture unavailable. Check storage before reviewing this session.',
  );
}
export class EventStore {
  private chain = Promise.resolve();
  private interactions: InteractionEventRecord[] = [];
  private stimuli: StimulusEventRecord[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private sequence = 0;
  constructor(private port: EventPort) {}
  private enqueue(write: () => unknown) {
    this.chain = this.chain.then(async () => {
      try {
        await write();
      } catch {
        try {
          await write();
        } catch {
          warnCapture();
        }
      }
    });
  }
  session(s: LearningSessionRecord) {
    this.drain();
    this.enqueue(() => this.port.saveSession(s));
  }
  trial(t: ActivityTrialRecord) {
    this.drain();
    this.enqueue(() => this.port.saveTrial(t));
  }
  private schedule() {
    if (this.interactions.length + this.stimuli.length >= 40) this.drain();
    else this.timer ??= setTimeout(() => this.drain(), 180);
  }
  private drain() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const i = this.interactions.splice(0),
      s = this.stimuli.splice(0);
    if (s.length) this.enqueue(() => this.port.saveStimulusEvents(s));
    if (i.length) this.enqueue(() => this.port.saveInteractionEvents(i));
  }
  flush() {
    this.drain();
    return this.chain;
  }
  recordInteraction(
    m: Meta,
    event: InteractionEventType | TrackedInteractionEvent,
    extra: Extra = {},
    stimulusId?: string,
  ) {
    const ev =
      typeof event === 'string' ? undefined : toInteractionEvent(event);
    const { sessionId, studentId, trialId, effectiveConfigHash, ...context } =
      m;
    const id = ev?.id ?? uid();
    this.interactions.push({
      id,
      studentId,
      sessionId,
      trialId,
      effectiveConfigHash,
      eventType: typeof event === 'string' ? event : event.interactionType,
      occurredAt: ev?.occurredAt ?? iso(),
      source: 'runner-v1',
      dedupeKey: id,
      stimulusId: typeof event === 'string' ? stimulusId : event.stimulusId,
      payload: {
        ...ev?.payload,
        ...context,
        ...extra,
        sequence: ++this.sequence,
      },
    });
    this.schedule();
  }
  recordStimulus(
    m: Meta,
    r: Stimulus,
    extra: {
      palette?: string[];
      language?: string;
      source?: 'AUTO_REPLAY';
    } = {},
  ) {
    const association = 'interactionEventId' in r;
    const audio = 'playbackStart' in r;
    const change = 'changeId' in r;
    const id = association
      ? 'link:' + r.stimulusId + ':' + r.interactionEventId
      : change
        ? r.changeId
        : r.stimulusId;
    const stimulusType = association
      ? 'ASSOCIATION'
      : change
        ? 'CONFIG_CHANGE'
        : audio
          ? 'AUDIO'
          : 'VISUAL';
    const presentedAt = association
      ? r.interactionTimestamp
      : change
        ? r.timestamp
        : audio
          ? r.playbackStart
          : r.presentationTimestamp;
    // Persist measured visual properties only. Tracker defaults are not DOM observations.
    const data = association
      ? { ...r }
      : change
        ? {
            scope: 'scope' in r ? r.scope : 'AUDIO',
            field: r.field,
            previousValue: r.previousValue,
            newValue: r.newValue,
            source: 'source' in r ? r.source : 'RUNNER_CONTROL',
          }
        : audio
          ? {
              audioAssetId: r.audioAssetId,
              audioCategory: r.audioCategory,
              playbackEnd: r.playbackEnd,
              playbackDurationMs: r.playbackDurationMs,
              interrupted: r.interrupted,
              replayCount: r.replayCount,
              narrationEnabled: r.narrationEnabled,
              muted: r.muted,
              basis: 'playback request',
            }
          : {
              backgroundColour: r.backgroundColour,
              foregroundColour: r.foregroundColour,
              contrastRatio: r.contrastRatio,
              basis: 'CSS colours before compositing',
              visibleObjectCount: r.visibleObjectCount,
              textSize: r.textSize,
            };
    const { studentId, sessionId, trialId, activityId, ...context } = m;
    this.stimuli.push({
      id,
      dedupeKey: id,
      studentId,
      sessionId,
      trialId,
      activityId,
      stimulusType,
      presentedAt,
      language: extra.language,
      content: { ...data, ...extra, ...context, sequence: ++this.sequence },
    });
    this.schedule();
  }
}
interface Reader {
  getSessionHistory(
    studentId: string,
    limit: number,
  ): Promise<LearningSessionRow[]> | LearningSessionRow[];
  listInteractionEvents(
    sessionId: string,
    limit: number,
  ): Promise<InteractionEventRow[]> | InteractionEventRow[];
  listStimulusEvents(
    sessionId: string,
    limit: number,
  ): Promise<StimulusEventRow[]> | StimulusEventRow[];
}
export async function listRunnerEvents(
  port: Reader,
  studentId: string,
  assessmentId?: string,
  level?: number,
) {
  const history = await port.getSessionHistory(studentId, 100);
  const result = [];
  for (const s of history) {
    if (
      s.studentId !== studentId ||
      s.mode !== 'RUNNER' ||
      (assessmentId !== undefined && s.assessmentId !== assessmentId)
    )
      continue;
    const match = (x: unknown) =>
      level === undefined || (x as { level?: number } | null)?.level === level;
    const events = await port.listInteractionEvents(s.id, 5000),
      stimuli = await port.listStimulusEvents(s.id, 5000);
    result.push({
      session: s,
      interactions: events.filter(
        (e) => e.studentId === studentId && match(e.payload),
      ),
      stimuli: stimuli.filter(
        (e) => e.studentId === studentId && match(e.content),
      ),
      possiblyTruncated: events.length === 5000 || stimuli.length === 5000,
    });
  }
  return result;
}
