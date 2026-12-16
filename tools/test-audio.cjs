#!/usr/bin/env node
/* Audio pipeline checks: AIFF detection and AIFF -> 16 kHz mono WAV conversion. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const cp = require("node:child_process");
const vm = require("node:vm");
const A = require("../js/audio.js");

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

function findFfmpeg() {
  const candidates = [process.env.FFMPEG, "ffmpeg", "C:\\ffmpeg\\bin\\ffmpeg.exe"].filter(Boolean);
  for (const c of candidates) {
    const r = cp.spawnSync(c, ["-version"], { encoding: "utf8", windowsHide: true });
    if (!r.error && r.status === 0) return c;
  }
  return null;
}

console.log("audio pipeline");

test("ffmpeg args read the AIFF and write 16 kHz mono WAV", () => {
  const args = A.to16kMonoArgs("comp.aiff", "asr.wav");
  assert.equal(args[args.indexOf("-i") + 1], "comp.aiff");
  assert.equal(args[args.indexOf("-ar") + 1], "16000");
  assert.equal(args[args.indexOf("-ac") + 1], "1");
  assert.equal(args[args.length - 1], "asr.wav");
});

test("a missing file is not an AIFF", () => {
  const missing = path.join(os.tmpdir(), "alvar-missing-" + process.pid + ".aiff");
  assert.equal(A.isAiffFile(fs, missing), false);
});

const ffmpeg = findFfmpeg();
if (!ffmpeg) {
  console.log("  SKIP ffmpeg not found (set FFMPEG or add it to PATH)");
} else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alvar-audio-"));
  try {
    const srcWav = path.join(tmp, "tone.wav");
    const compAiff = path.join(tmp, "comp.aiff");
    const asrWav = path.join(tmp, "asr.wav");

    function run(args) {
      const r = cp.spawnSync(ffmpeg, args, { encoding: "utf8", windowsHide: true });
      assert.equal(r.status, 0, (r.stderr || "ffmpeg failed").slice(-400));
    }

    run(["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=0.25:sample_rate=48000", "-ac", "2", srcWav]);
    run(["-hide_banner", "-loglevel", "error", "-y", "-i", srcWav, compAiff]);

    test("recognises AIFF and rejects WAV", () => {
      assert.equal(A.isAiffFile(fs, compAiff), true, "AIFF not recognised");
      assert.equal(A.isAiffFile(fs, srcWav), false, "WAV accepted as AIFF");
    });

    test("recognises AIFF without a global Buffer (CEP panel context)", () => {
      const src = fs.readFileSync(path.join(__dirname, "..", "js", "audio.js"), "utf8");
      const sandbox = { module: { exports: {} }, exports: {} };
      vm.runInNewContext(src, sandbox);
      assert.equal(typeof sandbox.Buffer, "undefined", "test must not expose Buffer");
      assert.equal(sandbox.module.exports.isAiffFile(fs, compAiff), true, "AIFF rejected without Buffer");
    });

    test("AIFF converts to 16 kHz mono WAV with the panel args", () => {
      run(A.to16kMonoArgs(compAiff, asrWav));
      assert.ok(fs.existsSync(asrWav), "no WAV output");
      const b = fs.readFileSync(asrWav);
      assert.equal(b.toString("ascii", 0, 4), "RIFF");
      assert.equal(b.toString("ascii", 8, 12), "WAVE");
      assert.equal(b.readUInt16LE(22), 1, "output is not mono");
      assert.equal(b.readUInt32LE(24), 16000, "output is not 16 kHz");
    });
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }
}

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
