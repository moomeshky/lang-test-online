import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { resolveRequestAccessTier } from "@/lib/quotaGuard";
import { canAccessCelpipMock } from "@/lib/accessPolicy";

const VALID_MOCK_ID = /^mock-(0[1-9]|1[0-9]|2[0-8])$/;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ mockId: string }> }
) {
  try {
    const { mockId } = await context.params;
    const cleanId = String(mockId || "").trim().toLowerCase();
    if (!VALID_MOCK_ID.test(cleanId)) {
      return NextResponse.json({ error: "Invalid mock test ID" }, { status: 400 });
    }

    const mockNumber = parseInt(cleanId.replace(/^mock-0?/, ""), 10);
    const tier = await resolveRequestAccessTier(req);
    if (!canAccessCelpipMock(mockNumber, tier)) {
      return NextResponse.json(
        {
          error: "MOCK_LOCKED",
          tier,
          requiresAuth: tier === "guest",
          message:
            tier === "guest"
              ? "برای شروع رایگان آزمون ماک ۱، لطفاً وارد حساب کاربری خود شوید."
              : "آزمون‌های ماک ۲ تا ۲۸ ویژه کاربران نسخه Pro است. آزمون ماک ۱ به صورت رایگان در دسترس شماست.",
        },
        { status: 403, headers: { "Cache-Control": "private, no-store" } }
      );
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
          "Cache-Control": "private, no-store",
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
