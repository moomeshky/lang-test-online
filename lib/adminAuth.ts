"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase";

export interface AdminUser {
  id: string;
  email: string;
  role: "admin" | "candidate" | "tutor";
  name?: string;
}

/**
 * Legacy export kept for backwards compatibility.
 * Admin access is strictly determined by verified Supabase app_metadata.role === "admin".
 */
export const ADMIN_EMAILS: readonly string[] = [];

/**
 * Kept for backwards compatibility. Always returns false so email patterns
 * or hardcoded lists cannot bypass Supabase app_metadata.role checks.
 */
export function isWhitelistedAdminEmail(_email?: string | null): boolean {
  return false;
}

/**
 * Checks whether the currently authenticated Supabase user has admin privileges
 * using verified server-side user data (app_metadata.role === "admin").
 */
export async function checkIsAdmin(): Promise<{ isAdmin: boolean; user: AdminUser | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { isAdmin: false, user: null };
  }

  try {
    const { data: userData, error } = await supabase.auth.getUser();
    const authUser = error ? null : userData?.user;

    if (!authUser) {
      return { isAdmin: false, user: null };
    }

    const email = (authUser.email || "").trim().toLowerCase();
    const displayName =
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      email.split("@")[0];

    const isAdmin = authUser.app_metadata?.role === "admin";

    return {
      isAdmin,
      user: {
        id: authUser.id,
        email,
        role: isAdmin ? "admin" : "candidate",
        name: displayName,
      },
    };
  } catch {
    return { isAdmin: false, user: null };
  }
}

/**
 * React hook to guard admin routes and redirect unauthorized users to /dashboard.
 */
export function useAdminGuard() {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    let active = true;

    async function evaluateAccess() {
      const res = await checkIsAdmin();
      if (!active) return;

      setUser(res.user);
      setIsAdmin(res.isAdmin);
      setIsLoading(false);

      if (!res.isAdmin) {
        router.replace("/dashboard");
      }
    }

    evaluateAccess();

    return () => {
      active = false;
    };
  }, [isMounted, router]);

  return { isAdmin, user, isLoading };
}

/**
 * Deprecated no-op kept for backwards compatibility.
 * Client-side localStorage admin override is disabled for security.
 */
export function setLocalAdminMode(_enabled: boolean) {
  if (typeof window === "undefined") return;
  localStorage.removeItem("lang_admin_mode");
}

/**
 * Returns Authorization headers with the current Supabase session access token
 * for authenticated admin API requests.
 */
export async function getAdminAuthHeaders(
  extraHeaders?: Record<string, string>
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }
    } catch {
      // ignore session lookup failure
    }
  }
  return headers;
}
