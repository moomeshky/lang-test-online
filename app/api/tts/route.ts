import { NextRequest, NextResponse } from "next/server";
import { EdgeTTS } from "@andresaya/edge-tts";

export async function POST(req: NextRequest) {
    try {
        const { text, voice = "en-CA-LiamNeural", rate = "+0%" } = await req.json();

        if (!text || typeof text !== "string") {
            return NextResponse.json({ error: "Text is required" }, { status: 400 });
        }

        // Microsoft Edge Text-to-Speech Engine
        const tts = new EdgeTTS();
        const result = await tts.generate(text, voice, { rate });
        const audioBuffer = Buffer.from(result.audio);

        // Return synthesized mp3 audio buffer
        return new NextResponse(audioBuffer, {
            status: 200,
            headers: {
                "Content-Type": "audio/mpeg",
                "Cache-Control": "public, max-age=86400, stale-while-revalidate=43200",
            },
        });
    } catch (error) {
        console.error("TTS generation failed:", error);
        return NextResponse.json(
            { error: "Failed to generate natural speech" },
            { status: 500 }
        );
    }
}
