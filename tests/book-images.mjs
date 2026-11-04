import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const readBook = id => JSON.parse(gunzipSync(readFileSync(new URL(`public/wordbooks/${id}.json.gz`, root))));

test("CET4 assets retain every picture and CET6 has an accurate title", () => {
  const words = readBook("CET4luan_1");
  assert.equal(words.length, 1162);
  for (const word of words) {
    assert.equal(new URL(word.picture).hostname, "ydschool-online.nos.netease.com");
    assert.ok(new URL(word.picture).pathname.startsWith(`/CET4luan_1_${word.rank}_`));
  }
  assert.deepEqual(words, JSON.parse(readFileSync(new URL("public/wordbooks/CET4luan_1.json", root), "utf8")));
  const catalog = require("../lib/catalog.json");
  assert.equal(catalog.find(book => book.id === "CET6luan_1").title, "六级真题核心词");
  assert.ok(readBook("CET6luan_1").every(word => !word.picture));
});

test("loading skips the old pictureless cache and retains pictures and exams on cache hits", async () => {
  const cache = new Map([["wordbooks/v3/CET4luan_1.json", "[]"]]);
  const requests = [];
  const env = {
    BUCKET: {
      async get(key) { return cache.has(key) ? {json: async () => JSON.parse(cache.get(key))} : null; },
      async put(key, value) { cache.set(key, value); },
    },
    ASSETS: {
      async fetch(request) {
        requests.push(request.url);
        return new Response(readFileSync(new URL(`public${new URL(request.url).pathname}`, root)));
      },
    },
  };
  const compiled = ts.transpileModule(readFileSync(new URL("lib/books.ts", root), "utf8"), {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true},
  }).outputText;
  const exports = {};
  new Function("require", "exports", compiled)(name => {
    if (name === "cloudflare:workers") return {env};
    if (name.startsWith("./")) return require(`../lib/${name.slice(2)}${name.endsWith(".json") ? "" : ".ts"}`);
    return require(name);
  }, exports);

  for (const [id, version] of [["CET4luan_1", "v4"], ["CET6luan_1", "v3"], ["KaoYan_2", "v2"]]) {
    const first = await exports.loadBook(id, "https://example.test");
    assert.equal(first.length, readBook(id).length);
    if (id === "CET4luan_1") assert.ok(first.every(word => word.picture));
    if (id !== "KaoYan_2") assert.ok(first.some(word => word.exams?.length));
    assert.ok(cache.has(`wordbooks/${version}/${id}.json`));
    const count = requests.length;
    assert.deepEqual(await exports.loadBook(id, "https://example.test"), first);
    assert.equal(requests.length, count);
  }
});
