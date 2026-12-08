"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Volume2, VolumeX, History, User, Disc3 } from "lucide-react";
import { useBgAudio } from "./AudioProvider";
import { AuthModal } from "./AuthModal";
import type { AuthUser } from "@/lib/types";

export function Navbar() {
  const pathname = usePathname();
  const { isPlaying, isMuted, trackName, toggleMute } = useBgAudio();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-neutral-300/70 bg-[#f5f4f0]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-neutral-950 transition hover:opacity-75"
          >
            <span className="text-base leading-none">★</span>
            <span className="text-xs font-bold tracking-[0.18em] uppercase">
              other half
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Music mute/unmute pill */}
            <button
              type="button"
              onClick={toggleMute}
              title={isMuted ? "Unmute background music" : "Mute background music"}
              className="flex items-center gap-2 border border-neutral-300 bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-neutral-800 transition hover:border-neutral-900"
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-neutral-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-neutral-950" />
              )}
              <span className="hidden max-w-[180px] truncate md:inline">
                {trackName}
              </span>
              {!isMuted && isPlaying && (
                <Disc3 className="hidden h-3 w-3 animate-spin text-neutral-700 sm:inline" />
              )}
              <span className="text-[10px] font-bold tracking-wider uppercase md:hidden">
                {isMuted ? "Muted" : "Sound"}
              </span>
            </button>

            {/* History / Archive link */}
            <Link
              href="/history"
              className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-bold tracking-[0.12em] uppercase transition ${
                pathname === "/history"
                  ? "border-neutral-950 bg-neutral-950 text-white"
                  : "border-neutral-300 bg-white/80 text-neutral-900 hover:border-neutral-900"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Archive</span>
            </Link>

            {/* Optional Account Sync */}
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="flex items-center gap-1.5 border border-neutral-300 bg-white/80 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-neutral-900 uppercase transition hover:border-neutral-900"
              title={user ? `Signed in as ${user.email}` : "Sign in to sync history"}
            >
              <User className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {user ? user.email.split("@")[0].slice(0, 10) : "Sync"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        onAuthChange={setUser}
      />
    </>
  );
}
