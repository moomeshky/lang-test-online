"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Mic,
  Square,
  Play,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

export type RecorderLanguage = "en" | "fr" | "fa";

export interface ExamAudioRecorderProps {
  exam?: string;
  language?: RecorderLanguage;
  isRecordingExternal?: boolean;
  hideManualStartButton?: boolean;
  autoStopSeconds?: number;
  maxDurationSeconds?: number;
  playStartTone?: boolean;
  silenceAutoStopSec?: number;
  onRecordingComplete?: (
    audioBlob: Blob,
    audioUrl: string,
    mimeType?: string,
    liveTranscript?: string,
    recordedSeconds?: number
  ) => void;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  onReset?: () => void;
  allowRetryRecording?: boolean;
  className?: string;
}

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

/**
 * پخش صدای بوق استاندارد شروع ضبط آزمون (Official Pearson/CELPIP 880Hz Beep Tone)
 */
export function playOfficialStartBeep(): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof window === "undefined") {
        resolve();
        return;
      }
      const AudioCtx = window.AudioContext
        ? window.AudioContext
        : (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
      if (!AudioCtx) {
        resolve();
        return;
      }

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 standard exam beep

      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.23);

      osc.onended = () => {
        ctx.close().catch(() => {});
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

async function convertBlobToWav(blob: Blob): Promise<Blob> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext
      ? window.AudioContext
      : (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
    const audioCtx = new AudioCtx({ sampleRate: 16000 });
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const numSamples = channelData.length;
    const sampleRate = audioBuffer.sampleRate;

    const wavBuffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(wavBuffer);

    const writeString = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + numSamples * 2, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, channelData[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }

    await audioCtx.close().catch(() => {});
    return new Blob([wavBuffer], { type: "audio/wav" });
  } catch {
    return blob;
  }
}

const RECORDER_TEXT: Record<
  RecorderLanguage,
  {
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
  }
> = {
  en: {
    micReady:
      "Microphone ready • Recording will start automatically after the beep",
    recordingNow: "RECORDING IN PROGRESS",
    recordedSuccess: "Response recorded successfully",
    startRecording: "Start Recording",
    stopRecording: "Stop Recording",
    listenResponse: "Listen to Response",
    pause: "Pause",
    recordAgain: "Record Again",
    errPermission:
      "Microphone access denied. Please allow microphone permission in your browser.",
    errNoDevice: "No microphone detected on this device.",
    errInit: "Could not initialize audio recording.",
  },
  fr: {
    micReady:
      "Microphone prêt • L'enregistrement commencera après le signal sonore",
    recordingNow: "ENREGISTREMENT EN COURS",
    recordedSuccess: "Réponse enregistrée avec succès",
    startRecording: "Commencer l'enregistrement",
    stopRecording: "Terminer la réponse",
    listenResponse: "Écouter la réponse",
    pause: "Pause",
    recordAgain: "Recommencer",
    errPermission:
      "Accès au microphone refusé. Veuillez autoriser l'accès au micro dans votre navigateur.",
    errNoDevice: "Aucun microphone détecté sur cet appareil.",
    errInit: "Impossible d'initialiser l'enregistrement audio.",
  },
  fa: {
    micReady: "میکروفون آماده است • ضبط پس از صدای بوق به صورت خودکار آغاز می‌شود",
    recordingNow: "در حال ضبط پاسخ صوتی",
    recordedSuccess: "پاسخ صوتی با موفقیت ضبط شد",
    startRecording: "شروع ضبط صدا",
    stopRecording: "توقف ضبط و ثبت پاسخ",
    listenResponse: "شنیدن پاسخ ضبط‌شده",
    pause: "توقف پخش",
    recordAgain: "ضبط مجدد",
    errPermission:
      "دسترسی به میکروفون داده نشد. لطفاً در مرورگر خود به میکروفون اجازه دسترسی بدهید.",
    errNoDevice: "هیچ میکروفونی در این دستگاه شناسایی نشد.",
    errInit: "امکان شروع ضبط صدا وجود ندارد.",
  },
};

function resolveLanguage(
  exam?: string,
  langProp?: RecorderLanguage
): RecorderLanguage {
  if (langProp) return langProp;
  if (!exam) return "en";
  const clean = exam.toLowerCase().replace(/[-_]/g, "");
  if (clean.includes("tcf")) return "fr";
  if (clean.includes("tef")) return "fr";
  return "en";
}

