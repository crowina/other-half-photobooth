import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { getSupabaseAdmin, isSupabaseConfigured } from "./identity";
import type { BoothSession, FilterId, FrameStyleId } from "./types";

const LOCAL_DIR = path.join(process.cwd(), ".local-storage");
const LOCAL_SESSIONS_FILE = path.join(LOCAL_DIR, "sessions.json");
const LOCAL_USERS_FILE = path.join(LOCAL_DIR, "users.json");
const LOCAL_UPLOADS_DIR = path.join(LOCAL_DIR, "uploads");

export function generateSessionId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.randomBytes(10);
  let id = "";
  for (let i = 0; i < 10; i++) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return id;
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; ext: string; mime: string } {
  const match = dataUrl.match(/^data:(image\/(jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) {
    throw new Error("Invalid image data URL");
  }
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const buffer = Buffer.from(match[3], "base64");
  if (buffer.byteLength > 2 * 1024 * 1024) {
    throw new Error("Single frame exceeds 2MB limit");
  }
  return { buffer, ext, mime };
}

async function ensureLocalDirs() {
  await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
}

async function readLocalSessions(): Promise<BoothSession[]> {
  await ensureLocalDirs();
  try {
    const raw = await fs.readFile(LOCAL_SESSIONS_FILE, "utf8");
    return JSON.parse(raw) as BoothSession[];
  } catch {
    return [];
  }
}

async function writeLocalSessions(sessions: BoothSession[]) {
  await ensureLocalDirs();
  await fs.writeFile(LOCAL_SESSIONS_FILE, JSON.stringify(sessions, null, 2), "utf8");
}

async function uploadFrames(
  sessionId: string,
  side: "left" | "right",
  dataUrls: string[]
): Promise<string[]> {
  const urls: string[] = [];

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    for (let i = 0; i < dataUrls.length; i++) {
      const { buffer, ext, mime } = decodeDataUrl(dataUrls[i]);
      const storagePath = `sessions/${sessionId}/${side}-${i}.${ext}`;
      const { error } = await admin.storage
        .from("photobooth")
        .upload(storagePath, new Uint8Array(buffer), {
          contentType: mime,
          upsert: true,
        });
      if (error) {
        throw new Error(`Storage upload failed: ${error.message}`);
      }
      const { data } = admin.storage.from("photobooth").getPublicUrl(storagePath);
      urls.push(data.publicUrl);
    }
    return urls;
  }

  await ensureLocalDirs();
  const sessionDir = path.join(LOCAL_UPLOADS_DIR, sessionId);
  await fs.mkdir(sessionDir, { recursive: true });
  for (let i = 0; i < dataUrls.length; i++) {
    const { buffer, ext } = decodeDataUrl(dataUrls[i]);
    const filename = `${side}-${i}.${ext}`;
    await fs.writeFile(path.join(sessionDir, filename), buffer);
    urls.push(`/api/media/${sessionId}/${filename}`);
  }
  return urls;
}

interface SupabaseSessionRow {
  id: string;
  status: "waiting" | "completed";
  creator_device_id: string;
  creator_user_id: string | null;
  creator_name: string;
  creator_city: string;
  partner_device_id: string | null;
  partner_user_id: string | null;
  partner_name: string;
  partner_city: string;
  filter: FilterId;
  frame_style: FrameStyleId;
  captions: string[];
  left_photos: string[];
  right_photos: string[];
  created_at: string;
  completed_at: string | null;
}

function mapRow(row: SupabaseSessionRow): BoothSession {
  return {
    id: row.id,
    status: row.status,
    creatorDeviceId: row.creator_device_id,
    creatorUserId: row.creator_user_id,
    creatorName: row.creator_name || "",
    creatorCity: row.creator_city || "",
    partnerDeviceId: row.partner_device_id,
    partnerUserId: row.partner_user_id,
    partnerName: row.partner_name || "",
    partnerCity: row.partner_city || "",
    filter: row.filter || "bw",
    frameStyle: row.frame_style || "black",
    captions: Array.isArray(row.captions) ? row.captions : [],
    leftPhotos: Array.isArray(row.left_photos) ? row.left_photos : [],
    rightPhotos: Array.isArray(row.right_photos) ? row.right_photos : [],
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

export async function createSession(input: {
  creatorDeviceId: string;
  creatorUserId: string | null;
  creatorName: string;
  creatorCity: string;
  filter: FilterId;
  frameStyle: FrameStyleId;
  captions: string[];
  leftPhotos: string[];
}): Promise<BoothSession> {
  const id = generateSessionId();
  const uploadedLeft = await uploadFrames(id, "left", input.leftPhotos);
  const now = new Date().toISOString();

  const session: BoothSession = {
    id,
    status: "waiting",
    creatorDeviceId: input.creatorDeviceId,
    creatorUserId: input.creatorUserId,
    creatorName: input.creatorName.trim().slice(0, 32),
    creatorCity: input.creatorCity.trim().slice(0, 32),
    partnerDeviceId: null,
    partnerUserId: null,
    partnerName: "",
    partnerCity: "",
    filter: input.filter,
    frameStyle: input.frameStyle,
    captions: input.captions.slice(0, 4).map((c) => c.trim().slice(0, 80)),
    leftPhotos: uploadedLeft,
    rightPhotos: [],
    createdAt: now,
    completedAt: null,
  };

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("sessions")
      .insert({
        id: session.id,
        status: session.status,
        creator_device_id: session.creatorDeviceId,
        creator_user_id: session.creatorUserId,
        creator_name: session.creatorName,
        creator_city: session.creatorCity,
        filter: session.filter,
        frame_style: session.frameStyle,
        captions: session.captions,
        left_photos: session.leftPhotos,
        right_photos: session.rightPhotos,
        created_at: session.createdAt,
      })
      .select()
      .single();
    if (error || !data) {
      throw new Error(`Failed to create session: ${error?.message ?? "unknown"}`);
    }
    return mapRow(data as SupabaseSessionRow);
  }

  const all = await readLocalSessions();
  all.unshift(session);
  await writeLocalSessions(all);
  return session;
}

export async function getSessionById(id: string): Promise<BoothSession | null> {
  if (!/^[a-z0-9_-]{4,32}$/i.test(id)) return null;

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("sessions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    return mapRow(data as SupabaseSessionRow);
  }

  const all = await readLocalSessions();
  return all.find((s) => s.id === id) ?? null;
}

export async function completeSession(
  id: string,
  input: {
    partnerDeviceId: string;
    partnerUserId: string | null;
    partnerName: string;
    partnerCity: string;
    rightPhotos: string[];
  }
): Promise<BoothSession> {
  const existing = await getSessionById(id);
  if (!existing) {
    throw new Error("Session not found");
  }
  if (existing.status === "completed") {
    throw new Error("Session is already completed");
  }

  const uploadedRight = await uploadFrames(id, "right", input.rightPhotos);
  const completedAt = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("sessions")
      .update({
        status: "completed",
        partner_device_id: input.partnerDeviceId,
        partner_user_id: input.partnerUserId,
        partner_name: input.partnerName.trim().slice(0, 32),
        partner_city: input.partnerCity.trim().slice(0, 32),
        right_photos: uploadedRight,
        completed_at: completedAt,
      })
      .eq("id", id)
      .select()
      .single();
    if (error || !data) {
      throw new Error(`Failed to complete session: ${error?.message ?? "unknown"}`);
    }
    return mapRow(data as SupabaseSessionRow);
  }

  const all = await readLocalSessions();
  const idx = all.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error("Session not found");
  const updated: BoothSession = {
    ...all[idx],
    status: "completed",
    partnerDeviceId: input.partnerDeviceId,
    partnerUserId: input.partnerUserId,
    partnerName: input.partnerName.trim().slice(0, 32),
    partnerCity: input.partnerCity.trim().slice(0, 32),
    rightPhotos: uploadedRight,
    completedAt,
  };
  all[idx] = updated;
  await writeLocalSessions(all);
  return updated;
}

export async function listHistorySessions(params: {
  deviceId: string | null;
  userId: string | null;
}): Promise<BoothSession[]> {
  if (!params.deviceId && !params.userId) return [];

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    const filters: string[] = [];
    if (params.deviceId) {
      filters.push(`creator_device_id.eq.${params.deviceId}`);
      filters.push(`partner_device_id.eq.${params.deviceId}`);
    }
    if (params.userId) {
      filters.push(`creator_user_id.eq.${params.userId}`);
      filters.push(`partner_user_id.eq.${params.userId}`);
    }
    const { data, error } = await admin
      .from("sessions")
      .select("*")
      .or(filters.join(","))
      .order("created_at", { ascending: false })
      .limit(100);
    if (error || !data) return [];
    return (data as SupabaseSessionRow[]).map(mapRow);
  }

  const all = await readLocalSessions();
  return all
    .filter((s) => {
      const matchDevice =
        params.deviceId &&
        (s.creatorDeviceId === params.deviceId ||
          s.partnerDeviceId === params.deviceId);
      const matchUser =
        params.userId &&
        (s.creatorUserId === params.userId || s.partnerUserId === params.userId);
      return Boolean(matchDevice || matchUser);
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function linkDeviceSessionsToUser(
  deviceId: string,
  userId: string
): Promise<void> {
  if (!deviceId || !userId) return;

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    await admin
      .from("sessions")
      .update({ creator_user_id: userId })
      .eq("creator_device_id", deviceId)
      .is("creator_user_id", null);
    await admin
      .from("sessions")
      .update({ partner_user_id: userId })
      .eq("partner_device_id", deviceId)
      .is("partner_user_id", null);
    return;
  }

  const all = await readLocalSessions();
  let changed = false;
  for (const s of all) {
    if (s.creatorDeviceId === deviceId && !s.creatorUserId) {
      s.creatorUserId = userId;
      changed = true;
    }
    if (s.partnerDeviceId === deviceId && !s.partnerUserId) {
      s.partnerUserId = userId;
      changed = true;
    }
  }
  if (changed) {
    await writeLocalSessions(all);
  }
}

export async function deleteSessionByOwner(
  id: string,
  params: { deviceId: string | null; userId: string | null }
): Promise<boolean> {
  const existing = await getSessionById(id);
  if (!existing) return false;

  const isOwner =
    (params.deviceId &&
      (existing.creatorDeviceId === params.deviceId ||
        existing.partnerDeviceId === params.deviceId)) ||
    (params.userId &&
      (existing.creatorUserId === params.userId ||
        existing.partnerUserId === params.userId));

  if (!isOwner) return false;

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    await admin.from("sessions").delete().eq("id", id);
    return true;
  }

  const all = await readLocalSessions();
  const next = all.filter((s) => s.id !== id);
  await writeLocalSessions(next);
  return true;
}

// Local dev user store (used only when Supabase is not configured)
interface LocalUserRecord {
  id: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

async function readLocalUsers(): Promise<LocalUserRecord[]> {
  await ensureLocalDirs();
  try {
    const raw = await fs.readFile(LOCAL_USERS_FILE, "utf8");
    return JSON.parse(raw) as LocalUserRecord[];
  } catch {
    return [];
  }
}

async function writeLocalUsers(users: LocalUserRecord[]) {
  await ensureLocalDirs();
  await fs.writeFile(LOCAL_USERS_FILE, JSON.stringify(users, null, 2), "utf8");
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export async function localSignUp(
  email: string,
  password: string
): Promise<{ id: string; email: string }> {
  const normalized = email.trim().toLowerCase();
  const users = await readLocalUsers();
  if (users.some((u) => u.email === normalized)) {
    throw new Error("An account with this email already exists.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const record: LocalUserRecord = {
    id: crypto.randomUUID(),
    email: normalized,
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
  users.push(record);
  await writeLocalUsers(users);
  return { id: record.id, email: record.email };
}

export async function localSignIn(
  email: string,
  password: string
): Promise<{ id: string; email: string }> {
  const normalized = email.trim().toLowerCase();
  const users = await readLocalUsers();
  const user = users.find((u) => u.email === normalized);
  if (!user) {
    throw new Error("Invalid email or password.");
  }
  const hash = hashPassword(password, user.salt);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(user.passwordHash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("Invalid email or password.");
  }
  return { id: user.id, email: user.email };
}

export function getLocalMediaPath(sessionId: string, filename: string): string | null {
  if (!/^[a-z0-9_-]{4,32}$/i.test(sessionId)) return null;
  if (!/^(left|right)-[0-3]\.(jpg|jpeg|png|webp)$/i.test(filename)) return null;
  return path.join(LOCAL_UPLOADS_DIR, sessionId, filename);
}
