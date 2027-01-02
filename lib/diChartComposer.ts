/**
 * Deterministic Vector SVG Chart/Table Composer for PTE Core Describe Image (DI)
 *
 * Extracts structured chart/table JSON via Gemini (or uses existing `content.chart_data`)
 * and renders a crisp, publication-grade 1100×680 SVG on a solid white background
 * with zero garbled raster text.
 */

export type DiChartType = "bar" | "line" | "pie" | "table";

export interface DiChartSeries {
  name: string;
  values: number[];
}

export interface DiChartSpec {
  chart_type: DiChartType;
  title: string;
  subtitle?: string;
  x_label?: string;
  y_label?: string;
  unit?: string;
  categories?: string[];
  series?: DiChartSeries[];
  // For table charts
  columns?: string[];
  rows?: string[][];
  source_note?: string;
}

export interface DiChartComposeResult {
  svg: string;
  chartType: DiChartType;
  title: string;
}

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const SERIES_COLORS = [
  "#2563eb", // blue
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // rose
  "#8b5cf6", // violet
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#475569", // slate
];

const CHART_INTENT_RE =
  /\b(chart|graph|bar\s*chart|line\s*graph|pie\s*chart|table|data|percentage|percent|%|survey|statistics|trend|compare|comparison|distribution|population|revenue|sales|budget|spending|growth|rate|annual|monthly|yearly|quarter|index|score|average|median|million|billion|thousand|gdp|emissions|energy|consumption|temperature|rainfall|enrollment|employment|unemployment|market\s*share)\b/i;

const PURE_SCENE_RE =
  /\b(photograph|real-world photo|street scene|park scene|people sitting|people walking|landscape photo|portrait|building exterior|beach scene|classroom scene|kitchen scene)\b/i;

export function hasDiChartIntent(row: any, customPrompt?: string): boolean {
  const c = (row?.content || {}) as Record<string, any>;
  if (c.chart_data && typeof c.chart_data === "object") return true;
  const hay = [
    customPrompt || "",
    row?.title || "",
    c.image_prompt || "",
    c.prompt_text || "",
    c.sample_answer || "",
  ].join(" ");
  if (CHART_INTENT_RE.test(hay)) return true;
  if (PURE_SCENE_RE.test(hay)) return false;
  // Numbers/years/percentages in title or sample answer strongly indicate a data chart
  if (/\b(19|20)\d{2}\b/.test(hay) && /\d/.test(hay)) return true;
  return false;
}

function escXml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncate(text: string, maxChars: number): string {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (s.length <= maxChars) return s;
  return s.slice(0, Math.max(1, maxChars - 1)).trimEnd() + "…";
}

function niceMax(rawMax: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 100;
  const exp = Math.floor(Math.log10(rawMax));
  const pow = Math.pow(10, exp);
  const frac = rawMax / pow;
  let niceFrac = 10;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  else if (frac <= 8) niceFrac = 8;
  return niceFrac * pow;
}

function formatNum(val: number, unit?: string): string {
  if (!Number.isFinite(val)) return "0";
  const rounded = Math.abs(val) >= 100 ? Math.round(val) : Math.round(val * 10) / 10;
  const str = Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : String(rounded);
  if (unit === "%") return `${str}%`;
  return str;
}

