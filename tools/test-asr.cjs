#!/usr/bin/env node
/* End-to-end ASR + layout check against a real synthesized WAV. */
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const ASR = require("../js/asr.js");
const L = require("../js/layout.js");

const bin = path.join(__dirname, "whisper");
const wav = process.argv[2] || path.join(bin, "sample16k.wav");
const model = path.join(bin, "ggml-base.en.bin");

let pass = 0;
const fails = [];
function test(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    fails.push(`${name}: ${e.message}`);
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}

console.log("asr + layout");
if (!fs.existsSync(model)) {
  console.log(`  SKIP model missing at ${model}`);
  process.exit(0);
}

let result;
test("transcribes audio locally", () => {
  result = ASR.transcribe({ wavPath: wav, modelPath: model, binDir: bin, threads: 4 });
  assert.ok(result.words.length > 3, `only ${result.words.length} words`);
  console.log(`       "${result.text}"  (${result.meta.elapsedMs} ms)`);
});

test("words carry sane, ordered timings", () => {
  const w = result.words;
  for (let i = 0; i < w.length; i++) {
    assert.ok(w[i].end > w[i].start, `word ${i} ("${w[i].text}") has no span`);
    if (i) assert.ok(w[i].start >= w[i - 1].start, `word ${i} goes backwards`);
  }
});

test("recognised the known phrase", () => {
  const t = result.text.toLowerCase();
  assert.ok(t.includes("night"), `expected "night" in: ${t}`);
  assert.ok(t.includes("cold"), `expected "cold" in: ${t}`);
});

test("layout produces the screenshot break from real audio", () => {
  const style = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "presets", "styles.json"), "utf8"));
  const abyss = style.styles.find((s) => s.id === "alvar-abyss");
  const r = L.build(result.words, abyss);
  assert.ok(r.pages.length >= 1, "no pages");
  const first = r.pages[0];
  console.log(`       page 1: ${JSON.stringify(first.text)}  ${first.in}s -> ${first.out}s`);
  assert.ok(first.text.includes("NIGHT"), "first page lost NIGHT");
  assert.ok(first.lines.length <= 2, "more than two lines on a page");
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
