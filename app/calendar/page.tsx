"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePlatform } from "@/components/PlatformContext";

export default function StudyCalendarPage() {
  const {
    activeExam,
    examDate,
    setExamDate,
    dailyGoalMinutes,
    setDailyGoalMinutes,
    studiedMinutesToday,
    addStudiedMinutes,
    streakDays,
  } = usePlatform();

  const [sessionTask, setSessionTask] = useState("Writing Task 1 Simulation");
  const [sessionMinutes, setSessionMinutes] = useState(25);
  const [loggedSessions, setLoggedSessions] = useState([
    {
      id: "s-1",
      title: "High-Frequency Topic Practice & AI Evaluation",
      minutes: 30,
      day: "Today",
    },
    {
      id: "s-2",
      title: "Anki SRS Mistake Notebook Review (18 Cards)",
      minutes: 15,
      day: "Yesterday",
    },
  ]);

  const handleLogSession = (e: React.FormEvent) => {
    e.preventDefault();
    addStudiedMinutes(sessionMinutes);
    setLoggedSessions((prev) => [
      {
        id: `s-${Date.now()}`,
        title: sessionTask,
        minutes: sessionMinutes,
        day: "Just now",
      },
      ...prev,
    ]);
  };

  // Sample 28-day study consistency grid
  const daysGrid = Array.from({ length: 28 }, (_, i) => {
    const dayNum = i + 1;
    const isStudied = i % 3 !== 0 || i > 20;
    const intensity = i > 21 ? "high" : isStudied ? "med" : "none";
    return { dayNum, intensity };
  });

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/dashboard"
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            ← Dashboard (داشبورد)
          </Link>
          <span>/</span>
          <span className="font-extrabold text-slate-900 dark:text-white">
            Study Calendar &amp; Daily Goal Tracker (تقویم مطالعه)
          </span>
        </div>
      </div>

      {/* Header */}
      <section className="rounded-3xl bg-gradient-to-r from-teal-700 via-[#1e3c72] to-slate-900 text-white p-6 sm:p-8 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-white/15">
            📅 {activeExam} Study Planner
          </span>
          <h1 className="text-2xl sm:text-3xl font-black">
            Study Calendar &amp; Daily Goal Tracker
          </h1>
          <p dir="rtl" className="text-sm text-teal-100 font-medium">
            برنامه‌ریزی روزانه تا روز آزمون، ثبت جلسات تمرین و حفظ پیوستگی مطالعه
            ({streakDays} روز متوالی).
          </p>
        </div>

        <div className="flex items-center gap-4 bg-white/10 border border-white/20 rounded-2xl p-4">
          <div className="text-center px-3">
            <div className="text-2xl font-black text-amber-300">
              {studiedMinutesToday}m
            </div>
            <div className="text-[11px] text-sky-100">Studied Today</div>
          </div>
          <div className="h-8 w-px bg-white/20" />
          <div className="text-center px-3">
            <div className="text-2xl font-black text-emerald-300">
              {dailyGoalMinutes}m
            </div>
            <div className="text-[11px] text-sky-100">Daily Target</div>
          </div>
          <div className="h-8 w-px bg-white/20" />
          <div className="text-center px-3">
            <div className="text-2xl font-black text-sky-300">
              🔥 {streakDays}
            </div>
            <div className="text-[11px] text-sky-100">Day Streak</div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 28-Day Consistency Heatmap */}
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Monthly Study Consistency Grid
            </h2>
            <span dir="rtl" className="text-xs font-bold text-emerald-600">
              نمودار پیوستگی مطالعه ماهانه
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2.5">
            {daysGrid.map((d) => (
              <div
                key={d.dayNum}
                className={`p-3 rounded-xl border text-center transition ${
                  d.intensity === "high"
                    ? "bg-emerald-500 text-white border-emerald-600 font-extrabold"
                    : d.intensity === "med"
                      ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 font-bold"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700"
                }`}
              >
                <div className="text-xs">Day {d.dayNum}</div>
                <div className="text-[10px] mt-0.5">
                  {d.intensity === "high"
                    ? "60m ✓"
                    : d.intensity === "med"
                      ? "30m"
                      : "—"}
                </div>
              </div>
            ))}
          </div>

          {/* Recent Study Sessions */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Recent Logged Study Sessions
            </h3>
            {loggedSessions.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
              >
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {s.title}
                </span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  +{s.minutes} mins ({s.day})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Goal Settings & Session Logger */}
        <div className="space-y-6">
          <form
            onSubmit={handleLogSession}
            dir="rtl"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-end"
          >
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              ⏱️ ثبت جلسه تمرین جدید
            </h2>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                بخش تمرین شده
              </label>
              <input
                type="text"
                dir="ltr"
                value={sessionTask}
                onChange={(e) => setSessionTask(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-start"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                مدت زمان مطالعه (دقیقه)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={sessionMinutes}
                onChange={(e) =>
                  setSessionMinutes(parseInt(e.target.value, 10) || 15)
                }
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs cursor-pointer"
            >
              + افزودن به زمان مطالعه امروز
            </button>
          </form>

          <div
            dir="rtl"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-end"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              ⚙️ تنظیم تاریخ آزمون و هدف روزانه
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                تاریخ آزمون ({activeExam})
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                هدف روزانه (دقیقه)
              </label>
              <input
                type="number"
                min={10}
                max={480}
                value={dailyGoalMinutes}
                onChange={(e) =>
                  setDailyGoalMinutes(parseInt(e.target.value, 10) || 60)
                }
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

