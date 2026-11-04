import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface UserEssayRecord {
  id?: string;
  user_id: string;
  exam_type: string;
  task_title: string;
  user_response: string;
  word_count: number;
  score: number;
  dimension_scores: Record<string, number>;
  corrections: {
    original: string;
    corrected: string;
    explanation: string;
    type?: string;
  }[];
  created_at?: string;
}

export interface UserMistakeRecord {
  id?: string;
  user_id?: string;
  wrong_text: string;
  correct_text: string;
  category: string;
  explanation: string;
  next_review_at?: string;
  created_at?: string;
}

let clientInstance: SupabaseClient | null = null;
let cachedServerClient: SupabaseClient | null = null;

/**
 * Returns a singleton SupabaseClient for browser contexts.
 * Guarantees a single GoTrueClient instance across re-renders,
 * component mounts, and Fast Refresh cycles.
 */
export function getBrowserSupabaseClient(): SupabaseClient | null {
  if (typeof window !== "undefined" && (window as any).__supabaseInstance) {
    clientInstance = (window as any).__supabaseInstance;
    return clientInstance;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    if (typeof window !== "undefined") {
      console.warn(
        "[Supabase] Missing credentials: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is not defined. Remote requests will fall back to local data."
      );
    }
    return null;
  }

  if (!clientInstance) {
    clientInstance = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });

    if (typeof window !== "undefined") {
      (window as any).__supabaseInstance = clientInstance;
    }
  }

  return clientInstance;
}

/**
 * Client factory for general usage (browser or server default).
 * Delegates to getBrowserSupabaseClient() in the browser to maintain singleton GoTrueClient.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    return getBrowserSupabaseClient();
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) return null;

  if (!clientInstance) {
    clientInstance = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return clientInstance;
}

/**
 * Singleton instance property / proxy for direct consumption.
 */
export const supabaseClient = {
  get instance(): SupabaseClient | null {
    return getBrowserSupabaseClient();
  },
};

/**
 * Server-side client factory.
 * In the browser, strictly reuses the browser singleton to prevent duplicate GoTrueClient instances.
 */
export function getSupabaseServerClient(authToken?: string): SupabaseClient | null {
  // In browser context, ALWAYS reuse the browser singleton
  if (typeof window !== "undefined") {
    return getBrowserSupabaseClient();
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const key = serviceRoleKey || anonKey;

  if (!url || !key) {
    console.warn(
      "[Supabase Server] Missing credentials: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY is not defined."
    );
    return null;
  }

  // If a candidate auth token is supplied and no service role key is active on server,
  // scope the client with the user's JWT header for RLS auth.uid() enforcement
  if (authToken && !serviceRoleKey) {
    const bearer = authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`;
    return createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          Authorization: bearer,
        },
      },
    });
  }

  if (!cachedServerClient) {
    cachedServerClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedServerClient;
}
