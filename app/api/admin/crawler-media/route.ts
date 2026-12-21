import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import {
  getMimeTypeForFile,
  resolveCrawlerMediaFile,
} from "@/lib/crawlerBridge";

const ALLOWED_MEDIA_EXTS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".svg",
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".mpeg",
  ".mp4",
  ".webm",
]);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const relPath = searchParams.get("path") || "";

  try {
    if (!relPath) {
      return NextResponse.json(
        { error: "Missing 'path' query parameter." },
        { status: 400 }
      );
    }

    const lowerRel = relPath.toLowerCase().split("?")[0];
    const dotIdx = lowerRel.lastIndexOf(".");
    const ext = dotIdx >= 0 ? lowerRel.slice(dotIdx) : "";
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return NextResponse.json(
        { error: "Disallowed media file extension." },
        { status: 403 }
      );
    }

    const filePath = resolveCrawlerMediaFile(relPath);
    if (!filePath) {
      return NextResponse.json(
        { error: "Media file not found or path invalid." },
        { status: 404 }
      );
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const contentType = getMimeTypeForFile(filePath);
    const rangeHeader = req.headers.get("range");

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

        if (isNaN(start) || isNaN(end) || start > end || start >= totalSize) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${totalSize}` },
          });
        }

        const chunkSize = end - start + 1;
        const fd = fs.openSync(filePath, "r");
        try {
          const buffer = Buffer.alloc(chunkSize);
          fs.readSync(fd, buffer, 0, chunkSize, start);
          return new NextResponse(new Uint8Array(buffer), {
            status: 206,
            headers: {
              "Content-Range": `bytes ${start}-${end}/${totalSize}`,
              "Accept-Ranges": "bytes",
              "Content-Length": String(chunkSize),
              "Content-Type": contentType,
              "Cache-Control": "private, max-age=3600",
            },
          });
        } finally {
          fs.closeSync(fd);
        }
      }
    }

    const fileBuffer = fs.readFileSync(filePath);
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(totalSize),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
