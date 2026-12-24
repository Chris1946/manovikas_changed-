import type { ClipEvent } from "../../../electron/lib/audioTypes";
type Context = Pick<
  ClipEvent,
  "studentId" | "sessionId" | "activityId" | "trialId" | "source"
>;
export type ClipObserver = (
  assetId: string,
  volume: number,
  rate: number,
) => { start(): void; end(ok: boolean): void };
export function observeClip(
  meta: Omit<Context, "source"> | undefined,
  source: Context["source"],
): ClipObserver | undefined {
  if (!meta) return;
  const { studentId, sessionId, trialId, activityId } = meta;
  return (assetId, volume, rate) => {
    const requested = Date.now();
    let started: number | null = null,
      closed = false;
    return {
      start() {
        if (!closed) started ??= Date.now();
      },
      end(ok) {
        if (closed) return;
        closed = true;
        const status =
          started === null ? "failed" : ok ? "completed" : "interrupted";
        void window.manovikas.adaptive
          .saveClipEvent({
            studentId,
            sessionId,
            trialId,
            activityId,
            source,
            id: crypto.randomUUID(),
            assetId,
            volume,
            rate,
            requested,
            started,
            ended: Date.now(),
            status,
          })
          .catch(() => {});
      },
    };
  };
}