function normalizeChartSpec(raw: any, fallbackTitle: string): DiChartSpec {
  const rawType = String(raw?.chart_type || raw?.type || "bar").toLowerCase().trim();
  let chartType: DiChartType = "bar";
  if (rawType.includes("line")) chartType = "line";
  else if (rawType.includes("pie") || rawType.includes("donut")) chartType = "pie";
  else if (rawType.includes("table")) chartType = "table";

  const title = String(raw?.title || fallbackTitle || "Data Overview").trim();
  const subtitle = raw?.subtitle ? String(raw.subtitle).trim() : undefined;
  const x_label = raw?.x_label ? String(raw.x_label).trim() : undefined;
  const y_label = raw?.y_label ? String(raw.y_label).trim() : undefined;
  const unit = raw?.unit ? String(raw.unit).trim() : undefined;
  const source_note = raw?.source_note ? String(raw.source_note).trim() : undefined;

  if (chartType === "table") {
    const columns = Array.isArray(raw?.columns)
      ? raw.columns.map((c: unknown) => String(c ?? "").trim()).filter(Boolean)
      : [];
    const rows = Array.isArray(raw?.rows)
      ? raw.rows
          .filter((r: unknown) => Array.isArray(r))
          .map((r: unknown[]) => r.map((cell) => String(cell ?? "").trim()))
      : [];
    if (columns.length >= 2 && rows.length >= 1) {
      return { chart_type: "table", title, subtitle, columns, rows, source_note };
    }
    chartType = "bar";
  }

  const categories = Array.isArray(raw?.categories)
    ? raw.categories.map((c: unknown) => String(c ?? "").trim()).filter(Boolean)
    : Array.isArray(raw?.labels)
    ? raw.labels.map((c: unknown) => String(c ?? "").trim()).filter(Boolean)
    : [];

  let series: DiChartSeries[] = [];
  if (Array.isArray(raw?.series)) {
    series = raw.series
      .filter((s: any) => s && Array.isArray(s.values))
      .map((s: any, idx: number) => ({
        name: String(s.name || `Series ${idx + 1}`).trim(),
        values: s.values.map((v: unknown) => {
          const n = Number(String(v ?? "").replace(/[^0-9.-]/g, ""));
          return Number.isFinite(n) ? n : 0;
        }),
      }))
      .filter((s: DiChartSeries) => s.values.length > 0);
  } else if (Array.isArray(raw?.values)) {
    series = [
      {
        name: y_label || "Value",
        values: raw.values.map((v: unknown) => {
          const n = Number(String(v ?? "").replace(/[^0-9.-]/g, ""));
          return Number.isFinite(n) ? n : 0;
        }),
      },
    ];
  }

  const finalCategories: string[] =
    categories.length > 0
      ? categories
      : series[0]?.values.map((_: number, i: number) => `Item ${i + 1}`) || [
          "Category A",
          "Category B",
          "Category C",
          "Category D",
        ];

  const finalSeries: DiChartSeries[] =
    series.length > 0
      ? series.map((s) => ({
          name: s.name,
          values: finalCategories.map((_: string, i: number) => s.values[i] ?? 0),
        }))
      : [
          {
            name: y_label || "Value",
            values: finalCategories.map((_: string, i: number) => (i + 1) * 20),
          },
        ];

  return {
    chart_type: chartType,
    title,
    subtitle,
    x_label,
    y_label,
    unit,
    categories: finalCategories,
    series: finalSeries,
    source_note,
  };
}

