"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Check,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Share2,
  Trash2,
  Cloud,
  HardDrive,
} from "lucide-react";
import { downloadSessionStrip } from "@/lib/canvas";
import {
  formatParticipantsLine,
  getFrameStyleConfig,
  getSessionParticipants,
  type AuthUser,
  type BoothSession,
} from "@/lib/types";

export default function HistoryPage() {
  const [sessions, setSessions] = useState<BoothSession[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<"all" | "completed" | "waiting">(
    "all"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  async function loadHistory() {
    setLoading(true);
    try {
      const res = await fetch("/api/sessions");
      const data = await res.json();
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
      setUser(data.user ?? null);
      setStorageMode(data.storageMode === "supabase" ? "supabase" : "local");
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handleCopyLink(id: string) {
    const url = `${window.location.origin}/s/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore
    }
  }

  async function handleDownload(session: BoothSession) {
    setDownloadingId(session.id);
    try {
      await downloadSessionStrip(session, "strip");
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // Ignore
    }
  }

  const filtered = sessions.filter((s) => {
    if (filterTab === "all") return true;
    return s.status === filterTab;
  });

  return (
    <div className="mx-auto min-h-[calc(100dvh-3.5rem)] max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-neutral-300 pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-neutral-500">
            <span>★</span>
            <span>other half archive</span>
          </div>
          <h1 className="mt-2 text-4xl leading-none font-black tracking-tight text-neutral-950 uppercase sm:text-5xl">
            YOUR STRIPS
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-neutral-600">
            <span className="inline-flex items-center gap-1.5">
              {storageMode === "supabase" ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-neutral-900" />
                  Global Cloud Storage
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-neutral-700" />
                  Local Dev Storage
                </>
              )}
            </span>
            <span className="text-neutral-300">•</span>
            <span>
              {user
                ? `Synced to ${user.email}`
                : "Saved to this browser (use Sync in top bar to access on other devices)"}
            </span>
          </div>
        </div>

        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 bg-neutral-950 px-5 py-3 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800"
        >
          <Camera className="h-4 w-4" />
          New Photostrip
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="mt-6 flex items-center gap-2">
        {(
          [
            { id: "all", label: `All (${sessions.length})` },
            {
              id: "completed",
              label: `Completed (${sessions.filter((s) => s.status === "completed").length})`,
            },
            {
              id: "waiting",
              label: `Waiting (${sessions.filter((s) => s.status === "waiting").length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`border px-3.5 py-1.5 text-[11px] font-bold tracking-[0.12em] uppercase transition ${
              filterTab === tab.id
                ? "border-neutral-950 bg-neutral-950 text-white"
                : "border-neutral-300 bg-white/70 text-neutral-700 hover:border-neutral-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 text-neutral-500">
          <Loader2 className="h-6 w-6 animate-spin" />
          <p className="mt-3 text-xs font-semibold tracking-widest uppercase">
            Loading Archive...
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-12 flex flex-col items-center justify-center border border-dashed border-neutral-300 bg-white/50 px-6 py-20 text-center">
          <span className="text-2xl">★</span>
          <h2 className="mt-3 text-lg font-black tracking-tight uppercase">
            No strips here yet
          </h2>
          <p className="mt-2 max-w-sm text-xs leading-relaxed text-neutral-600">
            Take 4 poses, send the link to your friend, and every strip you
            start or finish will automatically appear in your archive.
          </p>
          <Link
            href="/"
            className="mt-6 bg-neutral-950 px-5 py-3 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800"
          >
            Open Photobooth
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((session) => {
            const frame = getFrameStyleConfig(session.frameStyle);
            const groupSize = session.maxParticipants || 2;
            const participants = getSessionParticipants(session);
            const isCompleted = session.status === "completed";
            const dateStr = new Date(
              session.completedAt || session.createdAt
            ).toLocaleDateString("en-US", {
              month: "short",
              day: "2-digit",
              year: "numeric",
            });

            const pairSummary = formatParticipantsLine(session);
            const miniRowAspect =
              groupSize === 4
                ? { aspectRatio: "1800 / 580" }
                : groupSize === 3
                  ? { aspectRatio: "1440 / 620" }
                  : { aspectRatio: "1080 / 680" };

            return (
              <div
                key={session.id}
                className="flex flex-col justify-between border border-neutral-300 bg-white/80 p-4 transition hover:border-neutral-900"
              >
                <div>
                  {/* Status + Date row */}
                  <div className="mb-3 flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] uppercase ${
                        isCompleted
                          ? "bg-neutral-950 text-white"
                          : "border border-neutral-400 text-neutral-700"
                      }`}
                    >
                      {isCompleted ? (
                        <>
                          <Check className="h-3 w-3" />
                          Completed · {groupSize}P
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" />
                          Waiting ({participants.length}/{groupSize})
                        </>
                      )}
                    </span>
                    <span className="font-mono text-[10px] text-neutral-500">
                      {dateStr}
                    </span>
                  </div>

                  {/* Mini Strip Preview */}
                  <Link
                    href={`/s/${session.id}`}
                    className={`mx-auto block p-2 shadow-md transition hover:scale-[1.015] ${
                      groupSize === 4
                        ? "w-[235px]"
                        : groupSize === 3
                          ? "w-[215px]"
                          : "w-[190px]"
                    }`}
                    style={{
                      backgroundColor: frame.bg,
                      border: `1px solid ${frame.border}`,
                    }}
                  >
                    <div className="flex flex-col gap-1">
                      {[0, 1, 2, 3].map((rowIdx) => (
                        <div
                          key={rowIdx}
                          className="grid overflow-hidden"
                          style={{
                            ...miniRowAspect,
                            gridTemplateColumns: `repeat(${groupSize}, minmax(0, 1fr))`,
                            backgroundColor: frame.slotBg,
                          }}
                        >
                          {Array.from({ length: groupSize }).map((_, colIdx) => {
                            const src = participants[colIdx]?.photos?.[rowIdx];
                            return (
                              <div
                                key={colIdx}
                                className={`flex h-full w-full items-center justify-center overflow-hidden bg-black/40 ${
                                  colIdx < groupSize - 1
                                    ? "border-r border-black/20"
                                    : ""
                                }`}
                              >
                                {src ? (
                                  <img
                                    src={src}
                                    alt=""
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[8px] font-bold tracking-widest text-neutral-500 uppercase">
                                    ?
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </Link>

                  {/* Pair details */}
                  <div className="mt-4 text-center">
                    <p className="truncate text-xs font-bold tracking-wider text-neutral-900 uppercase">
                      {pairSummary}
                    </p>
                  </div>
                </div>

                {/* Card actions */}
                <div className="mt-4 flex items-center gap-1.5 border-t border-neutral-200 pt-3">
                  <Link
                    href={`/s/${session.id}`}
                    className="flex flex-1 items-center justify-center gap-1.5 bg-neutral-950 px-3 py-2 text-[10px] font-bold tracking-[0.14em] text-white uppercase transition hover:bg-neutral-800"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {isCompleted ? "Open & Print" : "Open Link"}
                  </Link>

                  {isCompleted ? (
                    <button
                      type="button"
                      onClick={() => handleDownload(session)}
                      disabled={downloadingId === session.id}
                      className="flex items-center justify-center border border-neutral-300 bg-white px-2.5 py-2 text-neutral-800 transition hover:border-neutral-900"
                      title="Download PNG strip"
                    >
                      {downloadingId === session.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCopyLink(session.id)}
                      className="flex items-center justify-center border border-neutral-300 bg-white px-2.5 py-2 text-neutral-800 transition hover:border-neutral-900"
                      title="Copy invite link"
                    >
                      {copiedId === session.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Share2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(session.id)}
                    className="flex items-center justify-center border border-neutral-300 bg-white px-2.5 py-2 text-neutral-500 transition hover:border-red-600 hover:text-red-600"
                    title="Delete from archive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
