import { NextResponse } from "next/server";
import {
  cookieOptions,
  DEVICE_COOKIE_NAME,
  getCurrentUser,
  getOrCreateDeviceId,
  readDeviceId,
} from "@/lib/identity";
import {
  deleteSessionByOwner,
  getSessionById,
  joinSession,
} from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionById(id);
    if (!session) {
      return NextResponse.json(
        { error: "Photobooth session not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ session });
  } catch (err) {
    console.error("GET /api/sessions/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load session" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const {
      rightPhotos,
      photos,
      partnerName = "",
      partnerCity = "",
    } = body as {
      rightPhotos?: string[];
      photos?: string[];
      partnerName?: string;
      partnerCity?: string;
    };

    const submittedPhotos = Array.isArray(photos) ? photos : rightPhotos;

    if (!Array.isArray(submittedPhotos) || submittedPhotos.length !== 4) {
      return NextResponse.json(
        { error: "Exactly 4 photos are required to join the strip." },
        { status: 400 }
      );
    }

    const { deviceId, isNew } = await getOrCreateDeviceId();
    const user = await getCurrentUser();

    const session = await joinSession(id, {
      partnerDeviceId: deviceId,
      partnerUserId: user?.id ?? null,
      partnerName,
      partnerCity,
      photos: submittedPhotos,
    });

    const res = NextResponse.json({ session });
    if (isNew) {
      res.cookies.set(DEVICE_COOKIE_NAME, deviceId, cookieOptions());
    }
    return res;
  } catch (err) {
    console.error("PATCH /api/sessions/[id] error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to complete session";
    const status = message.includes("not found")
      ? 404
      : message.includes("already completed")
        ? 409
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deviceId = await readDeviceId();
    const user = await getCurrentUser();
    const deleted = await deleteSessionByOwner(id, {
      deviceId,
      userId: user?.id ?? null,
    });
    if (!deleted) {
      return NextResponse.json(
        { error: "Not authorized or session not found" },
        { status: 403 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/sessions/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete session" },
      { status: 500 }
    );
  }
}
