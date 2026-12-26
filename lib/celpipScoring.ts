/**
 * Official Paragon CELPIP-General Raw-to-CLB Score Conversion & Display Helpers.
 *
 * Official Paragon tables (out of 38 scored items):
 * - Listening (/38):
 *     35–38 = CLB 10–12 | 33–35 = CLB 9 | 30–33 = CLB 8 | 27–31 = CLB 7
 *     22–28 = CLB 6     | 17–23 = CLB 5 | 11–18 = CLB 4 |  7–12 = CLB 3 | 0–7 = M
 * - Reading (/38):
 *     33–38 = CLB 10–12 | 31–33 = CLB 9 | 28–31 = CLB 8 | 24–28 = CLB 7
 *     19–25 = CLB 6     | 15–20 = CLB 5 | 10–16 = CLB 4 |  8–11 = CLB 3 | 0–7 = M
 *
 * Note: Because official Paragon score bands overlap slightly depending on test-form
 * difficulty, each raw score maps to a clean estimated CLB label + midpoint numeric band.
 */

export type CelpipScoredSkill = "listening" | "reading" | "writing" | "speaking";

export interface CelpipClbEstimate {
  raw: number;
  maxRaw: number;
  label: string; // e.g. "CLB 10–12", "CLB 9", "CLB M"
  shortLabel: string; // e.g. "10–12", "9", "M"
  numericBand: number; // midpoint/representative 1..12 for averages
  isApproximate: boolean;
  noteFa: string;
}

/**
 * Convert an official full-section CELPIP Listening raw score (0..38) to estimated CLB.
 */
export function celpipListeningRawToClb(rawInput: number, total = 38): CelpipClbEstimate {
  const safeTotal = total > 0 ? total : 38;
  // Normalize proportionally to /38 if a test form has a slightly different total
  const raw = Math.max(0, Math.min(38, Math.round((rawInput / safeTotal) * 38)));

  let shortLabel = "M";
  let numericBand = 2;
  if (raw >= 35) {
    shortLabel = "10–12";
    numericBand = raw >= 37 ? 12 : raw === 36 ? 11 : 10;
  } else if (raw >= 33) {
    shortLabel = "9";
    numericBand = 9;
  } else if (raw >= 30) {
    shortLabel = "8";
    numericBand = 8;
  } else if (raw >= 27) {
    shortLabel = "7";
    numericBand = 7;
  } else if (raw >= 22) {
    shortLabel = "6";
    numericBand = 6;
  } else if (raw >= 17) {
    shortLabel = "5";
    numericBand = 5;
  } else if (raw >= 11) {
    shortLabel = "4";
    numericBand = 4;
  } else if (raw >= 7) {
    shortLabel = "3";
    numericBand = 3;
  }

  return {
    raw: Math.round(rawInput),
    maxRaw: safeTotal,
    label: `CLB ${shortLabel}`,
    shortLabel,
    numericBand,
    isApproximate: true,
    noteFa: "برآورد تقریبی بر اساس جدول رسمی Paragon (بسته به سختی فرم آزمون)",
  };
}

/**
 * Convert an official full-section CELPIP Reading raw score (0..38) to estimated CLB.
 */
export function celpipReadingRawToClb(rawInput: number, total = 38): CelpipClbEstimate {
  const safeTotal = total > 0 ? total : 38;
  const raw = Math.max(0, Math.min(38, Math.round((rawInput / safeTotal) * 38)));

  let shortLabel = "M";
  let numericBand = 2;
  if (raw >= 33) {
    shortLabel = "10–12";
    numericBand = raw >= 37 ? 12 : raw >= 35 ? 11 : 10;
  } else if (raw >= 31) {
    shortLabel = "9";
    numericBand = 9;
  } else if (raw >= 28) {
    shortLabel = "8";
    numericBand = 8;
  } else if (raw >= 24) {
    shortLabel = "7";
    numericBand = 7;
  } else if (raw >= 19) {
    shortLabel = "6";
    numericBand = 6;
  } else if (raw >= 15) {
    shortLabel = "5";
    numericBand = 5;
  } else if (raw >= 10) {
    shortLabel = "4";
    numericBand = 4;
  } else if (raw >= 8) {
    shortLabel = "3";
    numericBand = 3;
  }

  return {
    raw: Math.round(rawInput),
    maxRaw: safeTotal,
    label: `CLB ${shortLabel}`,
    shortLabel,
    numericBand,
    isApproximate: true,
    noteFa: "برآورد تقریبی بر اساس جدول رسمی Paragon (بسته به سختی فرم آزمون)",
  };
}

export function celpipRawToClb(
  skill: "listening" | "reading",
  raw: number,
  total = 38
): CelpipClbEstimate {
  return skill === "listening"
    ? celpipListeningRawToClb(raw, total)
    : celpipReadingRawToClb(raw, total);
}

/**
 * Format a single CELPIP practice attempt score cleanly without ever printing "100 / 12":
 * - Listening / Reading single practice task: "{correct} / {total}" when raw counts are known,
 *   otherwise "{pct}%" (never "{pct} / 12").
 * - Writing / Speaking (AI-graded 1–12): "CLB {score} / 12".
 */
export function formatCelpipPracticeScore(params: {
  skill?: string;
  score?: number | null;
  correct?: number | null;
  total?: number | null;
}): string {
  const skill = String(params.skill || "").toLowerCase();
  const isLR = skill === "listening" || skill === "reading";
  const hasRaw =
    typeof params.correct === "number" &&
    Number.isFinite(params.correct) &&
    typeof params.total === "number" &&
    params.total > 0;

  if (isLR) {
    if (hasRaw) return `${params.correct} / ${params.total}`;
    if (typeof params.score === "number" && Number.isFinite(params.score)) {
      return `${Math.round(params.score)}%`;
    }
    return "—";
  }

  // Writing / Speaking (CLB 1–12)
  if (typeof params.score === "number" && Number.isFinite(params.score)) {
    const val = params.score > 12 ? Math.max(1, Math.min(12, Math.round((params.score / 100) * 12))) : Math.round(params.score);
    return `CLB ${val} / 12`;
  }
  return "—";
}
