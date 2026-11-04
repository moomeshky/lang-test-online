import { getSupabaseClient, getSupabaseServerClient } from "@/lib/supabase";
import { AUDIO_STORAGE_BUCKET, purgeExpiredAudioRecordings } from "@/lib/storage/audioCleanup";
import { isWhitelistedAdminEmail } from "@/lib/quotaGuard";

export { AUDIO_STORAGE_BUCKET, purgeExpiredAudioRecordings };

export const MAX_AUDIO_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB max

export interface UploadSpeakingAudioParams {
  blob: Blob;
  exam: string;
  taskId: string;
  userId?: string | null;
  authToken?: string | null;
}

export interface UploadSpeakingAudioResult {
  success: boolean;
  audioUrl?: string | null;
  path?: string | null;
  size?: number;
  error?: string;
  isFallback?: boolean;
}

/**
 * Normalizes an exam identifier to standard alphanumeric slug.
 */
function sanitizeSlug(val: string): string {
  return (val || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]/g, "_");
}

function resolveExtension(mimeType?: string): string {
  if (!mimeType) return "webm";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return "mp4";
  if (mimeType.includes("wav")) return "wav";
  return "webm";
}

/**
 * Uploads candidate's recorded speaking audio blob to Supabase storage.
 * - Upload Guard: Rejects files > 3MB
 * - Folder structure: recordings/[exam]/[userId]/[taskId]_[timestamp].[ext]
 */
export async function uploadSpeakingAudio(
  params: UploadSpeakingAudioParams
): Promise<UploadSpeakingAudioResult> {
  const { blob, exam, taskId, userId, authToken } = params;

  if (!blob || blob.size === 0) {
    console.warn("[audioUpload] Provided audio blob is empty. Skipping upload.");
    return { success: false, error: "Empty audio blob", audioUrl: null };
  }

  // 1. Upload Guard: Size must not exceed 3MB (Bypassed for Whitelisted Admins)
  const isAdmin =
    userId?.toLowerCase() === "1siamak1@gmail.com" ||
    isWhitelistedAdminEmail(userId) ||
    userId?.includes("1siamak1");

  if (!isAdmin && blob.size > MAX_AUDIO_FILE_SIZE_BYTES) {
    const errorMsg = "حجم فایل صوتی بیش از حد مجاز (۳ مگابایت) است. لطفاً مدت زمان ضبط را کوتاه‌تر کنید.";
    console.warn(`[audioUpload] File size (${blob.size} bytes) exceeded 3MB limit.`);
    return {
      success: false,
      error: errorMsg,
      audioUrl: null,
    };
  }

  // 2. Prepare Storage Path: recordings/[exam]/[userId]/[taskId]_[timestamp].[ext]
  const safeExam = sanitizeSlug(exam) || "general";
  const safeUserId = userId && userId.trim().length > 0 ? sanitizeSlug(userId) : "guest";
  const safeTaskId = sanitizeSlug(taskId) || "task";
  const ext = resolveExtension(blob.type);
  const timestamp = Date.now();
  const filePath = `recordings/${safeExam}/${safeUserId}/${safeTaskId}_${timestamp}.${ext}`;

  // 3. In browser context, call server API route /api/upload-audio
  if (typeof window !== "undefined") {
    try {
      const formData = new FormData();
      formData.append("file", blob, `${safeTaskId}_${timestamp}.${ext}`);
      formData.append("exam", safeExam);
      formData.append("taskId", safeTaskId);
      if (userId) formData.append("userId", safeUserId);

      const res = await fetch("/api/upload-audio", {
        method: "POST",
        headers: {
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: formData,
      });

      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          audioUrl: data.audioUrl,
          path: data.path || filePath,
          size: blob.size,
        };
      }
    } catch (apiErr) {
      console.warn("[audioUpload] /api/upload-audio fetch warning, falling back to direct client upload:", apiErr);
    }
  }

  // 4. Fallback: Direct Supabase Client Upload
  const supabase =
    (typeof window === "undefined" && authToken
      ? getSupabaseServerClient(authToken)
      : null) || getSupabaseClient();

  if (!supabase) {
    console.warn(
      "[audioUpload] Supabase client unavailable. Audio saved locally only (mock/fallback mode)."
    );
    return {
      success: true,
      audioUrl: null,
      path: filePath,
      size: blob.size,
      isFallback: true,
    };
  }

  try {
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(AUDIO_STORAGE_BUCKET)
      .upload(filePath, blob, {
        contentType: blob.type || `audio/${ext}`,
        upsert: true,
      });

    if (uploadError) {
      console.warn(
        `[audioUpload] Upload to bucket '${AUDIO_STORAGE_BUCKET}' failed: ${uploadError.message}. Continuing practice flow.`
      );
      return {
        success: false,
        error: uploadError.message,
        audioUrl: null,
        path: filePath,
      };
    }

    const { data: urlData } = supabase.storage
      .from(AUDIO_STORAGE_BUCKET)
      .getPublicUrl(uploadData.path || filePath);

    return {
      success: true,
      audioUrl: urlData?.publicUrl || null,
      path: uploadData.path || filePath,
      size: blob.size,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown storage upload exception";
    console.error("[audioUpload] Unexpected exception during audio upload:", message);
    return {
      success: false,
      error: message,
      audioUrl: null,
      path: filePath,
    };
  }
}
