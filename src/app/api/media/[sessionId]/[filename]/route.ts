import fs from "fs/promises";
import { NextResponse } from "next/server";
import { getLocalMediaPath } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string; filename: string }> }
) {
  const { sessionId, filename } = await context.params;
  const filePath = getLocalMediaPath(sessionId, filename);
  if (!filePath) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = filename.split(".").pop()?.toLowerCase();
    const contentType =
      ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : "image/jpeg";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
