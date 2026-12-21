import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export interface PteMockSummary {
  slug: string;
  mock_number: number;
  title: string;
  duration_minutes: number;
  is_ready?: boolean;
  counts: {
    speaking_writing_items: number;
    reading_items: number;
    listening_items: number;
    total_items: number;
  };
}

export async function GET() {
  const dir = path.join(process.cwd(), "data", "pte-mocks");
  let mocks: PteMockSummary[] = [];

  try {
    const indexFp = path.join(dir, "index.json");
    if (fs.existsSync(indexFp)) {
      const parsed = JSON.parse(fs.readFileSync(indexFp, "utf8"));
      if (Array.isArray(parsed?.mocks)) {
        mocks = parsed.mocks;
      }
    }

    // Auto-discover any set-*.json files placed in data/pte-mocks/ not yet listed in index.json
    if (fs.existsSync(dir)) {
      const knownSlugs = new Set(mocks.map((m) => m.slug));
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.startsWith("set-") && f.endsWith(".json"))
        .sort();

      for (const file of files) {
        const slug = file.replace(/\.json$/, "");
        if (knownSlugs.has(slug)) continue;
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
          const sw = (raw.speaking?.length || 0) + (raw.writing?.length || 0);
          const rd = raw.reading?.length || 0;
          const ls = raw.listening?.length || 0;
          mocks.push({
            slug,
            mock_number: raw.mock_number ?? mocks.length + 1,
            title: raw.title || `PTE Core Mock Test ${mocks.length + 1}`,
            duration_minutes: raw.duration_minutes || 120,
            is_ready: true,
            counts: {
              speaking_writing_items: sw,
              reading_items: rd,
              listening_items: ls,
              total_items: sw + rd + ls,
            },
          });
        } catch {
          // ignore malformed file
        }
      }
    }
  } catch {
    mocks = [];
  }

  return NextResponse.json({
    exam: "pte-core",
    total: mocks.length,
    mocks,
  });
}
