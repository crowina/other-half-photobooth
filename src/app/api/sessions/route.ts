import { NextResponse } from "next/server";
import {
  cookieOptions,
  DEVICE_COOKIE_NAME,
  getCurrentUser,
  getOrCreateDeviceId,
  isSupabaseConfigured,
} from "@/lib/identity";
import { createSession, listHistorySessions } from "@/lib/storage";
import type { FilterId, FrameStyleId, GroupSize } from "@/lib/types";

export async function GET() {
  try {
    const { deviceId, isNew } = await getOrCreateDeviceId();
    const user = await getCurrentUser();
    const sessions = await listHistorySessions({
      deviceId,
      userId: user?.id ?? null,
    });

    const res = NextResponse.json({
      sessions,
      user,
      storageMode: isSupabaseConfigured() ? "supabase" : "local",
    });

    if (isNew) {
      res.cookies.set(DEVICE_COOKIE_NAME, deviceId, cookieOptions());
    }
    return res;
  } catch (err) {
    console.error("GET /api/sessions error:", err);
    return NextResponse.json(
      { error: "Failed to load sessions" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      leftPhotos,
      maxParticipants = 2,
      filter = "bw",
      frameStyle = "black",
      captions = [],
      creatorName = "",
      creatorCity = "",
    } = body as {
      leftPhotos?: string[];
      maxParticipants?: GroupSize;
      filter?: FilterId;
      frameStyle?: FrameStyleId;
      captions?: string[];
      creatorName?: string;
      creatorCity?: string;
    };

    if (!Array.isArray(leftPhotos) || leftPhotos.length !== 4) {
      return NextResponse.json(
        { error: "Exactly 4 photos are required." },
        { status: 400 }
      );
    }

    const { deviceId, isNew } = await getOrCreateDeviceId();
    const user = await getCurrentUser();

    const session = await createSession({
      creatorDeviceId: deviceId,
      creatorUserId: user?.id ?? null,
      creatorName,
      creatorCity,
      maxParticipants,
      filter,
      frameStyle,
      captions: Array.isArray(captions) ? captions : [],
      leftPhotos,
    });

    const res = NextResponse.json({ session }, { status: 201 });
    if (isNew) {
      res.cookies.set(DEVICE_COOKIE_NAME, deviceId, cookieOptions());
    }
    return res;
  } catch (err) {
    console.error("POST /api/sessions error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to save session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
