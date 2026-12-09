"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Download,
  Smartphone,
  Share2,
  Check,
  RotateCcw,
  Sparkles,
  Loader2,
} from "lucide-react";
import { downloadSessionStrip } from "@/lib/canvas";
import {
  formatParticipantsLine,
  getFrameStyleConfig,
  getSessionParticipants,
  type BoothSession,
} from "@/lib/types";

interface PrinterRevealProps {
  session: BoothSession;
  animateOnMount?: boolean;
}

export function PrinterReveal({
  session,
  animateOnMount = true,
}: PrinterRevealProps) {
  const [printKey, setPrintKey] = useState(0);
  const [isPrinting, setIsPrinting] = useState(animateOnMount);
  const [downloading, setDownloading] = useState<"strip" | "story" | null>(null);
  const [copied, setCopied] = useState(false);

  const frame = getFrameStyleConfig(session.frameStyle);
  const groupSize = session.maxParticipants || 2;
  const participants = getSessionParticipants(session);
  const dateLabel = new Date(session.completedAt || session.createdAt)
    .toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    })
    .toUpperCase();

  const pairLine = formatParticipantsLine(session);

  const printerWidthClass =
    groupSize === 4
      ? "w-[330px] sm:w-[460px]"
      : groupSize === 3
        ? "w-[320px] sm:w-[400px]"
        : "w-[300px] sm:w-[340px]";

  const rowAspectStyle =
    groupSize === 4
      ? { aspectRatio: "1800 / 580" }
      : groupSize === 3
        ? { aspectRatio: "1440 / 620" }
        : { aspectRatio: "1080 / 680" };

  async function handleDownload(format: "strip" | "story") {
    setDownloading(format);
    try {
      await downloadSessionStrip(session, format);
    } finally {
      setDownloading(null);
    }
  }

  async function handleShare() {
    const shareUrl = `${window.location.origin}/s/${session.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Other Half — Our Photobooth Strip",
          text: "Look at our 2-city photobooth strip!",
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  }

  function handleReplay() {
    setIsPrinting(true);
    setPrintKey((k) => k + 1);
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-8 lg:grid-cols-[1fr_auto_1fr] lg:py-12">
      {/* Left column — Editorial status & actions */}
      <div className="order-2 flex flex-col items-start lg:order-1">
        <span className="mb-1 text-xs font-medium tracking-[0.14em] text-neutral-500">
          other half
        </span>
        <span className="mb-3 text-2xl leading-none text-neutral-950">★</span>

        <h1 className="text-4xl leading-[0.95] font-black tracking-tight text-neutral-950 uppercase sm:text-5xl">
          {isPrinting ? (
            <>
              PRINTING
              <br />
              YOUR STRIP
            </>
          ) : groupSize === 2 ? (
            <>
              BOTH HALVES
              <br />
              TOGETHER
            </>
          ) : (
            <>
              ALL {groupSize} OF YOU
              <br />
              TOGETHER
            </>
          )}
        </h1>

        <p className="mt-4 max-w-xs text-sm leading-relaxed text-neutral-600">
          {isPrinting
            ? "Hold tight — developing your 4-frame photostrip from two rooms into one."
            : "Your finished strip is saved to your archive. Download the full print or a 9:16 story card."}
        </p>

        <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
          <button
            type="button"
            onClick={() => handleDownload("strip")}
            disabled={downloading !== null}
            className="flex w-full items-center justify-center gap-2 bg-neutral-950 px-5 py-3.5 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {downloading === "strip" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Download Strip (PNG)
          </button>

          <button
            type="button"
            onClick={() => handleDownload("story")}
            disabled={downloading !== null}
            className="flex w-full items-center justify-center gap-2 border border-neutral-950 bg-white px-5 py-3 text-xs font-bold tracking-[0.16em] text-neutral-950 uppercase transition hover:bg-neutral-100 disabled:opacity-50"
          >
            {downloading === "story" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Smartphone className="h-4 w-4" />
            )}
            Download Story (9:16)
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleShare}
              className="flex items-center justify-center gap-1.5 border border-neutral-300 bg-white/80 px-3 py-2.5 text-[11px] font-bold tracking-[0.12em] text-neutral-900 uppercase transition hover:border-neutral-900"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Share Link
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="flex items-center justify-center gap-1.5 border border-neutral-300 bg-white/80 px-3 py-2.5 text-[11px] font-bold tracking-[0.12em] text-neutral-900 uppercase transition hover:border-neutral-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reprint
            </button>
          </div>

          <Link
            href="/"
            className="mt-2 flex items-center justify-center gap-2 border border-dashed border-neutral-400 px-4 py-2.5 text-[11px] font-bold tracking-[0.14em] text-neutral-700 uppercase transition hover:border-neutral-950 hover:text-neutral-950"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Make Your Own
          </Link>
        </div>
      </div>

      {/* Center column — Skeuomorphic Photobooth Printer + Sliding Strip */}
      <div className="order-1 flex flex-col items-center justify-center lg:order-2">
        <div
          className={`relative flex flex-col items-center ${printerWidthClass}`}
        >
          {/* Top Printer Dispenser Bar */}
          <div className="relative z-20 flex h-12 w-full items-center justify-center rounded-xl border border-neutral-300/90 bg-gradient-to-b from-[#fafafa] via-[#ecebe7] to-[#dad8d2] shadow-[0_6px_20px_rgba(0,0,0,0.12)]">
            <div className="h-2.5 w-[82%] rounded-full bg-gradient-to-b from-neutral-950 via-neutral-800 to-neutral-700 shadow-inner" />
            <div className="absolute left-3.5 h-2 w-2 rounded-full bg-neutral-400/70" />
            <div className="absolute right-3.5 h-2 w-2 rounded-full bg-neutral-400/70" />
          </div>

          {/* Rails + Printing Viewport */}
          <div className="relative -mt-2 w-[88%] overflow-hidden px-3 pt-4 pb-6">
            {/* Left & Right Metallic Rails */}
            <div className="pointer-events-none absolute top-0 bottom-0 left-1 w-1.5 rounded-full bg-gradient-to-r from-neutral-300 via-neutral-100 to-neutral-400 shadow-xs" />
            <div className="pointer-events-none absolute top-0 right-1 bottom-0 w-1.5 rounded-full bg-gradient-to-r from-neutral-300 via-neutral-100 to-neutral-400 shadow-xs" />

            {/* Top inner shadow under slot */}
            <div className="pointer-events-none absolute inset-x-3 top-0 z-10 h-6 bg-gradient-to-b from-black/20 to-transparent" />

            {/* Animated Printed Strip */}
            <motion.div
              key={printKey}
              initial={animateOnMount ? { y: "-104%" } : { y: "0%" }}
              animate={{ y: "0%" }}
              transition={{
                duration: 2.6,
                ease: [0.22, 0.78, 0.28, 1],
              }}
              onAnimationComplete={() => setIsPrinting(false)}
              className="relative z-0 mx-auto w-full p-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.22)]"
              style={{
                backgroundColor: frame.bg,
                border: `1px solid ${frame.border}`,
              }}
            >
              <div className="flex flex-col gap-1.5">
                {[0, 1, 2, 3].map((rowIdx) => (
                  <div
                    key={rowIdx}
                    className="grid overflow-hidden"
                    style={{
                      ...rowAspectStyle,
                      gridTemplateColumns: `repeat(${groupSize}, minmax(0, 1fr))`,
                      backgroundColor: frame.slotBg,
                    }}
                  >
                    {Array.from({ length: groupSize }).map((_, colIdx) => {
                      const src = participants[colIdx]?.photos?.[rowIdx];
                      return (
                        <div
                          key={colIdx}
                          className={`relative h-full w-full overflow-hidden ${
                            colIdx < groupSize - 1
                              ? "border-r border-black/20"
                              : ""
                          }`}
                        >
                          {src && (
                            <img
                              src={src}
                              alt={`Pose ${rowIdx + 1} person ${colIdx + 1}`}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Strip Footer */}
              <div
                className="mt-2.5 flex items-end justify-between px-0.5 pt-1"
                style={{ color: frame.text }}
              >
                <div>
                  <div className="flex items-center gap-1 text-[10px] font-black tracking-[0.16em] uppercase">
                    <span>★</span>
                    <span>OTHER HALF</span>
                  </div>
                  <p
                    className="mt-0.5 text-[8px] font-semibold tracking-[0.12em] uppercase"
                    style={{ color: frame.subtext }}
                  >
                    {pairLine}
                  </p>
                </div>
                <span
                  className="text-[8px] font-semibold tracking-[0.1em] uppercase"
                  style={{ color: frame.subtext }}
                >
                  {dateLabel}
                </span>
              </div>
            </motion.div>
          </div>

          {/* Bottom Catch Tray */}
          <div className="relative z-20 -mt-3 h-7 w-full rounded-xl border border-neutral-300/90 bg-gradient-to-b from-[#e4e3de] via-[#f1f0ec] to-[#d4d2cb] shadow-[0_8px_18px_rgba(0,0,0,0.14)]" />
        </div>
      </div>

      {/* Right column — Session Details & Captions */}
      <div className="order-3 hidden flex-col items-start justify-center lg:flex">
        <p className="text-[11px] font-bold tracking-[0.18em] text-neutral-400 uppercase">
          Session Notes
        </p>
        <div className="mt-4 space-y-3">
          {(session.captions.length > 0
            ? session.captions
            : ["4 POSES", "1 SONG", "2 CITIES"]
          ).map((line, i) => (
            <p
              key={i}
              className="text-sm font-extrabold tracking-tight text-neutral-800 uppercase"
            >
              <span className="mr-2 font-mono text-[11px] text-neutral-400">
                0{i + 1}
              </span>
              {line}
            </p>
          ))}
        </div>
        <div className="mt-6 border-t border-neutral-300 pt-4 text-xs text-neutral-500">
          <p className="font-semibold tracking-wider text-neutral-800 uppercase">
            {pairLine}
          </p>
          <p className="mt-1 font-mono text-[11px]">{dateLabel}</p>
        </div>
      </div>
    </div>
  );
}
