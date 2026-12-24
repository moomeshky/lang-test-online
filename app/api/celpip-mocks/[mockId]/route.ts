import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const VALID_MOCK_ID = /^mock-(0[1-9]|1[0-9]|2[0-8])$/;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ mockId: string }> }
) {
  try {
    const { mockId } = await context.params;
    const cleanId = String(mockId || "").trim().toLowerCase();
    if (!VALID_MOCK_ID.test(cleanId)) {
      return NextResponse.json({ error: "Invalid mock test ID" }, { status: 400 });
    }

    const filePath = path.join(process.cwd(), "data", "celpip-mocks", `${cleanId}.json`);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "Mock test not found" }, { status: 404 });
    }

    const raw = fs.readFileSync(filePath, "utf-8");
    const mock = JSON.parse(raw);
    return NextResponse.json(
      { mock },
      {
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load CELPIP mock test" },
      { status: 500 }
    );
  }
}
