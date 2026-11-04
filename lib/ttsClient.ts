/**
 * Client-side Natural Neural Speech (TTS) Controller
 * Sends requests to `/api/tts` (powered by Microsoft Edge Neural Speech Engine)
 * Replaces all deprecated and robotic `window.speechSynthesis` calls across the platform.
 */

import { AudioVoice } from "@/components/common/NaturalAudioPlayer";

let currentAudio: HTMLAudioElement | null = null;
const audioCache = new Map<string, string>(); // In-memory cache for audio object URLs

export interface PlayNaturalSpeechOptions {
    voice?: AudioVoice;
    rate?: string;
    onEnd?: () => void;
    onError?: (err: unknown) => void;
}

/**
 * Detect language of text to pick the best default neural voice
 */
export function getDefaultVoiceForText(text: string, isFrenchHint?: boolean): AudioVoice {
    if (isFrenchHint) return "fr-CA-JeanNeural";
    // Detect typical French accent markers
    const hasFrenchAccents = /[éèêëàâçùûîïôœæ]/i.test(text);
    if (hasFrenchAccents) return "fr-CA-JeanNeural";
    return "en-CA-LiamNeural";
}

/**
 * Plays natural neural audio via `/api/tts` POST request.
 * Stops any previously playing audio to prevent audio overlap.
 */
export async function playNaturalSpeech(
    text: string,
    options: PlayNaturalSpeechOptions | AudioVoice = {}
): Promise<HTMLAudioElement | null> {
    if (typeof window === "undefined") return null;

    // Normalise options
    const opts: PlayNaturalSpeechOptions =
        typeof options === "string" ? { voice: options } : options;

    const trimmedText = text.trim();
    if (!trimmedText) return null;

    const voice = opts.voice || getDefaultVoiceForText(trimmedText);
    const rate = opts.rate || "+0%";

    // Stop currently playing speech
    stopNaturalSpeech();

    const cacheKey = `${voice}_${rate}_${trimmedText}`;

    try {
        let audioUrl = audioCache.get(cacheKey);

        if (!audioUrl) {
            // Visible network call to /api/tts
            const response = await fetch("/api/tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text: trimmedText,
                    voice,
                    rate,
                }),
            });

            if (!response.ok) {
                throw new Error(`TTS API failed with status ${response.status}`);
            }

            const blob = await response.blob();
            audioUrl = URL.createObjectURL(blob);
            audioCache.set(cacheKey, audioUrl);
        }

        const audio = new Audio(audioUrl);
        currentAudio = audio;

        audio.onended = () => {
            if (currentAudio === audio) currentAudio = null;
            if (opts.onEnd) opts.onEnd();
        };

        audio.onerror = (e) => {
            if (currentAudio === audio) currentAudio = null;
            if (opts.onError) opts.onError(e);
        };

        await audio.play();
        return audio;
    } catch (err) {
        console.error("[NaturalTTS] Audio playback error:", err);
        if (opts.onError) opts.onError(err);
        return null;
    }
}

/**
 * Stops any ongoing natural speech playback.
 */
export function stopNaturalSpeech() {
    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
    }
}

/**
 * Checks whether speech is currently playing.
 */
export function isNaturalSpeechPlaying(): boolean {
    return currentAudio !== null && !currentAudio.paused && !currentAudio.ended;
}

