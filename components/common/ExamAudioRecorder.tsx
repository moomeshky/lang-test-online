"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Square, Play, RotateCcw, Volume2, AlertCircle, CheckCircle2 } from "lucide-react";

export type RecorderLanguage = "en" | "fr" | "fa";

export interface ExamAudioRecorderProps {
    exam?: string;                 // 'celpip' | 'pte-core' | 'pte' | 'tcf-canada' | 'tcf' | 'tef-canada' | 'tef'
    language?: RecorderLanguage;   // Explicit language override ('en' | 'fr' | 'fa')
    isRecordingExternal?: boolean; // Controlled externally (e.g. when timer switches from prep to recording)
    autoStopSeconds?: number;      // Auto-stop after N seconds (e.g., 60s, 90s)
    maxDurationSeconds?: number;   // Hard cap matching task limit (defaults to autoStopSeconds or 90s/120s)
    onRecordingComplete?: (audioBlob: Blob, audioUrl: string, mimeType?: string) => void;
    onStartRecording?: () => void;
    onStopRecording?: () => void;
    onReset?: () => void;
    className?: string;
}

/**
 * High-efficiency browser audio compression MIME type selector.
 * Prioritizes modern low-bitrate speech codecs:
 * 1) audio/webm;codecs=opus
 * 2) audio/ogg;codecs=opus
 * 3) audio/mp4
 */
export function getPreferredCompressedAudioMimeType(): string {
    if (typeof MediaRecorder === "undefined") return "";
    const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
        "audio/webm",
    ];

    for (const type of preferredTypes) {
        if (MediaRecorder.isTypeSupported(type)) {
            return type;
        }
    }
    return "";
}

const RECORDER_TEXT: Record<RecorderLanguage, {
    micReady: string;
    recordingNow: string;
    recordedSuccess: string;
    startRecording: string;
    stopRecording: string;
    listenResponse: string;
    pause: string;
    recordAgain: string;
    errPermission: string;
    errNoDevice: string;
    errInit: string;
}> = {
    en: {
        micReady: "Microphone ready for speaking test",
        recordingNow: "RECORDING IN PROGRESS",
        recordedSuccess: "Response recorded successfully",
        startRecording: "Start Recording",
        stopRecording: "Stop Recording",
        listenResponse: "Listen to Response",
        pause: "Pause",
        recordAgain: "Record Again",
        errPermission: "Microphone access denied. Please allow microphone permission in your browser.",
        errNoDevice: "No microphone detected on this device.",
        errInit: "Could not initialize audio recording.",
    },
    fr: {
        micReady: "Microphone prêt pour l'épreuve orale",
        recordingNow: "ENREGISTREMENT EN COURS",
        recordedSuccess: "Réponse enregistrée avec succès",
        startRecording: "Commencer l'enregistrement",
        stopRecording: "Terminer la réponse",
        listenResponse: "Écouter la réponse",
        pause: "Pause",
        recordAgain: "Recommencer",
        errPermission: "Accès au microphone refusé. Veuillez autoriser l'accès au micro dans votre navigateur.",
        errNoDevice: "Aucun microphone détecté sur cet appareil.",
        errInit: "Impossible d'initialiser l'enregistrement audio.",
    },
    fa: {
        micReady: "میکروفون آماده برای آزمون گفتاری",
        recordingNow: "در حال ضبط پاسخ صوتی",
        recordedSuccess: "پاسخ صوتی با موفقیت ضبط شد",
        startRecording: "شروع ضبط صدا",
        stopRecording: "توقف ضبط و ثبت پاسخ",
        listenResponse: "شنیدن پاسخ ضبط‌شده",
        pause: "توقف پخش",
        recordAgain: "ضبط مجدد",
        errPermission: "دسترسی به میکروفون داده نشد. لطفاً در مرورگر خود به میکروفون اجازه دسترسی بدهید.",
        errNoDevice: "هیچ میکروفونی در این دستگاه شناسایی نشد.",
        errInit: "امکان شروع ضبط صدا وجود ندارد.",
    },
};

function resolveLanguage(exam?: string, langProp?: RecorderLanguage): RecorderLanguage {
    if (langProp) return langProp;
    if (!exam) return "en";
    const clean = exam.toLowerCase().replace(/[-_]/g, "");
    if (clean.includes("tcf") || clean.includes("tef")) {
        return "fr";
    }
    return "en";
}

