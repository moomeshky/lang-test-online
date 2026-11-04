import { NextRequest } from "next/server";
import { POST as evaluateSpeakingHandler } from "@/app/api/ai/evaluate-speaking/route";

export async function POST(req: NextRequest) {
  return evaluateSpeakingHandler(req);
}

