"use client";

import { useState } from "react";
import type { Word } from "../lib/types";

export default function WordPicture({word}: {word: Word}) {
  const [failed, setFailed] = useState(false);
  if (!word.picture || failed) return null;
  return <figure className="word-picture">
    <img src={word.picture} alt={`${word.word} 的记忆配图`} width={280} height={280} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
  </figure>;
}
