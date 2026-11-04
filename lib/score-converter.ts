/**
 * Standardized Score Converter for Canadian Immigration & Language Exams
 * Maps raw exam metrics to CLB (Canadian Language Benchmark) and NCLC (Niveau de compétence linguistique canadien).
 */

export type ExamTarget = "celpip" | "pte-core" | "tcf-canada" | "tef-canada";

export interface BenchmarkConversion {
    benchmarkLevel: number; // e.g. 4, 5, 6, 7, 8, 9, 10
    benchmarkLabel: string; // e.g. "CLB 9" or "NCLC 7"
    expressEntryEligibility: boolean; // >= CLB 7 / NCLC 7 is the golden standard
    maxCrsBonus: boolean; // >= CLB 9 / NCLC 9 unlocks max skill transferability points
    description: string;
}

/**
 * CELPIP to CLB (Direct 1:1 mapping for CELPIP General)
 */
export function celpipToClb(score: number): BenchmarkConversion {
    const level = Math.min(Math.max(Math.floor(score), 3), 12);
    return {
        benchmarkLevel: level,
        benchmarkLabel: `CLB ${level}`,
        expressEntryEligibility: level >= 7,
        maxCrsBonus: level >= 9,
        description:
            level >= 9
                ? "Niveau avancé - Points maximaux d'adaptabilité Express Entry"
                : level >= 7
                ? "Niveau intermédiaire supérieur - Seuil d'admissibilité Express Entry"
                : "Niveau intermédiaire de base",
    };
}

/**
 * PTE Core to CLB mapping (Official Pearson Concordance)
 */
export function pteCoreToClb(
    skill: "reading" | "writing" | "listening" | "speaking",
    score: number
): BenchmarkConversion {
    let level = 4;

    if (skill === "reading") {
        if (score >= 88) level = 10;
        else if (score >= 78) level = 9;
        else if (score >= 69) level = 8;
        else if (score >= 60) level = 7;
        else if (score >= 51) level = 6;
        else if (score >= 42) level = 5;
        else level = 4;
    } else if (skill === "writing") {
        if (score >= 90) level = 10;
        else if (score >= 88) level = 9;
        else if (score >= 79) level = 8;
        else if (score >= 69) level = 7;
        else if (score >= 60) level = 6;
        else if (score >= 51) level = 5;
        else level = 4;
    } else if (skill === "listening") {
        if (score >= 89) level = 10;
        else if (score >= 82) level = 9;
        else if (score >= 71) level = 8;
        else if (score >= 60) level = 7;
        else if (score >= 50) level = 6;
        else if (score >= 39) level = 5;
        else level = 4;
    } else {
        // speaking
        if (score >= 89) level = 10;
        else if (score >= 84) level = 9;
        else if (score >= 76) level = 8;
        else if (score >= 68) level = 7;
        else if (score >= 59) level = 6;
        else if (score >= 51) level = 5;
        else level = 4;
    }

    return {
        benchmarkLevel: level,
        benchmarkLabel: `CLB ${level}`,
        expressEntryEligibility: level >= 7,
        maxCrsBonus: level >= 9,
        description:
            level >= 9
                ? "Advanced Proficiency (Max Express Entry CRS points)"
                : level >= 7
                ? "Competent / Express Entry Baseline"
                : "Basic Proficiency",
    };
}

/**
 * TCF Canada to NCLC mapping (France Éducation international)
 * - Compréhension orale / écrite: scale 100 - 699
 * - Expression orale / écrite: scale 0 - 20
 */
export function tcfToNclc(
    skill: "co" | "ce" | "ee" | "eo",
    score: number
): BenchmarkConversion {
    let level = 4;

    if (skill === "co") {
        // Compréhension orale (100 - 699)
        if (score >= 549) level = 10;
        else if (score >= 503) level = 9;
        else if (score >= 458) level = 8;
        else if (score >= 398) level = 7;
        else if (score >= 369) level = 6;
        else if (score >= 331) level = 5;
        else level = 4;
    } else if (skill === "ce") {
        // Compréhension écrite (100 - 699)
        if (score >= 549) level = 10;
        else if (score >= 503) level = 9;
        else if (score >= 453) level = 8;
        else if (score >= 406) level = 7;
        else if (score >= 375) level = 6;
        else if (score >= 342) level = 5;
        else level = 4;
    } else if (skill === "ee") {
        // Expression écrite (0 - 20)
        if (score >= 16) level = 10;
        else if (score >= 14) level = 9;
        else if (score >= 12) level = 8;
        else if (score >= 10) level = 7;
        else if (score >= 7) level = 6;
        else if (score >= 6) level = 5;
        else level = 4;
    } else {
        // Expression orale (0 - 20)
        if (score >= 16) level = 10;
        else if (score >= 14) level = 9;
        else if (score >= 12) level = 8;
        else if (score >= 10) level = 7;
        else if (score >= 7) level = 6;
        else if (score >= 6) level = 5;
        else level = 4;
    }

    return {
        benchmarkLevel: level,
        benchmarkLabel: `NCLC ${level}`,
        expressEntryEligibility: level >= 7,
        maxCrsBonus: level >= 9,
        description:
            level >= 9
                ? "Niveau C1/C2 (Bonus maximal Entrée Express francophone)"
                : level >= 7
                ? "Niveau B2 (Seuil d'admissibilité Entrée Express & Mobilité Francophone)"
                : "Niveau B1 (Compétence de base)",
    };
}

/**
 * TEF Canada to NCLC mapping (CCI Paris Île-de-France)
 * Scales: 0 - 699 across all four components
 */
export function tefToNclc(
    skill: "co" | "ce" | "ee" | "eo",
    score: number
): BenchmarkConversion {
    let level = 4;

    if (skill === "co") {
        if (score >= 541) level = 10;
        else if (score >= 500) level = 9;
        else if (score >= 458) level = 8;
        else if (score >= 398) level = 7;
        else if (score >= 369) level = 6;
        else if (score >= 331) level = 5;
        else level = 4;
    } else if (skill === "ce") {
        if (score >= 541) level = 10;
        else if (score >= 500) level = 9;
        else if (score >= 453) level = 8;
        else if (score >= 406) level = 7;
        else if (score >= 375) level = 6;
        else if (score >= 342) level = 5;
        else level = 4;
    } else if (skill === "ee") {
        if (score >= 541) level = 10;
        else if (score >= 500) level = 9;
        else if (score >= 450) level = 8;
        else if (score >= 400) level = 7;
        else if (score >= 350) level = 6;
        else if (score >= 300) level = 5;
        else level = 4;
    } else {
        // eo
        if (score >= 541) level = 10;
        else if (score >= 500) level = 9;
        else if (score >= 450) level = 8;
        else if (score >= 400) level = 7;
        else if (score >= 350) level = 6;
        else if (score >= 300) level = 5;
        else level = 4;
    }

    return {
        benchmarkLevel: level,
        benchmarkLabel: `NCLC ${level}`,
        expressEntryEligibility: level >= 7,
        maxCrsBonus: level >= 9,
        description:
            level >= 9
                ? "Niveau C1/C2 - Points bonis Mobilité et Entrée Express"
                : level >= 7
                ? "Niveau B2 - Seuil de sélection Express Entry"
                : "Niveau B1 - En cours d'acquisition",
    };
}

