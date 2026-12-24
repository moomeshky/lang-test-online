"use client";

import React, { useEffect, useRef, useState } from "react";
import { Video, Play, Lock, CheckCircle2, ShieldAlert } from "lucide-react";

interface StrictExamVideoPlayerProps {
  videoSrc: string;
  isSimulation: boolean;
  label?: string;
  autoPlay?: boolean;
  onPlayStart?: () => void;
  onDurationKnown?: (durationSeconds: number) => void;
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
  onPlayStart,
  onDurationKnown,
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
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              onDurationKnown?.(Math.ceil(dur));
            }
          }}
          onPlay={() => onPlayStart?.()}
          onEnded={() => onPlaybackComplete?.()}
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
      dir="ltr"
      className={`border border-[#c6cbd1] bg-black overflow-hidden shadow-xs ${className}`}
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
          <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="w-12 h-12 rounded-md bg-[#337ab7] text-white flex items-center justify-center shadow-lg">
              <Video className="w-6 h-6" />
            </div>
            <p className="text-xs text-white/90 max-w-sm leading-relaxed font-en">
              You will watch this video only <strong>once</strong>. Pause and rewind are disabled.
            </p>
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-2 px-5 py-2 bg-[#337ab7] hover:bg-[#286090] border border-[#2e6da4] text-white text-xs font-bold transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Video</span>
            </button>
          </div>
        )}

        {status === "finished" && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#00b7e6]" />
            <div className="text-xs sm:text-sm font-bold text-white font-en flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#00b7e6]" />
              <span>Video complete — Click &quot;NEXT&quot; to continue.</span>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-2.5 bg-[#dcdfe5] border-t border-[#c6cbd1] space-y-1.5">
        <div className="flex items-center justify-between text-[12px] text-[#222222] font-en">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            {status === "playing" ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#00b7e6] animate-pulse" />
                <span>Playing...</span>
              </>
            ) : status === "finished" ? (
              <>
                <Lock className="w-3.5 h-3.5 text-[#1d557e]" />
                <span>Playback complete</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5 text-[#1d557e]" />
                <span>Ready to play</span>
              </>
            )}
          </span>
          <span className="font-mono font-bold text-[#1d557e]">
            {formatClock(currentTime)} / {formatClock(duration)}
          </span>
        </div>

        <div className="w-full h-3 bg-[#f2f2f2] border border-[#c6cbd1] overflow-hidden">
          <div
            className="h-full bg-[#00b7e6] transition-all duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
