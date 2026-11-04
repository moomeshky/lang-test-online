"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Volume2, Loader2, Square, Lock } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";

export type AudioVoice =
    // Anglais (CELPIP & PTE Core)
    | "en-CA-LiamNeural"    // Homme - Canadien (CELPIP)
    | "en-CA-ClaraNeural"   // Femme - Canadienne (CELPIP)
    | "en-AU-WilliamNeural" // Homme - Australien (PTE Core)
    | "en-US-GuyNeural"     // Homme - Américain
    | "en-GB-RyanNeural"    // Homme - Britannique
    // Français (TCF Canada & TEF Canada)
    | "fr-CA-JeanNeural"    // Homme - Français Canadien
    | "fr-CA-SylvieNeural"  // Femme - Française Canadienne
    | "fr-FR-HenriNeural"   // Homme - Français Standard (France)
    | "fr-FR-DeniseNeural"; // Femme - Française Standard (France)

export interface NaturalAudioPlayerProps {
    text: string;
    audioUrl?: string | null;
    voice?: AudioVoice;
    label?: string;
    className?: string;
    allowReplay?: boolean; // if explicitly false, or if examMode === "simulation", strictly limits to 1 play
    autoPlay?: boolean;
    autoPlayDelayMs?: number;
    onEnded?: () => void;
    onStartPlaying?: () => void;
    onTimeUpdate?: (currentTime: number, duration: number, progressPct: number) => void;
    onAutoplayBlocked?: () => void;
}