async function extractDiChartSpecWithGemini(row: any, customPrompt?: string): Promise<DiChartSpec> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY for DI chart composition");

  const c = (row?.content || {}) as Record<string, any>;
  const fallbackTitle = String(row?.title || "Data Summary").trim();

  const contextParts: string[] = [];
  if (customPrompt?.trim()) contextParts.push(`Admin Override Prompt:\n${customPrompt.trim()}`);
  if (row?.title) contextParts.push(`Title: ${row.title}`);
  if (c.prompt_text) contextParts.push(`Prompt Text:\n${String(c.prompt_text).slice(0, 1200)}`);
  if (c.image_prompt) contextParts.push(`Image Description:\n${String(c.image_prompt).slice(0, 800)}`);
  if (c.sample_answer) contextParts.push(`Sample Answer (use exact numbers/facts if mentioned):\n${String(c.sample_answer).slice(0, 1200)}`);

  const prompt = [
    "You are a data visualization architect creating an official Pearson PTE Core Describe Image (DI) chart or table.",
    "Extract or design realistic, internally consistent data matching the context below. Preserve every exact number, category, year, and unit mentioned in the context/sample answer.",
    "Choose the best chart_type from: \"bar\", \"line\", \"pie\", or \"table\".",
    "Rules:",
    "- Keep labels concise (1-3 words each) so they fit cleanly on a 1100x680 chart without overlapping.",
    "- For bar/line: 4 to 7 categories, 1 to 3 series.",
    "- For pie: 4 to 6 slices summing to ~100 (set unit: \"%\").",
    "- For table: 3 to 5 columns, 4 to 6 concise rows.",
    "Return ONLY valid JSON matching this schema:",
    "{",
    '  "chart_type": "bar" | "line" | "pie" | "table",',
    '  "title": "Clear Concise Chart Title",',
    '  "subtitle": "Optional short subtitle or timeframe",',
    '  "x_label": "Optional X-axis label",',
    '  "y_label": "Optional Y-axis label (with unit)",',
    '  "unit": "%" | "$" | "M" | "" ,',
    '  "categories": ["Cat 1", "Cat 2", "..."],',
    '  "series": [{ "name": "Series A", "values": [10, 20, 30] }],',
    '  "columns": ["Col 1", "Col 2", "Col 3"],',
    '  "rows": [["r1c1", "r1c2", "r1c3"]],',
    '  "source_note": "Optional short neutral source line"',
    "}",
    "",
    "CONTEXT:",
    contextParts.join("\n\n"),
  ].join("\n");

  let lastErr = "Gemini DI chart extraction failed";
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(35000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
              maxOutputTokens: 2048,
            },
          }),
        }
      );
      if (!res.ok) {
        lastErr = `Gemini ${model} HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts
        .filter((p: any) => !p?.thought && typeof p?.text === "string")
        .map((p: any) => p.text)
        .join("")
        .trim();
      if (!text) continue;
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start === -1 || end <= start) continue;
      const parsed = JSON.parse(cleaned.slice(start, end + 1));
      return normalizeChartSpec(parsed, fallbackTitle);
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(lastErr);
}

function renderLegend(series: DiChartSeries[], y: number, W: number): string {
  if (series.length <= 1) return "";
  const itemW = 165;
  const totalW = series.length * itemW;
  const startX = Math.max(80, (W - totalW) / 2);
  return series
    .map((s, idx) => {
      const color = SERIES_COLORS[idx % SERIES_COLORS.length];
      const x = startX + idx * itemW;
      return `<rect x="${x}" y="${y - 11}" width="14" height="14" rx="3" fill="${color}"/>
        <text x="${x + 21}" y="${y + 1}" fill="#334155" font-size="13.5" font-weight="600">${escXml(truncate(s.name, 18))}</text>`;
    })
    .join("");
}

function renderBarSvg(spec: DiChartSpec): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const series = spec.series || [];
  const hasLegend = series.length > 1;
  const plotLeft = 105;
  const plotRight = W - 60;
  const plotTop = hasLegend ? 148 : 118;
  const plotBottom = H - 105;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const yMax = niceMax(rawMax * 1.12);
  const ticks = 5;

  const gridLines: string[] = [];
  for (let i = 0; i <= ticks; i++) {
    const val = (yMax / ticks) * i;
    const y = plotBottom - (plotH * i) / ticks;
    gridLines.push(
      `<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" stroke="${i === 0 ? "#64748b" : "#e2e8f0"}" stroke-width="${i === 0 ? 1.5 : 1}" />`,
      `<text x="${plotLeft - 12}" y="${y + 4.5}" fill="#475569" font-size="13" font-weight="600" text-anchor="end">${escXml(formatNum(val, spec.unit))}</text>`
    );
  }

  const groupW = plotW / Math.max(1, categories.length);
  const barGap = 6;
  const usableGroupW = Math.min(groupW * 0.72, 160);
  const barW = Math.max(14, (usableGroupW - barGap * (series.length - 1)) / Math.max(1, series.length));

  const bars: string[] = [];
  categories.forEach((cat, ci) => {
    const groupCenterX = plotLeft + ci * groupW + groupW / 2;
    const totalBarsW = series.length * barW + (series.length - 1) * barGap;
    const startX = groupCenterX - totalBarsW / 2;

    series.forEach((s, si) => {
      const v = Math.max(0, s.values[ci] ?? 0);
      const bh = (v / yMax) * plotH;
      const bx = startX + si * (barW + barGap);
      const by = plotBottom - bh;
      const color =
        series.length === 1
          ? SERIES_COLORS[ci % SERIES_COLORS.length]
          : SERIES_COLORS[si % SERIES_COLORS.length];

      bars.push(
        `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, bh).toFixed(1)}" rx="4" fill="${color}" />`,
        `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 7).toFixed(1)}" fill="#1e293b" font-size="12" font-weight="700" text-anchor="middle">${escXml(formatNum(v, spec.unit))}</text>`
      );
    });

    bars.push(
      `<text x="${groupCenterX.toFixed(1)}" y="${plotBottom + 26}" fill="#1e293b" font-size="13.5" font-weight="600" text-anchor="middle">${escXml(truncate(cat, 18))}</text>`
    );
  });

  const yAxisLabel = spec.y_label
    ? `<text x="28" y="${(plotTop + plotBottom) / 2}" fill="#334155" font-size="13.5" font-weight="700" text-anchor="middle" transform="rotate(-90 28 ${(plotTop + plotBottom) / 2})">${escXml(truncate(spec.y_label, 32))}</text>`
    : "";
  const xAxisLabel = spec.x_label
    ? `<text x="${(plotLeft + plotRight) / 2}" y="${H - 42}" fill="#334155" font-size="13.5" font-weight="700" text-anchor="middle">${escXml(truncate(spec.x_label, 42))}</text>`
    : "";

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${renderLegend(series, 118, W)}
    ${gridLines.join("\n")}
    <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="#64748b" stroke-width="1.5" />
    ${bars.join("\n")}
    ${yAxisLabel}
    ${xAxisLabel}`
  );
}

function renderLineSvg(spec: DiChartSpec): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const series = spec.series || [];
  const hasLegend = series.length > 1;
  const plotLeft = 105;
  const plotRight = W - 65;
  const plotTop = hasLegend ? 148 : 118;
  const plotBottom = H - 105;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const yMax = niceMax(rawMax * 1.12);
  const ticks = 5;

  const gridLines: string[] = [];
  for (let i = 0; i <= ticks; i++) {
    const val = (yMax / ticks) * i;
    const y = plotBottom - (plotH * i) / ticks;
    gridLines.push(
      `<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" stroke="${i === 0 ? "#64748b" : "#e2e8f0"}" stroke-width="${i === 0 ? 1.5 : 1}" />`,
      `<text x="${plotLeft - 12}" y="${y + 4.5}" fill="#475569" font-size="13" font-weight="600" text-anchor="end">${escXml(formatNum(val, spec.unit))}</text>`
    );
  }

  const stepX = categories.length > 1 ? plotW / (categories.length - 1) : 0;
  const xCoords = categories.map((_, i) =>
    categories.length > 1 ? plotLeft + i * stepX : (plotLeft + plotRight) / 2
  );

  const xLabels = categories
    .map(
      (cat, i) =>
        `<text x="${xCoords[i].toFixed(1)}" y="${plotBottom + 26}" fill="#1e293b" font-size="13.5" font-weight="600" text-anchor="middle">${escXml(truncate(cat, 16))}</text>`
    )
    .join("\n");

  const linesAndDots = series
    .map((s, si) => {
      const color = SERIES_COLORS[si % SERIES_COLORS.length];
      const pts = categories.map((_, i) => {
        const v = Math.max(0, s.values[i] ?? 0);
        return {
          x: xCoords[i],
          y: plotBottom - (v / yMax) * plotH,
          v,
        };
      });
      const pathD = pts
        .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(" ");
      const dots = pts
        .map(
          (p) =>
            `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" fill="#ffffff" stroke="${color}" stroke-width="3" />
             <text x="${p.x.toFixed(1)}" y="${(p.y - 12).toFixed(1)}" fill="#1e293b" font-size="11.5" font-weight="700" text-anchor="middle">${escXml(formatNum(p.v, spec.unit))}</text>`
        )
        .join("\n");
      return `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}`;
    })
    .join("\n");

  const yAxisLabel = spec.y_label
    ? `<text x="28" y="${(plotTop + plotBottom) / 2}" fill="#334155" font-size="13.5" font-weight="700" text-anchor="middle" transform="rotate(-90 28 ${(plotTop + plotBottom) / 2})">${escXml(truncate(spec.y_label, 32))}</text>`
    : "";
  const xAxisLabel = spec.x_label
    ? `<text x="${(plotLeft + plotRight) / 2}" y="${H - 42}" fill="#334155" font-size="13.5" font-weight="700" text-anchor="middle">${escXml(truncate(spec.x_label, 42))}</text>`
    : "";

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${renderLegend(series, 118, W)}
    ${gridLines.join("\n")}
    <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="#64748b" stroke-width="1.5" />
    ${linesAndDots}
    ${xLabels}
    ${yAxisLabel}
    ${xAxisLabel}`
  );
}

function renderPieSvg(spec: DiChartSpec): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const vals = (spec.series?.[0]?.values || []).map((v) => Math.max(0, v));
  const total = vals.reduce((a, b) => a + b, 0) || 1;

  const cx = 360;
  const cy = 375;
  const r = 195;

  let startAngle = -Math.PI / 2;
  const slices: string[] = [];
  const legendItems: string[] = [];

  categories.forEach((cat, i) => {
    const val = vals[i] ?? 0;
    const pct = (val / total) * 100;
    const angle = (val / total) * Math.PI * 2;
    const endAngle = startAngle + angle;
    const color = SERIES_COLORS[i % SERIES_COLORS.length];

    if (angle > 0.001) {
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = angle > Math.PI ? 1 : 0;
      const d = `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
      slices.push(`<path d="${d}" fill="${color}" stroke="#ffffff" stroke-width="2.5" />`);

      if (pct >= 6) {
        const mid = startAngle + angle / 2;
        const lx = cx + r * 0.64 * Math.cos(mid);
        const ly = cy + r * 0.64 * Math.sin(mid);
        slices.push(
          `<text x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" fill="#ffffff" font-size="14" font-weight="800" text-anchor="middle">${Math.round(pct)}%</text>`
        );
      }
    }

    const ly = 210 + i * 48;
    legendItems.push(
      `<rect x="640" y="${ly - 14}" width="18" height="18" rx="4" fill="${color}" />`,
      `<text x="668" y="${ly}" fill="#0f172a" font-size="15.5" font-weight="700">${escXml(truncate(cat, 26))}</text>`,
      `<text x="1020" y="${ly}" fill="#334155" font-size="15.5" font-weight="800" text-anchor="end">${escXml(formatNum(val, spec.unit))} (${Math.round(pct)}%)</text>`,
      `<line x1="640" y1="${ly + 14}" x2="1020" y2="${ly + 14}" stroke="#f1f5f9" stroke-width="1.2" />`
    );

    startAngle = endAngle;
  });

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${slices.join("\n")}
    <circle cx="${cx}" cy="${cy}" r="62" fill="#ffffff" />
    <text x="${cx}" y="${cy + 5}" fill="#334155" font-size="15" font-weight="800" text-anchor="middle">Total</text>
    ${legendItems.join("\n")}`
  );
}

function renderTableSvg(spec: DiChartSpec): string {
  const W = 1100;
  const H = 680;
  const cols = spec.columns || [];
  const rows = spec.rows || [];
  const tableX = 56;
  const tableY = 126;
  const tableW = W - 112;
  const colW = tableW / Math.max(1, cols.length);
  const headerH = 54;
  const rowH = Math.min(72, Math.max(46, Math.floor((H - 220) / Math.max(1, rows.length))));

  const headerCells = cols
    .map((col, ci) => {
      const x = tableX + ci * colW;
      return `<text x="${(x + colW / 2).toFixed(1)}" y="${tableY + 33}" fill="#ffffff" font-size="15" font-weight="800" text-anchor="middle">${escXml(truncate(col, 24))}</text>`;
    })
    .join("\n");

  const bodyRows = rows
    .map((row, ri) => {
      const ry = tableY + headerH + ri * rowH;
      const bg = ri % 2 === 0 ? "#ffffff" : "#f8fafc";
      const cells = cols
        .map((_, ci) => {
          const val = row[ci] ?? "";
          const x = tableX + ci * colW;
          return `<text x="${(x + colW / 2).toFixed(1)}" y="${(ry + rowH / 2 + 5).toFixed(1)}" fill="${ci === 0 ? "#0f172a" : "#334155"}" font-size="14.5" font-weight="${ci === 0 ? "700" : "500"}" text-anchor="middle">${escXml(truncate(val, 26))}</text>`;
        })
        .join("\n");
      return `<rect x="${tableX}" y="${ry}" width="${tableW}" height="${rowH}" fill="${bg}" />
        <line x1="${tableX}" y1="${ry + rowH}" x2="${tableX + tableW}" y2="${ry + rowH}" stroke="#e2e8f0" stroke-width="1.2" />
        ${cells}`;
    })
    .join("\n");

  const totalTableH = headerH + rows.length * rowH;
  const colLines = cols
    .slice(1)
    .map((_, ci) => {
      const lx = tableX + (ci + 1) * colW;
      return `<line x1="${lx.toFixed(1)}" y1="${tableY}" x2="${lx.toFixed(1)}" y2="${tableY + totalTableH}" stroke="#e2e8f0" stroke-width="1" />`;
    })
    .join("\n");

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `<rect x="${tableX}" y="${tableY}" width="${tableW}" height="${totalTableH}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
    <path d="M ${tableX + 10} ${tableY} H ${tableX + tableW - 10} Q ${tableX + tableW} ${tableY} ${tableX + tableW} ${tableY + 10} V ${tableY + headerH} H ${tableX} V ${tableY + 10} Q ${tableX} ${tableY} ${tableX + 10} ${tableY} Z" fill="#1e3a8a" />
    ${headerCells}
    ${bodyRows}
    ${colLines}`
  );
}

