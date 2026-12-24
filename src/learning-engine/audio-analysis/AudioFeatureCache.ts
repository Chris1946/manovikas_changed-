import type { Profile } from "./AudioFeatureTypes";
/**
 * Task 8C — Audio Feature Cache
 * Bounded LRU cache for extracted audio features.
 * One analysis per content hash / analysis version.
 * TTL-based invalidation.
 *
 * All analysis is local. No network, no cloud, no microphone access.
 */
import { CACHE_TTL_SECONDS, CACHE_MAX_ENTRIES } from "./AudioAnalysisConfig";

/** In-memory cache storage. */
const cacheMap = new Map<
  string,
  { features: Profile; version: string; timestamp: number }
>();

/** Get a cached result if it exists and is not expired. */
export function get(contentHash: string, version: string): Profile | undefined {
  const entry = cacheMap.get(contentHash);
  if (!entry) return undefined;
  if (entry.version !== version) return undefined;
  const ageMs = Date.now() - entry.timestamp;
  if (ageMs > CACHE_TTL_SECONDS * 1000) {
    cacheMap.delete(contentHash);
    return undefined;
  }
  cacheMap.delete(contentHash);
  cacheMap.set(contentHash, entry);
  return entry.features;
}

/** Set a cached result. */
export function set(
  contentHash: string,
  version: string,
  features: Profile,
): void {
  // Enforce max entries by removing oldest if full
  if (cacheMap.size >= CACHE_MAX_ENTRIES) {
    const firstKey = cacheMap.keys().next().value;
    if (firstKey) {
      cacheMap.delete(firstKey);
    }
  }
  cacheMap.set(contentHash, {
    features,
    version,
    timestamp: Date.now(),
  });
}

/** Clear all cached entries. */
export function clear(): void {
  cacheMap.clear();
}

/** Get cache statistics. */
export function getStats(): {
  size: number;
  maxEntries: number;
  ttlSeconds: number;
} {
  return {
    size: cacheMap.size,
    maxEntries: CACHE_MAX_ENTRIES,
    ttlSeconds: CACHE_TTL_SECONDS,
  };
}

/** Audio feature cache class. */
export class AudioFeatureCache {
  private cacheMap: Map<
    string,
    { features: Profile; version: string; timestamp: number }
  >;
  private ttlSeconds: number;
  private maxEntries: number;

  constructor(options: { ttlSeconds?: number; maxEntries?: number }) {
    this.ttlSeconds = options.ttlSeconds ?? CACHE_TTL_SECONDS;
    this.maxEntries = options.maxEntries ?? CACHE_MAX_ENTRIES;
    this.cacheMap = new Map();
  }

  get(contentHash: string, version: string): Profile | undefined {
    const entry = this.cacheMap.get(contentHash);
    if (!entry) return undefined;
    if (entry.version !== version) return undefined;
    const ageMs = Date.now() - entry.timestamp;
    if (ageMs > this.ttlSeconds * 1000) {
      this.cacheMap.delete(contentHash);
      return undefined;
    }
    this.cacheMap.delete(contentHash);
    this.cacheMap.set(contentHash, entry);
    return entry.features;
  }

  set(contentHash: string, version: string, features: Profile): void {
    // Enforce max entries by removing oldest if full
    if (this.cacheMap.size >= this.maxEntries) {
      const firstKey = this.cacheMap.keys().next().value;
      if (firstKey) {
        this.cacheMap.delete(firstKey);
      }
    }
    this.cacheMap.set(contentHash, {
      features,
      version,
      timestamp: Date.now(),
    });
  }

  clear(): void {
    this.cacheMap.clear();
  }

  getStats(): { size: number; maxEntries: number; ttlSeconds: number } {
    return {
      size: this.cacheMap.size,
      maxEntries: this.maxEntries,
      ttlSeconds: this.ttlSeconds,
    };
  }
}
