import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export async function GET() {
  try {
    const indexPath = path.join(process.cwd(), "data", "celpip-mocks", "index.json");
    if (!fs.existsSync(indexPath)) {
      return NextResponse.json({ mocks: [], error: "Mock index not built yet" }, { status: 404 });
    }
    const raw = fs.readFileSync(indexPath, "utf-8");
    const mocks = JSON.parse(raw);
    return NextResponse.json(
      { mocks },
      {
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load CELPIP mocks index" },
      { status: 500 }
    );
  }
}
