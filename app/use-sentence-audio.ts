"use client";

import { useEffect, useRef, useState } from "react";

type Accent = "us" | "uk";
type Playback = { id: string; audio: HTMLAudioElement };
type PlaybackState = { id: string; status: "loading" | "playing" | "error" };

// 本站是纯静态 SPA（server.mjs 只托管 dist/），没有服务端 TTS 路由。
// 例句发音与单词发音共用有道词典语音接口直连：type=2 美式、type=1 英式。
export function sentenceAudioUrl(text: string, accent: Accent) {
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&type=${accent === "us" ? 2 : 1}`;
}

export function useSentenceAudio(accent: Accent) {
  const current = useRef<Playback | null>(null);
  const [state, setState] = useState<PlaybackState | null>(null);

  const cancel = () => {
    const previous = current.current;
    current.current = null;
    if (!previous) return;
    const { audio } = previous;
    audio.onplaying = audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute("src");
  };

  useEffect(() => () => cancel(), []);

  const play = async (id: string, text: string) => {
    const stop = current.current?.id === id;
    cancel();
    if (stop) { setState(null); return; }

    const audio = new Audio(sentenceAudioUrl(text, accent));
    current.current = { id, audio };
    setState({ id, status: "loading" });
    const active = () => current.current?.audio === audio;
    const fail = () => {
      if (!active()) return;
      cancel();
      setState({ id, status: "error" });
    };
    audio.onplaying = () => { if (active()) setState({ id, status: "playing" }); };
    audio.onended = () => {
      if (!active()) return;
      current.current = null;
      setState(null);
    };
    audio.onerror = fail;
    try {
      await audio.play();
    } catch {
      fail();
    }
  };

  return { state, play };
}