export default function ExamAudioRecorder({
  exam,
  language,
  isRecordingExternal,
  hideManualStartButton = false,
  autoStopSeconds,
  maxDurationSeconds,
  playStartTone = true,
  silenceAutoStopSec,
  onRecordingComplete,
  onStartRecording,
  onStopRecording,
  onReset,
  allowRetryRecording = true,
  className = "",
}: ExamAudioRecorderProps) {
  const lang = resolveLanguage(exam, language);
  const t = RECORDER_TEXT[lang];

  const hardCapSeconds = autoStopSeconds
    ? autoStopSeconds
    : maxDurationSeconds
    ? maxDurationSeconds
    : 90;

  const [status, setStatus] = useState<
    "idle" | "recording" | "recorded" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [autoStoppedBySilence, setAutoStoppedBySilence] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const silenceMonitorRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSpeechMsRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const startTimeMsRef = useRef<number>(0);
  const speechRecRef = useRef<any>(null);
  const liveTranscriptRef = useRef<string>("");

  const onStopRecordingRef = useRef(onStopRecording);
  const onStartRecordingRef = useRef(onStartRecording);
  const onRecordingCompleteRef = useRef(onRecordingComplete);

  useEffect(() => {
    onStopRecordingRef.current = onStopRecording;
    onStartRecordingRef.current = onStartRecording;
    onRecordingCompleteRef.current = onRecordingComplete;
  }, [onStopRecording, onStartRecording, onRecordingComplete]);

  const drawVisualizer = useCallback(() => {
    if (!analyserRef.current) return;
    if (!canvasRef.current) return;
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
      const barWidth = canvas.width / barCount - 2;
      const step = Math.floor(bufferLength / barCount);

      for (let i = 0; i < barCount; i++) {
        const value = dataArray[i * step] ? dataArray[i * step] : 0;
        const percent = value / 255;
        const barHeight = Math.max(3, percent * canvas.height);

        const x = i * (barWidth + 2);
        const y = canvas.height - barHeight;

        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, "#0f766e");
        gradient.addColorStop(0.7, "#14b8a6");
        gradient.addColorStop(1, "#f43f5e");

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, [2, 2, 0, 0]);
        ctx.fill();
      }
    };

    draw();
  }, []);

  const cleanupMediaResources = useCallback(() => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {}
      speechRecRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (
      audioContextRef.current &&
      audioContextRef.current.state !== "closed"
    ) {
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
    if (silenceMonitorRef.current) {
      clearInterval(silenceMonitorRef.current);
      silenceMonitorRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    const isRec =
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === "recording";
    const hasStream = streamRef.current !== null;
    cleanupMediaResources();
    if (isRec ? true : hasStream) {
      onStopRecordingRef.current?.();
    }
  }, [cleanupMediaResources]);

  const startRecording = useCallback(async () => {
    try {
      setErrorMessage("");
      setAutoStoppedBySilence(false);
      audioChunksRef.current = [];
      liveTranscriptRef.current = "";
      durationRef.current = 0;
      setRecordingDuration(0);

      // ۱. دریافت دسترسی میکروفون
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!isMountedRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = stream;

      // ۲. پخش صدای بیپ رسمی شروع ضبط (فقط وقتی playStartTone فعال باشد)
      if (playStartTone) {
        await playOfficialStartBeep();
      }

      startTimeMsRef.current = Date.now();

      // ۳. راه‌اندازی موتور تشخیص گفتار مرورگر به صورت موازی
      if (typeof window !== "undefined") {
        const SpeechRec = (window as any).SpeechRecognition
          ? (window as any).SpeechRecognition
          : (window as any).webkitSpeechRecognition;
        if (SpeechRec) {
          try {
            const recognition = new SpeechRec();
            recognition.continuous = true;
            recognition.interimResults = true;
            recognition.lang = lang === "fr" ? "fr-CA" : "en-US";

            let finalSegments = "";
            recognition.onresult = (event: any) => {
              let interim = "";
              for (let i = event.resultIndex; i < event.results.length; i++) {
                const text = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                  finalSegments += text + " ";
                } else {
                  interim += text;
                }
              }
              liveTranscriptRef.current = (finalSegments + interim).trim();
            };
            recognition.start();
            speechRecRef.current = recognition;
          } catch {}
        }
      }

      const AudioCtx = window.AudioContext
        ? window.AudioContext
        : (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mimeType = getPreferredCompressedAudioMimeType();
      const recorderOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 64000,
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

      mediaRecorder.onstop = async () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - startTimeMsRef.current) / 1000)
        );
        const finalDuration =
          durationRef.current > 0 ? durationRef.current : elapsedSec;
        setRecordingDuration(finalDuration);

        const rawMime = mimeType ? mimeType : "audio/webm";
        const rawBlob = new Blob(audioChunksRef.current, { type: rawMime });

        const wavBlob = await convertBlobToWav(rawBlob);
        const url = URL.createObjectURL(wavBlob);

        setAudioUrl(url);
        setStatus("recorded");

        if (onRecordingCompleteRef.current) {
          onRecordingCompleteRef.current(
            wavBlob,
            url,
            "audio/wav",
            liveTranscriptRef.current,
            finalDuration
          );
        }
      };

      mediaRecorder.start(250);
      setStatus("recording");
      onStartRecordingRef.current?.();

      timerIntervalRef.current = setInterval(() => {
        setRecordingDuration((prev) => {
          const next = prev + 1;
          durationRef.current = next;
          return next;
        });
      }, 1000);

      if (typeof silenceAutoStopSec === "number" && silenceAutoStopSec > 0) {
        const timeData = new Uint8Array(analyser.fftSize);
        lastSpeechMsRef.current = Date.now();
        silenceMonitorRef.current = setInterval(() => {
          if (
            !analyserRef.current ||
            !mediaRecorderRef.current ||
            mediaRecorderRef.current.state !== "recording"
          ) {
            return;
          }
          analyserRef.current.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          if (rms > 0.015) {
            lastSpeechMsRef.current = Date.now();
          } else if (Date.now() - lastSpeechMsRef.current >= silenceAutoStopSec * 1000) {
            setAutoStoppedBySilence(true);
            stopRecording();
          }
        }, 150);
      }

      drawVisualizer();
    } catch (err: unknown) {
      const name = (err as { name?: string }).name;
      if (name === "NotAllowedError" ? true : name === "PermissionDeniedError") {
        setErrorMessage(t.errPermission);
      } else if (
        name === "NotFoundError" ? true : name === "DevicesNotFoundError"
      ) {
        setErrorMessage(t.errNoDevice);
      } else {
        setErrorMessage(t.errInit);
      }
      setStatus("error");
    }
  }, [drawVisualizer, lang, playStartTone, silenceAutoStopSec, stopRecording, t]);

  const prevExternalRef = useRef<boolean | undefined>(false);
  useEffect(() => {
    const prev = prevExternalRef.current;
    prevExternalRef.current = isRecordingExternal;

    if (isRecordingExternal === true && prev !== true && status === "idle") {
      startRecording();
    } else if (
      isRecordingExternal === false &&
      prev === true &&
      status === "recording"
    ) {
      stopRecording();
    }
  }, [isRecordingExternal, status, startRecording, stopRecording]);

  useEffect(() => {
    if (recordingDuration >= hardCapSeconds && status === "recording") {
      stopRecording();
    }
  }, [hardCapSeconds, recordingDuration, status, stopRecording]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cleanupMediaResources();
    };
  }, [cleanupMediaResources]);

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
    liveTranscriptRef.current = "";
    durationRef.current = 0;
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
    <div
      className={`w-full max-w-md mx-auto p-3.5 bg-card rounded-xl border border-card-border shadow-2xs ${className}`}
    >
      <div className="flex flex-col items-center justify-center gap-2.5">
        {status === "recording" ? (
          <div className="w-full flex flex-col items-center gap-2">
            <div className="w-full bg-slate-950 rounded-lg p-2 flex items-center justify-center border border-slate-800">
              <canvas
                ref={canvasRef}
                width={280}
                height={44}
                className="w-full h-11"
              />
            </div>

            <div className="flex items-center gap-2 text-xs font-mono font-bold text-rose-600 dark:text-rose-400 animate-pulse">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              <span>
                {t.recordingNow} : {formatSeconds(recordingDuration)} /{" "}
                {formatSeconds(hardCapSeconds)}
              </span>
            </div>
          </div>
        ) : status === "recorded" ? (
          <div className="flex flex-col items-center gap-0.5 py-0.5 font-en">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {autoStoppedBySilence ? "Completed" : t.recordedSuccess} (
                {formatSeconds(recordingDuration)})
              </span>
            </div>
            {autoStoppedBySilence && silenceAutoStopSec && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Auto-stopped after {silenceAutoStopSec}s of silence
              </span>
            )}
          </div>
        ) : status === "error" ? (
          <div className="flex items-start gap-2 text-rose-600 dark:text-rose-400 text-xs p-2 bg-rose-500/10 rounded border border-rose-500/25">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-center text-xs text-text-muted py-1 font-medium font-en">
            <Mic className="w-3.5 h-3.5 text-primary animate-pulse" />
            <span>{t.micReady}</span>
          </div>
        )}

        {/* دکمه‌های کنترلی */}
        {(!hideManualStartButton ? true : status !== "idle") && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {status === "idle" && !hideManualStartButton && (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] bg-primary hover:opacity-95 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer font-en"
              >
                <Mic className="w-4 h-4" />
                <span>{t.startRecording}</span>
              </button>
            )}

            {status === "recording" && (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer font-en"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{t.stopRecording}</span>
              </button>
            )}

            {status === "recorded" && (
              <div className="flex flex-wrap items-center justify-center gap-2 font-en">
                <button
                  type="button"
                  onClick={togglePreview}
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-lg text-xs font-bold transition border select-none cursor-pointer ${
                    isPlayingPreview
                      ? "bg-primary text-white border-primary"
                      : "bg-surface hover:bg-surface/80 text-text-main border-card-border"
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

                {allowRetryRecording && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 min-h-[38px] text-xs font-semibold text-text-muted hover:text-text-main transition rounded-lg hover:bg-surface border border-transparent hover:border-card-border cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.recordAgain}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}