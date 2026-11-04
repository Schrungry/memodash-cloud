import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import ts from "typescript";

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

test("ordinary cards show the original picture URL; quiz cards wait until the answer is revealed", t => {
  const word = {id: "CET4luan_1:1", bookId: "CET4luan_1", rank: 1, word: "access", definition: "访问", phonetic: "", phoneticUk: "", phrases: [],
    sentences: [{content: "There is no access.", cn: "无法进入。"}], picture: "http://ydschool-online.nos.netease.com/access.png"};
  const WordPicture = load("app/word-picture.tsx").default;
  const StudyCard = load("app/study-card.tsx", {"./word-picture": {__esModule: true, default: WordPicture}, "../lib/quiz": require("../lib/quiz.ts")}).default;
  const render = card => renderToStaticMarkup(React.createElement(StudyCard, {
    card: {word, outcomes: Array(4).fill({due: new Date().toISOString()}), ...card}, settings: {autoAudio: false, accent: "us"}, busy: false, onPlay() {}, onRate() {},
  }));
  assert.match(render({isNew: true}), /<img[^>]+src="http:\/\/ydschool-online\.nos\.netease\.com\/access\.png"/);
  assert.doesNotMatch(render({isNew: true, word: {...word, picture: undefined}}), /<img/);
  t.mock.method(Math, "random", () => 0);
  assert.doesNotMatch(render({isNew: false}), /<img/);
  assert.match(render({isNew: false, initialRevealed: true}), /<img/);
});
