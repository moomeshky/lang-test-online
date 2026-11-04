import { getGuestSubmissions, clearGuestSubmissions, hasUnsyncedGuestData } from "./guestStore";
import { getSupabaseClient } from "./supabase";

export interface SyncResult {
  success: boolean;
  syncedCount: number;
  totalReceived: number;
  error?: string;
}

/**
 * Uploads all locally persisted guest exercise submissions to the backend database
 * under the newly authenticated user's account.
 */
export async function syncGuestDataToAccount(
  userId?: string,
  token?: string
): Promise<SyncResult> {
  if (!hasUnsyncedGuestData()) {
    return { success: true, syncedCount: 0, totalReceived: 0 };
  }

  const submissions = getGuestSubmissions();
  if (submissions.length === 0) {
    return { success: true, syncedCount: 0, totalReceived: 0 };
  }

  try {
    let authToken = token;
    let resolvedUserId = userId;

    // Resolve Supabase session if token/userId wasn't passed directly
    if (!authToken || !resolvedUserId) {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          authToken = authToken || session.access_token;
          resolvedUserId = resolvedUserId || session.user.id;
        }
      }
    }

    // If still no token, also check localStorage fallback user
    if (!resolvedUserId && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("lang_auth_user");
        if (raw) {
          const u = JSON.parse(raw);
          if (u.id) resolvedUserId = u.id;
        }
      } catch {}
    }

    if (!resolvedUserId) {
      return {
        success: false,
        syncedCount: 0,
        totalReceived: submissions.length,
        error: "User is not authenticated",
      };
    }

    const res = await fetch("/api/sync/guest-activity", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        userId: resolvedUserId,
        submissions,
      }),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `Sync failed with HTTP ${res.status}`);
    }

    const data = await res.json();

    // Clear local guest queue on success
    clearGuestSubmissions();

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("guest_data_synced", {
          detail: {
            syncedCount: data.syncedCount,
            totalReceived: data.totalReceived,
          },
        })
      );
    }

    return {
      success: true,
      syncedCount: data.syncedCount || 0,
      totalReceived: data.totalReceived || submissions.length,
    };
  } catch (error: any) {
    console.warn("[GuestSyncService] Sync failed:", error);
    return {
      success: false,
      syncedCount: 0,
      totalReceived: submissions.length,
      error: error.message || "Failed to sync guest data",
    };
  }
}

