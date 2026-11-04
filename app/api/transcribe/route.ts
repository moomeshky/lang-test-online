import { NextRequest } from "next/server";
import { POST as transcribeHandler } from "@/app/api/ai/transcribe-audio/route";

export async function POST(req: NextRequest) {
  return transcribeHandler(req);
}

