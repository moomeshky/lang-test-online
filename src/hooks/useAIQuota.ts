"use client";

import { useState, useEffect, useCallback } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { QuotaStatus } from "@/lib/quota/dailyQuota";

export function useAIQuota() {
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshQuota = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      let token: string | undefined;
      let userId: string | undefined;

      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user) {
            userId = session.user.id;
            token = session.access_token;
          }
        } catch {
          // ignore session retrieval error
        }
      }

      const queryParam = userId ? `?userId=${encodeURIComponent(userId)}` : "";
      const res = await fetch(`/api/ai/quota${queryParam}`, {
        method: "GET",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        throw new Error(`Failed to fetch quota: ${res.statusText}`);
      }

      const data: QuotaStatus = await res.json();
      setQuota(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error loading quota";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshQuota();

    const handleFocus = () => {
      refreshQuota();
    };

    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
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
    refreshQuota,
  };
}

