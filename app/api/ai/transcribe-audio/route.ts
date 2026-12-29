import { NextRequest, NextResponse } from "next/server";
import { isUserAdmin, resolveUserFromRequest } from "@/lib/quotaGuard";

const TRANSCRIBE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const TRANSCRIBE_GUEST_HOURLY_LIMIT = 6;
const TRANSCRIBE_AUTH_HOURLY_LIMIT = 60;
const transcribeRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkTranscribeRateLimit(
  key: string,
  limit: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = transcribeRateBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    transcribeRateBuckets.set(key, { count: 1, resetAt: now + TRANSCRIBE_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export interface TranscribedWord {
  word: string;
  start: number;
  end: number;
}

export interface TranscriptionResponse {
  transcript: string;
  wpm: number;
  pause_count: number;
  duration: number;
  words: TranscribedWord[];
  is_fallback?: boolean;
}

function calculatePauseCount(words: TranscribedWord[]): number {
  if (words.length < 2) return 0;
  let pauses = 0;
  for (let i = 1; i < words.length; i++) {
    const gap = words[i].start - words[i - 1].end;
    if (gap >= 2.0) {
      pauses++;
    }
  }
  return pauses;
}

function calculateWpm(wordCount: number, durationSeconds: number): number {
  if (durationSeconds <= 0 || wordCount <= 0) return 0;
  return Math.round((wordCount / durationSeconds) * 60);
}

function buildSynthesizedWords(
  transcript: string,
  duration: number
): TranscribedWord[] {
  const tokenList = transcript.split(/\s+/).filter(Boolean);
  const words: TranscribedWord[] = [];
  const avgWordSpan = tokenList.length > 0 ? duration / tokenList.length : 0.4;
  let cursor = 0.2;

  for (const token of tokenList) {
    const end = Math.min(
      duration,
      cursor + Math.max(0.15, avgWordSpan * 0.85)
    );
    words.push({
      word: token,
      start: Math.round(cursor * 100) / 100,
      end: Math.round(end * 100) / 100,
    });
    if (/[.,!?]$/.test(token)) {
      cursor = end + 0.5;
    } else {
      cursor = end + 0.1;
    }
  }
  return words;
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveUserFromRequest(req);
    const isAdmin = isUserAdmin({
      email: resolved.userEmail,
      app_metadata: resolved.appMetadata,
    });

    if (!isAdmin) {
      const isAuthenticated =
        Boolean(resolved.token) &&
        Boolean(resolved.userId) &&
        !resolved.userId.startsWith("guest_") &&
        resolved.userId !== "anonymous_guest";
      const rateKey = isAuthenticated
        ? `user:${resolved.userId}`
        : `guest:${resolved.clientIp || "anon"}`;
      const hourlyLimit = isAuthenticated
        ? TRANSCRIBE_AUTH_HOURLY_LIMIT
        : TRANSCRIBE_GUEST_HOURLY_LIMIT;

      const rl = checkTranscribeRateLimit(rateKey, hourlyLimit);
      if (!rl.allowed) {
        return NextResponse.json(
          {
            error: "RATE_LIMIT_EXCEEDED",
            message: isAuthenticated
              ? "تعداد درخواست‌های پیاده‌سازی صوتی شما در این ساعت به سقف مجاز رسیده است. لطفاً کمی بعد دوباره تلاش کنید."
              : "برای استفاده بیشتر از پیاده‌سازی صوتی هوشمند، لطفاً وارد حساب کاربری خود شوید.",
            retry_after_seconds: rl.retryAfterSec,
          },
          { status: 429 }
        );
      }
    }

    const formData = await req.formData();
    const audioFile =
      (formData.get("file") as Blob | null) ||
      (formData.get("audio") as Blob | null);

    const clientTranscript =
      (formData.get("transcript") as string | null) || "";
    const clientDurationStr = formData.get("duration") as string | null;
    const clientDuration = clientDurationStr
      ? parseFloat(clientDurationStr)
      : 0;
    const language = (formData.get("language") as string | null) || "en";

    if (!audioFile && !clientTranscript) {
      return NextResponse.json(
        { error: "هیچ فایل صوتی برای تحلیل ارسال نشده است." },
        { status: 400 }
      );
    }

    const groqKey = process.env.GROQ_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    // 1. Groq Whisper API
    if (groqKey && audioFile) {
      try {
        const whisperFormData = new FormData();
        whisperFormData.append("file", audioFile, "speaking_recording.webm");
        whisperFormData.append("model", "whisper-large-v3");
        whisperFormData.append("response_format", "verbose_json");
        whisperFormData.append("timestamp_granularities[]", "word");
        if (language) whisperFormData.append("language", language);

        const resp = await fetch(
          "https://api.groq.com/openai/v1/audio/transcriptions",
          {
            method: "POST",
            headers: { Authorization: `Bearer ${groqKey}` },
            body: whisperFormData,
          }
        );

        if (resp.ok) {
          const data = await resp.json();
          const transcript = (data.text || "").trim();
          const rawWords = Array.isArray(data.words) ? data.words : [];
          const words: TranscribedWord[] = rawWords.map(
            (w: Record<string, unknown>) => ({
              word: String(w.word || "").trim(),
              start: Number(w.start || 0),
              end: Number(w.end || 0),
            })
          );
          const duration =
            Number(data.duration) ||
            (words.length > 0 ? words[words.length - 1].end : clientDuration) ||
            10;
          const pause_count = calculatePauseCount(words);
          const totalWords =
            words.length || transcript.split(/\s+/).filter(Boolean).length;
          const wpm = calculateWpm(totalWords, duration);

          return NextResponse.json<TranscriptionResponse>({
            transcript,
            wpm,
            pause_count,
            duration: Math.round(duration * 10) / 10,
            words,
          });
        }
      } catch (err) {
        console.warn("[transcribe-audio] Groq whisper failed:", err);
      }
    }

    // 2. OpenAI Whisper API
    if (openaiKey && audioFile) {
      try {
        const whisperFormData = new FormData();
        whisperFormData.append("file", audioFile, "speaking_recording.webm");
        whisperFormData.append("model", "whisper-1");
        whisperFormData.append("response_format", "verbose_json");
        whisperFormData.append("timestamp_granularities[]", "word");
        if (language) whisperFormData.append("language", language);

        const resp = await fetch(
          "https://api.openai.com/v1/audio/transcriptions",
          {
            method: "POST",
            headers: { Authorization: `Bearer ${openaiKey}` },
            body: whisperFormData,
          }
        );

        if (resp.ok) {
          const data = await resp.json();
          const transcript = (data.text || "").trim();
          const rawWords = Array.isArray(data.words) ? data.words : [];
          const words: TranscribedWord[] = rawWords.map(
            (w: Record<string, unknown>) => ({
              word: String(w.word || "").trim(),
              start: Number(w.start || 0),
              end: Number(w.end || 0),
            })
          );
          const duration =
            Number(data.duration) ||
            (words.length > 0 ? words[words.length - 1].end : clientDuration) ||
            10;
          const pause_count = calculatePauseCount(words);
          const totalWords =
            words.length || transcript.split(/\s+/).filter(Boolean).length;
          const wpm = calculateWpm(totalWords, duration);

          return NextResponse.json<TranscriptionResponse>({
            transcript,
            wpm,
            pause_count,
            duration: Math.round(duration * 10) / 10,
            words,
          });
        }
      } catch (err) {
        console.warn("[transcribe-audio] OpenAI whisper failed:", err);
      }
    }

    // 3. Direct Gemini API Multimodal Audio STT (if GEMINI_API_KEY is present)
    if (geminiKey && audioFile) {
      try {
        const arrayBuffer = await audioFile.arrayBuffer();
        const base64Audio = Buffer.from(arrayBuffer).toString("base64");
        const rawMime = (audioFile.type || "audio/webm").split(";")[0];

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`;
        const resp = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: "Transcribe the exact spoken words in this audio recording verbatim. Include any hesitations like 'um' or 'uh', and use '...' where the speaker makes a noticeable pause (>1.5 seconds). If the audio is silent or contains no speech, output ONLY the word SILENCE. Do not add quotes or explanations.",
                  },
                  {
                    inlineData: {
                      mimeType: rawMime,
                      data: base64Audio,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.0,
              maxOutputTokens: 2048,
            },
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          const rawTranscript = (
            data?.candidates?.[0]?.content?.parts?.[0]?.text || ""
          ).trim();
          const cleanTranscript =
            rawTranscript === "SILENCE" ? "" : rawTranscript;

          if (cleanTranscript) {
            const pauseMarkers = (cleanTranscript.match(/\.\.\./g) || [])
              .length;
            const normalizedText = cleanTranscript
              .replace(/\.\.\./g, " ")
              .replace(/\s+/g, " ")
              .trim();
            const tokenList = normalizedText.split(/\s+/).filter(Boolean);
            const duration =
              clientDuration > 0
                ? clientDuration
                : Math.max(5, Math.round(tokenList.length * 0.45));
            const words = buildSynthesizedWords(normalizedText, duration);
            const wpm = calculateWpm(tokenList.length, duration);

            return NextResponse.json<TranscriptionResponse>({
              transcript: normalizedText,
              wpm,
              pause_count: pauseMarkers,
              duration,
              words,
            });
          }
        }
      } catch (gemErr) {
        console.warn("[transcribe-audio] Gemini direct STT failed:", gemErr);
      }
    }

    // 4. OpenRouter Multimodal Audio Transcription (Primary path for OpenRouter keys)
    if (openRouterKey && audioFile) {
      try {
        const arrayBuffer = await audioFile.arrayBuffer();
        const base64Audio = Buffer.from(arrayBuffer).toString("base64");
        const rawMime = (audioFile.type || "audio/webm").split(";")[0];

        const sttPrompt =
          "You are a strict Speech-to-Text (STT) engine for a language exam. Transcribe ONLY the exact words spoken by the user in this audio recording. Include hesitations ('um', 'uh') and insert '...' wherever there is a long pause (>1.5s). Do NOT guess or autocomplete missing words. If no speech is audible, return an empty string. Output ONLY the raw transcript text.";

        // Attempt A: OpenRouter standard input_audio format
        let resp = await fetch(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openRouterKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash",
              max_tokens: 2048,
              temperature: 0.0,
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: sttPrompt },
                    {
                      type: "input_audio",
                      input_audio: {
                        data: base64Audio,
                        format: rawMime.includes("mp4")
                          ? "mp4"
                          : rawMime.includes("wav")
                          ? "wav"
                          : rawMime.includes("ogg")
                          ? "ogg"
                          : "webm",
                      },
                    },
                  ],
                },
              ],
            }),
          }
        );

        // Attempt B: Fallback to base64 data URI if input_audio is rejected
        if (!resp.ok) {
          resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openRouterKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash",
              max_tokens: 2048,
              temperature: 0.0,
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: sttPrompt },
                    {
                      type: "image_url",
                      image_url: {
                        url: `data:${rawMime};base64,${base64Audio}`,
                      },
                    },
                  ],
                },
              ],
            }),
          });
        }

        if (resp.ok) {
          const data = await resp.json();
          const rawTranscript = (
            data.choices?.[0]?.message?.content || ""
          ).trim();
          const cleanTranscript =
            rawTranscript === "SILENCE" || rawTranscript === '""'
              ? ""
              : rawTranscript.replace(/^["']|["']$/g, "");

          if (cleanTranscript) {
            const pauseMarkers = (cleanTranscript.match(/\.\.\./g) || [])
              .length;
            const normalizedText = cleanTranscript
              .replace(/\.\.\./g, " ")
              .replace(/\s+/g, " ")
              .trim();
            const tokenList = normalizedText.split(/\s+/).filter(Boolean);
            const duration =
              clientDuration > 0
                ? clientDuration
                : Math.max(5, Math.round(tokenList.length * 0.45));
            const words = buildSynthesizedWords(normalizedText, duration);
            const wpm = calculateWpm(tokenList.length, duration);

            return NextResponse.json<TranscriptionResponse>({
              transcript: normalizedText,
              wpm,
              pause_count: pauseMarkers,
              duration,
              words,
            });
          }
        }
      } catch (orErr) {
        console.warn("[transcribe-audio] OpenRouter STT failed:", orErr);
      }
    }

    // 5. Fallback ONLY if client explicitly sent a WebSpeech transcript
    const transcript = clientTranscript.trim();
    if (!transcript) {
      return NextResponse.json<TranscriptionResponse>({
        transcript: "",
        wpm: 0,
        pause_count: 0,
        duration: clientDuration || 0,
        words: [],
        is_fallback: true,
      });
    }

    const tokenList = transcript.split(/\s+/).filter(Boolean);
    const duration =
      clientDuration > 0
        ? clientDuration
        : Math.max(10, Math.round(tokenList.length * 0.45));
    const words = buildSynthesizedWords(transcript, duration);
    const fillerMatches =
      transcript.match(/\b(um+|uh+|er|euh|hmm+)\b/gi) || [];
    const pause_count = Math.max(
      fillerMatches.length,
      calculatePauseCount(words)
    );
    const wpm = calculateWpm(tokenList.length, duration);

    return NextResponse.json<TranscriptionResponse>({
      transcript,
      wpm,
      pause_count,
      duration: Math.round(duration * 10) / 10,
      words,
      is_fallback: true,
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : "Failed to transcribe audio.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}