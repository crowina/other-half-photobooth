export type FilterId = "bw" | "noir" | "warm" | "color";
export type FrameStyleId = "black" | "cream" | "white";
export type SessionStatus = "waiting" | "completed";
export type GroupSize = 2 | 3 | 4;

export interface ParticipantSlot {
  slotIndex: number;
  deviceId: string;
  userId: string | null;
  name: string;
  city: string;
  photos: string[];
  joinedAt: string;
}

export interface BoothSession {
  id: string;
  status: SessionStatus;
  maxParticipants: GroupSize;
  participants: ParticipantSlot[];
  creatorDeviceId: string;
  creatorUserId: string | null;
  creatorName: string;
  creatorCity: string;
  partnerDeviceId: string | null;
  partnerUserId: string | null;
  partnerName: string;
  partnerCity: string;
  filter: FilterId;
  frameStyle: FrameStyleId;
  captions: string[];
  leftPhotos: string[];
  rightPhotos: string[];
  createdAt: string;
  completedAt: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface FilterConfig {
  id: FilterId;
  label: string;
  cssFilter: string;
  description: string;
}

export const FILTERS: FilterConfig[] = [
  {
    id: "bw",
    label: "Classic B&W",
    cssFilter: "grayscale(100%) contrast(1.12) brightness(1.03)",
    description: "Timeless silver-gelatin photobooth look",
  },
  {
    id: "noir",
    label: "Noir 400",
    cssFilter: "grayscale(100%) contrast(1.38) brightness(0.96)",
    description: "Deep shadows & crisp editorial grain",
  },
  {
    id: "warm",
    label: "Warm Film",
    cssFilter: "sepia(24%) contrast(1.06) saturate(1.12) brightness(1.02)",
    description: "Soft analog nostalgia",
  },
  {
    id: "color",
    label: "Clean Color",
    cssFilter: "contrast(1.04) saturate(1.08)",
    description: "Natural crisp digital color",
  },
];

export interface FrameStyleConfig {
  id: FrameStyleId;
  label: string;
  bg: string;
  slotBg: string;
  text: string;
  subtext: string;
  border: string;
}

export const FRAME_STYLES: FrameStyleConfig[] = [
  {
    id: "black",
    label: "Ink Black",
    bg: "#111111",
    slotBg: "#1b1b1b",
    text: "#f5f4f0",
    subtext: "#9ca3af",
    border: "#262626",
  },
  {
    id: "cream",
    label: "Warm Paper",
    bg: "#f3efe6",
    slotBg: "#e6dfd1",
    text: "#18181b",
    subtext: "#6b665c",
    border: "#dcd4c4",
  },
  {
    id: "white",
    label: "Gallery White",
    bg: "#ffffff",
    slotBg: "#f3f4f6",
    text: "#111111",
    subtext: "#71717a",
    border: "#e4e4e7",
  },
];

export interface PosePrompt {
  id: string;
  title: string;
  hint: string;
  symbol: "heart" | "lean" | "peace" | "cheek";
}

export const POSE_PROMPTS: PosePrompt[] = [
  {
    id: "heart",
    title: "HALF HEART",
    hint: "Form half a heart toward the center line",
    symbol: "heart",
  },
  {
    id: "lean",
    title: "LEAN IN",
    hint: "Lean toward the center like you're shoulder to shoulder",
    symbol: "lean",
  },
  {
    id: "cheek",
    title: "CHEEK POKE",
    hint: "Playful look or poke toward your friend's side",
    symbol: "cheek",
  },
  {
    id: "peace",
    title: "FREESTYLE",
    hint: "Big smile, peace sign, or your signature pose",
    symbol: "peace",
  },
];

export interface CaptionPack {
  id: string;
  name: string;
  lines: [string, string, string, string];
}

export const CAPTION_PACKS: CaptionPack[] = [
  {
    id: "jazz",
    name: "Recycling The Jazz",
    lines: [
      "DIFFERENT SKIES SAME LATE NIGHT GROOVE",
      "RECYCLING THE JAZZ ACROSS TWO CITIES",
      "FOUR FRAMES TO KEEP THE MOMENT CLOSE",
      "SAME SONG PLAYING IN BOTH OUR ROOMS",
    ],
  },
  {
    id: "distance",
    name: "Two Cities",
    lines: [
      "MILES APART STILL IN THE SAME FRAME",
      "SAVING THIS HALF JUST FOR YOU",
      "COUNTING DOWN UNTIL WE MEET AGAIN",
      "BESTIES NO MATTER THE TIME ZONE",
    ],
  },
  {
    id: "classic",
    name: "Classic Strip",
    lines: [
      "FRAME 01 — MAKE A HEART WITH ME",
      "FRAME 02 — LEAN IN A LITTLE CLOSER",
      "FRAME 03 — DON'T EVEN TRY NOT TO LAUGH",
      "FRAME 04 — ONE MORE FOR THE MEMORY",
    ],
  },
];

export function getFilterConfig(id: FilterId): FilterConfig {
  return FILTERS.find((f) => f.id === id) ?? FILTERS[0];
}

export function getFrameStyleConfig(id: FrameStyleId): FrameStyleConfig {
  return FRAME_STYLES.find((f) => f.id === id) ?? FRAME_STYLES[0];
}

export function getSessionParticipants(session: BoothSession): ParticipantSlot[] {
  if (Array.isArray(session.participants) && session.participants.length > 0) {
    return [...session.participants].sort((a, b) => a.slotIndex - b.slotIndex);
  }
  const fallback: ParticipantSlot[] = [];
  if (session.leftPhotos?.length > 0) {
    fallback.push({
      slotIndex: 0,
      deviceId: session.creatorDeviceId,
      userId: session.creatorUserId,
      name: session.creatorName || "",
      city: session.creatorCity || "",
      photos: session.leftPhotos,
      joinedAt: session.createdAt,
    });
  }
  if (session.rightPhotos?.length > 0) {
    fallback.push({
      slotIndex: 1,
      deviceId: session.partnerDeviceId || "",
      userId: session.partnerUserId,
      name: session.partnerName || "",
      city: session.partnerCity || "",
      photos: session.rightPhotos,
      joinedAt: session.completedAt || session.createdAt,
    });
  }
  return fallback;
}

export function formatParticipantsLine(session: BoothSession): string {
  const list = getSessionParticipants(session);
  const tags = list
    .map((p) => [p.name, p.city].filter(Boolean).join(" · "))
    .filter(Boolean);
  if (tags.length > 0) {
    return tags.join("  ×  ").toUpperCase();
  }
  const count = session.maxParticipants || 2;
  return `4 POSES  ·  1 SONG  ·  ${count} CITIES`;
}
