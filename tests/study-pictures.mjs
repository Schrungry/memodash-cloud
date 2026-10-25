import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import ts from "typescript";
import { gunzipSync } from "node:zlib";
import { wordPictureUrl } from "../lib/word-pictures.ts";
import { sentenceSpeechText } from "../lib/sentence-speech.ts";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
function load(file, dependencies = {}) {
  const compiled = ts.transpileModule(readFileSync(new URL(file, root), "utf8"), {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true},
  }).outputText;
  const exports = {};
  new Function("require", "exports", compiled)(name => dependencies[name] ?? require(name), exports);
  return exports;
}

test("all CET4 pictures keep the original file path on the working HTTPS CDN", () => {
  const words = JSON.parse(gunzipSync(readFileSync(new URL("public/wordbooks/CET4luan_1.json.gz", root))));
  assert.equal(words.length, 1162);
  for (const word of words) {
    const original = new URL(word.picture), image = new URL(wordPictureUrl(word.picture));
    assert.equal(image.protocol, "https:");
    assert.equal(image.hostname, "ydschool-online.nosdn.127.net");
    assert.equal(image.pathname, original.pathname);
    assert.equal(image.search, original.search);
  }
  assert.equal(wordPictureUrl("https://ydschool-online.nos.netease.com/access.png"), "https://ydschool-online.nosdn.127.net/access.png");
  assert.equal(wordPictureUrl("https://example.test/image.png"), "https://example.test/image.png");
  for (const value of [undefined, "", "invalid", "javascript:alert(1)", "http://example.test/image.png"]) assert.equal(wordPictureUrl(value), null);
});

test("ordinary cards show the original image through its HTTPS CDN; quiz cards wait until the answer is revealed", t => {
  const word = {id: "CET4luan_1:1", bookId: "CET4luan_1", rank: 1, word: "access", definition: "访问", phonetic: "", phoneticUk: "", phrases: [],
    sentences: [{content: "There is no access.", cn: "无法进入。"}], picture: "http://ydschool-online.nos.netease.com/access.png"};
  const WordPicture = load("app/word-picture.tsx", {"../lib/word-pictures": {wordPictureUrl}}).default;
  const StudyCard = load("app/study-card.tsx", {
    "./word-picture": {__esModule: true, default: WordPicture},
    "../lib/quiz": require("../lib/quiz.ts"),
    "../lib/sentence-speech": {sentenceSpeechText},
    "./use-sentence-audio": load("app/use-sentence-audio.ts", {"../lib/sentence-speech": require("../lib/sentence-speech.ts")}),
  }).default;
  const render = card => renderToStaticMarkup(React.createElement(StudyCard, {
    card: {word, difficulty: 1, outcomes: Array(4).fill({due: new Date().toISOString()}), ...card}, settings: {autoAudio: false, accent: "us"}, busy: false, onPlay() {}, onRate() {},
  }));
  assert.match(render({isNew: true}), /<img[^>]+src="https:\/\/ydschool-online\.nosdn\.127\.net\/access\.png"/);
  assert.doesNotMatch(render({isNew: true, word: {...word, picture: undefined}}), /<img/);
  t.mock.method(Math, "random", () => 0);
  const hidden = render({isNew: false});
  assert.doesNotMatch(hidden, /<img|播放例句/);
  const revealed = render({isNew: false, initialRevealed: true});
  assert.match(revealed, /<img/);
  assert.equal((revealed.match(/aria-label="播放例句"/g) ?? []).length, 2);
});

test("sentence speech skips paired notes while preserving the surrounding sentence", () => {
  assert.equal(sentenceSpeechText("We (US [informal]) need（注释） access (today)."), "We need access.");
  assert.equal(sentenceSpeechText("【注释】 (placeholder)"), "");
  assert.equal(sentenceSpeechText("Keep the text (if a note is not closed."), "Keep the text (if a note is not closed.");
});

test("sentence audio uses the shared Youdao voice endpoint for both accents", () => {
  const { sentenceAudioUrl } = load("app/use-sentence-audio.ts");
  assert.equal(sentenceAudioUrl("We need access.", "us"), "https://dict.youdao.com/dictvoice?audio=We%20need%20access.&type=2");
  assert.equal(sentenceAudioUrl("We need access.", "uk"), "https://dict.youdao.com/dictvoice?audio=We%20need%20access.&type=1");
});
