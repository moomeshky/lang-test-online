"use client";

import React, { useEffect } from "react";
import { X, Award, Clock, FileText, CheckCircle2 } from "lucide-react";
import type { PracticeSubmissionRecord } from "@/lib/submissionsRepo";
import WritingFeedbackCard from "@/components/practice/WritingFeedbackCard";
import SpeakingFeedbackCard from "@/components/practice/SpeakingFeedbackCard";
import type { WritingEvaluationResponse } from "@/app/api/ai/evaluate-writing/route";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";

interface SubmissionFeedbackModalProps {
  submission: PracticeSubmissionRecord | null;
  onClose: () => void;
}

export default function SubmissionFeedbackModal({
  submission,
  onClose,
}: SubmissionFeedbackModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (submission) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "auto";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [submission, onClose]);

  if (!submission) return null;

  const fb = submission.feedback_data || {};
  const isWriting = submission.skill === "writing";
  const isSpeaking = submission.skill === "speaking";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden z-10 max-h-[92vh] flex flex-col">
        {/* Modal Top Close Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-xs shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">
              {isWriting ? "✍️" : isSpeaking ? "🎙️" : "📝"}
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>کارنامه و جزئیات ارزیابی هوش مصنوعی</span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono font-bold uppercase">
                  {submission.exam.replace("_", " ")}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ثبت‌شده در {new Date(submission.created_at || "").toLocaleDateString("fa-IR")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition cursor-pointer"
            title="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6">
          {isWriting && (
            <WritingFeedbackCard
              userText={submission.user_response_text}
              isLoading={false}
              evaluation={{
                overall_score: submission.overall_score,
                max_score: submission.exam.includes("pte") ? 90 : 12,
                estimated_clb_or_nclb: submission.benchmark_level || "CLB 8",
                sub_scores: submission.sub_scores || [],
                strengths: fb.strengths || [],
                weaknesses: fb.weaknesses || [],
                in_line_corrections: fb.in_line_corrections || [],
                model_rewrite_clb9: fb.model_rewrite || "",
                notes: fb.notes,
                is_fallback: fb.is_fallback,
                submission_id: submission.id,
              }}
            />
          )}

          {isSpeaking && (
            <SpeakingFeedbackCard
              transcript={submission.user_response_text}
              wpm={fb.wpm || 125}
              pauseCount={fb.pause_count || 0}
              durationSeconds={fb.duration || 60}
              exam={submission.exam}
              taskTitle={submission.task_id}
              onClose={onClose}
              evaluation={{
                overall_score: submission.overall_score,
                max_score: submission.exam.includes("pte") ? 90 : 12,
                estimated_benchmark: submission.benchmark_level || "CLB 8",
                fluency_analysis: fb.fluency_analysis || {
                  wpm_status: "optimal",
                  pause_feedback: "تحلیل تسلط صوتی محاسبه شد.",
                  hesitation_notes: "",
                },
                sub_scores: submission.sub_scores || [],
                speech_errors: fb.speech_errors || [],
                strengths: fb.strengths || [],
                areas_for_improvement: fb.areas_for_improvement || [],
                model_answer_transcript: fb.model_rewrite || "",
                is_fallback: fb.is_fallback,
                submission_id: submission.id,
              }}
            />
          )}

          {!isWriting && !isSpeaking && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-center">
              <Award className="w-12 h-12 text-indigo-500 mx-auto" />
              <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                کارنامه مهارت {submission.skill}
              </h4>
              <div className="text-2xl font-black text-indigo-600 font-mono">
                نمره: {submission.overall_score} ({submission.benchmark_level})
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                تسک: {submission.task_id}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
