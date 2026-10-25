import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";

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

// 注：上游第二个用例（R2 缓存跳过旧无图缓存）针对 lib/books.ts 的 Workers 实现，
// 本架构直接读 public/wordbooks 静态文件、无缓存层，故不适用，已移除。
