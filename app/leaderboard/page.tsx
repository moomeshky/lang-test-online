"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePlatform } from "@/components/PlatformContext";

export default function LeaderboardPage() {
  const { activeExam, studiedMinutesToday, streakDays } = usePlatform();
  const [period, setPeriod] = useState<"daily" | "weekly">("daily");

  const candidates = [
    {
      rank: 1,
      name: "Nima R.",
      exam: "TCF Canada",
      target: "NCLC 9",
      minutes: period === "daily" ? 145 : 890,
      streak: 34,
      essays: 28,
    },
    {
      rank: 2,
      name: "Parisa K.",
      exam: "CELPIP",
      target: "CLB 10",
      minutes: period === "daily" ? 130 : 810,
      streak: 21,
      essays: 24,
    },
    {
      rank: 3,
      name: "Arash M.",
      exam: "TEF Canada",
      target: "NCLC 8",
      minutes: period === "daily" ? 115 : 740,
      streak: 19,
      essays: 19,
    },
    {
      rank: 4,
      name: "Mahsa T.",
      exam: "PTE Core",
      target: "CLB 9",
      minutes: period === "daily" ? 95 : 680,
      streak: 14,
      essays: 16,
    },
    {
      rank: 5,
      name: "You (Candidate)",
      exam: activeExam,
      target: activeExam === "TCF" || activeExam === "TEF" ? "NCLC 7+" : "CLB 9+",
      minutes:
        period === "daily"
          ? Math.max(studiedMinutesToday, 45)
          : 420 + studiedMinutesToday,
      streak: streakDays,
      essays: 12,
      isCurrentUser: true,
    },
  ];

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
            Daily &amp; Weekly Leaderboard (جدول رتبه‌بندی داوطلبان)
          </span>
        </div>
      </div>

      {/* Header */}
      <section className="rounded-3xl bg-gradient-to-r from-indigo-900 via-[#1e3c72] to-purple-900 text-white p-6 sm:p-8 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-white/15">
            🏆 Community Rankings
          </span>
          <h1 className="text-2xl sm:text-3xl font-black">
            Daily &amp; Weekly Candidate Leaderboard
          </h1>
          <p dir="rtl" className="text-sm text-indigo-100 font-medium">
            رتبه‌بندی داوطلبان برتر بر اساس دقایق مطالعه، پیوستگی روزانه و تعداد
            رایتینگ‌های تصحیح شده با هوش مصنوعی.
          </p>
        </div>

        <div className="inline-flex bg-black/30 p-1 rounded-2xl border border-white/15 self-start sm:self-center">
          <button
            type="button"
            onClick={() => setPeriod("daily")}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              period === "daily"
                ? "bg-white text-slate-950"
                : "text-white/80 hover:text-white"
            }`}
          >
            🏆 رتبه روزانه (Daily)
          </button>
          <button
            type="button"
            onClick={() => setPeriod("weekly")}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              period === "weekly"
                ? "bg-white text-slate-950"
                : "text-white/80 hover:text-white"
            }`}
          >
            👑 رتبه هفتگی (Weekly)
          </button>
        </div>
      </section>

      {/* Leaderboard Table */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {candidates.map((c) => (
            <div
              key={c.rank}
              className={`p-5 flex flex-wrap items-center justify-between gap-4 ${
                c.isCurrentUser
                  ? "bg-sky-50/80 dark:bg-sky-950/40 font-bold"
                  : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
              }`}
            >
              <div className="flex items-center gap-4">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black ${
                    c.rank === 1
                      ? "bg-amber-400 text-slate-950"
                      : c.rank === 2
                        ? "bg-slate-300 dark:bg-slate-700 text-slate-900 dark:text-slate-100"
                        : c.rank === 3
                          ? "bg-amber-700 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  #{c.rank}
                </span>
                <div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {c.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {c.exam} • Target: {c.target}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-6 text-xs">
                <div className="text-center">
                  <div className="font-extrabold text-sky-600 dark:text-sky-400">
                    🔥 {c.streak}d
                  </div>
                  <div className="text-[10px] text-slate-400">Streak</div>
                </div>
                <div className="text-center">
                  <div className="font-extrabold text-indigo-600 dark:text-indigo-400">
                    ✍️ {c.essays}
                  </div>
                  <div className="text-[10px] text-slate-400">AI Essays</div>
                </div>
                <div className="text-center min-w-[70px]">
                  <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                    {c.minutes} mins
                  </div>
                  <div className="text-[10px] text-slate-400">Studied</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