export default function ExamAudioRecorder({
    exam,
    language,
    isRecordingExternal,
    autoStopSeconds,
    maxDurationSeconds,
    onRecordingComplete,
    onStartRecording,
    onStopRecording,
    onReset,
    className = "",
}: ExamAudioRecorderProps) {
    const lang = resolveLanguage(exam, language);
    const t = RECORDER_TEXT[lang];

    // Hard recording duration cap matching task limit (e.g., auto-stop at 90s or 120s)
    const hardCapSeconds = autoStopSeconds || maxDurationSeconds || 90;

    const [status, setStatus] = useState<"idle" | "recording" | "recorded" | "error">("idle");
    const [errorMessage, setErrorMessage] = useState<string>("");
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [isPlayingPreview, setIsPlayingPreview] = useState(false);
    const [recordingDuration, setRecordingDuration] = useState(0);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    const previewAudioRef = useRef<HTMLAudioElement | null>(null);
    const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

    const onStopRecordingRef = useRef(onStopRecording);
    const onStartRecordingRef = useRef(onStartRecording);
    const onRecordingCompleteRef = useRef(onRecordingComplete);

    useEffect(() => {
        onStopRecordingRef.current = onStopRecording;
        onStartRecordingRef.current = onStartRecording;
        onRecordingCompleteRef.current = onRecordingComplete;
    }, [onStopRecording, onStartRecording, onRecordingComplete]);

    // Audio Visualizer loop
    const drawVisualizer = useCallback(() => {
        if (!analyserRef.current || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const analyser = analyserRef.current;
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const draw = () => {
            animationFrameRef.current = requestAnimationFrame(draw);
            analyser.getByteFrequencyData(dataArray);

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const barCount = 28;
            const barWidth = (canvas.width / barCount) - 2;
            const step = Math.floor(bufferLength / barCount);

            for (let i = 0; i < barCount; i++) {
                const value = dataArray[i * step] || 0;
                const percent = value / 255;
                const barHeight = Math.max(3, percent * canvas.height);

                const x = i * (barWidth + 2);
                const y = canvas.height - barHeight;

                // Gradient from primary to red/warning when peaking
                const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
                gradient.addColorStop(0, "#2563eb");
                gradient.addColorStop(0.7, "#3b82f6");
                gradient.addColorStop(1, "#ef4444");

                ctx.fillStyle = gradient;
                ctx.beginPath();
                ctx.roundRect(x, y, barWidth, barHeight, [2, 2, 0, 0]);
                ctx.fill();
            }
        };

        draw();
    }, []);

    const cleanupMediaResources = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
            try {
                mediaRecorderRef.current.stop();
            } catch {}
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        if (audioContextRef.current && audioContextRef.current.state !== "closed") {
            audioContextRef.current.close().catch(() => {});
            audioContextRef.current = null;
        }
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
        }
        if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
        }
    }, []);

    const stopRecording = useCallback(() => {
        const wasRecording =
            (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") ||
            streamRef.current !== null;
        cleanupMediaResources();
        if (wasRecording) {
            onStopRecordingRef.current?.();
        }
    }, [cleanupMediaResources]);

    const startRecording = useCallback(async () => {
        try {
            setErrorMessage("");
            audioChunksRef.current = [];
            setRecordingDuration(0);

            // Request microphone access with mono channel constraints for optimized compression
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1, // Mono speech channel produces minimal file size
                    sampleRate: 16000,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });

            streamRef.current = stream;

            // Setup Web Audio Analyser for live visualizer
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const audioCtx = new AudioCtx();
            audioContextRef.current = audioCtx;

            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.8;
            source.connect(analyser);
            analyserRef.current = analyser;

            // MediaRecorder setup: High-efficiency browser compression with 32kbps mono
            // Target MIME types in order of preference:
            // 1) audio/webm;codecs=opus  2) audio/ogg;codecs=opus  3) audio/mp4
            const mimeType = getPreferredCompressedAudioMimeType();
            const recorderOptions: MediaRecorderOptions = {
                audioBitsPerSecond: 32000, // 32 kbps mono keeps file size under 300KB per minute
            };
            if (mimeType) {
                recorderOptions.mimeType = mimeType;
            }

            const mediaRecorder = new MediaRecorder(stream, recorderOptions);
            mediaRecorderRef.current = mediaRecorder;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const finalMime = mimeType || "audio/webm";
                const blob = new Blob(audioChunksRef.current, {
                    type: finalMime,
                });
                const url = URL.createObjectURL(blob);
                setAudioBlob(blob);
                setAudioUrl(url);
                setStatus("recorded");
                if (onRecordingCompleteRef.current) {
                    onRecordingCompleteRef.current(blob, url, finalMime);
                }
            };

            mediaRecorder.start(250); // Slice every 250ms
            setStatus("recording");
            onStartRecordingRef.current?.();

            // Start timer
            timerIntervalRef.current = setInterval(() => {
                setRecordingDuration((prev) => prev + 1);
            }, 1000);

            // Start visualizer
            drawVisualizer();
        } catch (err: unknown) {
            console.error("Microphone access error:", err);
            const name = (err as { name?: string }).name;
            if (name === "NotAllowedError" || name === "PermissionDeniedError") {
                setErrorMessage(t.errPermission);
            } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
                setErrorMessage(t.errNoDevice);
            } else {
                setErrorMessage(t.errInit);
            }
            setStatus("error");
        }
    }, [drawVisualizer, t]);

    // Handle external recording control (e.g. from parent exam phase)
    const prevExternalRef = useRef<boolean | undefined>(false);
    useEffect(() => {
        const prev = prevExternalRef.current;
        prevExternalRef.current = isRecordingExternal;

        if (isRecordingExternal === true && prev !== true && status === "idle") {
            startRecording();
        } else if (isRecordingExternal === false && prev === true && status === "recording") {
            stopRecording();
        }
    }, [isRecordingExternal, status, startRecording, stopRecording]);

    // Hard recording duration cap matching the task limit (e.g. 90s or 120s auto-stop)
    useEffect(() => {
        if (recordingDuration >= hardCapSeconds && status === "recording") {
            stopRecording();
        }
    }, [hardCapSeconds, recordingDuration, status, stopRecording]);

    // Cleanup on unmount only (does not trigger parent onStopRecording state transition)
    useEffect(() => {
        return () => {
            cleanupMediaResources();
        };
    }, [cleanupMediaResources]);

    // Playback preview control
    const togglePreview = () => {
        if (!audioUrl) return;

        if (isPlayingPreview && previewAudioRef.current) {
            previewAudioRef.current.pause();
            previewAudioRef.current.currentTime = 0;
            setIsPlayingPreview(false);
        } else {
            const audio = new Audio(audioUrl);
            previewAudioRef.current = audio;
            audio.onended = () => setIsPlayingPreview(false);
            audio.play();
            setIsPlayingPreview(true);
        }
    };

    const handleReset = () => {
        if (previewAudioRef.current) {
            previewAudioRef.current.pause();
        }
        setIsPlayingPreview(false);
        setAudioUrl(null);
        setAudioBlob(null);
        setRecordingDuration(0);
        setStatus("idle");
        onReset?.();
    };

    const formatSeconds = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
    };

    return (
        <div className={`w-full max-w-md mx-auto p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs ${className}`}>
            {/* Visualizer & Mic status */}
            <div className="flex flex-col items-center justify-center gap-3">
                {status === "recording" ? (
                    <div className="w-full flex flex-col items-center gap-2">
                        {/* Live Frequency Waveform Canvas */}
                        <div className="w-full bg-slate-950 rounded-lg p-2 flex items-center justify-center border border-slate-800">
                            <canvas
                                ref={canvasRef}
                                width={280}
                                height={48}
                                className="w-full h-12"
                            />
                        </div>

                        <div className="flex items-center gap-2 text-xs font-mono font-bold text-red-600 dark:text-red-400 animate-pulse">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                            <span>{t.recordingNow} : {formatSeconds(recordingDuration)} / {formatSeconds(hardCapSeconds)}</span>
                        </div>
                    </div>
                ) : status === "recorded" ? (
                    <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-semibold py-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t.recordedSuccess} ({formatSeconds(recordingDuration)})</span>
                    </div>
                ) : status === "error" ? (
                    <div className="flex items-start gap-2 text-rose-600 dark:text-rose-400 text-xs p-2 bg-rose-50 dark:bg-rose-950/40 rounded border border-rose-200 dark:border-rose-900">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                    </div>
                ) : (
                    <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-1 font-medium">
                        {t.micReady}
                    </div>
                )}

                {/* Control Action Buttons */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {status === "idle" && (
                        <button
                            type="button"
                            onClick={startRecording}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition shadow-xs active:scale-95 cursor-pointer touch-manipulation"
                        >
                            <Mic className="w-4 h-4" />
                            <span>{t.startRecording}</span>
                        </button>
                    )}

                    {status === "recording" && (
                        <button
                            type="button"
                            onClick={stopRecording}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition shadow-xs active:scale-95 cursor-pointer touch-manipulation"
                        >
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>{t.stopRecording}</span>
                        </button>
                    )}

                    {status === "recorded" && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                                type="button"
                                onClick={togglePreview}
                                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-bold transition border select-none cursor-pointer touch-manipulation ${
                                    isPlayingPreview
                                        ? "bg-blue-600 text-white border-blue-600"
                                        : "bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700"
                                }`}
                            >
                                {isPlayingPreview ? (
                                    <>
                                        <Square className="w-3.5 h-3.5 fill-current" />
                                        <span>{t.pause}</span>
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-3.5 h-3.5 fill-current" />
                                        <span>{t.listenResponse}</span>
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={handleReset}
                                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer touch-manipulation"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>{t.recordAgain}</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
