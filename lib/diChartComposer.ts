/**
 * Deterministic Vector SVG Chart/Table Composer for PTE Core Describe Image (DI)
 *
 * Supports 6 official PTE Core DI visual archetypes:
 *   - bar_vertical
 *   - bar_horizontal
 *   - dot (dot plot / lollipop chart)
 *   - line
 *   - pie
 *   - table
 *
 * Features:
 *   - Honors explicit prompt/title cues and manual chartTypeOverride
 *   - Deterministic chart-type & 5 academic palette selection via row.id hash
 *   - Preserves exact source/prompt order (no forced descending sort)
 *   - Tight auto-scaling (~1.12–1.15x max) and larger readable labels with zero clipping
 */

export type DiChartType =
  | "bar_vertical"
  | "bar_horizontal"
  | "dot"
  | "line"
  | "pie"
  | "table";

export type DiChartTypeOverride = "auto" | DiChartType;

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

interface AcademicPalette {
  name: string;
  headerBg: string;
  singleFill: string;
  mutedFill: string;
  accentSoft: string;
  series: string[];
}

type SingleSeriesColorMode = "cohesive_multi" | "peak_highlight" | "single_hue";

const ACADEMIC_PALETTES: AcademicPalette[] = [
  {
    name: "Classic Steel & Terracotta",
    headerBg: "#1e3a5f",
    singleFill: "#2563eb",
    mutedFill: "#cbd5e1",
    accentSoft: "#e0edf7",
    series: ["#2b5b84", "#d97757", "#3b8ea5", "#e0a458", "#6b7280", "#4f6d7a"],
  },
  {
    name: "Deep Teal & Coral",
    headerBg: "#134e4a",
    singleFill: "#0f766e",
    mutedFill: "#cbd5e1",
    accentSoft: "#e6f4f1",
    series: ["#0f766e", "#e07a5f", "#3d5a80", "#e9c46a", "#6d597a", "#2a9d8f"],
  },
  {
    name: "Indigo & Warm Amber",
    headerBg: "#312e81",
    singleFill: "#4338ca",
    mutedFill: "#cbd5e1",
    accentSoft: "#eef2ff",
    series: ["#4338ca", "#d97706", "#0d9488", "#c2410c", "#64748b", "#6366f1"],
  },
  {
    name: "Forest Sage & Slate",
    headerBg: "#14532d",
    singleFill: "#2f6f4e",
    mutedFill: "#cbd5e1",
    accentSoft: "#ecfdf5",
    series: ["#2f6f4e", "#3b6e8c", "#c98b32", "#b85c5c", "#5c6b73", "#5b9a72"],
  },
  {
    name: "Warm Ochre & Navy",
    headerBg: "#1e293b",
    singleFill: "#b45309",
    mutedFill: "#cbd5e1",
    accentSoft: "#fef3c7",
    series: ["#b45309", "#1e3a8a", "#2a7b6f", "#9f4a54", "#64748b", "#d97706"],
  },
];

function pickSingleSeriesColorMode(seed: string): SingleSeriesColorMode {
  const modes: SingleSeriesColorMode[] = ["cohesive_multi", "peak_highlight", "single_hue"];
  return modes[hashString(`${seed}::color_mode`) % modes.length];
}

function getSingleSeriesFill(
  categoryIndex: number,
  value: number,
  maxValue: number,
  palette: AcademicPalette,
  colorMode: SingleSeriesColorMode
): string {
  if (colorMode === "cohesive_multi") {
    return palette.series[categoryIndex % palette.series.length];
  }
  if (colorMode === "peak_highlight") {
    return value >= maxValue && maxValue > 0 ? palette.singleFill : palette.mutedFill;
  }
  return palette.singleFill;
}

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const CHART_INTENT_RE =
  /\b(chart|graph|bar\s*chart|line\s*graph|pie\s*chart|dot\s*(?:chart|plot)|lollipop|table|schedule|data|percentage|percent|%|survey|statistics|trend|compare|comparison|distribution|population|revenue|sales|budget|spending|growth|rate|annual|monthly|yearly|quarter|index|score|average|median|million|billion|thousand|gdp|emissions|energy|consumption|temperature|rainfall|enrollment|employment|unemployment|market\s*share|proportion)\b/i;

const PURE_SCENE_RE =
  /\b(photograph|real-world photo|street scene|park scene|people sitting|people walking|landscape photo|portrait|building exterior|beach scene|classroom scene|kitchen scene)\b/i;

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function pickPalette(seed: string): AcademicPalette {
  const idx = hashString(seed || "clbtrack") % ACADEMIC_PALETTES.length;
  return ACADEMIC_PALETTES[idx];
}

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
  if (/\b(19|20)\d{2}\b/.test(hay) && /\d/.test(hay)) return true;
  return false;
}

/**
 * Detects an explicit chart-type cue from prompt/title/context.
 * Returns null if no explicit cue is present.
 */
