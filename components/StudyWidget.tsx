"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { usePlatform } from "./PlatformContext";

export default function StudyWidget() {
  const {
    activeExam,
    examDate,
    setExamDate,
    dailyGoalMinutes,
    setDailyGoalMinutes,
    studiedMinutesToday,
    addStudiedMinutes,
    streakDays,
    isSettingsModalOpen,
    setIsSettingsModalOpen,
  } = usePlatform();

  const [activeLeaderboardTab, setActiveLeaderboardTab] = useState<
    "daily" | "weekly" | null
  >(null);

  const [draftDate, setDraftDate] = useState(examDate);
  const [draftGoal, setDraftGoal] = useState(String(dailyGoalMinutes));

  const [daysUntilExam, setDaysUntilExam] = useState<number>(45);

  React.useEffect(() => {
    if (!examDate) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(examDate);
    target.setHours(0, 0, 0, 0);
    const diffMs = target.getTime() - today.getTime();
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    setDaysUntilExam(Math.max(0, days));
  }, [examDate]);

  const progressPercentage = useMemo(() => {
    if (dailyGoalMinutes <= 0) return 0;
    return Math.min(
      100,
      Math.round((studiedMinutesToday / dailyGoalMinutes) * 100)
    );
  }, [studiedMinutesToday, dailyGoalMinutes]);

  // SVG Ring Constants
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (progressPercentage / 100) * circumference;

  const openModal = () => {
    setDraftDate(examDate);
    setDraftGoal(String(dailyGoalMinutes));
    setIsSettingsModalOpen(true);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftDate) setExamDate(draftDate);
    const parsedGoal = parseInt(draftGoal, 10);
    if (!isNaN(parsedGoal) && parsedGoal > 0) {
      setDailyGoalMinutes(parsedGoal);
    }
    setIsSettingsModalOpen(false);
  };

  return (
    <>
      <section
        aria-label="Study Progress Widget"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md p-5 sm:p-6 transition-colors"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Circular SVG Progress Ring for Daily Goal (هدف امروز) */}
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  stroke="currentColor"
                  strokeWidth="7"
                  fill="transparent"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  className="text-emerald-500 transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {studiedMinutesToday}m
                </span>
                <span className="text-[10px] text-slate-400">
                  / {dailyGoalMinutes}m
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  dir="rtl"
                  className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white"
                >
                  هدف امروز
                </span>
                <span className="text-xs font-semibold text-slate-400">
                  • Daily Study Goal
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {progressPercentage}% of your {activeExam} daily target
                completed
              </p>
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addStudiedMinutes(15)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                >
                  +15m Log Practice
                </button>
                <button
                  type="button"
                  onClick={openModal}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Configure exam_date and daily_goal_minutes"
                >
                  <span>⚙️ تنظیم هدف</span>
                </button>
                <Link
                  href="/calendar"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 transition"
                >
                  <span>📅 تقویم</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Center / Right Metrics: Days until Exam (Orange), Study Streak (Blue), Leaderboard Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 items-stretch">
            {/* Days Until Exam (روز تا آزمون - Orange) */}
            <div className="p-3.5 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/60 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-lg">⏳</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Countdown
                </span>
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-orange-600 dark:text-orange-400 leading-none">
                  {daysUntilExam}
                </div>
                <div
                  dir="rtl"
                  className="text-xs font-bold text-orange-900 dark:text-orange-200 mt-1"
                >
                  روز تا آزمون
                </div>
              </div>
            </div>

            {/* Study Streak (روز متوالی - Blue) */}
            <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-lg">🔥</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  Streak
                </span>
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-sky-600 dark:text-sky-400 leading-none">
                  {streakDays}
                </div>
                <div
                  dir="rtl"
                  className="text-xs font-bold text-sky-900 dark:text-sky-200 mt-1"
                >
                  روز متوالی
                </div>
              </div>
            </div>

            {/* Daily Leaderboard Badge (رتبه روز - Clickable) */}
            <button
              type="button"
              onClick={() =>
                setActiveLeaderboardTab(
                  activeLeaderboardTab === "daily" ? null : "daily"
                )
              }
              className={`p-3.5 rounded-xl border text-start flex flex-col justify-between transition cursor-pointer ${
                activeLeaderboardTab === "daily"
                  ? "bg-indigo-100 dark:bg-indigo-900/50 border-indigo-400 ring-2 ring-indigo-400/30"
                  : "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/80 dark:border-indigo-800/60 hover:bg-indigo-100/70"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-lg">🏆</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Daily Rank
                </span>
              </div>
              <div className="mt-2 w-full">
                <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300 leading-none">
                  #12
                </div>
                <div
                  dir="rtl"
                  className="text-xs font-bold text-indigo-950 dark:text-indigo-200 mt-1 text-end"
                >
                  رتبه روز
                </div>
              </div>
            </button>

            {/* Weekly Leaderboard Badge (رتبه هفته - Clickable) */}
            <div className="relative flex">
              <button
                type="button"
                onClick={() =>
                  setActiveLeaderboardTab(
                    activeLeaderboardTab === "weekly" ? null : "weekly"
                  )
                }
                className={`flex-1 p-3.5 rounded-xl border text-start flex flex-col justify-between transition cursor-pointer ${
                  activeLeaderboardTab === "weekly"
                    ? "bg-purple-100 dark:bg-purple-900/50 border-purple-400 ring-2 ring-purple-400/30"
                    : "bg-purple-50/70 dark:bg-purple-950/30 border-purple-200/80 dark:border-purple-800/60 hover:bg-purple-100/70"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-lg">👑</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                    Weekly Rank
                  </span>
                </div>
                <div className="mt-2 w-full">
                  <div className="text-2xl font-black text-purple-700 dark:text-purple-300 leading-none">
                    #5
                  </div>
                  <div
                    dir="rtl"
                    className="text-xs font-bold text-purple-950 dark:text-purple-200 mt-1 text-end"
                  >
                    رتبه هفته
                  </div>
                </div>
              </button>

              {/* Gear Icon Button for Study Settings */}
              <button
                type="button"
                onClick={openModal}
                aria-label="Open Study Settings Modal"
                title="تنظیم تاریخ آزمون و هدف روزانه"
                className="ms-2 p-2.5 self-start rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Leaderboard Panel when Daily/Weekly badge is clicked */}
        {activeLeaderboardTab && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                {activeLeaderboardTab === "daily"
                  ? "🏆 جدول رتبه‌بندی روزانه (Daily Leaderboard)"
                  : "👑 جدول رتبه‌بندی هفتگی (Weekly Leaderboard)"}
              </span>
              <span dir="rtl" className="text-xs text-slate-500">
                بر اساس زمان تمرین و نمرات شبیه‌ساز {activeExam}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 font-semibold">
                🥇 Sara M. — 140m (CLB 10)
              </span>
              <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold">
                🥈 Reza K. — 115m (CLB 9)
              </span>
              <span className="px-3 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 font-bold text-sky-700 dark:text-sky-300">
                ⭐ You — {studiedMinutesToday}m today
              </span>
              <Link
                href="/leaderboard"
                className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition"
              >
                Full Leaderboard →
              </Link>
              <button
                type="button"
                onClick={() => setActiveLeaderboardTab(null)}
                className="text-slate-400 hover:text-slate-600 font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Settings Modal (exam_date & daily_goal_minutes) */}
      {isSettingsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-settings-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-accent)] text-white flex items-center justify-between">
              <div>
                <h2 id="study-settings-title" className="font-bold text-base">
                  Study Goal &amp; Exam Settings
                </h2>
                <p dir="rtl" className="text-xs text-sky-100">
                  تنظیمات تاریخ آزمون و هدف مطالعه روزانه
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(false)}
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="p-6 space-y-5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="exam-date-input"
                    className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Exam Date (exam_date)
                  </label>
                  <span
                    dir="rtl"
                    className="text-xs font-semibold text-slate-500"
                  >
                    تاریخ آزمون ({activeExam})
                  </span>
                </div>
                <input
                  id="exam-date-input"
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="daily-goal-input"
                    className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Daily Goal Minutes (daily_goal_minutes)
                  </label>
                  <span
                    dir="rtl"
                    className="text-xs font-semibold text-slate-500"
                  >
                    هدف مطالعه روزانه (دقیقه)
                  </span>
                </div>
                <input
                  id="daily-goal-input"
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={draftGoal}
                  onChange={(e) => setDraftGoal(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                />
                <div className="flex gap-2 mt-2">
                  {[30, 60, 90, 120].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDraftGoal(String(preset))}
                      className="text-xs px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-950 text-slate-700 dark:text-slate-300 font-semibold transition cursor-pointer"
                    >
                      {preset}m
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel / انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  Save Settings / ذخیره تنظیمات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

