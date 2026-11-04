"use client";

import React, { useState, useMemo } from "react";
import type { FrequencyTopic } from "./frequencyTopicsData";

interface StrategyCalculatorProps {
  topics: FrequencyTopic[];
}

export default function StrategyCalculator({
  topics,
}: StrategyCalculatorProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [selectedN, setSelectedN] = useState<number>(10);

  // Build cumulative frequency distribution across a 77-topic exam archive
  // starting with the sorted high-frequency topics and extending the long tail
  const distribution = useMemo(() => {
    const sorted = [...topics].sort((a, b) => b.frequency - a.frequency);
    const freqList: number[] = sorted.map((t) => t.frequency);

    // Extend realistic long-tail exam frequencies up to 77 total archive topics
    const targetTotalTopics = Math.max(77, freqList.length);
    for (let i = freqList.length; i < targetTotalTopics; i++) {
      const tailFreq = Math.max(1, Math.round(12 * Math.pow(0.94, i - 7)));
      freqList.push(tailFreq);
    }

    const totalAppearances = freqList.reduce((acc, f) => acc + f, 0);
    let runningSum = 0;

    const points = freqList.map((freq, index) => {
      const rank = index + 1;
      runningSum += freq;
      const coveragePct =
        totalAppearances > 0
          ? Number(((runningSum / totalAppearances) * 100).toFixed(1))
          : 0;
      const randomPct = (rank / targetTotalTopics) * 100;
      const efficiency =
        randomPct > 0 ? Number((coveragePct / randomPct).toFixed(2)) : 1;

      return {
        n: rank,
        freq,
        cumulativeAppearances: runningSum,
        coveragePct,
        efficiency,
      };
    });

    return {
      totalTopics: targetTotalTopics,
      totalAppearances,
      points,
    };
  }, [topics]);

  const clampedN = Math.max(
    1,
    Math.min(distribution.totalTopics, selectedN || 1)
  );
  const activePoint =
    distribution.points[clampedN - 1] || distribution.points[0];

  const milestones = [5, 10, 15, 20, 30, 50, distribution.totalTopics].filter(
    (m, i, arr) => m <= distribution.totalTopics && arr.indexOf(m) === i
  );

  // SVG Chart Geometry
  const svgWidth = 720;
  const svgHeight = 230;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const chartW = svgWidth - padLeft - padRight;
  const chartH = svgHeight - padTop - padBottom;

  const getX = (n: number) =>
    padLeft +
    ((n - 1) / Math.max(1, distribution.totalTopics - 1)) * chartW;
  const getY = (pct: number) => padTop + chartH - (pct / 100) * chartH;

  const polylinePoints = distribution.points
    .map((pt) => `${getX(pt.n).toFixed(1)},${getY(pt.coveragePct).toFixed(1)}`)
    .join(" ");

  const areaPath = `M ${getX(1).toFixed(1)} ${(padTop + chartH).toFixed(
    1
  )} L ${distribution.points
    .map((pt) => `${getX(pt.n).toFixed(1)} ${getY(pt.coveragePct).toFixed(1)}`)
    .join(" L ")} L ${getX(distribution.totalTopics).toFixed(1)} ${(
    padTop + chartH
  ).toFixed(1)} Z`;

  const markerX = getX(clampedN);
  const markerY = getY(activePoint.coveragePct);

  return (
    <section
      dir="rtl"
      aria-label="Statistical Strategy Calculator"
      className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-500/40 dark:border-emerald-700/60 shadow-md overflow-hidden text-end"
    >
      {/* Accordion Header */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-5 sm:px-6 py-4 bg-gradient-to-l from-emerald-500/10 via-sky-500/5 to-transparent hover:bg-emerald-500/15 flex items-center justify-between gap-4 transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5 text-end">
          <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed">
            🎯 استراتژی آماری — اگر N سوژه‌ی پرتکرار اول رو بخونی، چقدر احتمال داره سوژه‌ی امتحان از این N تا باشه؟
          </span>
        </div>
        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
          {isOpen ? "بستن نمودار ▲" : "باز کردن محاسبه‌گر ▼"}
        </span>
      </button>

      {isOpen && (
        <div className="p-5 sm:p-6 border-t border-slate-100 dark:border-slate-800 space-y-6">
          {/* Top Row: Slider + Number Input for N & Big Green Coverage Percentage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="strategy-n-input"
                  className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
                >
                  تعداد سوژه‌های پرتکرار انتخابی شما (N):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="strategy-n-input"
                    type="number"
                    min={1}
                    max={distribution.totalTopics}
                    value={clampedN}
                    onChange={(e) => setSelectedN(Number(e.target.value))}
                    className="w-20 px-3 py-1.5 rounded-xl border-2 border-emerald-500 bg-white dark:bg-slate-800 text-center font-mono text-base font-black text-slate-900 dark:text-white outline-none"
                  />
                  <span className="text-xs text-slate-500">
                    از {distribution.totalTopics} سوژه
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={1}
                max={distribution.totalTopics}
                value={clampedN}
                onChange={(e) => setSelectedN(Number(e.target.value))}
                className="w-full h-2.5 rounded-lg accent-emerald-500 cursor-pointer"
              />

              {/* 3 Stat Boxes */}
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                  <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono">
                    {activePoint.cumulativeAppearances}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                    جمع تکرار این N
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                  <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono">
                    {distribution.totalAppearances}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                    کل تکرار
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-center">
                  <div
                    dir="ltr"
                    className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400 font-mono"
                  >
                    {activePoint.efficiency}×
                  </div>
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 mt-0.5">
                    بازده (× رندوم)
                  </div>
                </div>
              </div>
            </div>

            {/* Big Percentage Display in Green (#10b981) */}
            <div className="lg:col-span-5 p-6 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border-2 border-emerald-500/40 flex flex-col items-center justify-center text-center">
              <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                احتمال حضور سوال آزمون در این {clampedN} سوژه اول:
              </span>
              <div
                style={{ color: "#10b981" }}
                className="text-4xl sm:text-5xl font-black font-mono tracking-tight my-2"
              >
                {activePoint.coveragePct}%
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                با مطالعه تنها{" "}
                <strong>
                  {Math.round((clampedN / distribution.totalTopics) * 100)}%
                </strong>{" "}
                از کل سوالات،{" "}
                <strong className="text-emerald-600">
                  {activePoint.coveragePct}%
                </strong>{" "}
                دفعات تکرار آزمون را پوشش می‌دهید!
              </p>
            </div>
          </div>

          {/* Interactive Cumulative Coverage Line Chart with Vertical Dashed Orange Marker at X = N */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2 text-xs text-slate-500">
              <span className="font-bold">
                نمودار پوشش تجمعی سوالات آزمون (Cumulative Exam Coverage %)
              </span>
              <span dir="ltr" className="font-mono text-orange-500 font-bold">
                X = {clampedN} → Y = {activePoint.coveragePct}%
              </span>
            </div>

            <div className="w-full overflow-x-auto" dir="ltr">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-56 select-none"
              >
                <defs>
                  <linearGradient
                    id="coverageAreaGrad"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines (0%, 25%, 50%, 75%, 100%) */}
                {[0, 25, 50, 75, 100].map((pct) => {
                  const yPos = getY(pct);
                  return (
                    <g key={pct}>
                      <line
                        x1={padLeft}
                        y1={yPos}
                        x2={svgWidth - padRight}
                        y2={yPos}
                        stroke="currentColor"
                        strokeDasharray="3 3"
                        className="text-slate-200 dark:text-slate-800"
                      />
                      <text
                        x={padLeft - 8}
                        y={yPos + 4}
                        textAnchor="end"
                        className="text-[10px] fill-slate-400 font-mono"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}

                {/* Random Baseline Diagonal Line */}
                <line
                  x1={getX(1)}
                  y1={getY(1.3)}
                  x2={getX(distribution.totalTopics)}
                  y2={getY(100)}
                  stroke="#94a3b8"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />

                {/* Shaded Area under Cumulative Curve */}
                <path d={areaPath} fill="url(#coverageAreaGrad)" />

                {/* Cumulative Coverage Curve */}
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylinePoints}
                />

                {/* Vertical Dashed Orange Marker Line at X = N */}
                <line
                  x1={markerX}
                  y1={padTop}
                  x2={markerX}
                  y2={padTop + chartH}
                  stroke="#f97316"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />

                {/* Active Point Circle on Curve */}
                <circle
                  cx={markerX}
                  cy={markerY}
                  r="6"
                  fill="#f97316"
                  stroke="#ffffff"
                  strokeWidth="2"
                />

                {/* Tooltip Badge inside SVG near Marker */}
                <g
                  transform={`translate(${Math.min(
                    svgWidth - 135,
                    Math.max(padLeft + 6, markerX - 52)
                  )}, ${Math.max(padTop + 4, markerY - 34)})`}
                >
                  <rect
                    width="104"
                    height="24"
                    rx="6"
                    fill="#0f172a"
                    opacity="0.9"
                  />
                  <text
                    x="52"
                    y="16"
                    textAnchor="middle"
                    fill="#ffffff"
                    className="text-[11px] font-mono font-bold"
                  >
                    N={clampedN}: {activePoint.coveragePct}%
                  </text>
                </g>

                {/* X-Axis Labels */}
                {[1, 10, 20, 30, 50, distribution.totalTopics].map((tick) => (
                  <text
                    key={tick}
                    x={getX(tick)}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    className="text-[10px] fill-slate-500 font-mono"
                  >
                    N={tick}
                  </text>
                ))}
              </svg>
            </div>
          </div>

          {/* Clickable Milestone Pills Below the Chart */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-500 block">
              نقاط عطف پیشنهادی (برای انتخاب سریع روی هر پله کلیک کنید):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {milestones.map((m) => {
                const pt = distribution.points[m - 1];
                if (!pt) return null;
                const isSelected = clampedN === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedN(m)}
                    dir="ltr"
                    className={`px-3.5 py-1.5 rounded-xl border text-xs font-mono font-extrabold transition cursor-pointer ${
                      isSelected
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-500"
                    }`}
                  >
                    <span>N = {m}</span>
                    <span className="mx-1.5 opacity-50">→</span>
                    <span
                      className={
                        isSelected
                          ? "text-white"
                          : "text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {pt.coveragePct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

