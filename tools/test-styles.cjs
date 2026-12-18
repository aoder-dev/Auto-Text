#!/usr/bin/env node
/* Style-spec conformance: every measured style must drive the layout engine
   without crashing and produce sane, ordered pages. Run: node tools/test-styles.cjs */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const L = require("../js/layout.js");

const index = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "presets", "styles.json"), "utf8"));

function configCacheDir() {
  const candidates = [
    path.join(__dirname, "..", "config.json"),
    path.join(os.homedir(), ".alvar-captions", "config.json"),
  ];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const cfg = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
      if (cfg && cfg.cacheDir) return cfg.cacheDir;
    } catch (e) { /* try next */ }
  }
  return "";
}

const defaultCache = path.join(os.homedir(), "Documents", "Alvar Suite", "cache", "alvar_style_cache_v1");
const configured = process.env.ALVAR_STYLE_CACHE || configCacheDir();
const cacheDir = configured && fs.existsSync(configured) ? configured : defaultCache;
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

const SCRIPT = (
  "But the night is long and cold. We are still here, and nothing moves. " +
  "I never thought it would end like this, not here, not now. " +
  "Hold the line. Wait for the signal. Then we go."
).split(/\s+/).map((t, i) => ({ text: t, start: i * 0.32, end: i * 0.32 + 0.28 }));

console.log("style specs");

test("index has the nine shipped surfaces", () => {
  assert.equal(index.tiles.length, 11);
  assert.equal(index.tiles.filter((t) => t.preview).length, 9);
  assert.equal(index.tiles.filter((t) => t.native).length, 1);
});

test("every unique preset referenced exists on disk", () => {
  for (const s of index.styles) {
    if (!s.preset || !s.preset.file) continue;
    const p = path.join(cacheDir, s.preset.file);
    assert.ok(fs.existsSync(p), `${s.id} -> ${p}`);
  }
});

test("tiles resolve to a style spec or are explicitly native", () => {
  for (const t of index.tiles) {
    if (t.native) continue;
    if (!t.spec) {
      assert.ok(t.id === "default-plus", `${t.id} has no spec`);
      continue;
    }
    const s = index.styles.find((x) => x.id === t.spec);
    assert.ok(s, `${t.id} -> missing spec ${t.spec}`);
  }
});

for (const style of index.styles) {
  test(`${style.id}: builds ordered pages`, () => {
    const r = L.build(SCRIPT, style);
    assert.ok(r.pages.length > 0, "no pages");
    const seen = r.pages.flatMap((p) => p.words.map((w) => w.index));
    assert.equal(seen.length, SCRIPT.length, "word count differs from input");
    assert.deepEqual([...seen].sort((a, b) => a - b), SCRIPT.map((_, i) => i), "word set differs");
    for (let i = 0; i < r.pages.length; i++) {
      const p = r.pages[i];
      assert.ok(p.in >= 0, `${style.id} page ${i} starts before zero`);
      assert.ok(p.out > p.in, `${style.id} page ${i} has no duration`);
      assert.ok(Number.isFinite(p.in) && Number.isFinite(p.out), `${style.id} page ${i} non-finite timing`);
      if (i) assert.ok(p.in >= r.pages[i - 1].in - 1e-6, `${style.id} page ${i} out of order`);
    }
  });

  test(`${style.id}: wraps within its own line budget`, () => {
    const r = L.build(SCRIPT, style);
    const limit = (style.wrap && style.wrap.lineChars) || 14;
    for (const p of r.pages) {
      for (const line of p.lines) {
        const len = line.reduce((n, w) => n + p.words.find((x) => x.index === w).text.length, 0) + line.length - 1;
        assert.ok(len <= limit || line.length === 1, `${style.id} line of ${len} > ${limit}`);
      }
      assert.ok(p.lines.length <= 2, `${style.id} page has ${p.lines.length} lines`);
    }
  });
}

test("every timing model uses finite lead/read/hold", () => {
  for (const s of index.styles) {
    for (const k of ["lead", "read", "hold"]) {
      assert.ok(Number.isFinite(s.timing[k]), `${s.id}.${k} = ${s.timing[k]}`);
      assert.ok(s.timing[k] >= 0, `${s.id}.${k} negative`);
    }
  }
});

test("subtitles style places at 83% height", () => {
  const s = index.styles.find((x) => x.id === "alvar-subtitles");
  assert.ok(Math.abs(s.placement.y - 0.83) < 1e-6, String(s.placement.y));
});

test("manual-only styles are flagged", () => {
  const fc = index.styles.find((x) => x.id === "alvar-film-cover");
  assert.equal(fc.manualOnly, true);
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
