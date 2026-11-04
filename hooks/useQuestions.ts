"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  loadAllQuestions,
  getLastSupabaseError,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import {
  catalogCache,
  DEFAULT_CATALOG_STALE_TIME,
} from "@/lib/catalogCache";

export interface UseQuestionsOptions {
  exam?: string;
  skill?: string;
  task?: string;
  pageSize?: number; // default: 20
  staleTime?: number; // default: 1000 * 60 * 15 (15 minutes)
  columns?: "catalog" | "full"; // default: "catalog"
  enabled?: boolean;
}

export interface UseQuestionsReturn {
  questions: ExamQuestion[];
  paginatedQuestions: ExamQuestion[];
  totalCount: number;
  isLoading: boolean;
  isFetching: boolean;
  isFromCache: boolean;
  dbError: { code?: string; message?: string; hint?: string } | null;
  page: number;
  pageSize: number;
  hasMore: boolean;
  loadMore: () => void;
  setPage: (page: number) => void;
  resetPagination: () => void;
  refetch: (force?: boolean) => Promise<ExamQuestion[]>;
  invalidate: () => void;
}

/**
 * Custom Hook: useQuestions
 * 
 * Implements client-side query caching and database payload optimization:
 * - 15-minute staleTime (1000 * 60 * 15): Navigating back and forth between tasks
 *   does NOT re-query exam_questions repeatedly.
 * - Column projection: Loads lightweight metadata in catalog views (omits heavy passages).
 * - Batched pagination: Loads 20 items per page by default.
 */
export function useQuestions(options: UseQuestionsOptions = {}): UseQuestionsReturn {
  const {
    exam = "",
    skill = "",
    task = "",
    pageSize = 20,
    staleTime = DEFAULT_CATALOG_STALE_TIME,
    columns = "catalog",
    enabled = true,
  } = options;

  const cacheKey = catalogCache.getKey(exam, skill, task, columns);

  // Synchronously initialize from cache if fresh
  const [questions, setQuestions] = useState<ExamQuestion[]>(() => {
    if (typeof window === "undefined" || !enabled) return [];
    return catalogCache.get(cacheKey, staleTime) || [];
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (typeof window === "undefined" || !enabled) return false;
    return !catalogCache.hasFresh(cacheKey, staleTime);
  });

  const [isFetching, setIsFetching] = useState<boolean>(false);
  const [isFromCache, setIsFromCache] = useState<boolean>(() => {
    return catalogCache.hasFresh(cacheKey, staleTime);
  });
  const [dbError, setDbError] = useState<{ code?: string; message?: string; hint?: string } | null>(null);
  const [page, setPage] = useState<number>(1);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadMore = useCallback(() => {
    setPage((prev) => prev + 1);
  }, []);

  const resetPagination = useCallback(() => {
    setPage(1);
  }, []);

  // Primary fetch routine with 15-minute caching
  const fetchQuestions = useCallback(
    async (force = false): Promise<ExamQuestion[]> => {
      if (!enabled) return [];

      const currentKey = catalogCache.getKey(exam, skill, task, columns);

      // 1. Honor 15-minute staleTime unless manually forced
      if (!force) {
        const cached = catalogCache.get(currentKey, staleTime);
        if (cached && cached.length > 0) {
          if (mountedRef.current) {
            setQuestions(cached);
            setIsLoading(false);
            setIsFetching(false);
            setIsFromCache(true);
          }
          return cached;
        }
      }

      if (mountedRef.current) {
        setIsFetching(true);
        if (questions.length === 0) setIsLoading(true);
      }

      try {
        const data = await loadAllQuestions(task, {
          exam,
          skill,
          columns,
          force,
          staleTime,
        });

        if (mountedRef.current) {
          setQuestions(data);
          setIsFromCache(!force && catalogCache.hasFresh(currentKey, staleTime));
          setDbError(getLastSupabaseError());
        }
        return data;
      } catch (err) {
        console.error("[useQuestions error]:", err);
        return [];
      } finally {
        if (mountedRef.current) {
          setIsLoading(false);
          setIsFetching(false);
        }
      }
    },
    [exam, skill, task, columns, staleTime, enabled, questions.length]
  );

  // Auto-fetch or populate from cache on key changes
  useEffect(() => {
    // If cache already has fresh data, apply it synchronously to prevent flashes
    const fresh = catalogCache.get(cacheKey, staleTime);
    if (fresh) {
      setQuestions(fresh);
      setIsLoading(false);
      setIsFetching(false);
      setIsFromCache(true);
    } else {
      fetchQuestions(false);
    }
    resetPagination();
  }, [cacheKey]);

  // Batched slice of 20 items per page
  const paginatedQuestions = useMemo(() => {
    return questions.slice(0, page * pageSize);
  }, [questions, page, pageSize]);

  const hasMore = paginatedQuestions.length < questions.length;

  const invalidate = useCallback(() => {
    catalogCache.invalidate(cacheKey);
  }, [cacheKey]);

  return {
    questions,
    paginatedQuestions,
    totalCount: questions.length,
    isLoading,
    isFetching,
    isFromCache,
    dbError,
    page,
    pageSize,
    hasMore,
    loadMore,
    setPage,
    resetPagination,
    refetch: (force = true) => fetchQuestions(force),
    invalidate,
  };
}

