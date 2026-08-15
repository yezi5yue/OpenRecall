import test from "node:test";
import assert from "node:assert/strict";

import { packFromCsv, parseCsv, splitList, toSpelling, validatePack } from "../src/content.js";
import { samplePack } from "../src/sample-pack.js";

test("parseCsv supports quoted commas and escaped quotes", () => {
  const rows = parseCsv('word,meaning,note\nteacher,"教师,老师","say ""hello"""');
  assert.deepEqual(rows[1], ["teacher", "教师,老师", 'say "hello"']);
});

test("packFromCsv requires authoritative source metadata", () => {
  assert.throws(
    () => packFromCsv("word,meaning,partOfSpeech\nteacher,教师,名词", {
      title: "",
      publisher: "",
      edition: ""
    }),
    /资料名称/
  );
});

test("packFromCsv maps optional chunks and aliases", () => {
  const pack = packFromCsv(
    "word,meaning,partOfSpeech,unit,chunks,aliases\nteacher,教师,名词,Unit 1,teach|er,school teacher",
    { title: "测试词表", publisher: "学校", edition: "2026", locale: "en-US" }
  );
  assert.equal(pack.items[0].unit, "Unit 1");
  assert.deepEqual(pack.items[0].chunks, ["teach", "er"]);
  assert.deepEqual(pack.items[0].aliases, ["school teacher"]);
});

test("validatePack rejects duplicate words", () => {
  const invalid = structuredClone(samplePack);
  invalid.items.push({ ...invalid.items[0], id: "duplicate" });
  assert.throws(() => validatePack(invalid), /单词重复/);
});

test("sample pack is valid and explicitly non-textbook", () => {
  const pack = validatePack(samplePack);
  assert.match(pack.title, /非教材/);
  assert.equal(pack.items.length, 5);
});

test("helpers keep deterministic spelling and list parsing", () => {
  assert.equal(toSpelling("teacher"), "t，e，a，c，h，e，r");
  assert.deepEqual(splitList("teach|er；ending"), ["teach", "er", "ending"]);
});

