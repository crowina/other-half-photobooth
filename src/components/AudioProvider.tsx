"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

interface AudioContextValue {
  isPlaying: boolean;
  isMuted: boolean;
  trackName: string;
  startMusic: () => void;
  toggleMute: () => void;
  togglePlay: () => void;
}

const BgAudioContext = createContext<AudioContextValue>({
  isPlaying: false,
  isMuted: false,
  trackName: "Virtual Vice — Recycling The Jazz",
  startMusic: () => {},
  toggleMute: () => {},
  togglePlay: () => {},
});

const TRACK_SRC = "/audio/recycling-the-jazz.mp3";
const TRACK_NAME = "Virtual Vice — Recycling The Jazz";

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const savedMute =
      typeof window !== "undefined" &&
      window.localStorage.getItem("oh_muted") === "1";
    if (savedMute) {
      setIsMuted(true);
    }

    const audio = new Audio(TRACK_SRC);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0.42;
    audio.muted = savedMute;
    audioRef.current = audio;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  const startMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
    if (audio.paused) {
      audio.play().catch(() => {
        // Browser autoplay policy may block if not called directly inside a user gesture
      });
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("oh_muted", next ? "1" : "0");
      }
      const audio = audioRef.current;
      if (audio) {
        audio.muted = next;
        if (!next && audio.paused) {
          audio.play().catch(() => {});
        }
      }
      return next;
    });
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.muted = isMuted;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isMuted]);

  return (
    <BgAudioContext.Provider
      value={{
        isPlaying,
        isMuted,
        trackName: TRACK_NAME,
        startMusic,
        toggleMute,
        togglePlay,
      }}
    >
      {children}
    </BgAudioContext.Provider>
  );
}

export function useBgAudio() {
  return useContext(BgAudioContext);
}
