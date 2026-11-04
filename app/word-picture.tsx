"use client";

import { useState } from "react";
import type { Word } from "../lib/types";
import { wordPictureUrl } from "../lib/word-pictures";

export default function WordPicture({word}: {word: Word}) {
  const [failed, setFailed] = useState(false);
  const src = wordPictureUrl(word.picture);
  if (!src || failed) return null;
  return <figure className="word-picture">
    <img src={src} alt={`${word.word} 的记忆配图`} width={280} height={280} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
  </figure>;
}
