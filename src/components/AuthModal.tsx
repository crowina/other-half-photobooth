"use client";

import React, { useState } from "react";
import { X, Loader2, LogOut, Cloud } from "lucide-react";
import type { AuthUser } from "@/lib/types";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
}

export function AuthModal({
  open,
  onClose,
  user,
  onAuthChange,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      onAuthChange(data.user);
      setEmail("");
      setPassword("");
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onAuthChange(null);
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-neutral-300 bg-[#f5f4f0] p-6 text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg leading-none">★</span>
            <h2 className="text-sm font-bold tracking-[0.16em] uppercase">
              {user ? "Synced Account" : "Sync Your Archive"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-500 transition hover:text-neutral-950"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 border border-neutral-300 bg-white/70 p-4">
              <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-neutral-900" />
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                  Signed in as
                </p>
                <p className="truncate text-sm font-semibold text-neutral-950">
                  {user.email}
                </p>
                <p className="mt-1 text-xs text-neutral-600">
                  All strips you create or finish are synced to your account
                  across devices.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 border border-neutral-900 bg-transparent px-4 py-2.5 text-xs font-bold tracking-[0.15em] uppercase transition hover:bg-neutral-900 hover:text-white disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs leading-relaxed text-neutral-600">
              Your photostrips are already saved automatically on this browser.
              Sign in or create an account to sync your entire history between
              phone and desktop.
            </p>

            <div className="grid grid-cols-2 border border-neutral-300 bg-white/60 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className={`py-1.5 text-xs font-bold tracking-[0.12em] uppercase transition ${
                  mode === "signin"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-600 hover:text-neutral-950"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className={`py-1.5 text-xs font-bold tracking-[0.12em] uppercase transition ${
                  mode === "signup"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-600 hover:text-neutral-950"
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold tracking-[0.12em] text-neutral-600 uppercase">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 outline-none focus:border-neutral-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold tracking-[0.12em] text-neutral-600 uppercase">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 outline-none focus:border-neutral-950"
                />
              </div>
            </div>

            {error && (
              <p className="border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 bg-neutral-950 px-4 py-3 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mode === "signin" ? "Sign In & Sync" : "Create Account & Sync"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
