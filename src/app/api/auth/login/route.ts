import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  cookieOptions,
  DEVICE_COOKIE_NAME,
  getOrCreateDeviceId,
  getSupabaseAdmin,
  getSupabaseAnon,
  isSupabaseConfigured,
  signLocalAuthToken,
} from "@/lib/identity";
import {
  linkDeviceSessionsToUser,
  localSignIn,
  localSignUp,
} from "@/lib/storage";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email = "",
      password = "",
      mode = "signin",
    } = body as {
      email?: string;
      password?: string;
      mode?: "signin" | "signup";
    };

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const { deviceId, isNew } = await getOrCreateDeviceId();

    if (isSupabaseConfigured()) {
      const anon = getSupabaseAnon();
      let accessToken: string | null = null;
      let userId: string | null = null;
      let userEmail = trimmedEmail;

      if (mode === "signup") {
        // Create confirmed user via admin API so sign-up works seamlessly without email confirmation friction
        const admin = getSupabaseAdmin();
        const { error: createErr } = await admin.auth.admin.createUser({
          email: trimmedEmail,
          password,
          email_confirm: true,
        });
        if (createErr) {
          return NextResponse.json(
            { error: createErr.message },
            { status: 400 }
          );
        }
      }

      const { data, error } = await anon.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.session || !data.user) {
        return NextResponse.json(
          { error: error?.message || "Invalid email or password." },
          { status: 401 }
        );
      }

      accessToken = data.session.access_token;
      userId = data.user.id;
      userEmail = data.user.email || trimmedEmail;

      await linkDeviceSessionsToUser(deviceId, userId);

      const res = NextResponse.json({
        user: { id: userId, email: userEmail },
      });
      res.cookies.set(
        AUTH_COOKIE_NAME,
        accessToken,
        cookieOptions(60 * 60 * 24 * 30)
      );
      if (isNew) {
        res.cookies.set(DEVICE_COOKIE_NAME, deviceId, cookieOptions());
      }
      return res;
    }

    // Local dev auth fallback
    const user =
      mode === "signup"
        ? await localSignUp(trimmedEmail, password)
        : await localSignIn(trimmedEmail, password);

    await linkDeviceSessionsToUser(deviceId, user.id);

    const token = signLocalAuthToken(user);
    const res = NextResponse.json({ user });
    res.cookies.set(AUTH_COOKIE_NAME, token, cookieOptions(60 * 60 * 24 * 30));
    if (isNew) {
      res.cookies.set(DEVICE_COOKIE_NAME, deviceId, cookieOptions());
    }
    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Authentication failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
