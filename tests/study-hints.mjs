import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(readFileSync(new URL("../app/study-card.tsx", import.meta.url), "utf8"), {
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true},
}).outputText;

function harness(accent, phonetics = {}) {
  const state = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [state[index], value => { state[index] = value; }];
    },
    useCallback: callback => callback,
    useEffect() {},
  };
  const exports = {};
  const dependencies = {
    react: hooks,
    "../lib/quiz": require("../lib/quiz.ts"),
    "../lib/sentence-speech": require("../lib/sentence-speech.ts"),
    "./use-sentence-audio": {useSentenceAudio: () => ({state: null, play() {}})},
    "./word-picture": {__esModule: true, default: () => null},
  };
  new Function("require", "exports", compiled)(name => dependencies[name] ?? require(name), exports);
  const calls = [];
  const props = {
    card: {isNew: false, difficulty: 1, outcomes: [], word: {word: "access", phonetic: "US-IPA", phoneticUk: "UK-IPA", definition: "访问", phrases: [], sentences: [{content: "We need access.", cn: "我们需要访问权限。"}], ...phonetics}},
    settings: {accent, autoAudio: false}, busy: false, onPlay: (...args) => calls.push(args), onRate() {},
  };
  const render = () => {cursor = 0; return exports.default(props);};
  return {render, calls, props};
}

function findHint(node) {
  if (!React.isValidElement(node)) return null;
  if (node.props.className?.includes("cloze-audio-hint")) return node;
  for (const child of React.Children.toArray(node.props.children)) {
    const found = findHint(child);
    if (found) return found;
  }
  return null;
}

for (const accent of ["us", "uk"]) {
  test(`${accent} hint reveals only the phonetic matching the played accent without revealing the answer`, () => {
    const {render, calls, props} = harness(accent);
    const initial = render();
    assert.doesNotMatch(renderToStaticMarkup(initial), /US-IPA|UK-IPA|word-face|word-back/);
    findHint(initial).props.onClick();
    assert.deepEqual(calls, [["access", accent]]);
    const html = renderToStaticMarkup(render());
    assert.ok(html.includes(accent === "us" ? "美 /US-IPA/" : "英 /UK-IPA/"));
    assert.ok(!html.includes(accent === "us" ? "UK-IPA" : "US-IPA"));
    assert.doesNotMatch(html, /word-face|word-back/);
    props.settings.accent = accent === "us" ? "uk" : "us";
    assert.ok(renderToStaticMarkup(render()).includes(accent === "us" ? "US-IPA" : "UK-IPA"));
    const fresh = harness(accent);
    assert.doesNotMatch(renderToStaticMarkup(fresh.render()), /US-IPA|UK-IPA/);
  });
}

test("missing phonetic never substitutes the other accent", () => {
  const {render, calls} = harness("uk", {phoneticUk: ""});
  findHint(render()).props.onClick();
  const html = renderToStaticMarkup(render());
  assert.match(html, /英 暂无音标/);
  assert.doesNotMatch(html, /US-IPA/);
  assert.deepEqual(calls, [["access", "uk"]]);
});
