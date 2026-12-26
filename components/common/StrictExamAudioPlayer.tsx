"use client";

import React, { useState, useRef, useEffect } from "react";
import { Volume2, Loader2, Lock, ShieldAlert, CheckCircle2 } from "lucide-react";
import { AudioVoice } from "./NaturalAudioPlayer";
import { usePlatform } from "@/components/PlatformContext";

interface StrictExamAudioPlayerProps {
    textPrompt?: string;          // If synthesising prompt text via TTS
    audioSrc?: string;            // Or if direct audio file URL provided
    voice?: AudioVoice;
    lang?: "en" | "fr";
    label?: string;
    autoPlay?: boolean;
    paragon?: boolean;
    onPlaybackComplete?: () => void;
    onPlaybackError?: () => void;
    className?: string;
}

export default function StrictExamAudioPlayer({
    textPrompt,
    audioSrc,
    voice,
    lang,
    label,
    autoPlay = false,
    paragon = false,
    onPlaybackComplete,
    onPlaybackError,
    className = "",
}: StrictExamAudioPlayerProps) {
    const { activeLanguage } = usePlatform();
    const isFrench =
        lang === "fr"
            ? true
            : lang === "en"
            ? false
            : voice
            ? voice.toLowerCase().startsWith("fr")
            : activeLanguage === "fr";

    const resolvedVoice: AudioVoice =
        voice ?? (isFrench ? "fr-CA-JeanNeural" : "en-CA-LiamNeural");

    const copy = isFrench
        ? {
              defaultLabel: "Lancer l'écoute de l'enregistrement",
              badge: "Écoute unique • Règle officielle",
              locked: "Rediffusion et pause verrouillées",
              loading: "Chargement de la piste sonore...",
              playing: "Audio en cours de diffusion...",
              finished: "Écoute terminée. Veuillez répondre à la question ci-dessous.",
              error: "Erreur de chargement audio. Veuillez réessayer.",
          }
        : {
              defaultLabel: "Play Official Recording",
              badge: "Single Play • Official Rule",
              locked: "Replay & pause locked",
              loading: "Loading audio track...",
              playing: "Audio playing...",
              finished: "Playback complete. Please answer the questions.",
              error: "Audio load error. Please try again.",
          };

    const resolvedLabel = label || copy.defaultLabel;
    const [status, setStatus] = useState<"ready" | "loading" | "playing" | "finished" | "error">("ready");
    const [errorDetail, setErrorDetail] = useState<string>("");
    const [duration, setDuration] = useState<number>(0);
    const [currentTime, setCurrentTime] = useState<number>(0);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const autoStartedRef = useRef<boolean>(false);

    const handleStartPlayback = async (isAutoTrigger = false) => {
        if (status !== "ready" && status !== "error") return; // Strictest rule: can only start once (or retry after load error)

        try {
            setStatus("loading");
            setErrorDetail("");

            let url = audioSrc;
            if (!url && textPrompt) {
                const response = await fetch("/api/tts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ text: textPrompt, voice: resolvedVoice }),
                });

                if (!response.ok) throw new Error("Audio synthesis failed");
                const blob = await response.blob();
                url = URL.createObjectURL(blob);
            }

            if (!url) throw new Error("No audio source available");

            const audio = new Audio(url);
            audioRef.current = audio;

            audio.onloadedmetadata = () => {
                setDuration(audio.duration || 0);
            };

            audio.ontimeupdate = () => {
                setCurrentTime(audio.currentTime);
            };

            audio.onerror = () => {
                setStatus("error");
                setErrorDetail(copy.error);
            };

            audio.onended = () => {
                setStatus("finished");
                if (onPlaybackComplete) {
                    onPlaybackComplete();
                }
            };

            await audio.play();
            setStatus("playing");
        } catch (err: any) {
            console.error(err);
            // Only silently fall back to manual Play button on browser autoplay block (NotAllowedError)
            if (isAutoTrigger && err?.name === "NotAllowedError") {
                setStatus("ready");
                return;
            }
            setStatus("error");
            setErrorDetail(copy.error);
        }
    };

    // Official exam auto-play when enabled
    useEffect(() => {
        if (!autoPlay || autoStartedRef.current) return;
        if (!audioSrc && !textPrompt) return;
        autoStartedRef.current = true;
        const timer = setTimeout(() => {
            void handleStartPlayback(true);
        }, 250);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoPlay, audioSrc, textPrompt]);

    // Prevent any seeking, pause or manipulation while playing
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;

        const preventPause = () => {
            if (status === "playing" && !audio.ended) {
                audio.play().catch(() => {});
            }
        };

        audio.addEventListener("pause", preventPause);
        return () => {
            audio.removeEventListener("pause", preventPause);
        };
    }, [status]);

    // Stop playback cleanly if component unmounts
    useEffect(() => {
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current = null;
            }
        };
    }, []);

    const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
    const formatTime = (timeInSec: number) => {
        const m = Math.floor(timeInSec / 60);
        const s = Math.floor(timeInSec % 60);
        return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
    };

    if (paragon) {
        return (
            <div
                dir="ltr"
                className={`w-full max-w-[380px] mx-auto px-5 py-4 bg-[#dcdfe5] rounded-[8px] select-none flex items-center gap-5 ${className}`}
            >
                <div className="w-16 h-16 rounded-[6px] bg-[#f2f3f5] flex items-center justify-center shrink-0 border border-[#cfd4dc]">
                    {status === "finished" ? (
                        <span className="w-9 h-9 rounded-full bg-[#9aa3ad] text-white font-black text-xl inline-flex items-center justify-center font-serif">
                            i
                        </span>
                    ) : status === "loading" ? (
                        <Loader2 className="w-8 h-8 animate-spin text-[#53565a]" />
                    ) : (
                        <Volume2 className="w-9 h-9 text-[#7c848e]" />
                    )}
                </div>

                <div className="flex-1 min-w-0 space-y-2.5 text-center">
                    {status === "ready" && (
                        <button
                            type="button"
                            onClick={() => void handleStartPlayback(false)}
                            className="w-full py-2 px-3 bg-[#337ab7] hover:bg-[#286090] text-white border border-[#2e6da4] rounded-none text-xs font-bold cursor-pointer transition"
                        >
                            {resolvedLabel}
                        </button>
                    )}

                    {status === "loading" && (
                        <div className="text-[14px] font-medium text-[#333333]">
                            Loading audio...
                        </div>
                    )}

                    {status === "playing" && (
                        <>
                            <div className="flex items-center justify-between text-[13px] font-medium text-[#222222]">
                                <span>Playing...</span>
                                <span className="font-mono text-[12px] font-bold text-[#1d557e]">
                                    {formatTime(currentTime)} / {formatTime(duration)}
                                </span>
                            </div>
                            <div className="w-full h-3.5 bg-[#f2f2f2] border border-[#c6cbd1] overflow-hidden">
                                <div
                                    className="h-full bg-[#00b7e6] transition-all duration-300"
                                    style={{ width: `${progressPercent}%` }}
                                />
                            </div>
                        </>
                    )}

                    {status === "error" && (
                        <div className="space-y-2 text-center">
                            <div className="text-[12px] font-bold text-[#b91c1c]">
                                {errorDetail || copy.error}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => void handleStartPlayback(false)}
                                    className="px-3 py-1 bg-[#337ab7] hover:bg-[#286090] text-white text-[11px] font-bold cursor-pointer"
                                >
                                    Retry Audio
                                </button>
                                {(onPlaybackError || onPlaybackComplete) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStatus("finished");
                                            if (onPlaybackError) onPlaybackError();
                                            else if (onPlaybackComplete) onPlaybackComplete();
                                        }}
                                        className="px-3 py-1 bg-white hover:bg-slate-100 text-[#333333] border border-[#b8bec6] text-[11px] font-bold cursor-pointer"
                                    >
                                        Continue to Questions
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {status === "finished" && (
                        <div className="space-y-1">
                            <div className="text-[14px] font-medium text-[#222222]">
                                Click &quot;NEXT&quot; to continue.
                            </div>
                            {duration > 0 && (
                                <div className="font-mono text-[11px] text-[#53565a]">
                                    {formatTime(duration)} / {formatTime(duration)}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div
            className={`w-full max-w-xl mx-auto p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm select-none ${className}`}
            dir="ltr"
        >
            {/* Security Badge Banner */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded border border-amber-200 dark:border-amber-800/60">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{copy.badge}</span>
                </div>

                <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                    <Lock className="w-3 h-3" />
                    <span>{copy.locked}</span>
                </div>
            </div>

            {/* Playback Controls & Progress */}
            <div className="space-y-3">
                {status === "ready" && (
                    <button
                        type="button"
                        onClick={() => void handleStartPlayback(false)}
                        className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold transition shadow-sm active:scale-[0.99] cursor-pointer"
                    >
                        <Volume2 className="w-4 h-4" />
                        <span>{resolvedLabel}</span>
                    </button>
                )}

                {status === "loading" && (
                    <div className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-semibold">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                        <span>{copy.loading}</span>
                    </div>
                )}

                {status === "playing" && (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-300 font-medium">
                            <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold">
                                <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping" />
                                {copy.playing}
                            </span>
                            <span>
                                {formatTime(currentTime)} / {formatTime(duration)}
                            </span>
                        </div>

                        {/* Unseekable progress bar */}
                        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700">
                            <div
                                className="h-full bg-blue-600 transition-all duration-300"
                                style={{ width: `${progressPercent}%` }}
                            />
                        </div>
                    </div>
                )}

                {status === "finished" && (
                    <div className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 rounded-lg text-xs font-bold border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>{copy.finished}</span>
                    </div>
                )}
            </div>
        </div>
    );
}