function detectExplicitChartCue(text: string): DiChartType | null {
  const s = String(text || "").trim();
  if (!s) return null;
  if (/\b(dot\s*chart|dot\s*plot|lollipop\s*(?:chart|plot)?)\b/i.test(s)) return "dot";
  if (/\b(horizontal\s*bar|horizontal\s*chart|horizontal\s*graph)\b/i.test(s)) return "bar_horizontal";
  if (
    /\b(pie\s*(?:chart|graph|diagram)|donut\s*(?:chart|graph)|percentage\s*share|proportion|market\s*share)\b/i.test(s) ||
    /^\s*pie\s*$/i.test(s)
  ) {
    return "pie";
  }
  if (/\b(table|schedule|timetable|comparison\s*table|matrix)\b/i.test(s)) return "table";
  if (
    /\b(line\s*(?:graph|chart|plot|diagram)|trend|over\s*time|from\s*(?:19|20)\d{2}\s*to\s*(?:19|20)\d{2})\b/i.test(s) ||
    /^\s*line\s*$/i.test(s)
  ) {
    return "line";
  }
  const years = s.match(/\b(?:19|20)\d{2}\b/g);
  if (years && new Set(years).size >= 3 && !/\bbar\b/i.test(s)) return "line";
  if (/\b(vertical\s*bar|column\s*chart)\b/i.test(s)) return "bar_vertical";
  return null;
}

function normalizeChartTypeString(raw: unknown): DiChartType | null {
  const s = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (s === "bar_vertical" || s === "vertical_bar" || s === "column") return "bar_vertical";
  if (s === "bar_horizontal" || s === "horizontal_bar" || s === "horizontal") return "bar_horizontal";
  if (s === "dot" || s === "dot_plot" || s === "dot_chart" || s === "lollipop") return "dot";
  if (s === "line" || s === "line_graph" || s === "line_chart") return "line";
  if (s === "pie" || s === "pie_chart" || s === "donut") return "pie";
  if (s === "table") return "table";
  return null;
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

function computeNiceAxis(rawMax: number): { max: number; step: number; ticks: number } {
  const safeMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 100;
  const target = safeMax * 1.15;
  const roughStep = target / 5;
  const exp = Math.floor(Math.log10(Math.max(roughStep, 1e-6)));
  const pow = Math.pow(10, exp);
  const candidates = [1, 2, 2.5, 5, 10].map((m) => m * pow);

  let best = { max: Math.ceil(target / pow) * pow, step: pow, ticks: 5 };
  let bestScore = Infinity;

  for (const step of candidates) {
    const max = Math.ceil(target / step) * step;
    const ticks = Math.round(max / step);
    if (ticks < 3 || ticks > 8) continue;
    const headroomRatio = max / safeMax;
    // Prefer tight headroom (~1.12–1.30x) and 4–6 ticks
    const tickPenalty = Math.abs(ticks - 5) * 0.08;
    const score = headroomRatio + tickPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = { max, step, ticks };
    }
  }
  return best;
}

function formatNum(val: number, unit?: string): string {
  if (!Number.isFinite(val)) return "0";
  const rounded = Math.abs(val) >= 100 ? Math.round(val) : Math.round(val * 10) / 10;
  const str = Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : String(rounded);
  if (unit === "%") return `${str}%`;
  if (unit === "$") return `$${str}`;
  return str;
}

function pickWeightedCategoricalChartType(
  seed: string,
  isProportional: boolean
): DiChartType {
  const bucket = hashString(`${seed}::chart_type`) % 100;
  if (bucket < 50) return "bar_vertical"; // ~50%
  if (bucket < 80) return "bar_horizontal"; // ~30%
  if (isProportional && bucket >= 90) return "pie"; // ~10% pie when proportional
  return "dot"; // remaining ~10-20% dot plot
}

