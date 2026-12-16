#!/usr/bin/env node
/* Host bridge audio checks against a mock After Effects render queue. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const hostPath = path.join(__dirname, "..", "host", "captions.jsx");
const hostSrc = fs.readFileSync(hostPath, "utf8");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alvar-host-audio-"));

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

class FakeFile {
  constructor(p) {
    this.fsName = p;
    this.path = p;
    this.parent = { create() { fs.mkdirSync(path.dirname(p), { recursive: true }); } };
  }
  get exists() { return fs.existsSync(this.path); }
  get length() { return this.exists ? fs.statSync(this.path).size : 0; }
  remove() { if (this.exists) fs.unlinkSync(this.path); }
}

class FakeComp {
  constructor() {
    this.name = "ZZ Captions Self Test";
    this.hasAudio = true;
    this.duration = 5;
  }
}

function createHost(opts) {
  const templates = opts.templates || [];
  const formats = opts.formats || {};
  const rq = {
    item: null,
    om: null,
    numItems: 0,
    applied: [],
    renderedFormats: [],
    items: {
      add(comp) {
        rq.applied = [];
        rq.renderedFormats = [];
        let omFile = null;
        const om = {
          templates: templates.slice(),
          includeSourceXMP: true,
          currentFormat: opts.initialFormat || "H.264",
          get file() { return omFile; },
          set file(f) {
            omFile = f;
            // Simulate AE rewriting .aiff to the output module's own extension.
            if (f && opts.rewriteExt && /\.aiff?$/i.test(f.fsName)) {
              omFile = new FakeFile(f.fsName.replace(/\.aiff?$/i, opts.rewriteExt));
            }
          },
          applyTemplate(name) {
            if (templates.indexOf(name) < 0) throw new Error("Template not found: " + name);
            this.currentFormat = formats[name] || (opts.initialFormat || "H.264");
            rq.applied.push(name);
          },
          getSettings(kind) {
            if (kind !== "STRING") throw new Error("expected GetSettingsFormat.STRING");
            return { Format: this.currentFormat };
          }
        };
        const item = {
          comp,
          removed: false,
          applyTemplate(name) {
            if (name !== "Best Settings") throw new Error("Render settings template not found: " + name);
            item.renderTemplate = name;
          },
          outputModule(n) {
            if (n !== 1) throw new Error("outputModule is 1-based");
            return om;
          },
          remove() {
            if (item.removed) return;
            item.removed = true;
            rq.numItems--;
            rq.removed = (rq.removed || 0) + 1;
          }
        };
        rq.item = item;
        rq.om = om;
        rq.numItems++;
        return item;
      }
    },
    render() {
      if (!rq.om || !rq.om.file) throw new Error("render called before output file was set");
      rq.renderedFormats.push(rq.om.currentFormat);
      if (opts.writeFile === false) return;
      const aiff = /AIFF/i.test(rq.om.currentFormat || "");
      const head = aiff
        ? Buffer.concat([Buffer.from("FORM"), Buffer.alloc(4), Buffer.from("AIFF")])
        : Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVE")]);
      fs.writeFileSync(rq.om.file.fsName, Buffer.concat([head, Buffer.alloc(2048)]));
    }
  };

  const sandbox = {
    app: { project: { activeItem: new FakeComp(), renderQueue: rq } },
    File: FakeFile,
    CompItem: FakeComp,
    GetSettingsFormat: { STRING: "STRING" }
  };
  vm.createContext(sandbox);
  vm.runInContext(hostSrc, sandbox, { filename: hostPath });
  return { sandbox, rq };
}

console.log("host AIFF render");

test("renders AIFF when movie and WAV templates are also installed", () => {
  const h = createHost({
    templates: ["H.264", "WAV 48kHz", "AIFF 48kHz", "Audio Only"],
    formats: { "H.264": "H.264", "WAV 48kHz": "WAV", "AIFF 48kHz": "AIFF", "Audio Only": "WAV" }
  });
  const out = path.join(tmp, "comp-priority.aiff");
  const res = h.sandbox.captionRenderAudio(out);
  assert.ok(res.indexOf("OK\t") === 0, res);
  assert.ok(/\tAIFF$/.test(res), res);
  assert.deepEqual(Array.from(h.rq.applied), ["AIFF 48kHz"]);
  assert.deepEqual(Array.from(h.rq.renderedFormats), ["AIFF"]);
  assert.ok(fs.existsSync(out) && fs.statSync(out).size > 1000, "render file missing");
  const b = fs.readFileSync(out);
  assert.equal(b.toString("ascii", 0, 4), "FORM");
  assert.equal(b.toString("ascii", 8, 12), "AIFF");
  assert.equal(h.rq.numItems, 0, "render queue item was not removed");
});

test("returns the rewritten .aif path that After Effects actually writes", () => {
  const h = createHost({
    templates: ["AIFF 48kHz"],
    formats: { "AIFF 48kHz": "AIFF" },
    rewriteExt: ".aif"
  });
  const requested = path.join(tmp, "comp-rewritten.aiff");
  const actual = requested.replace(/\.aiff$/, ".aif");
  const res = h.sandbox.captionRenderAudio(requested);
  assert.ok(res.indexOf("OK\t") === 0, res);
  assert.ok(/\tAIFF$/.test(res), res);
  assert.ok(res.indexOf(actual) >= 0, "returned path was not the rewritten .aif path: " + res);
  assert.equal(fs.existsSync(requested), false, "requested .aiff path should not exist");
  assert.ok(fs.existsSync(actual), "rewritten .aif file missing");
  assert.equal(h.rq.numItems, 0, "render queue item was not removed");
  assert.equal(h.rq.item.render, true, "render queue item was not enabled");
});

test("returns the rewritten .aifc path that After Effects actually writes", () => {
  const h = createHost({
    templates: ["AIFF 48kHz"],
    formats: { "AIFF 48kHz": "AIFF" },
    rewriteExt: ".aifc"
  });
  const requested = path.join(tmp, "comp-rewritten-aifc.aiff");
  const actual = requested.replace(/\.aiff$/, ".aifc");
  const res = h.sandbox.captionRenderAudio(requested);
  assert.ok(res.indexOf("OK\t") === 0, res);
  assert.ok(/\tAIFF$/.test(res), res);
  assert.ok(res.indexOf(actual) >= 0, "returned path was not the rewritten .aifc path: " + res);
  assert.ok(fs.existsSync(actual), "rewritten .aifc file missing");
  assert.equal(h.rq.numItems, 0, "render queue item was not removed");
});

test("finds an installed AIFF template with a non-default name", () => {
  const h = createHost({
    templates: ["Custom AIFF 96 kHz"],
    formats: { "Custom AIFF 96 kHz": "AIFF" }
  });
  const out = path.join(tmp, "comp-custom.aiff");
  const res = h.sandbox.captionRenderAudio(out);
  assert.ok(res.indexOf("OK\t") === 0, res);
  assert.deepEqual(Array.from(h.rq.applied), ["Custom AIFF 96 kHz"]);
  assert.deepEqual(Array.from(h.rq.renderedFormats), ["AIFF"]);
  assert.ok(fs.existsSync(out), "render file missing");
});

test("fails instead of falling back to WAV when no AIFF template exists", () => {
  const h = createHost({
    templates: ["Audio Only", "WAV 48kHz"],
    formats: { "Audio Only": "WAV", "WAV 48kHz": "WAV" }
  });
  const out = path.join(tmp, "comp-no-aiff.aiff");
  const res = h.sandbox.captionRenderAudio(out);
  assert.ok(res.indexOf("ERROR\tno-aiff-template\t") === 0, res);
  assert.equal(h.rq.applied.length, 0, "a non-AIFF template was applied");
  assert.equal(h.rq.renderedFormats.length, 0, "a render ran without AIFF");
  assert.equal(fs.existsSync(out), false, "a file was written");
  assert.equal(h.rq.numItems, 0, "render queue item was not removed");
});

test("rejects a template that does not actually report AIFF format", () => {
  const h = createHost({
    templates: ["AIFF 48kHz"],
    formats: { "AIFF 48kHz": "WAV" }
  });
  const out = path.join(tmp, "comp-mislabelled.aiff");
  const res = h.sandbox.captionRenderAudio(out);
  assert.ok(res.indexOf("ERROR\tno-aiff-template\t") === 0, res);
  assert.equal(h.rq.renderedFormats.length, 0, "a non-AIFF render ran");
  assert.equal(h.rq.numItems, 0, "render queue item was not removed");
});

test("reports an error and removes the queue item when no file is written", () => {
  const h = createHost({
    templates: ["AIFF 48kHz"],
    formats: { "AIFF 48kHz": "AIFF" },
    writeFile: false
  });
  const out = path.join(tmp, "comp-empty.aiff");
  const res = h.sandbox.captionRenderAudio(out);
  assert.ok(res.indexOf("ERROR\tno-file\t") === 0, res);
  assert.equal(h.rq.numItems, 0, "render queue item was not removed");
});

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
