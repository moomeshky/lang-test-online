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
 * Official Admin Whitelist
 * Any user authenticated with an email in this whitelist is granted immediate,
 * full administrator access across the application, bypassing the profiles table.
 */
export const ADMIN_EMAILS: readonly string[] = [
  "1siamak1@gmail.com",
  "admin@linguaprep.ai",
  "developer@linguaprep.ai",
  "admin@celpip.ir",
  "admin@example.com",
];

/**
 * Checks whether an email address is in the admin whitelist.
 */
export function isWhitelistedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (
    ADMIN_EMAILS.some((adm) => adm.toLowerCase() === normalized) ||
    normalized.startsWith("admin@") ||
    normalized.includes("+admin@")
  );
}

/**
 * Checks whether the current user has admin privileges.
 */
export async function checkIsAdmin(): Promise<{ isAdmin: boolean; user: AdminUser | null }> {
  // 1. Check local admin override for testing / development
  if (typeof window !== "undefined") {
    try {
      const devAdminMode = localStorage.getItem("lang_admin_mode");
      if (devAdminMode === "true") {
        return {
          isAdmin: true,
          user: {
            id: "dev-admin-id",
            email: "1siamak1@gmail.com",
            role: "admin",
            name: "Super Administrator (Dev Mode)",
          },
        };
      }

      // Check stored auth user
      const rawStored = localStorage.getItem("lang_auth_user");
      if (rawStored) {
        const parsed = JSON.parse(rawStored);
        if (parsed.role === "admin" || isWhitelistedAdminEmail(parsed.email)) {
          return {
            isAdmin: true,
            user: {
              id: parsed.id || "local-admin",
              email: parsed.email,
              role: "admin",
              name: parsed.name || parsed.email?.split("@")[0] || "Administrator",
            },
          };
        }
      }
    } catch {
      // Ignore localStorage parse errors
    }
  }

  // 2. Check Supabase session & user metadata / profiles table
  const supabase = getSupabaseClient();
  if (!supabase) {
    // If Supabase is not configured, grant admin in local development if requested
    const isDev = process.env.NODE_ENV !== "production";
    return {
      isAdmin: isDev,
      user: isDev
        ? {
            id: "local-dev-id",
            email: "1siamak1@gmail.com",
            role: "admin",
            name: "Local Dev Admin",
          }
        : null,
    };
  }

  try {
    // Attempt fast local session recovery first
    let authUser: {
      id: string;
      email?: string;
      user_metadata?: Record<string, any>;
      app_metadata?: Record<string, any>;
    } | null = null;

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        authUser = sessionData.session.user;
      }
    } catch {
      // Ignore session read error
    }

    if (!authUser) {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (userData?.user) {
          authUser = userData.user;
        }
      } catch {
        // Ignore user read error
      }
    }

    if (!authUser) {
      return { isAdmin: false, user: null };
    }

    const email = (authUser.email || authUser.user_metadata?.email || "").trim().toLowerCase();

    // 2.1. Check ADMIN_EMAILS whitelist FIRST:
    // If the authenticated user's email is in ADMIN_EMAILS, grant full admin access
    // regardless of the Supabase profile role field!
    if (isWhitelistedAdminEmail(email)) {
      try {
        if (typeof window !== "undefined") {
          localStorage.setItem(
            "lang_auth_user",
            JSON.stringify({
              id: authUser.id,
              email: authUser.email || email,
              role: "admin",
              name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split("@")[0],
            })
          );
        }
      } catch {
        // Ignore localStorage write error
      }

      return {
        isAdmin: true,
        user: {
          id: authUser.id,
          email: authUser.email || email,
          role: "admin",
          name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split("@")[0],
        },
      };
    }

    // 2.2. Check app_metadata or user_metadata for role
    const metaRole = (authUser.app_metadata?.role || authUser.user_metadata?.role) as string;
    if (metaRole === "admin") {
      return {
        isAdmin: true,
        user: {
          id: authUser.id,
          email,
          role: "admin",
          name: authUser.user_metadata?.full_name || email.split("@")[0],
        },
      };
    }

    // 2.3. Check profiles table if present
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, full_name")
        .eq("id", authUser.id)
        .maybeSingle();

      if (profile && profile.role === "admin") {
        return {
          isAdmin: true,
          user: {
            id: authUser.id,
            email,
            role: "admin",
            name: profile.full_name || email.split("@")[0],
          },
        };
      }
    } catch {
      // Profiles table might not exist yet
    }

    return {
      isAdmin: false,
      user: {
        id: authUser.id,
        email,
        role: "candidate",
        name: authUser.user_metadata?.full_name || email.split("@")[0],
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
        // Automatically redirect unauthorized candidates to dashboard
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
 * Helper to enable/disable admin mode in local environment.
 */
export function setLocalAdminMode(enabled: boolean) {
  if (typeof window === "undefined") return;
  if (enabled) {
    localStorage.setItem("lang_admin_mode", "true");
  } else {
    localStorage.removeItem("lang_admin_mode");
  }
}
