"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  SwitchCamera,
  RotateCcw,
  Share2,
  Check,
  SlidersHorizontal,
  Heart,
  Sparkles,
  Loader2,
  Upload,
  AlertCircle,
  ExternalLink,
  Users,
} from "lucide-react";
import { useBgAudio } from "./AudioProvider";
import { PrinterReveal } from "./PrinterReveal";
import { playCountdownTick, playShutterSound } from "@/lib/audio";
import { captureVideoHalfFrame } from "@/lib/canvas";
import {
  CAPTION_PACKS,
  FILTERS,
  FRAME_STYLES,
  POSE_PROMPTS,
  getFilterConfig,
  getFrameStyleConfig,
  getSessionParticipants,
  type BoothSession,
  type FilterId,
  type FrameStyleId,
  type GroupSize,
} from "@/lib/types";

type Phase =
  | "idle"
  | "shooting"
  | "review"
  | "saving"
  | "shared"
  | "completed";

interface PhotoboothStudioProps {
  mode: "creator" | "partner";
  existingSession?: BoothSession;
}

export function PhotoboothStudio({
  mode,
  existingSession,
}: PhotoboothStudioProps) {
  const { startMusic, isMuted } = useBgAudio();

  const existingParticipants = existingSession
    ? getSessionParticipants(existingSession)
    : [];

  const [phase, setPhase] = useState<Phase>(
    existingSession?.status === "completed" ? "completed" : "idle"
  );
  const [completedSession, setCompletedSession] = useState<BoothSession | null>(
    existingSession?.status === "completed" ? existingSession : null
  );
  const [sharedSession, setSharedSession] = useState<BoothSession | null>(null);

  // Settings
  const [groupSize, setGroupSize] = useState<GroupSize>(
    existingSession?.maxParticipants ?? 2
  );
  const [filter, setFilter] = useState<FilterId>(
    existingSession?.filter ?? "bw"
  );
  const [frameStyle, setFrameStyle] = useState<FrameStyleId>(
    existingSession?.frameStyle ?? "black"
  );
  const [timerSeconds, setTimerSeconds] = useState<3 | 5>(3);
  const [showPoseHints, setShowPoseHints] = useState(true);
  const [captionPackId, setCaptionPackId] = useState("jazz");
  const [captions, setCaptions] = useState<string[]>(
    existingSession?.captions?.length === 4
      ? existingSession.captions
      : [...CAPTION_PACKS[0].lines]
  );
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [showSettings, setShowSettings] = useState(false);

  // Active column index for current user
  const mySlotIndex = mode === "creator" ? 0 : existingParticipants.length;
  const isLastPerson = mySlotIndex >= groupSize - 1;

  // Camera state
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Capture sequence state
  const [photos, setPhotos] = useState<(string | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashSlot, setFlashSlot] = useState<number | null>(null);
  const [retakingSlot, setRetakingSlot] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const isShootingRef = useRef(false);
  const mutedRef = useRef(isMuted);
  useEffect(() => {
    mutedRef.current = isMuted;
  }, [isMuted]);

  const filterCfg = getFilterConfig(filter);
  const frameCfg = getFrameStyleConfig(frameStyle);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const attachStreamToVideo = useCallback((videoEl: HTMLVideoElement | null) => {
    videoRef.current = videoEl;
    if (videoEl && streamRef.current && videoEl.srcObject !== streamRef.current) {
      videoEl.srcObject = streamRef.current;
      videoEl.play().catch(() => {});
    }
  }, []);

  const startCamera = useCallback(
    async (facing: "user" | "environment" = facingMode) => {
      setCameraError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Camera API is unavailable. Make sure you are on HTTPS or localhost, or upload photos manually."
        );
        return false;
      }

      stopCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
        return true;
      } catch (err) {
        console.error("Camera error:", err);
        setCameraError(
          "Could not access camera. Allow camera permission in your browser settings, or use Upload Photo."
        );
        return false;
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    if (phase === "completed") return;
    startCamera("user");
    return () => {
      isShootingRef.current = false;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

  const runSingleCapture = useCallback(
    async (slotIndex: number): Promise<string | null> => {
      setActiveSlot(slotIndex);

      for (let sec: number = timerSeconds; sec >= 1; sec--) {
        if (!isShootingRef.current) return null;
        setCountdown(sec);
        playCountdownTick(sec === 1, mutedRef.current);
        await sleep(950);
      }

      if (!isShootingRef.current) return null;
      setCountdown(null);

      setFlashSlot(slotIndex);
      playShutterSound(mutedRef.current);

      let dataUrl: string | null = null;
      if (videoRef.current && videoRef.current.readyState >= 2) {
        dataUrl = captureVideoHalfFrame(videoRef.current, {
          mirror: facingMode === "user",
          filter,
        });
      }

      setTimeout(() => setFlashSlot(null), 260);
      return dataUrl;
    },
    [facingMode, filter, timerSeconds]
  );

  const handleStartSequence = useCallback(async () => {
    startMusic();
    setSaveError(null);

    if (!cameraReady) {
      const ok = await startCamera(facingMode);
      if (!ok) return;
      await sleep(350);
    }

    isShootingRef.current = true;
    setPhase("shooting");
    setPhotos([null, null, null, null]);
    setRetakingSlot(null);

    const nextPhotos: (string | null)[] = [null, null, null, null];

    for (let i = 0; i < 4; i++) {
      if (!isShootingRef.current) return;
      const captured = await runSingleCapture(i);
      if (!isShootingRef.current) return;
      nextPhotos[i] = captured;
      setPhotos([...nextPhotos]);
      if (i < 3) {
        await sleep(550);
      }
    }

    isShootingRef.current = false;
    setPhase("review");
  }, [cameraReady, facingMode, runSingleCapture, startCamera, startMusic]);

  const handleRetakeSingle = useCallback(
    async (slotIndex: number) => {
      startMusic();
      if (!cameraReady) {
        const ok = await startCamera(facingMode);
        if (!ok) return;
        await sleep(300);
      }
      isShootingRef.current = true;
      setRetakingSlot(slotIndex);
      setPhase("shooting");

      const captured = await runSingleCapture(slotIndex);
      if (captured) {
        setPhotos((prev) => {
          const copy = [...prev];
          copy[slotIndex] = captured;
          return copy;
        });
      }

      isShootingRef.current = false;
      setRetakingSlot(null);
      setPhase("review");
    },
    [cameraReady, facingMode, runSingleCapture, startCamera, startMusic]
  );

  const handleManualUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []).slice(0, 4);
      if (files.length === 0) return;

      Promise.all(
        files.map(
          (file) =>
            new Promise<string>((resolve, reject) => {
              const img = new Image();
              const reader = new FileReader();
              reader.onload = () => {
                img.onload = () => {
                  const canvas = document.createElement("canvas");
                  canvas.width = 540;
                  canvas.height = 680;
                  const ctx = canvas.getContext("2d");
                  if (!ctx) return reject(new Error("Canvas unavailable"));
                  const targetRatio = 540 / 680;
                  const imgRatio = img.width / img.height;
                  let sx = 0,
                    sy = 0,
                    sw = img.width,
                    sh = img.height;
                  if (imgRatio > targetRatio) {
                    sw = img.height * targetRatio;
                    sx = (img.width - sw) / 2;
                  } else {
                    sh = img.width / targetRatio;
                    sy = (img.height - sh) / 2;
                  }
                  ctx.filter = filterCfg.cssFilter;
                  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 540, 680);
                  resolve(canvas.toDataURL("image/jpeg", 0.86));
                };
                img.src = reader.result as string;
              };
              reader.onerror = reject;
              reader.readAsDataURL(file);
            })
        )
      )
        .then((encoded) => {
          setPhotos((prev) => {
            const next = [...prev];
            let cursor = 0;
            for (let i = 0; i < 4 && cursor < encoded.length; i++) {
              if (!next[i] || encoded.length === 4) {
                next[i] = encoded[cursor++];
              }
            }
            if (next.every(Boolean)) {
              setPhase("review");
            }
            return next;
          });
        })
        .catch(() => {});
      e.target.value = "";
    },
    [filterCfg.cssFilter]
  );

  const handleToggleFacing = useCallback(async () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    await startCamera(next);
  }, [facingMode, startCamera]);

  const handleResetAll = useCallback(() => {
    isShootingRef.current = false;
    setCountdown(null);
    setPhotos([null, null, null, null]);
    setSharedSession(null);
    setSaveError(null);
    setActiveSlot(0);
    setPhase("idle");
  }, []);

  const handleSaveSession = useCallback(async () => {
    const validPhotos = photos.filter((p): p is string => Boolean(p));
    if (validPhotos.length !== 4) {
      setSaveError("All 4 poses are required.");
      return;
    }

    setPhase("saving");
    setSaveError(null);

    try {
      if (mode === "creator") {
        const res = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leftPhotos: validPhotos,
            maxParticipants: groupSize,
            filter,
            frameStyle,
            captions,
            creatorName: name,
            creatorCity: city,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save your strip.");
        }
        setSharedSession(data.session);
        setPhase("shared");
        stopCamera();
      } else if (existingSession) {
        const res = await fetch(`/api/sessions/${existingSession.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            photos: validPhotos,
            partnerName: name,
            partnerCity: city,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save your photos.");
        }
        if (data.session.status === "completed") {
          setCompletedSession(data.session);
          setPhase("completed");
        } else {
          setSharedSession(data.session);
          setPhase("shared");
        }
        stopCamera();
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Something went wrong."
      );
      setPhase("review");
    }
  }, [
    captions,
    city,
    existingSession,
    filter,
    frameStyle,
    groupSize,
    mode,
    name,
    photos,
    stopCamera,
  ]);

  const shareUrl =
    sharedSession && typeof window !== "undefined"
      ? `${window.location.origin}/s/${sharedSession.id}`
      : "";

  const handleCopyShareLink = useCallback(async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Other Half — Your spot is waiting!",
          text: `Join our ${groupSize}-person photobooth strip! Open this link to take your 4 poses.`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      // Ignore
    }
  }, [groupSize, shareUrl]);

  if (phase === "completed" && completedSession) {
    return (
      <PrinterReveal
        session={completedSession}
        animateOnMount={existingSession?.status !== "completed"}
      />
    );
  }

  const activeCaption = captions[activeSlot] || captions[0] || "";
  const allCaptured = photos.every(Boolean);

  // Responsive strip width & row aspect ratio based on group size
  const stripMaxWidthClass =
    groupSize === 4
      ? "max-w-[380px] sm:max-w-[500px]"
      : groupSize === 3
        ? "max-w-[360px] sm:max-w-[430px]"
        : "max-w-[330px] sm:max-w-[360px]";

  const rowAspectStyle =
    groupSize === 4
      ? { aspectRatio: "1800 / 580" }
      : groupSize === 3
        ? { aspectRatio: "1440 / 620" }
        : { aspectRatio: "1080 / 680" };

  const sharedParticipants = sharedSession
    ? getSessionParticipants(sharedSession)
    : [];
  const joinedCount =
    phase === "shared" && sharedSession
      ? sharedParticipants.length
      : existingParticipants.length;

  const alreadyJoinedNames = existingParticipants
    .map((p) => p.name || p.city)
    .filter(Boolean);

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-3.5rem)] w-full max-w-7xl grid-cols-1 items-center gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:gap-10 lg:py-8">
      {/* LEFT COLUMN — Title, Status, Controls */}
      <div className="order-2 flex flex-col items-start lg:order-1">
        <span className="mb-1 text-xs font-medium tracking-[0.14em] text-neutral-500">
          other half
        </span>
        <span className="mb-3 text-2xl leading-none text-neutral-950">★</span>

        {phase === "shared" && sharedSession ? (
          <>
            <h1 className="text-4xl leading-[0.95] font-black tracking-tight text-neutral-950 uppercase sm:text-5xl">
              {groupSize === 2 ? (
                <>
                  YOUR HALF
                  <br />
                  IS READY
                </>
              ) : (
                <>
                  {joinedCount} OF {groupSize}
                  <br />
                  ARE READY
                </>
              )}
            </h1>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-neutral-600">
              {groupSize === 2
                ? "Send this link to your friend. They'll see the poses you left them and finish each photo from their room."
                : `Send this link to your next friend (${groupSize - joinedCount} ${
                    groupSize - joinedCount === 1 ? "spot" : "spots"
                  } left). Everyone uses the same link until the full group strip prints!`}
            </p>

            <div className="mt-6 flex w-full max-w-sm flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="flex items-center gap-2 bg-neutral-950 px-5 py-3 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    {groupSize === 2 ? "Send The Link" : "Send To Next Friend"}
                  </>
                )}
              </button>

              {mode === "creator" && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="flex items-center gap-1.5 border border-neutral-400 bg-transparent px-4 py-3 text-xs font-bold tracking-[0.14em] text-neutral-800 uppercase transition hover:border-neutral-950 hover:text-neutral-950"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  New Strip
                </button>
              )}
            </div>

            {shareUrl && (
              <div className="mt-4 w-full max-w-sm space-y-2">
                <div className="flex items-center justify-between gap-2 border border-neutral-300 bg-white/80 px-3 py-2 font-mono text-[11px] text-neutral-700">
                  <span className="truncate">{shareUrl}</span>
                  <Link
                    href={`/s/${sharedSession.id}`}
                    className="shrink-0 text-neutral-500 transition hover:text-neutral-950"
                    title="Open invite link"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Saved in your{" "}
                  <Link
                    href="/history"
                    className="font-semibold text-neutral-900 underline underline-offset-2"
                  >
                    Archive
                  </Link>{" "}
                  — check back once everyone joins.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <h1 className="text-4xl leading-[0.95] font-black tracking-tight text-neutral-950 uppercase sm:text-5xl">
              {mode === "partner" ? (
                groupSize === 2 ? (
                  <>
                    YOUR HALF
                    <br />
                    IS WAITING
                  </>
                ) : (
                  <>
                    SPOT {mySlotIndex + 1} OF {groupSize}
                    <br />
                    IS WAITING
                  </>
                )
              ) : (
                <>
                  4 POSES
                  <br />1 SONG
                  <br />
                  {groupSize} CITIES
                </>
              )}
            </h1>

            {mode === "partner" && existingSession && (
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-neutral-600">
                {alreadyJoinedNames.length > 0
                  ? `${alreadyJoinedNames.join(", ")} already took ${
                      alreadyJoinedNames.length === 1 ? "their" : "their"
                    } poses.`
                  : "Your friends already took their poses."}{" "}
                {isLastPerson
                  ? "You're the last one — finish the strip and print it!"
                  : `Take your spot (#${mySlotIndex + 1} of ${groupSize}) and pass the link on!`}
              </p>
            )}

            {/* Group Size Selector (Creator only, before saving) */}
            {mode === "creator" && (phase === "idle" || phase === "review") && (
              <div className="mt-5 w-full max-w-xs">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] text-neutral-500 uppercase">
                  <Users className="h-3 w-3" />
                  <span>Group Size</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([2, 3, 4] as const).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setGroupSize(size)}
                      className={`border py-2 text-[11px] font-bold tracking-[0.12em] uppercase transition ${
                        groupSize === size
                          ? "border-neutral-950 bg-neutral-950 text-white"
                          : "border-neutral-300 bg-white/80 text-neutral-800 hover:border-neutral-900"
                      }`}
                    >
                      {size} People
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Name & City quick inputs */}
            {(phase === "idle" || phase === "review") && (
              <div className="mt-3.5 grid w-full max-w-xs grid-cols-2 gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={24}
                  placeholder="Your name"
                  className="border border-neutral-300 bg-white/80 px-2.5 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
                />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={24}
                  placeholder="Your city"
                  className="border border-neutral-300 bg-white/80 px-2.5 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
                />
              </div>
            )}

            {/* Primary Controls */}
            <div className="mt-4 flex w-full max-w-xs flex-col gap-2.5">
              {phase === "idle" && (
                <button
                  type="button"
                  onClick={handleStartSequence}
                  className="flex w-full items-center justify-center gap-2 bg-neutral-950 px-5 py-3.5 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800"
                >
                  <Camera className="h-4 w-4" />
                  {mode === "partner"
                    ? groupSize === 2
                      ? "Take Your Half"
                      : `Take Spot #${mySlotIndex + 1}`
                    : "Start 4 Poses"}
                </button>
              )}

              {phase === "shooting" && (
                <div className="flex items-center justify-between border border-neutral-950 bg-neutral-950 px-4 py-3 text-xs font-bold tracking-[0.16em] text-white uppercase">
                  <span>
                    {retakingSlot !== null
                      ? `Retaking Pose ${retakingSlot + 1}`
                      : `Pose ${activeSlot + 1} of 4`}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-[10px] underline underline-offset-2 opacity-80 hover:opacity-100"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {phase === "review" && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveSession}
                    disabled={!allCaptured}
                    className="flex w-full items-center justify-center gap-2 bg-neutral-950 px-5 py-3.5 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-neutral-800 disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4" />
                    {mode === "creator"
                      ? "Save & Get Link"
                      : isLastPerson
                        ? "Finish & Print Strip"
                        : "Save & Pass The Link"}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartSequence}
                    className="flex w-full items-center justify-center gap-2 border border-neutral-400 bg-white/70 px-4 py-2.5 text-xs font-bold tracking-[0.14em] text-neutral-900 uppercase transition hover:border-neutral-950"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retake All 4
                  </button>
                  <p className="text-[11px] text-neutral-500">
                    Tip: Click any single frame on the strip to retake just that
                    pose.
                  </p>
                </>
              )}

              {phase === "saving" && (
                <div className="flex items-center justify-center gap-2 bg-neutral-950 px-5 py-3.5 text-xs font-bold tracking-[0.16em] text-white uppercase">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isLastPerson && mode === "partner"
                    ? "Developing Strip..."
                    : "Saving Your Spot..."}
                </div>
              )}

              {/* Utility row */}
              {(phase === "idle" || phase === "review") && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleToggleFacing}
                    className="flex flex-1 items-center justify-center gap-1.5 border border-neutral-300 bg-white/70 px-2.5 py-2 text-[11px] font-bold tracking-[0.1em] text-neutral-800 uppercase transition hover:border-neutral-900"
                    title="Switch front/back camera"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    Flip
                  </button>

                  {mode === "creator" && (
                    <button
                      type="button"
                      onClick={() => setShowSettings((s) => !s)}
                      className={`flex flex-1 items-center justify-center gap-1.5 border px-2.5 py-2 text-[11px] font-bold tracking-[0.1em] uppercase transition ${
                        showSettings
                          ? "border-neutral-950 bg-neutral-950 text-white"
                          : "border-neutral-300 bg-white/70 text-neutral-800 hover:border-neutral-900"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Style
                    </button>
                  )}

                  <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 border border-neutral-300 bg-white/70 px-2.5 py-2 text-[11px] font-bold tracking-[0.1em] text-neutral-800 uppercase transition hover:border-neutral-900">
                    <Upload className="h-3.5 w-3.5" />
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleManualUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="mt-4 flex max-w-xs items-start gap-2 border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{cameraError}</p>
              </div>
            )}

            {saveError && (
              <div className="mt-4 flex max-w-xs items-start gap-2 border border-red-300 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{saveError}</p>
              </div>
            )}

            {/* Expandable Style Panel */}
            <AnimatePresence>
              {showSettings && mode === "creator" && phase !== "shooting" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 w-full max-w-xs overflow-hidden border border-neutral-300 bg-white/85 p-3.5 text-xs"
                >
                  <div className="space-y-3.5">
                    <div>
                      <p className="mb-1.5 text-[10px] font-bold tracking-[0.14em] text-neutral-500 uppercase">
                        Filter
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FILTERS.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFilter(f.id)}
                            className={`border px-2 py-1.5 text-left text-[11px] font-semibold transition ${
                              filter === f.id
                                ? "border-neutral-950 bg-neutral-950 text-white"
                                : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-600"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[10px] font-bold tracking-[0.14em] text-neutral-500 uppercase">
                        Strip Frame
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {FRAME_STYLES.map((fs) => (
                          <button
                            key={fs.id}
                            type="button"
                            onClick={() => setFrameStyle(fs.id)}
                            className={`border px-2 py-1.5 text-[10px] font-bold uppercase transition ${
                              frameStyle === fs.id
                                ? "border-neutral-950 bg-neutral-950 text-white"
                                : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-600"
                            }`}
                          >
                            {fs.label.split(" ")[0]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="mb-1 text-[10px] font-bold tracking-[0.14em] text-neutral-500 uppercase">
                          Timer
                        </p>
                        <div className="flex gap-1">
                          {([3, 5] as const).map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => setTimerSeconds(sec)}
                              className={`border px-2.5 py-1 text-[11px] font-bold ${
                                timerSeconds === sec
                                  ? "border-neutral-950 bg-neutral-950 text-white"
                                  : "border-neutral-300 bg-white text-neutral-700"
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[10px] font-bold tracking-[0.14em] text-neutral-500 uppercase">
                          Pose Hints
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowPoseHints((v) => !v)}
                          className={`border px-2.5 py-1 text-[11px] font-bold uppercase ${
                            showPoseHints
                              ? "border-neutral-950 bg-neutral-950 text-white"
                              : "border-neutral-300 bg-white text-neutral-700"
                          }`}
                        >
                          {showPoseHints ? "On" : "Off"}
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[10px] font-bold tracking-[0.14em] text-neutral-500 uppercase">
                        Lyrics / Mood Lines
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CAPTION_PACKS.map((pack) => (
                          <button
                            key={pack.id}
                            type="button"
                            onClick={() => {
                              setCaptionPackId(pack.id);
                              setCaptions([...pack.lines]);
                            }}
                            className={`border px-2 py-1 text-[10px] font-bold uppercase ${
                              captionPackId === pack.id
                                ? "border-neutral-950 bg-neutral-950 text-white"
                                : "border-neutral-300 bg-white text-neutral-700"
                            }`}
                          >
                            {pack.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>

      {/* CENTER COLUMN — 4-Frame Group Split Photostrip */}
      <div className="order-1 flex flex-col items-center justify-center lg:order-2">
        {/* Mobile compact caption bar */}
        <div
          className={`mb-3 flex w-full items-center justify-between lg:hidden ${stripMaxWidthClass}`}
        >
          <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-neutral-500 uppercase">
            POSE 0{activeSlot + 1} / 04 · {groupSize}P
          </span>
          <span className="max-w-[200px] truncate text-right text-[11px] font-black tracking-tight text-neutral-900 uppercase">
            {activeCaption}
          </span>
        </div>

        <div
          className={`relative w-full p-2.5 shadow-[0_18px_45px_rgba(0,0,0,0.16)] transition-all ${stripMaxWidthClass}`}
          style={{
            backgroundColor: frameCfg.bg,
            border: `1px solid ${frameCfg.border}`,
          }}
        >
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((slotIdx) => {
              const pose = POSE_PROMPTS[slotIdx];
              const isFlashing = flashSlot === slotIdx;
              const canRetakeSlot = phase === "review" && Boolean(photos[slotIdx]);

              return (
                <div
                  key={slotIdx}
                  className="relative grid overflow-hidden"
                  style={{
                    ...rowAspectStyle,
                    gridTemplateColumns: `repeat(${groupSize}, minmax(0, 1fr))`,
                    backgroundColor: frameCfg.slotBg,
                  }}
                >
                  {Array.from({ length: groupSize }).map((_, colIdx) => {
                    const isMyColumn = colIdx === mySlotIndex;
                    const isLiveHere =
                      isMyColumn &&
                      (phase === "idle" || phase === "shooting") &&
                      activeSlot === slotIdx;

                    let imgSrc: string | null = null;
                    if (phase === "shared" && sharedParticipants[colIdx]) {
                      imgSrc = sharedParticipants[colIdx].photos[slotIdx] ?? null;
                    } else if (isMyColumn) {
                      imgSrc = photos[slotIdx];
                    } else if (existingParticipants[colIdx]) {
                      imgSrc =
                        existingParticipants[colIdx].photos[slotIdx] ?? null;
                    }

                    const showHintHere =
                      showPoseHints &&
                      colIdx === mySlotIndex + 1 &&
                      activeSlot === slotIdx &&
                      phase !== "shared" &&
                      !imgSrc;

                    return (
                      <div
                        key={colIdx}
                        className={`relative h-full w-full overflow-hidden ${
                          colIdx < groupSize - 1
                            ? "border-r border-black/30"
                            : ""
                        }`}
                      >
                        {isLiveHere ? (
                          <video
                            ref={attachStreamToVideo}
                            playsInline
                            muted
                            autoPlay
                            className="h-full w-full object-cover"
                            style={{
                              filter: filterCfg.cssFilter,
                              transform:
                                facingMode === "user"
                                  ? "scaleX(-1)"
                                  : undefined,
                            }}
                          />
                        ) : imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={`Pose ${slotIdx + 1} person ${colIdx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-black/50 px-1 text-center">
                            {showHintHere ? (
                              <div className="flex flex-col items-center gap-1 text-white/65">
                                {pose.symbol === "heart" ? (
                                  <Heart className="h-4 w-4 stroke-[1.5]" />
                                ) : (
                                  <span className="text-[11px] font-bold tracking-widest">
                                    ★
                                  </span>
                                )}
                                <span className="text-[8px] font-bold tracking-[0.12em] uppercase">
                                  {pose.title}
                                </span>
                              </div>
                            ) : (
                              <span className="font-mono text-[9px] tracking-widest text-neutral-500">
                                {isMyColumn ? `0${slotIdx + 1}` : `P${colIdx + 1}`}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Slot Counter Badge on active slot */}
                  {activeSlot === slotIdx && phase === "shooting" && (
                    <div className="pointer-events-none absolute top-1.5 right-1.5 z-10 bg-black/65 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {slotIdx + 1}/4
                    </div>
                  )}

                  {/* Big Centered Countdown Number */}
                  {activeSlot === slotIdx && countdown !== null && (
                    <motion.div
                      key={`${slotIdx}-${countdown}`}
                      initial={{ scale: 1.35, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                    >
                      <span className="text-6xl font-black text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]">
                        {countdown}
                      </span>
                    </motion.div>
                  )}

                  {/* White Camera Flash */}
                  {isFlashing && (
                    <motion.div
                      initial={{ opacity: 1 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 0.26 }}
                      className="pointer-events-none absolute inset-0 z-30 bg-white"
                    />
                  )}

                  {/* Single-frame Retake Overlay in Review Mode */}
                  {canRetakeSlot && (
                    <button
                      type="button"
                      onClick={() => handleRetakeSingle(slotIdx)}
                      className="group absolute inset-0 z-20 flex items-center justify-center bg-black/0 transition hover:bg-black/45"
                    >
                      <span className="flex items-center gap-1.5 bg-neutral-950/90 px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] text-white uppercase opacity-0 transition group-hover:opacity-100">
                        <RotateCcw className="h-3 w-3" />
                        Retake #{slotIdx + 1}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN — Synchronized Lyrics / Captions (Desktop) */}
      <div className="order-3 hidden flex-col items-start justify-center lg:flex">
        <div className="mb-4 flex items-center gap-2">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1.5 transition-all ${
                i === activeSlot
                  ? "w-7 bg-neutral-950"
                  : photos[i]
                    ? "w-2.5 bg-neutral-700"
                    : "w-2.5 bg-neutral-300"
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeSlot}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="max-w-xs"
          >
            <p className="text-2xl leading-[1.12] font-black tracking-tight text-neutral-950 uppercase">
              {activeCaption}
            </p>
            {showPoseHints && phase !== "shared" && (
              <p className="mt-3 text-xs leading-relaxed text-neutral-500">
                Pose 0{activeSlot + 1}: {POSE_PROMPTS[activeSlot]?.hint}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