function wrapSvgShell(
  W: number,
  H: number,
  title: string,
  subtitle: string | undefined,
  sourceNote: string | undefined,
  bodySvg: string
): string {
  const sub = subtitle
    ? `<text x="${W / 2}" y="82" fill="#64748b" font-size="14.5" font-weight="500" text-anchor="middle">${escXml(truncate(subtitle, 90))}</text>`
    : "";
  const foot = sourceNote
    ? `<text x="56" y="${H - 18}" fill="#94a3b8" font-size="11.5" font-weight="500">${escXml(truncate(sourceNote, 85))}</text>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
  <rect width="${W}" height="${H}" fill="#ffffff" />
  <rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5" />
  <text x="${W / 2}" y="54" fill="#0f172a" font-size="22" font-weight="800" text-anchor="middle">${escXml(truncate(title, 72))}</text>
  ${sub}
  ${bodySvg}
  ${foot}
  <text x="${W - 30}" y="${H - 18}" fill="#94a3b8" font-size="12" font-weight="700" text-anchor="end">CLBTrack</text>
</svg>`;
}

export async function composeDiChartSvg(
  row: any,
  customPrompt?: string
): Promise<DiChartComposeResult> {
  const c = (row?.content || {}) as Record<string, any>;
  const fallbackTitle = String(row?.title || "Data Overview").trim();

  const spec: DiChartSpec =
    !customPrompt && c.chart_data && typeof c.chart_data === "object"
      ? normalizeChartSpec(c.chart_data, fallbackTitle)
      : await extractDiChartSpecWithGemini(row, customPrompt);

  let svg: string;
  switch (spec.chart_type) {
    case "line":
      svg = renderLineSvg(spec);
      break;
    case "pie":
      svg = renderPieSvg(spec);
      break;
    case "table":
      svg = renderTableSvg(spec);
      break;
    case "bar":
    default:
      svg = renderBarSvg(spec);
      break;
  }

  return {
    svg,
    chartType: spec.chart_type,
    title: spec.title,
  };
}
