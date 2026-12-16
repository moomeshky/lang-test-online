"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { QuotaStatus } from "@/lib/quota/dailyQuota";

const QUOTA_CACHE_TTL_MS = 60_000;

interface QuotaCacheEntry {
  userId: string;
  data: QuotaStatus;
  fetchedAt: number;
}

let sharedQuotaCache: QuotaCacheEntry | null = null;
let inFlightRequest: { key: string; promise: Promise<QuotaStatus> } | null = null;

async function fetchQuotaDeduplicated(
  userId: string | undefined,
  token: string | undefined,
  force = false
): Promise<QuotaStatus> {
  const key = userId || "guest";

  if (
    !force &&
    sharedQuotaCache &&
    sharedQuotaCache.userId === key &&
    Date.now() - sharedQuotaCache.fetchedAt < QUOTA_CACHE_TTL_MS
  ) {
    return sharedQuotaCache.data;
  }

  if (!force && inFlightRequest && inFlightRequest.key === key) {
    return inFlightRequest.promise;
  }

  const queryParam = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  const promise = fetch(`/api/ai/quota${queryParam}`, {
    method: "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch quota: ${res.statusText}`);
      }
      const data: QuotaStatus = await res.json();
      sharedQuotaCache = { userId: key, data, fetchedAt: Date.now() };
      return data;
    })
    .finally(() => {
      if (inFlightRequest?.key === key) {
        inFlightRequest = null;
      }
    });

  inFlightRequest = { key, promise };
  return promise;
}

export function useAIQuota() {
  const [quota, setQuota] = useState<QuotaStatus | null>(() => sharedQuotaCache?.data ?? null);
  const [isLoading, setIsLoading] = useState<boolean>(() => !sharedQuotaCache);
  const [error, setError] = useState<string | null>(null);
  const lastUserKeyRef = useRef<string | null>(sharedQuotaCache?.userId ?? null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshQuota = useCallback(async (force = false) => {
    let token: string | undefined;
    let userId: string | undefined;

    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          userId = session.user.id;
          token = session.access_token;
        }
      } catch {
        // ignore session retrieval error
      }
    }

    const key = userId || "guest";
    if (
      !force &&
      sharedQuotaCache &&
      sharedQuotaCache.userId === key &&
      Date.now() - sharedQuotaCache.fetchedAt < QUOTA_CACHE_TTL_MS
    ) {
      lastUserKeyRef.current = key;
      if (mountedRef.current) {
        setQuota(sharedQuotaCache.data);
        setIsLoading(false);
      }
      return;
    }

    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const data = await fetchQuotaDeduplicated(userId, token, force);
      lastUserKeyRef.current = key;
      if (mountedRef.current) {
        setQuota(data);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error loading quota";
      if (mountedRef.current) {
        setError(msg);
      }
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refreshQuota(false);

    const supabase = getSupabaseClient();
    if (!supabase) return;

    let sub: { unsubscribe: () => void } | null = null;
    try {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") return;
        const nextKey = session?.user?.id || "guest";
        if (nextKey !== lastUserKeyRef.current) {
          void refreshQuota(true);
        }
      });
      sub = data.subscription;
    } catch {
      // ignore auth listener error
    }

    return () => {
      sub?.unsubscribe();
    };
  }, [refreshQuota]);

  const isExceeded = quota
    ? !quota.is_admin && quota.tier !== "admin" && (!quota.allowed || quota.remaining <= 0)
    : false;

  return {
    quota,
    isLoading,
    isExceeded,
    error,
    refreshQuota: () => refreshQuota(true),
  };
}

