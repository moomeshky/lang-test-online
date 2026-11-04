import { createClient } from "@supabase/supabase-js";
import { getSupabaseClient, getSupabaseServerClient } from "@/lib/supabase";

export const AUDIO_STORAGE_BUCKET = "audio-responses";
export const RETENTION_DAYS_DEFAULT = 30;

function getStorageAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface PurgeResult {
  success: boolean;
  purgedCount: number;
  purgedPaths: string[];
  scannedCount: number;
  error?: string;
}

/**
 * Parses timestamp from filename formatted as `[taskId]_[timestamp].[ext]`.
 */
function extractTimestampFromPath(filePath: string): number | null {
  const match = filePath.match(/_(\d{10,13})\.(webm|ogg|mp4|wav|m4a)$/i);
  if (!match) return null;
  const ts = parseInt(match[1], 10);
  // If in seconds (10 digits), convert to ms
  return ts < 10000000000 ? ts * 1000 : ts;
}

/**
 * Purges candidate audio recordings older than 30 days from the Supabase storage bucket,
 * keeping the storage footprint lean once transcripts and scores have been computed.
 */
export async function purgeExpiredAudioRecordings(options?: {
  daysOld?: number;
  exam?: string;
  userId?: string;
  authToken?: string | null;
}): Promise<PurgeResult> {
  const retentionDays = options?.daysOld ?? RETENTION_DAYS_DEFAULT;
  const cutoffTime = Date.now() - retentionDays * 24 * 60 * 60 * 1000;

  const supabase =
    getStorageAdminClient() ||
    (options?.authToken ? getSupabaseServerClient(options.authToken) : null) ||
    getSupabaseClient();

  if (!supabase) {
    return {
      success: false,
      purgedCount: 0,
      purgedPaths: [],
      scannedCount: 0,
      error: "Supabase client is not configured.",
    };
  }

  const expiredPaths: string[] = [];
  let totalScanned = 0;

  try {
    // 1. List exams or root directories inside 'recordings/'
    const rootFolder = "recordings";
    const { data: examFolders, error: examError } = await supabase.storage
      .from(AUDIO_STORAGE_BUCKET)
      .list(rootFolder, { limit: 100 });

    if (examError) {
      // Bucket might not have recordings directory yet
      return {
        success: true,
        purgedCount: 0,
        purgedPaths: [],
        scannedCount: 0,
      };
    }

    // 2. Iterate each exam folder
    for (const examItem of examFolders || []) {
      if (options?.exam && examItem.name !== options.exam) continue;

      const examPath = `${rootFolder}/${examItem.name}`;
      const { data: userFolders } = await supabase.storage
        .from(AUDIO_STORAGE_BUCKET)
        .list(examPath, { limit: 200 });

      // 3. Iterate user folders inside exam
      for (const userItem of userFolders || []) {
        if (options?.userId && userItem.name !== options.userId) continue;

        const userPath = `${examPath}/${userItem.name}`;
        const { data: files } = await supabase.storage
          .from(AUDIO_STORAGE_BUCKET)
          .list(userPath, { limit: 500 });

        for (const file of files || []) {
          totalScanned++;
          const fullPath = `${userPath}/${file.name}`;

          // Check age via created_at metadata or filename timestamp
          let fileCreatedAt: number | null = null;

          if (file.created_at) {
            fileCreatedAt = new Date(file.created_at).getTime();
          }

          if (!fileCreatedAt || isNaN(fileCreatedAt)) {
            fileCreatedAt = extractTimestampFromPath(file.name);
          }

          if (fileCreatedAt && fileCreatedAt < cutoffTime) {
            expiredPaths.push(fullPath);
          }
        }
      }
    }

    // 4. Delete expired recordings in batches of 50
    if (expiredPaths.length > 0) {
      for (let i = 0; i < expiredPaths.length; i += 50) {
        const batch = expiredPaths.slice(i, i + 50);
        await supabase.storage.from(AUDIO_STORAGE_BUCKET).remove(batch);
      }
    }

    return {
      success: true,
      purgedCount: expiredPaths.length,
      purgedPaths: expiredPaths,
      scannedCount: totalScanned,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error purging expired audio";
    console.warn("[audioCleanup] Purge error:", message);
    return {
      success: false,
      purgedCount: 0,
      purgedPaths: [],
      scannedCount: totalScanned,
      error: message,
    };
  }
}

