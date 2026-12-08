import { NextResponse } from "next/server";
import {
  cookieOptions,
  DEVICE_COOKIE_NAME,
  getCurrentUser,
  getOrCreateDeviceId,
  isSupabaseConfigured,
} from "@/lib/identity";

export async function GET() {
  const { deviceId, isNew } = await getOrCreateDeviceId();
  const user = await getCurrentUser();

  const res = NextResponse.json({
    user,
    storageMode: isSupabaseConfigured() ? "supabase" : "local",
  });

  if (isNew) {
    res.cookies.set(DEVICE_COOKIE_NAME, deviceId, cookieOptions());
  }
  return res;
}
