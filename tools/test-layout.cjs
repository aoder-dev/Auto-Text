#!/usr/bin/env node
/* Verification for the caption layout engine. Run: node tools/test-layout.cjs */
const assert = require("node:assert/strict");
const L = require("../js/layout.js");

let pass = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    failures.push({ name, message: e.message });
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}

const words = (list) =>
  list.map((t, i) => ({ text: t, start: i * 0.5, end: i * 0.5 + 0.45 }));

const ABYSS = {
  timing: { lead: 0.28, read: 0.3, hold: 1.0, overlap: 0 },
  wrap: { lineChars: 14, keyChars: 12, growWords: 3, growChars: 14 },
};

console.log("layout engine");

test("empty input yields no pages", () => {
  const r = L.build([], ABYSS);
  assert.deepEqual(r.pages, []);
  assert.equal(r.stats.words, 0);
});

test("screenshot line: BUT NIGHT IS / LONG AND COLD", () => {
  const r = L.build(words(["BUT", "NIGHT", "IS", "LONG", "AND", "COLD"]), ABYSS);
  assert.equal(r.pages.length, 1);
  assert.deepEqual(r.pages[0].lines, [[0, 1, 2], [3, 4, 5]]);
  assert.equal(r.pages[0].text, "BUT NIGHT IS\nLONG AND COLD");
});

test("never splits a word longer than the line", () => {
  const r = L.build(words(["SUPERCALIFRAGILISTIC", "ok"]), ABYSS);
  assert.equal(r.pages[0].lines[0].length, 1);
  assert.equal(r.pages[0].lines[1][0], 1);
});

test("every input word appears exactly once", () => {
  const src = words(["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]);
  const r = L.build(src, ABYSS);
  const seen = r.pages.flatMap((p) => p.words.map((w) => w.index)).sort((a, b) => a - b);
  assert.deepEqual(seen, src.map((_, i) => i));
});

test("pages are ordered and non-negative", () => {
  const r = L.build(words(["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta"]), ABYSS);
  for (let i = 0; i < r.pages.length; i++) {
    const p = r.pages[i];
    assert.ok(p.in >= 0, "negative in");
    assert.ok(p.out > p.in, `page ${i} has no duration`);
    if (i) assert.ok(p.in >= r.pages[i - 1].in, "pages out of order");
  }
});

test("lead is applied and hold respected", () => {
  const r = L.build([{ text: "hello", start: 2, end: 2.4 }], ABYSS);
  assert.equal(r.pages[0].in, 1.72); // 2 - 0.28
  assert.ok(r.pages[0].out >= 2.4 + 1.0);
});

test("uppercase in display text, original kept in plain", () => {
  const r = L.build([{ text: "Quiet", start: 0, end: 0.4 }], ABYSS);
  assert.equal(r.pages[0].text, "QUIET");
  assert.equal(r.pages[0].plain, "Quiet");
});

test("grow flags long multi-word captions", () => {
  const r = L.build(words(["this", "line", "is", "long"]), ABYSS);
  assert.equal(r.pages[0].grow, true);
  const short = L.build(words(["hi"]), ABYSS);
  assert.equal(short.pages[0].grow, false);
});

test("subtitle split merges a one-word page forward", () => {
  const SB = {
    timing: { lead: 0.05, read: 0.3, hold: 0.9, overlap: 0.05 },
    wrap: { lineChars: 32, keyChars: 12, growWords: 3, growChars: 14 },
    split: { joinWords: 99, joinChars: 32, keepWords: 1, keepChars: 1 },
    wordsMin: 2,
  };
  const src = [
    { text: "wait", start: 0, end: 0.3 },
    { text: "for", start: 0.4, end: 0.6 },
    { text: "it", start: 0.7, end: 0.8 },
  ];
  const r = L.build(src, SB);
  assert.ok(r.pages.length >= 1);
  assert.ok(r.pages[0].words.length >= 2, "short caption was not merged");
});

test("bridge closes a small gap, leaves a large one alone", () => {
  const BR = {
    timing: { lead: 0, read: 0.2, hold: 0.2, overlap: 0 },
    wrap: { lineChars: 6, maxLines: 1 },
    bridge: { maxGap: 1, fade: 0.3 },
  };
  const src = [
    { text: "aaa", start: 0, end: 0.5 },
    { text: "bbb", start: 0.8, end: 1.2 },
    { text: "ccc", start: 9.0, end: 9.4 },
  ];
  const r = L.build(src, BR);
  assert.equal(r.pages[0].out, r.pages[1].in, "small gap not bridged");
  assert.ok(r.pages[1].out < r.pages[2].in, "large gap was bridged");
});

test("overlap prevents double-exposure stacking", () => {
  const OV = {
    timing: { lead: 0.5, read: 0.1, hold: 2.0, overlap: 0.2 },
    wrap: { lineChars: 5, maxLines: 1 },
  };
  const src = [
    { text: "one", start: 1.0, end: 1.2 },
    { text: "two", start: 1.3, end: 1.5 },
  ];
  const r = L.build(src, OV);
  assert.ok(r.pages[1].in >= r.pages[0].out - 0.2 - 1e-9);
});

console.log(`\n${pass} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(` - ${f.name}: ${f.message}`);
  process.exit(1);
}
