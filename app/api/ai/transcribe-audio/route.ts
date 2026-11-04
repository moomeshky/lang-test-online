import { NextRequest, NextResponse } from "next/server";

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

/**
 * Identify long pauses >= 2.0 seconds between consecutive words.
 */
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

/**
 * Calculate acoustic words-per-minute (WPM) speaking rate.
 */
function calculateWpm(wordCount: number, durationSeconds: number): number {
  if (durationSeconds <= 0 || wordCount <= 0) return 0;
  return Math.round((wordCount / durationSeconds) * 60);
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const audioFile =
      (formData.get("file") as Blob | null) ||
      (formData.get("audio") as Blob | null);

    const clientTranscript = (formData.get("transcript") as string | null) || "";
    const clientDurationStr = (formData.get("duration") as string | null);
    const clientDuration = clientDurationStr ? parseFloat(clientDurationStr) : 0;
    const language = (formData.get("language") as string | null) || "en";

    if (!audioFile && !clientTranscript) {
      return NextResponse.json(
        { error: "No audio file or transcript provided in multipart/form-data." },
        { status: 400 }
      );
    }

    const groqKey = process.env.GROQ_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    // 1. Try Groq Whisper API (whisper-large-v3 is extremely fast and accurate)
    if (groqKey && audioFile) {
      try {
        const whisperFormData = new FormData();
        whisperFormData.append("file", audioFile, "speaking_recording.webm");
        whisperFormData.append("model", "whisper-large-v3");
        whisperFormData.append("response_format", "verbose_json");
        whisperFormData.append("timestamp_granularities[]", "word");
        whisperFormData.append("timestamp_granularities[]", "segment");
        if (language) whisperFormData.append("language", language);

        const resp = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
          },
          body: whisperFormData,
        });

        if (resp.ok) {
          const data = await resp.json();
          const transcript = (data.text || "").trim();
          const rawWords = Array.isArray(data.words) ? data.words : [];
          const words: TranscribedWord[] = rawWords.map((w: any) => ({
            word: String(w.word || "").trim(),
            start: Number(w.start || 0),
            end: Number(w.end || 0),
          }));

          const duration =
            Number(data.duration) ||
            (words.length > 0 ? words[words.length - 1].end : clientDuration) ||
            0;

          const pause_count = calculatePauseCount(words);
          const totalWords = words.length || transcript.split(/\s+/).filter(Boolean).length;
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
        console.warn("[transcribe-audio] Groq whisper failed, falling back:", err);
      }
    }

    // 2. Try OpenAI Whisper API (whisper-1 with word timestamps)
    if (openaiKey && audioFile) {
      try {
        const whisperFormData = new FormData();
        whisperFormData.append("file", audioFile, "speaking_recording.webm");
        whisperFormData.append("model", "whisper-1");
        whisperFormData.append("response_format", "verbose_json");
        whisperFormData.append("timestamp_granularities[]", "word");
        whisperFormData.append("timestamp_granularities[]", "segment");
        if (language) whisperFormData.append("language", language);

        const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openaiKey}`,
          },
          body: whisperFormData,
        });

        if (resp.ok) {
          const data = await resp.json();
          const transcript = (data.text || "").trim();
          const rawWords = Array.isArray(data.words) ? data.words : [];
          const words: TranscribedWord[] = rawWords.map((w: any) => ({
            word: String(w.word || "").trim(),
            start: Number(w.start || 0),
            end: Number(w.end || 0),
          }));

          const duration =
            Number(data.duration) ||
            (words.length > 0 ? words[words.length - 1].end : clientDuration) ||
            0;

          const pause_count = calculatePauseCount(words);
          const totalWords = words.length || transcript.split(/\s+/).filter(Boolean).length;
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
        console.warn("[transcribe-audio] OpenAI whisper failed, falling back:", err);
      }
    }

    // 3. Try OpenRouter Multimodal Audio Transcription
    if (openRouterKey && audioFile) {
      try {
        const arrayBuffer = await audioFile.arrayBuffer();
        const base64Audio = Buffer.from(arrayBuffer).toString("base64");
        const mimeType = audioFile.type || "audio/webm";

        const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.0-flash-001",
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: "You are an accurate Speech-to-Text (STT) engine. Transcribe the exact words spoken in this audio recording. Output ONLY the verbatim transcript text. Do not add quotes, markdown, commentary, or explanations.",
                  },
                  {
                    type: "image_url",
                    image_url: {
                      url: `data:${mimeType};base64,${base64Audio}`,
                    },
                  },
                ],
              },
            ],
            temperature: 0.1,
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          const transcript = (data.choices?.[0]?.message?.content || "").trim();
          if (transcript) {
            const tokenList = transcript.split(/\s+/).filter(Boolean);
            const duration = clientDuration > 0 ? clientDuration : Math.max(5, Math.round(tokenList.length * 0.45));
            const words: TranscribedWord[] = tokenList.map((tok: string, idx: number) => ({
              word: tok,
              start: Math.round(idx * 0.4 * 100) / 100,
              end: Math.round((idx + 1) * 0.4 * 100) / 100,
            }));
            const wpm = calculateWpm(tokenList.length, duration);
            return NextResponse.json<TranscriptionResponse>({
              transcript,
              wpm,
              pause_count: 0,
              duration,
              words,
            });
          }
        }
      } catch (orErr) {
        console.warn("[transcribe-audio] OpenRouter multimodal STT failed, falling back:", orErr);
      }
    }

    // 3. Fallback / Client Transcript Acoustic Analysis:
    // When direct cloud STT is unavailable or when the client recorded with browser WebSpeech
    const transcript = clientTranscript.trim();
    const tokenList = transcript.split(/\s+/).filter(Boolean);
    const duration = clientDuration > 0 ? clientDuration : Math.max(10, Math.round(tokenList.length * 0.45));

    // Synthesize approximate word intervals based on average speech cadence
    const words: TranscribedWord[] = [];
    const avgWordSpan = tokenList.length > 0 ? duration / tokenList.length : 0.4;
    let cursor = 0.2;

    for (const token of tokenList) {
      const end = Math.min(duration, cursor + Math.max(0.15, avgWordSpan * 0.85));
      words.push({
        word: token,
        start: Math.round(cursor * 100) / 100,
        end: Math.round(end * 100) / 100,
      });
      // Detect punctuation-based pauses or fillers
      if (/[.,!?]$/.test(token)) {
        cursor = end + 0.6;
      } else {
        cursor = end + 0.12;
      }
    }

    // Count long pauses (e.g. from commas, periods or hesitations)
    const fillerMatches = transcript.match(/\b(um+|uh+|er|euh|hmm+)\b/gi) || [];
    const pause_count = Math.max(fillerMatches.length, calculatePauseCount(words));
    const wpm = calculateWpm(tokenList.length, duration);

    return NextResponse.json<TranscriptionResponse>({
      transcript,
      wpm,
      pause_count,
      duration: Math.round(duration * 10) / 10,
      words,
      is_fallback: true,
    });
  } catch (error: any) {
    console.error("[transcribe-audio] Internal error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to transcribe audio." },
      { status: 500 }
    );
  }
}

