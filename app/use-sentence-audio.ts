"use client";

import { useEffect, useRef, useState } from "react";
import { sentenceVoices } from "../lib/sentence-speech";

type Accent = keyof typeof sentenceVoices;
type Playback = { id: string; abort: AbortController; source?: AudioBufferSourceNode };
type PlaybackState = { id: string; status: "loading" | "playing" | "error" };

const cacheName = "memodash-sentence-audio-v1";

async function localAudioCache(text: string, accent: Accent) {
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${sentenceVoices[accent]}\n${text}`));
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const key = new URL(`/_sentence-audio/${hash}`, location.origin).href;
    return { cache: await caches.open(cacheName), key };
  } catch {
    return undefined;
  }
}

async function getSentenceAudio(text: string, accent: Accent, signal: AbortSignal) {
  const local = await localAudioCache(text, accent);
  const cached = await local?.cache.match(local.key).catch(() => undefined);
  if (cached) return cached.arrayBuffer();

  const response = await fetch("/api/sentence-audio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, accent }),
    cache: "no-store",
    signal,
  });
  if (!response.ok || response.headers.get("Content-Type") !== "audio/mpeg") {
    throw new Error("Sentence audio unavailable");
  }
  const audio = await response.arrayBuffer();
  if (!audio.byteLength) throw new Error("Empty sentence audio");
  if (local) {
    await local.cache.put(local.key, new Response(audio, {
      headers: { "Content-Type": "audio/mpeg" },
    })).catch(() => undefined);
  }
  return audio;
}

export function useSentenceAudio(accent: Accent) {
  const context = useRef<AudioContext | null>(null);
  const current = useRef<Playback | null>(null);
  const [state, setState] = useState<PlaybackState | null>(null);

  const cancel = () => {
    const previous = current.current;
    current.current = null;
    previous?.abort.abort();
    previous?.source?.stop();
  };

  useEffect(() => {
    return () => {
      cancel();
      void context.current?.close().catch(() => undefined);
      context.current = null;
    };
  }, []);

  const play = async (id: string, text: string) => {
    const stop = current.current?.id === id;
    cancel();
    if (stop) {
      setState(null);
      return;
    }

    const playback: Playback = { id, abort: new AbortController() };
    current.current = playback;
    setState({ id, status: "loading" });

    try {
      const audio = context.current ??= new AudioContext();
      const [bytes] = await Promise.all([
        getSentenceAudio(text, accent, playback.abort.signal),
        audio.resume(),
      ]);
      if (current.current !== playback) return;
      const buffer = await audio.decodeAudioData(bytes);
      if (current.current !== playback) return;

      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.onended = () => {
        source.disconnect();
        if (current.current === playback) {
          current.current = null;
          setState(null);
        }
      };
      source.start();
      playback.source = source;
      setState({ id, status: "playing" });
    } catch {
      if (current.current === playback) {
        cancel();
        setState({ id, status: "error" });
      }
    }
  };

  return { state, play };
}
