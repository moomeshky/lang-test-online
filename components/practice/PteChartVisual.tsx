"use client";

import React from "react";

export interface PteChartSeriesItem {
  label: string;
  value1: number;
  value2?: number;
  tag?: string;
}

export interface PteChartData {
  chartType: "bar" | "line" | "map" | "process";
  chartTitle: string;
  unitLabel: string;
  series1Name?: string;
  series2Name?: string;
  series: PteChartSeriesItem[];
}

export default function PteChartVisual({ chart }: { chart: PteChartData }) {
  if (!chart || !Array.isArray(chart.series) || chart.series.length === 0) {
    return null;
  }

  if (chart.chartType === "bar") {
    return (
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-indigo-200 dark:border-indigo-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white font-en">
              📊 {chart.chartTitle}
            </h4>
            <p className="text-[11px] text-slate-500 font-en">
              Unit: {chart.unitLabel}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold font-en">
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
              {chart.series1Name || "Series 1"}
            </span>
            {chart.series2Name && (
              <span className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" />
                {chart.series2Name}
              </span>
            )}
          </div>
        </div>

        <svg
          viewBox="0 0 640 220"
          className="w-full h-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2"
          role="img"
          aria-label={chart.chartTitle}
        >
          {[40, 85, 130, 175].map((y, idx) => (
            <line
              key={idx}
              x1="50"
              y1={y}
              x2="610"
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray="4,4"
            />
          ))}

          {chart.series.map((s, idx) => {
            const groupX = 85 + idx * 135;
            const h1 = Math.min(140, Math.max(12, s.value1 * 1.45));
            const h2 =
              s.value2 !== undefined
                ? Math.min(140, Math.max(12, s.value2 * 1.45))
                : 0;
            return (
              <g key={s.label}>
                <rect
                  x={groupX}
                  y={175 - h1}
                  width="34"
                  height={h1}
                  rx="4"
                  fill="#94a3b8"
                />
                <text
                  x={groupX + 17}
                  y={170 - h1}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#475569"
                >
                  {s.value1}
                </text>

                {s.value2 !== undefined && (
                  <>
                    <rect
                      x={groupX + 40}
                      y={175 - h2}
                      width="34"
                      height={h2}
                      rx="4"
                      fill="#4f46e5"
                    />
                    <text
                      x={groupX + 57}
                      y={170 - h2}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="bold"
                      fill="#4f46e5"
                    >
                      {s.value2}
                    </text>
                  </>
                )}

                <text
                  x={groupX + 37}
                  y="198"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#334155"
                >
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (chart.chartType === "line") {
    const maxVal = Math.max(...chart.series.map((s) => s.value1), 100);
    const stepX =
      chart.series.length > 1
        ? Math.floor(500 / (chart.series.length - 1))
        : 95;
    const points = chart.series
      .map((s, i) => {
        const x = 70 + i * stepX;
        const y = 175 - Math.round((s.value1 / maxVal) * 130);
        return `${x},${y}`;
      })
      .join(" ");

    return (
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-sky-200 dark:border-sky-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white font-en">
            📈 {chart.chartTitle}
          </h4>
          <span className="text-xs font-bold text-sky-700 dark:text-sky-300 font-en">
            {chart.unitLabel}
          </span>
        </div>
        <svg
          viewBox="0 0 640 215"
          className="w-full h-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          role="img"
          aria-label={chart.chartTitle}
        >
          {[45, 90, 135, 175].map((y, idx) => (
            <line
              key={idx}
              x1="50"
              y1={y}
              x2="590"
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray="3,3"
            />
          ))}
          <polyline
            fill="none"
            stroke="#0284c7"
            strokeWidth="4"
            points={points}
          />
          {chart.series.map((s, i) => {
            const x = 70 + i * stepX;
            const y = 175 - Math.round((s.value1 / maxVal) * 130);
            return (
              <g key={s.label}>
                <circle cx={x} cy={y} r="6" fill="#0284c7" />
                <text
                  x={x}
                  y={y - 11}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#0369a1"
                >
                  {s.value1}
                </text>
                <text
                  x={x}
                  y="198"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#334155"
                >
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (chart.chartType === "map") {
    return (
      <div className="rounded-2xl bg-emerald-50/70 dark:bg-slate-800/80 border-2 border-emerald-300 dark:border-emerald-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white font-en">
            🗺️ {chart.chartTitle}
          </h4>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-200 text-emerald-950 font-en">
            Compass: N ↑
          </span>
        </div>
        <svg
          viewBox="0 0 640 230"
          className="w-full h-auto rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700"
          role="img"
          aria-label={chart.chartTitle}
        >
          <rect
            x="25"
            y="20"
            width="260"
            height="85"
            rx="10"
            fill="#dbeafe"
            stroke="#3b82f6"
            strokeWidth="2"
          />
          <text
            x="155"
            y="65"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#1e3a8a"
          >
            {chart.series[0]?.label || "North-West Wing"}
          </text>

          <rect
            x="355"
            y="20"
            width="260"
            height="85"
            rx="10"
            fill="#fef3c7"
            stroke="#f59e0b"
            strokeWidth="2"
          />
          <text
            x="485"
            y="65"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#78350f"
          >
            {chart.series[1]?.label || "North-East Wing"}
          </text>

          <rect
            x="195"
            y="88"
            width="250"
            height="56"
            rx="12"
            fill="#dcfce7"
            stroke="#10b981"
            strokeWidth="2.5"
          />
          <text
            x="320"
            y="120"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#065f46"
          >
            {chart.series[2]?.label || "Center Reception"}
          </text>

          <rect
            x="110"
            y="158"
            width="420"
            height="54"
            rx="10"
            fill="#f3e8ff"
            stroke="#9333ea"
            strokeWidth="2"
          />
          <text
            x="320"
            y="190"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#581c87"
          >
            {chart.series[3]?.label || "South Main Entrance"}
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-amber-50/70 dark:bg-slate-800/80 border-2 border-amber-300 dark:border-amber-800 p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white font-en">
          🔄 {chart.chartTitle}
        </h4>
        <span className="text-xs font-bold text-amber-800 dark:text-amber-300 font-en">
          {chart.unitLabel}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {chart.series.map((step, i) => (
          <div
            key={i}
            className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-slate-700 flex flex-col justify-between gap-2 relative"
          >
            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 text-[11px] font-black w-fit font-en">
              Step {i + 1}
              {step.tag ? ` • ${step.tag}` : ""}
            </span>
            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100 font-en leading-relaxed">
              {step.label}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