function normalizeChartSpec(
  raw: any,
  fallbackTitle: string,
  options: {
    seed: string;
    explicitCue: DiChartType | null;
    override?: DiChartTypeOverride;
  }
): DiChartSpec {
  const title = String(raw?.title || fallbackTitle || "Data Overview").trim();
  const subtitle = raw?.subtitle ? String(raw.subtitle).trim() : undefined;
  const x_label = raw?.x_label ? String(raw.x_label).trim() : undefined;
  const y_label = raw?.y_label ? String(raw.y_label).trim() : undefined;
  const unit = raw?.unit ? String(raw.unit).trim() : undefined;
  const source_note = raw?.source_note ? String(raw.source_note).trim() : undefined;

  const rawTypeFromModel = normalizeChartTypeString(raw?.chart_type || raw?.type);
  const rawTypeStr = String(raw?.chart_type || raw?.type || "").toLowerCase();

  let chartType: DiChartType;
  let deferredWeightedCategorical = false;
  if (options.override && options.override !== "auto") {
    chartType = options.override;
  } else if (options.explicitCue) {
    chartType = options.explicitCue;
  } else if (
    rawTypeFromModel &&
    rawTypeFromModel !== "bar_vertical" &&
    rawTypeFromModel !== "bar_horizontal" &&
    rawTypeStr !== "bar"
  ) {
    chartType = rawTypeFromModel;
  } else {
    // Unspecified categorical chart (whether Gemini said bar / bar_vertical / bar_horizontal):
    // defer to deterministic weighted Pearson distribution (~50% vertical, ~30% horizontal, ~20% dot/pie)
    chartType = "bar_vertical";
    deferredWeightedCategorical = true;
  }

  // Handle table output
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
    // Synthesize table from categories + series if model returned series format
    const cats = Array.isArray(raw?.categories) ? raw.categories.map((c: unknown) => String(c ?? "").trim()) : [];
    const sers = Array.isArray(raw?.series) ? raw.series : [];
    if (cats.length > 0 && sers.length > 0) {
      const synthCols = [x_label || "Category", ...sers.map((s: any, i: number) => String(s?.name || `Series ${i + 1}`))];
      const synthRows = cats.map((cat: string, ci: number) => [
        cat,
        ...sers.map((s: any) => formatNum(Number(s?.values?.[ci] ?? 0), unit)),
      ]);
      return { chart_type: "table", title, subtitle, columns: synthCols, rows: synthRows, source_note };
    }
    chartType = "bar_horizontal";
  }

  // Preserve exact source order — NEVER sort categories or values
  const categories: string[] = Array.isArray(raw?.categories)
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

  if (deferredWeightedCategorical) {
    const singleVals = finalSeries.length === 1 ? finalSeries[0].values : [];
    const sum = singleVals.reduce((acc, v) => acc + Math.max(0, v), 0);
    const isProportional =
      finalSeries.length === 1 &&
      finalCategories.length >= 3 &&
      finalCategories.length <= 6 &&
      (unit === "%" || (sum >= 95 && sum <= 105 && singleVals.every((v) => v > 0)));
    chartType = pickWeightedCategoricalChartType(options.seed, isProportional);
  }

  // Only force bar_horizontal on EXTREME label lengths (> 22 chars) or 10+ categories
  if (
    chartType === "bar_vertical" &&
    (!options.override || options.override === "auto") &&
    !options.explicitCue
  ) {
    const maxLen = Math.max(...finalCategories.map((c) => c.length));
    if (maxLen > 22 || finalCategories.length >= 10) {
      chartType = "bar_horizontal";
    }
  }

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

async function extractDiChartSpecWithGemini(
  row: any,
  customPrompt: string | undefined,
  options: {
    seed: string;
    explicitCue: DiChartType | null;
    override?: DiChartTypeOverride;
  }
): Promise<DiChartSpec> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY for DI chart composition");

  const c = (row?.content || {}) as Record<string, any>;
  const fallbackTitle = String(row?.title || "Data Summary").trim();

  const contextParts: string[] = [];
  if (customPrompt?.trim()) contextParts.push(`Admin Override Prompt:\n${customPrompt.trim()}`);
  if (row?.title) contextParts.push(`Title: ${row.title}`);
  if (c.prompt_text) contextParts.push(`Prompt Text:\n${String(c.prompt_text).slice(0, 1200)}`);
  if (c.image_prompt) contextParts.push(`Image Description:\n${String(c.image_prompt).slice(0, 800)}`);
  if (c.sample_answer) {
    contextParts.push(
      `Sample Answer (use exact numbers/facts if mentioned):\n${String(c.sample_answer).slice(0, 1200)}`
    );
  }

  const forcedTypeHint =
    options.override && options.override !== "auto"
      ? `REQUIRED chart_type: "${options.override}".`
      : options.explicitCue
      ? `PREFERRED chart_type based on context: "${options.explicitCue}".`
      : `Choose the most authentic chart_type from: "bar_vertical", "bar_horizontal", "dot", "line", "pie", or "table".`;

  const prompt = [
    "You are a data visualization architect creating an official Pearson PTE Core Describe Image (DI) chart or table.",
    "Extract or design realistic, internally consistent data matching the context below. Preserve every exact number, category, year, and unit mentioned in the context/sample answer.",
    forcedTypeHint,
    "CRITICAL RULES:",
    "- PRESERVE THE EXACT ORDER written in the recall/prompt (or natural chronological/logical order for years, months, or age brackets). NEVER sort ascending or descending unless the prompt explicitly says \"ranked\", \"sorted\", or \"from highest to lowest\".",
    "- Keep labels concise and readable so they fit cleanly on an 1100x680 academic chart.",
    "- For bar_vertical / bar_horizontal / dot / line: 3 to 10 categories matching the recall, 1 to 3 series.",
    "- For pie: 4 to 6 slices summing to ~100 (set unit: \"%\").",
    "- For table: 3 to 5 columns, 4 to 6 concise rows.",
    "Return ONLY valid JSON matching this schema:",
    "{",
    '  "chart_type": "bar_vertical" | "bar_horizontal" | "dot" | "line" | "pie" | "table",',
    '  "title": "Clear Concise Chart Title",',
    '  "subtitle": "Optional short subtitle or timeframe",',
    '  "x_label": "Optional X-axis label",',
    '  "y_label": "Optional Y-axis label (with unit)",',
    '  "unit": "%" | "$" | "M" | "",',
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
              temperature: 0.25,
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
      return normalizeChartSpec(parsed, fallbackTitle, options);
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(lastErr);
}