export default function NaturalAudioPlayer({
    text,
    audioUrl,
    voice = "en-CA-LiamNeural",
    label = "Listen to Prompt",
    className = "",
    allowReplay,
    autoPlay = false,
    autoPlayDelayMs = 0,
    onEnded,
    onStartPlaying,
    onTimeUpdate,
    onAutoplayBlocked,
}: NaturalAudioPlayerProps) {
    const { examMode, activeLanguage } = usePlatform();
    const isFrench = activeLanguage === "fr" || voice.startsWith("fr-");

    // In simulation mode, enforce strict 1-play rule unless allowReplay is explicitly set to true
    const enforceOnePlay = allowReplay !== undefined ? !allowReplay : examMode === "simulation";

    const [loading, setLoading] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
    const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);

    const audioRef = useRef<HTMLAudioElement | null>(null);
    const speechIntervalRef = useRef<NodeJS.Timeout | null>(null);

    const isLocked = enforceOnePlay && hasPlayedOnce && !isPlaying;

    const stopAllPlayback = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            audioRef.current = null;
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
        }
        if (speechIntervalRef.current) {
            clearInterval(speechIntervalRef.current);
            speechIntervalRef.current = null;
        }
        setIsPlaying(false);
    }, []);

    const playWithWebSpeech = useCallback((textToSpeak: string) => {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
            console.warn("[NaturalAudioPlayer] SpeechSynthesis not available in this environment.");
            setLoading(false);
            onEnded?.();
            return;
        }

        try {
            window.speechSynthesis.cancel();
            const cleanText = (textToSpeak || "").trim();
            if (!cleanText) {
                setLoading(false);
                onEnded?.();
                return;
            }

            const utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.rate = 1.0;
            utterance.pitch = 1.0;
            utterance.lang = isFrench ? "fr-FR" : "en-US";

            const voices = window.speechSynthesis.getVoices();
            if (voices.length > 0) {
                const match = isFrench
                    ? voices.find((v) => v.lang.startsWith("fr"))
                    : voices.find((v) => v.lang === "en-US" || v.lang === "en-GB" || v.lang.startsWith("en"));
                if (match) utterance.voice = match;
            }

            // Estimate duration: ~2.2 words per second (130-140 WPM)
            const words = cleanText.split(/\s+/).filter(Boolean);
            const estDuration = Math.max(2.5, words.length / 2.2);
            let elapsed = 0;

            if (speechIntervalRef.current) {
                clearInterval(speechIntervalRef.current);
            }

            speechIntervalRef.current = setInterval(() => {
                elapsed += 0.2;
                const pct = Math.min(95, Math.round((elapsed / estDuration) * 100));
                onTimeUpdate?.(elapsed, estDuration, pct);
            }, 200);

            utterance.onstart = () => {
                setLoading(false);
                setIsPlaying(true);
                setIsAutoplayBlocked(false);
                onStartPlaying?.();
            };

            utterance.onend = () => {
                if (speechIntervalRef.current) {
                    clearInterval(speechIntervalRef.current);
                    speechIntervalRef.current = null;
                }
                setLoading(false);
                setIsPlaying(false);
                setHasPlayedOnce(true);
                onTimeUpdate?.(estDuration, estDuration, 100);
                onEnded?.();
            };

            utterance.onerror = (e) => {
                if (speechIntervalRef.current) {
                    clearInterval(speechIntervalRef.current);
                    speechIntervalRef.current = null;
                }
                setLoading(false);
                setIsPlaying(false);
                console.warn("[NaturalAudioPlayer] Web Speech Synthesis error:", e);
                if (e.error === "not-allowed") {
                    setIsAutoplayBlocked(true);
                    onAutoplayBlocked?.();
                } else {
                    onEnded?.();
                }
            };

            window.speechSynthesis.speak(utterance);
            setLoading(false);
            setIsPlaying(true);
            setIsAutoplayBlocked(false);
            onStartPlaying?.();
        } catch (err) {
            console.error("[NaturalAudioPlayer] Failed to invoke Web Speech Synthesis:", err);
            setLoading(false);
            onEnded?.();
        }
    }, [isFrench, onEnded, onStartPlaying, onTimeUpdate, onAutoplayBlocked]);

    const isAutoplayError = (err: any) => {
        if (!err) return false;
        const msg = String(err.message || err.name || err);
        return err.name === "NotAllowedError" || msg.includes("NotAllowedError") || msg.includes("interact");
    };

    const handlePlay = async () => {
        if (isLocked) return;

        // Stop if already playing
        if (isPlaying) {
            stopAllPlayback();
            return;
        }

        try {
            setLoading(true);

            const tryPlayAudioUrl = async (src: string): Promise<boolean> => {
                stopAllPlayback();

                const audio = new Audio(src);
                audioRef.current = audio;

                audio.ontimeupdate = () => {
                    if (audio.duration && !isNaN(audio.duration) && audio.duration > 0) {
                        const pct = Math.min(100, Math.round((audio.currentTime / audio.duration) * 100));
                        onTimeUpdate?.(audio.currentTime, audio.duration, pct);
                    }
                };

                audio.onended = () => {
                    setIsPlaying(false);
                    setHasPlayedOnce(true);
                    onTimeUpdate?.(audio.duration || 0, audio.duration || 0, 100);
                    onEnded?.();
                };

                try {
                    await audio.play();
                    setIsPlaying(true);
                    setIsAutoplayBlocked(false);
                    onStartPlaying?.();
                    return true;
                } catch (playErr: any) {
                    if (isAutoplayError(playErr)) {
                        setIsAutoplayBlocked(true);
                        onAutoplayBlocked?.();
                        throw playErr; // Browser blocked autoplay, stop and wait for user gesture
                    }
                    return false;
                }
            };

            // 1. Try provided audioUrl if available
            if (audioUrl) {
                try {
                    const played = await tryPlayAudioUrl(audioUrl);
                    if (played) {
                        setLoading(false);
                        return;
                    }
                } catch {
                    // Autoplay blocked by browser policy
                    setLoading(false);
                    return;
                }
            }

            // 2. Try TTS API endpoint
            try {
                const response = await fetch("/api/tts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ text, voice }),
                });

                if (response.ok) {
                    const blob = await response.blob();
                    const blobUrl = URL.createObjectURL(blob);
                    const played = await tryPlayAudioUrl(blobUrl);
                    if (played) {
                        setLoading(false);
                        return;
                    }
                }
            } catch (ttsErr: any) {
                if (isAutoplayError(ttsErr)) {
                    setIsAutoplayBlocked(true);
                    onAutoplayBlocked?.();
                    setLoading(false);
                    return;
                }
                console.warn("[NaturalAudioPlayer] TTS endpoint failed, falling back to Web Speech Synthesis:", ttsErr);
            }

            // 3. Fallback to native Web Speech Synthesis (TTS)
            playWithWebSpeech(text);
        } catch (err: any) {
            console.error("[NaturalAudioPlayer] Error:", err);
            if (isAutoplayError(err)) {
                setIsAutoplayBlocked(true);
                onAutoplayBlocked?.();
            } else if (!autoPlay) {
                // If native speech fails as well
                alert("Erreur lors du chargement de l'audio / Error loading exam audio");
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!autoPlay || hasPlayedOnce) return;
        const timer = setTimeout(() => {
            handlePlay();
        }, autoPlayDelayMs);
        return () => clearTimeout(timer);
    }, [autoPlay, autoPlayDelayMs, hasPlayedOnce]);

    useEffect(() => {
        return () => {
            stopAllPlayback();
        };
    }, [stopAllPlayback]);

    return (
        <button
            type="button"
            onClick={handlePlay}
            disabled={loading || isLocked}
            className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-semibold transition border select-none touch-manipulation ${
                isLocked
                    ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed dark:bg-slate-800/50 dark:text-slate-500 dark:border-slate-800"
                    : isAutoplayBlocked
                    ? "bg-amber-500 hover:bg-amber-600 text-slate-900 border-amber-600 ring-4 ring-amber-300 dark:ring-amber-500/50 animate-pulse font-bold shadow-md cursor-pointer"
                    : isPlaying
                    ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900 cursor-pointer"
                    : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700 cursor-pointer"
            } ${className}`}
        >
            {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
            ) : isLocked ? (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
            ) : isAutoplayBlocked ? (
                <Volume2 className="w-4 h-4 text-slate-900 animate-bounce" />
            ) : isPlaying ? (
                <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
                <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            )}
            <span>
                {loading
                    ? isFrench ? "Chargement..." : "Loading..."
                    : isLocked
                    ? isFrench ? "Écoute terminée (Limite 1 écoute)" : "Audio played (1-play limit)"
                    : isAutoplayBlocked
                    ? isFrench
                        ? "🔊 Cliquez pour écouter le sujet"
                        : "🔊 برای شروع و پخش صدا کلیک کنید (Click to listen)"
                    : isPlaying
                    ? isFrench ? "Arrêter" : "Stop"
                    : label}
            </span>
        </button>
    );
}
