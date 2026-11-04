import type { ExamQuestion } from "@/lib/questionsRepo";

export interface CatalogCacheEntry {
  questions: ExamQuestion[];
  timestamp: number;
  total?: number;
}

/** Default cache validity: 15 minutes (in ms) */
export const DEFAULT_CATALOG_STALE_TIME = 1000 * 60 * 15;

/**
 * Global In-Memory Catalog Cache Manager
 * - Caches question lists by exam, skill, task, and column projection
 * - Deduplicates concurrent in-flight fetch promises
 * - Honors 15-minute staleTime so navigating back and forth between tasks
 *   does not repeatedly re-query exam_questions.
 */
class CatalogCacheManager {
  private cache = new Map<string, CatalogCacheEntry>();
  private inFlight = new Map<string, Promise<ExamQuestion[]>>();

  /**
   * Generates a deterministic cache key.
   */
  getKey(
    exam?: string,
    skill?: string,
    task?: string,
    columns: string = "catalog"
  ): string {
    const e = (exam || "").trim().toLowerCase();
    const s = (skill || "").trim().toLowerCase();
    const t = (task || "all").trim().toLowerCase().replace(/[-_]/g, "");
    return `catalog:${e}:${s}:${t}:${columns}`;
  }

  /**
   * Retrieves questions if entry exists and is within staleTime.
   */
  get(key: string, staleTime = DEFAULT_CATALOG_STALE_TIME): ExamQuestion[] | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const age = Date.now() - entry.timestamp;
    if (age > staleTime) {
      return null; // Stale
    }
    return entry.questions;
  }

  /**
   * Stores fetched questions in cache with current timestamp.
   */
  set(key: string, questions: ExamQuestion[]): void {
    this.cache.set(key, {
      questions,
      timestamp: Date.now(),
      total: questions.length,
    });
  }

  /**
   * Checks if an in-flight request exists for this key to prevent duplicate network calls.
   */
  getInFlight(key: string): Promise<ExamQuestion[]> | undefined {
    return this.inFlight.get(key);
  }

  setInFlight(key: string, promise: Promise<ExamQuestion[]>): void {
    this.inFlight.set(key, promise);
  }

  clearInFlight(key: string): void {
    this.inFlight.delete(key);
  }

  /**
   * Invalidates entries matching a prefix or clears all cache.
   */
  invalidate(prefix?: string): void {
    if (!prefix) {
      this.cache.clear();
      return;
    }
    const target = prefix.toLowerCase();
    for (const key of this.cache.keys()) {
      if (key.includes(target)) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Checks whether fresh cache exists for a given key.
   */
  hasFresh(key: string, staleTime = DEFAULT_CATALOG_STALE_TIME): boolean {
    return this.get(key, staleTime) !== null;
  }
}

export const catalogCache = new CatalogCacheManager();