function renderLegend(series: DiChartSeries[], y: number, W: number, palette: AcademicPalette): string {
  if (series.length <= 1) return "";
  const itemW = 180;
  const totalW = series.length * itemW;
  const startX = Math.max(70, (W - totalW) / 2);
  return series
    .map((s, idx) => {
      const color = palette.series[idx % palette.series.length];
      const x = startX + idx * itemW;
      return `<rect x="${x}" y="${y - 12}" width="15" height="15" rx="3" fill="${color}"/>
        <text x="${x + 22}" y="${y + 1}" fill="#1e293b" font-size="14" font-weight="600">${escXml(truncate(s.name, 19))}</text>`;
    })
    .join("");
}

function renderVerticalBarSvg(
  spec: DiChartSpec,
  palette: AcademicPalette,
  colorMode: SingleSeriesColorMode
): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const series = spec.series || [];
  const hasLegend = series.length > 1;
  const plotLeft = 112;
  const plotRight = W - 56;
  const plotTop = hasLegend ? 152 : 122;
  const plotBottom = H - 116;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const axis = computeNiceAxis(rawMax);
  const singlePeak = series.length === 1 ? Math.max(0, ...series[0].values) : 0;

  const gridLines: string[] = [];
  for (let i = 0; i <= axis.ticks; i++) {
    const val = axis.step * i;
    const y = plotBottom - (plotH * val) / axis.max;
    gridLines.push(
      `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${i === 0 ? "#475569" : "#e2e8f0"}" stroke-width="${i === 0 ? 1.6 : 1}" />`,
      `<text x="${plotLeft - 14}" y="${(y + 5).toFixed(1)}" fill="#334155" font-size="14" font-weight="600" text-anchor="end">${escXml(formatNum(val, spec.unit))}</text>`
    );
  }

  const groupW = plotW / Math.max(1, categories.length);
  const isCompactCount = categories.length <= 5;
  const barGap = isCompactCount ? 8 : 5;
  const usableGroupW = isCompactCount
    ? Math.min(groupW * 0.62, 136)
    : Math.min(groupW * 0.74, 118);
  const maxBarW = isCompactCount ? 84 : 56;
  const barW = Math.min(
    maxBarW,
    Math.max(14, (usableGroupW - barGap * (series.length - 1)) / Math.max(1, series.length))
  );
  const catFontSize = categories.length >= 7 ? 13 : 14.5;
  const valFontSize = categories.length >= 8 ? 11.5 : 13;

  const bars: string[] = [];
  categories.forEach((cat, ci) => {
    const groupCenterX = plotLeft + ci * groupW + groupW / 2;
    const totalBarsW = series.length * barW + (series.length - 1) * barGap;
    const startX = groupCenterX - totalBarsW / 2;

    series.forEach((s, si) => {
      const v = Math.max(0, s.values[ci] ?? 0);
      const bh = (v / axis.max) * plotH;
      const bx = startX + si * (barW + barGap);
      const by = plotBottom - bh;
      const color =
        series.length === 1
          ? getSingleSeriesFill(ci, v, singlePeak, palette, colorMode)
          : palette.series[si % palette.series.length];

      bars.push(
        `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="4" fill="${color}" />`,
        `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 8).toFixed(1)}" fill="#0f172a" font-size="${valFontSize}" font-weight="700" text-anchor="middle">${escXml(formatNum(v, spec.unit))}</text>`
      );
    });

    const cleanCat = truncate(cat, categories.length >= 7 ? 16 : 22);
    const spaceIdx = cleanCat.length > 13 ? cleanCat.lastIndexOf(" ", 14) : -1;
    if (spaceIdx > 2 && spaceIdx < cleanCat.length - 2) {
      const line1 = cleanCat.slice(0, spaceIdx);
      const line2 = cleanCat.slice(spaceIdx + 1);
      bars.push(
        `<text x="${groupCenterX.toFixed(1)}" y="${plotBottom + 24}" fill="#0f172a" font-size="${catFontSize}" font-weight="600" text-anchor="middle">${escXml(line1)}</text>`,
        `<text x="${groupCenterX.toFixed(1)}" y="${plotBottom + 42}" fill="#0f172a" font-size="${catFontSize}" font-weight="600" text-anchor="middle">${escXml(line2)}</text>`
      );
    } else {
      bars.push(
        `<text x="${groupCenterX.toFixed(1)}" y="${plotBottom + 28}" fill="#0f172a" font-size="${catFontSize}" font-weight="600" text-anchor="middle">${escXml(cleanCat)}</text>`
      );
    }
  });

  const yAxisLabel = spec.y_label
    ? `<text x="30" y="${(plotTop + plotBottom) / 2}" fill="#1e293b" font-size="14.5" font-weight="700" text-anchor="middle" transform="rotate(-90 30 ${(plotTop + plotBottom) / 2})">${escXml(truncate(spec.y_label, 34))}</text>`
    : "";
  const xAxisLabel = spec.x_label
    ? `<text x="${(plotLeft + plotRight) / 2}" y="${H - 46}" fill="#1e293b" font-size="14.5" font-weight="700" text-anchor="middle">${escXml(truncate(spec.x_label, 48))}</text>`
    : "";

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${renderLegend(series, 122, W, palette)}
    ${gridLines.join("\n")}
    <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="#475569" stroke-width="1.6" />
    ${bars.join("\n")}
    ${yAxisLabel}
    ${xAxisLabel}`
  );
}

function renderHorizontalBarSvg(
  spec: DiChartSpec,
  palette: AcademicPalette,
  colorMode: SingleSeriesColorMode
): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const series = spec.series || [];
  const hasLegend = series.length > 1;

  const longestLabel = Math.max(8, ...categories.map((c) => c.length));
  const plotLeft = Math.min(285, Math.max(155, longestLabel * 8.4 + 34));
  const plotRight = W - 82;
  const plotTop = hasLegend ? 148 : 118;
  const plotBottom = H - 104;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const axis = computeNiceAxis(rawMax);
  const singlePeak = series.length === 1 ? Math.max(0, ...series[0].values) : 0;

  const gridLines: string[] = [];
  for (let i = 0; i <= axis.ticks; i++) {
    const val = axis.step * i;
    const x = plotLeft + (plotW * val) / axis.max;
    gridLines.push(
      `<line x1="${x.toFixed(1)}" y1="${plotTop}" x2="${x.toFixed(1)}" y2="${plotBottom}" stroke="${i === 0 ? "#475569" : "#e2e8f0"}" stroke-width="${i === 0 ? 1.6 : 1}" />`,
      `<text x="${x.toFixed(1)}" y="${plotBottom + 26}" fill="#334155" font-size="14" font-weight="600" text-anchor="middle">${escXml(formatNum(val, spec.unit))}</text>`
    );
  }

  const groupH = plotH / Math.max(1, categories.length);
  const isCompactCount = categories.length <= 5;
  const barGap = isCompactCount ? 6 : 4;
  const usableGroupH = isCompactCount
    ? Math.min(groupH * 0.58, 58)
    : Math.min(groupH * 0.7, 44);
  const barH = Math.max(
    12,
    (usableGroupH - barGap * (series.length - 1)) / Math.max(1, series.length)
  );
  const catFontSize = categories.length >= 8 ? 13 : 14.5;
  const valFontSize = categories.length >= 8 ? 12.5 : 13.5;

  const bars: string[] = [];
  categories.forEach((cat, ci) => {
    const groupCenterY = plotTop + ci * groupH + groupH / 2;
    const totalBarsH = series.length * barH + (series.length - 1) * barGap;
    const startY = groupCenterY - totalBarsH / 2;

    series.forEach((s, si) => {
      const v = Math.max(0, s.values[ci] ?? 0);
      const bw = (v / axis.max) * plotW;
      const by = startY + si * (barH + barGap);
      const color =
        series.length === 1
          ? getSingleSeriesFill(ci, v, singlePeak, palette, colorMode)
          : palette.series[si % palette.series.length];

      bars.push(
        `<rect x="${plotLeft}" y="${by.toFixed(1)}" width="${Math.max(2, bw).toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${color}" />`,
        `<text x="${(plotLeft + bw + 10).toFixed(1)}" y="${(by + barH / 2 + 4.5).toFixed(1)}" fill="#0f172a" font-size="${valFontSize}" font-weight="700">${escXml(formatNum(v, spec.unit))}</text>`
      );
    });

    bars.push(
      `<text x="${plotLeft - 14}" y="${(groupCenterY + 5).toFixed(1)}" fill="#0f172a" font-size="${catFontSize}" font-weight="600" text-anchor="end">${escXml(truncate(cat, 30))}</text>`
    );
  });

  const bottomAxisLabel = spec.y_label || spec.x_label;
  const xAxisLabel = bottomAxisLabel
    ? `<text x="${(plotLeft + plotRight) / 2}" y="${H - 44}" fill="#1e293b" font-size="14.5" font-weight="700" text-anchor="middle">${escXml(truncate(bottomAxisLabel, 48))}</text>`
    : "";

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${renderLegend(series, 120, W, palette)}
    ${gridLines.join("\n")}
    <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="#475569" stroke-width="1.6" />
    ${bars.join("\n")}
    ${xAxisLabel}`
  );
}

function renderDotPlotSvg(
  spec: DiChartSpec,
  palette: AcademicPalette,
  colorMode: SingleSeriesColorMode
): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const series = spec.series || [];
  const hasLegend = series.length > 1;

  const longestLabel = Math.max(8, ...categories.map((c) => c.length));
  const plotLeft = Math.min(285, Math.max(155, longestLabel * 8.4 + 34));
  const plotRight = W - 88;
  const plotTop = hasLegend ? 150 : 120;
  const plotBottom = H - 104;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const axis = computeNiceAxis(rawMax);
  const singlePeak = series.length === 1 ? Math.max(0, ...series[0].values) : 0;

  const gridLines: string[] = [];
  for (let i = 0; i <= axis.ticks; i++) {
    const val = axis.step * i;
    const x = plotLeft + (plotW * val) / axis.max;
    gridLines.push(
      `<line x1="${x.toFixed(1)}" y1="${plotTop}" x2="${x.toFixed(1)}" y2="${plotBottom}" stroke="${i === 0 ? "#475569" : "#e2e8f0"}" stroke-width="${i === 0 ? 1.6 : 1}" stroke-dasharray="${i === 0 ? "" : "4 4"}" />`,
      `<text x="${x.toFixed(1)}" y="${plotBottom + 26}" fill="#334155" font-size="14" font-weight="600" text-anchor="middle">${escXml(formatNum(val, spec.unit))}</text>`
    );
  }

  const rowH = plotH / Math.max(1, categories.length);
  const items: string[] = [];

  categories.forEach((cat, ci) => {
    const cy = plotTop + ci * rowH + rowH / 2;
    // Subtle full-width guide track
    items.push(
      `<line x1="${plotLeft}" y1="${cy.toFixed(1)}" x2="${plotRight}" y2="${cy.toFixed(1)}" stroke="#f1f5f9" stroke-width="2" />`,
      `<text x="${plotLeft - 14}" y="${(cy + 5).toFixed(1)}" fill="#0f172a" font-size="14.5" font-weight="600" text-anchor="end">${escXml(truncate(cat, 30))}</text>`
    );

    if (series.length === 1) {
      const v = Math.max(0, series[0].values[ci] ?? 0);
      const dx = plotLeft + (v / axis.max) * plotW;
      const dotColor = getSingleSeriesFill(ci, v, singlePeak, palette, colorMode);
      items.push(
        `<line x1="${plotLeft}" y1="${cy.toFixed(1)}" x2="${dx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${dotColor}" stroke-width="3.2" stroke-linecap="round" opacity="0.72" />`,
        `<circle cx="${dx.toFixed(1)}" cy="${cy.toFixed(1)}" r="9" fill="${dotColor}" stroke="#ffffff" stroke-width="2.5" />`,
        `<text x="${(dx + 16).toFixed(1)}" y="${(cy + 5).toFixed(1)}" fill="#0f172a" font-size="13.5" font-weight="700">${escXml(formatNum(v, spec.unit))}</text>`
      );
    } else {
      const xs = series.map((s) => plotLeft + (Math.max(0, s.values[ci] ?? 0) / axis.max) * plotW);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      items.push(
        `<line x1="${minX.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${maxX.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#94a3b8" stroke-width="2.5" />`
      );
      series.forEach((s, si) => {
        const v = Math.max(0, s.values[ci] ?? 0);
        const dx = xs[si];
        const color = palette.series[si % palette.series.length];
        const labelOffsetY = si % 2 === 0 ? -14 : 22;
        items.push(
          `<circle cx="${dx.toFixed(1)}" cy="${cy.toFixed(1)}" r="8" fill="${color}" stroke="#ffffff" stroke-width="2" />`,
          `<text x="${dx.toFixed(1)}" y="${(cy + labelOffsetY).toFixed(1)}" fill="#1e293b" font-size="12" font-weight="700" text-anchor="middle">${escXml(formatNum(v, spec.unit))}</text>`
        );
      });
    }
  });

  const bottomAxisLabel = spec.y_label || spec.x_label;
  const xAxisLabel = bottomAxisLabel
    ? `<text x="${(plotLeft + plotRight) / 2}" y="${H - 44}" fill="#1e293b" font-size="14.5" font-weight="700" text-anchor="middle">${escXml(truncate(bottomAxisLabel, 48))}</text>`
    : "";

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${renderLegend(series, 120, W, palette)}
    ${gridLines.join("\n")}
    <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="#475569" stroke-width="1.6" />
    ${items.join("\n")}
    ${xAxisLabel}`
  );
}

function renderLineSvg(spec: DiChartSpec, palette: AcademicPalette): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const series = spec.series || [];
  const hasLegend = series.length > 1;
  const plotLeft = 112;
  const plotRight = W - 64;
  const plotTop = hasLegend ? 152 : 122;
  const plotBottom = H - 116;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const axis = computeNiceAxis(rawMax);

  const gridLines: string[] = [];
  for (let i = 0; i <= axis.ticks; i++) {
    const val = axis.step * i;
    const y = plotBottom - (plotH * val) / axis.max;
    gridLines.push(
      `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${i === 0 ? "#475569" : "#e2e8f0"}" stroke-width="${i === 0 ? 1.6 : 1}" />`,
      `<text x="${plotLeft - 14}" y="${(y + 5).toFixed(1)}" fill="#334155" font-size="14" font-weight="600" text-anchor="end">${escXml(formatNum(val, spec.unit))}</text>`
    );
  }

  const stepX = categories.length > 1 ? plotW / (categories.length - 1) : 0;
  const xCoords = categories.map((_, i) =>
    categories.length > 1 ? plotLeft + i * stepX : (plotLeft + plotRight) / 2
  );

  const xLabels = categories
    .map(
      (cat, i) =>
        `<text x="${xCoords[i].toFixed(1)}" y="${plotBottom + 28}" fill="#0f172a" font-size="14.5" font-weight="600" text-anchor="middle">${escXml(truncate(cat, 16))}</text>`
    )
    .join("\n");

  const linesAndDots = series
    .map((s, si) => {
      const color = series.length === 1 ? palette.singleFill : palette.series[si % palette.series.length];
      const pts = categories.map((_, i) => {
        const v = Math.max(0, s.values[i] ?? 0);
        return {
          x: xCoords[i],
          y: plotBottom - (v / axis.max) * plotH,
          v,
        };
      });
      const pathD = pts
        .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(" ");
      const areaD =
        series.length === 1 && pts.length > 1
          ? `<path d="${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${plotBottom} L ${pts[0].x.toFixed(1)} ${plotBottom} Z" fill="${palette.accentSoft}" opacity="0.5" />`
          : "";
      const dots = pts
        .map(
          (p) =>
            `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6" fill="#ffffff" stroke="${color}" stroke-width="3.2" />
             <text x="${p.x.toFixed(1)}" y="${(p.y - 13).toFixed(1)}" fill="#0f172a" font-size="12.5" font-weight="700" text-anchor="middle">${escXml(formatNum(p.v, spec.unit))}</text>`
        )
        .join("\n");
      return `${areaD}
      <path d="${pathD}" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}`;
    })
    .join("\n");

  const yAxisLabel = spec.y_label
    ? `<text x="30" y="${(plotTop + plotBottom) / 2}" fill="#1e293b" font-size="14.5" font-weight="700" text-anchor="middle" transform="rotate(-90 30 ${(plotTop + plotBottom) / 2})">${escXml(truncate(spec.y_label, 34))}</text>`
    : "";
  const xAxisLabel = spec.x_label
    ? `<text x="${(plotLeft + plotRight) / 2}" y="${H - 46}" fill="#1e293b" font-size="14.5" font-weight="700" text-anchor="middle">${escXml(truncate(spec.x_label, 48))}</text>`
    : "";

  return wrapSvgShell(
    W,
    H,
    spec.title,
    spec.subtitle,
    spec.source_note,
    `${renderLegend(series, 122, W, palette)}
    ${gridLines.join("\n")}
    <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="#475569" stroke-width="1.6" />
    ${linesAndDots}
    ${xLabels}
    ${yAxisLabel}
    ${xAxisLabel}`
  );
}

