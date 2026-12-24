/**
 * Fixed-capacity in-memory FIFO buffer for interaction events (or any T).
 * When full, new items are appended and the oldest item is evicted, so the
 * most recent `capacity` items are retained. No DOM, React or DB access.
 */
export interface EventBufferOptions<T> {
  readonly capacity: number;
  /** Called synchronously with each evicted item (optional audit hook). */
  readonly onEvict?: (item: T) => void;
}

export class EventBuffer<T> {
  readonly capacity: number;
  private readonly items: T[] = [];
  private readonly onEvict?: (item: T) => void;
  private evictedCountValue = 0;

  constructor(capacityOrOptions: number | EventBufferOptions<T>) {
    const capacity =
      typeof capacityOrOptions === 'number'
        ? capacityOrOptions
        : capacityOrOptions.capacity;
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('EventBuffer capacity must be a positive integer.');
    }
    this.capacity = capacity;
    if (typeof capacityOrOptions !== 'number') {
      this.onEvict = capacityOrOptions.onEvict;
    }
  }

  get size(): number {
    return this.items.length;
  }

  get isFull(): boolean {
    return this.items.length >= this.capacity;
  }

  get evictedCount(): number {
    return this.evictedCountValue;
  }

  /** Appends an item, evicting the oldest one when full. */
  push(item: T): T | null {
    this.items.push(item);
    if (this.items.length <= this.capacity) return null;
    const evicted = this.items.shift() as T;
    this.evictedCountValue += 1;
    this.onEvict?.(evicted);
    return evicted;
  }

  /** Returns a shallow copy of buffered items in insertion order. */
  toArray(): readonly T[] {
    return [...this.items];
  }

  peekOldest(): T | null {
    return this.items.length > 0 ? this.items[0] : null;
  }

  /** Returns all items in order and empties the buffer. */
  drain(): T[] {
    return this.items.splice(0, this.items.length);
  }

  clear(): void {
    this.items.length = 0;
  }
}
