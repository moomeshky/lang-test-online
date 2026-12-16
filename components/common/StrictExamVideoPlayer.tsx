"use client";

import React, { useEffect, useRef, useState } from "react";
import { Video, Play, Lock, CheckCircle2, ShieldAlert } from "lucide-react";

interface StrictExamVideoPlayerProps {
  videoSrc: string;
  isSimulation: boolean;
  label?: string;
  autoPlay?: boolean;
  onPlaybackComplete?: () => void;
  className?: string;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function StrictExamVideoPlayer({
  videoSrc,
  isSimulation,
  label = "▶ پخش ویدیوی رسمی جلسه (Watch Once)",
  autoPlay = false,
  onPlaybackComplete,
  className = "",
}: StrictExamVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<"ready" | "playing" | "finished">("ready");
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    setStatus("ready");
    setDuration(0);
    setCurrentTime(0);
    const vid = videoRef.current;
    if (vid) {
      try {
        vid.pause();
        vid.currentTime = 0;
      } catch {
        // ignore reset errors
      }
    }
    if (autoPlay && isSimulation && vid) {
      const timer = setTimeout(() => {
        vid
          .play()
          .then(() => setStatus("playing"))
          .catch(() => {
            // Browser blocked autoplay; leave overlay Play button visible
          });
      }, 300);
      return () => {
        clearTimeout(timer);
        try {
          vid.pause();
        } catch {
          // ignore cleanup errors
        }
      };
    }

    return () => {
      if (vid) {
        try {
          vid.pause();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [videoSrc, isSimulation, autoPlay]);

  if (!isSimulation) {
    return (
      <div className={`space-y-2 ${className}`}>
        <video
          key={`${videoSrc}-practice`}
          controls
          playsInline
          preload="metadata"
          src={videoSrc}
          className="w-full rounded-xl bg-black aspect-video border border-slate-200 dark:border-slate-700"
        />
      </div>
    );
  }

  const handleStart = async () => {
    if (status !== "ready") return;
    const vid = videoRef.current;
    if (!vid) return;
    try {
      await vid.play();
      setStatus("playing");
    } catch (err) {
      console.error("Official video playback error:", err);
    }
  };

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 overflow-hidden shadow-xs ${className}`}
    >
      <div className="relative bg-black aspect-video">
        <video
          ref={videoRef}
          playsInline
          preload="metadata"
          src={videoSrc}
          controls={false}
          disablePictureInPicture
          controlsList="nodownload noplaybackrate nofullscreen"
          onLoadedMetadata={() => {
            if (videoRef.current) setDuration(videoRef.current.duration || 0);
          }}
          onTimeUpdate={() => {
            if (videoRef.current) setCurrentTime(videoRef.current.currentTime || 0);
          }}
          onEnded={() => {
            setStatus("finished");
            onPlaybackComplete?.();
          }}
          className="w-full h-full object-contain pointer-events-none select-none"
        />

        {status === "ready" && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg">
              <Video className="w-6 h-6" />
            </div>
            <p className="text-xs text-slate-200 max-w-sm leading-relaxed" dir="rtl">
              مطابق قوانین رسمی آزمون CELPIP، این ویدیو فقط <strong>یک بار</strong> قابل پخش است و امکان مکث یا عقب بردن آن وجود ندارد.
            </p>
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold shadow-md transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{label}</span>
            </button>
          </div>
        )}

        {status === "finished" && (
          <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center gap-2 p-4 text-center" dir="rtl">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-rose-400" />
              <span>ویدیو پخش شد — امکان پخش مجدد در حالت شبیه‌ساز رسمی وجود ندارد</span>
            </div>
          </div>
        )}
      </div>

      <div className="px-3.5 py-2.5 bg-slate-900 border-t border-slate-800 space-y-2" dir="rtl">
        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${
              status === "finished" ? "bg-emerald-500" : "bg-indigo-500"
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            {status === "playing" ? (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span>🔒 در حال پخش رسمی (یک‌مرتبه‌ای)</span>
              </>
            ) : status === "finished" ? (
              <>
                <Lock className="w-3 h-3 text-emerald-400" />
                <span>پخش تکمیل شد</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-3 h-3 text-amber-400" />
                <span>آماده پخش (تک‌پخش رسمی)</span>
              </>
            )}
          </span>
          <span dir="ltr" className="font-mono text-slate-400">
            {formatClock(currentTime)} / {formatClock(duration)}
          </span>
        </div>
      </div>
    </div>
  );
}