function renderPieSvg(spec: DiChartSpec, palette: AcademicPalette): string {
  const W = 1100;
  const H = 680;
  const categories = spec.categories || [];
  const vals = (spec.series?.[0]?.values || []).map((v) => Math.max(0, v));
  const total = vals.reduce((a, b) => a + b, 0) || 1;

  const cx = 355;
  const cy = 378;
  const r = 198;

  let startAngle = -Math.PI / 2;
  const slices: string[] = [];
  const legendItems: string[] = [];

  categories.forEach((cat, i) => {
    const val = vals[i] ?? 0;
    const pct = (val / total) * 100;
    const angle = (val / total) * Math.PI * 2;
    const endAngle = startAngle + angle;
    const color = palette.series[i % palette.series.length];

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
        const lx = cx + r * 0.65 * Math.cos(mid);
        const ly = cy + r * 0.65 * Math.sin(mid);
        slices.push(
          `<text x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" fill="#ffffff" font-size="14.5" font-weight="800" text-anchor="middle">${Math.round(pct)}%</text>`
        );
      }
    }

    const ly = 205 + i * 52;
    legendItems.push(
      `<rect x="625" y="${ly - 15}" width="19" height="19" rx="4" fill="${color}" />`,
      `<text x="654" y="${ly}" fill="#0f172a" font-size="15.5" font-weight="700">${escXml(truncate(cat, 26))}</text>`,
      `<text x="1028" y="${ly}" fill="#334155" font-size="15.5" font-weight="800" text-anchor="end">${escXml(formatNum(val, spec.unit))} (${Math.round(pct)}%)</text>`,
      `<line x1="625" y1="${ly + 16}" x2="1028" y2="${ly + 16}" stroke="#f1f5f9" stroke-width="1.2" />`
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
    <text x="${cx}" y="${cy + 5}" fill="#1e293b" font-size="15.5" font-weight="800" text-anchor="middle">Total</text>
    ${legendItems.join("\n")}`
  );
}

function renderTableSvg(spec: DiChartSpec, palette: AcademicPalette): string {
  const W = 1100;
  const H = 680;
  const cols = spec.columns || [];
  const rows = spec.rows || [];
  const tableX = 54;
  const tableY = 128;
  const tableW = W - 108;
  const colW = tableW / Math.max(1, cols.length);
  const headerH = 56;
  const rowH = Math.min(74, Math.max(48, Math.floor((H - 224) / Math.max(1, rows.length))));

  const headerCells = cols
    .map((col, ci) => {
      const x = tableX + ci * colW;
      return `<text x="${(x + colW / 2).toFixed(1)}" y="${tableY + 34}" fill="#ffffff" font-size="15.5" font-weight="800" text-anchor="middle">${escXml(truncate(col, 24))}</text>`;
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
          return `<text x="${(x + colW / 2).toFixed(1)}" y="${(ry + rowH / 2 + 5).toFixed(1)}" fill="${ci === 0 ? "#0f172a" : "#334155"}" font-size="15" font-weight="${ci === 0 ? "700" : "500"}" text-anchor="middle">${escXml(truncate(val, 26))}</text>`;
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
    <path d="M ${tableX + 10} ${tableY} H ${tableX + tableW - 10} Q ${tableX + tableW} ${tableY} ${tableX + tableW} ${tableY + 10} V ${tableY + headerH} H ${tableX} V ${tableY + 10} Q ${tableX} ${tableY} ${tableX + 10} ${tableY} Z" fill="${palette.headerBg}" />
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
    ? `<text x="${W / 2}" y="84" fill="#475569" font-size="15" font-weight="500" text-anchor="middle">${escXml(truncate(subtitle, 90))}</text>`
    : "";
  const foot = sourceNote
    ? `<text x="54" y="${H - 18}" fill="#94a3b8" font-size="12" font-weight="500">${escXml(truncate(sourceNote, 85))}</text>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">
  <rect width="${W}" height="${H}" fill="#ffffff" />
  <rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5" />
  <text x="${W / 2}" y="54" fill="#0f172a" font-size="23" font-weight="800" text-anchor="middle">${escXml(truncate(title, 72))}</text>
  ${sub}
  ${bodySvg}
  ${foot}
  <text x="${W - 28}" y="${H - 18}" fill="#94a3b8" font-size="12.5" font-weight="700" text-anchor="end">CLBTrack</text>
</svg>`;
}

export async function composeDiChartSvg(
  row: any,
  customPrompt?: string,
  chartTypeOverride?: DiChartTypeOverride
): Promise<DiChartComposeResult> {
  const c = (row?.content || {}) as Record<string, any>;
  const fallbackTitle = String(row?.title || "Data Overview").trim();
  const seed = String(row?.id || fallbackTitle || "di");
  const palette = pickPalette(seed);
  const colorMode = pickSingleSeriesColorMode(seed);

  // Check explicit cues in priority order: customPrompt -> title -> image_prompt/prompt_text
  const explicitCue =
    detectExplicitChartCue(customPrompt || "") ||
    detectExplicitChartCue(row?.title || "") ||
    detectExplicitChartCue([c.image_prompt || "", c.prompt_text || ""].join(" "));

  const specOptions = {
    seed,
    explicitCue,
    override: chartTypeOverride || "auto",
  };

  const spec: DiChartSpec =
    !customPrompt && c.chart_data && typeof c.chart_data === "object"
      ? normalizeChartSpec(c.chart_data, fallbackTitle, specOptions)
      : await extractDiChartSpecWithGemini(row, customPrompt, specOptions);

  let svg: string;
  switch (spec.chart_type) {
    case "bar_horizontal":
      svg = renderHorizontalBarSvg(spec, palette, colorMode);
      break;
    case "dot":
      svg = renderDotPlotSvg(spec, palette, colorMode);
      break;
    case "line":
      svg = renderLineSvg(spec, palette);
      break;
    case "pie":
      svg = renderPieSvg(spec, palette);
      break;
    case "table":
      svg = renderTableSvg(spec, palette);
      break;
    case "bar_vertical":
    default:
      svg = renderVerticalBarSvg(spec, palette, colorMode);
      break;
  }

  return {
    svg,
    chartType: spec.chart_type,
    title: spec.title,
  };
}
