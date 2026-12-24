import type {
  TrackingDocumentLike,
  TrackingRect,
  TrackingSurface,
  TrackingTargetElement,
} from '../../tracking/InteractionTracker';

/** Minimal synthetic DOM element used by tracking tests (no jsdom). */
export class FakeTarget implements TrackingTargetElement {
  constructor(
    readonly targetId: string | null,
    private readonly rect: TrackingRect,
    private readonly attribute = 'data-target-id',
  ) {}

  closest(selector: string): TrackingTargetElement | null {
    return selector === `[${this.attribute}]` && this.targetId !== null
      ? this
      : null;
  }

  getAttribute(name: string): string | null {
    return name === this.attribute ? this.targetId : null;
  }

  getBoundingClientRect(): TrackingRect {
    return this.rect;
  }
}

export interface FakePointerEventInit {
  readonly pointerId?: number;
  readonly pointerType?: string;
  readonly isPrimary?: boolean;
  readonly clientX: number;
  readonly clientY: number;
  readonly target?: unknown;
}

/** Minimal synthetic Pointer Events surface. */
export class FakeTrackingSurface implements TrackingSurface {
  readonly listeners = new Map<string, Set<EventListener>>();
  readonly ownerDocument: TrackingDocumentLike;
  rect: TrackingRect = { left: 0, top: 0, width: 200, height: 100 };
  elementAtPoint: TrackingTargetElement | null = null;
  capturedPointerId: number | null = null;

  constructor() {
    this.ownerDocument = {
      elementFromPoint: () => this.elementAtPoint,
    };
  }

  getBoundingClientRect(): TrackingRect {
    return this.rect;
  }

  addEventListener(type: string, listener: EventListener): void {
    const set = this.listeners.get(type) ?? new Set<EventListener>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  setPointerCapture(pointerId: number): void {
    this.capturedPointerId = pointerId;
  }

  releasePointerCapture(pointerId: number): void {
    if (this.capturedPointerId === pointerId) this.capturedPointerId = null;
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }

  totalListenerCount(): number {
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }

  dispatch(type: string, init: FakePointerEventInit): void {
    const event = {
      type,
      pointerId: init.pointerId ?? 1,
      pointerType: init.pointerType ?? 'mouse',
      isPrimary: init.isPrimary ?? true,
      clientX: init.clientX,
      clientY: init.clientY,
      target: init.target,
    } as unknown as Event;
    const listeners = [...(this.listeners.get(type) ?? [])];
    for (const listener of listeners) listener(event);
  }
}

/** Deterministic monotonic + UTC clock for tests. */
export class TestClock {
  currentMs = 1000;
  readonly epochMs = Date.UTC(2026, 0, 1, 0, 0, 0);

  readonly nowMs = (): number => this.currentMs;
  readonly utcNow = (): string =>
    new Date(this.epochMs + this.currentMs).toISOString();

  advance(ms: number): void {
    this.currentMs += ms;
  }
}

/** Taps a target (or background when target is null). */
export function tap(
  surface: FakeTrackingSurface,
  target: FakeTarget | null,
  x: number,
  y: number,
  pointerType = 'mouse',
): void {
  surface.dispatch('pointerdown', {
    clientX: x,
    clientY: y,
    target: target ?? undefined,
    pointerType,
  });
  surface.elementAtPoint = target;
  surface.dispatch('pointerup', {
    clientX: x,
    clientY: y,
    target: target ?? undefined,
    pointerType,
  });
}
