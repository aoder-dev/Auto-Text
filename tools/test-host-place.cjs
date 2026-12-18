#!/usr/bin/env node
/* Host caption placement checks: UTF-8 JSON file IPC and ES3 JSON parser. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const hostPath = path.join(__dirname, "..", "host", "captions.jsx");
const hostSrc = fs.readFileSync(hostPath, "utf8");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alvar-host-place-"));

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
    this.fsName = String(p);
    this.path = this.fsName;
    this.encoding = "UTF-8";
    this._mode = null;
    this._data = null;
    this._writes = [];
  }
  get parent() {
    const self = this;
    return { create() { fs.mkdirSync(path.dirname(self.path), { recursive: true }); } };
  }
  get exists() { return fs.existsSync(this.path); }
  get length() { return this.exists ? fs.statSync(this.path).size : 0; }
  open(mode) {
    if (mode === "r") {
      if (!fs.existsSync(this.path)) return false;
      this._data = fs.readFileSync(this.path, "utf8");
      this._mode = "r";
      return true;
    }
    if (mode === "w") {
      this._writes = [];
      this._mode = "w";
      return true;
    }
    return false;
  }
  read() {
    if (this._mode !== "r") throw new Error("read without open");
    return this._data;
  }
  write(s) {
    if (this._mode !== "w") throw new Error("write without open");
    this._writes.push(String(s));
    return true;
  }
  close() {
    if (this._mode === "w") {
      fs.mkdirSync(path.dirname(this.path), { recursive: true });
      fs.writeFileSync(this.path, this._writes.join(""), "utf8");
    }
    this._mode = null;
    this._data = null;
    return true;
  }
  remove() {
    if (fs.existsSync(this.path)) fs.unlinkSync(this.path);
    return true;
  }
}

class FakeTextDocument {
  constructor(initial) {
    this.text = initial || "";
    this.justification = null;
    this.fontSize = 0;
    this.tracking = 0;
    this.font = "";
    this.applyFill = false;
    this.fillColor = null;
    this.applyStroke = false;
  }
}

class FakeComp {
  constructor() {
    this.name = "Caption Place Test";
    this.width = 1080;
    this.height = 1080;
    this.frameRate = 60;
    this.duration = 6;
    const list = [];
    this._layers = list;
    this.layers = {
      addText(text) {
        const layer = {
          name: "",
          comment: "",
          inPoint: 0,
          outPoint: 0,
          textDoc: new FakeTextDocument(text),
          position: [0, 0],
          appliedPresets: [],
          property(name) {
            if (name === "Source Text") {
              return {
                get value() { return layer.textDoc; },
                setValue(doc) { layer.textDoc = doc; }
              };
            }
            if (name === "Position") {
              return {
                numKeys: 0,
                setValue(v) { layer.position = v; }
              };
            }
            throw new Error("unknown property " + name);
          },
          applyPreset(pf) {
            layer.appliedPresets.push(pf.fsName);
            // Simulate a preset that blanks the text so the host must re-apply it.
            layer.textDoc.text = "";
          },
          remove() {
            const idx = list.indexOf(layer);
            if (idx >= 0) list.splice(idx, 1);
          }
        };
        list.push(layer);
        return layer;
      }
    };
  }
  get numLayers() { return this._layers.length; }
  layer(i) { return this._layers[i - 1]; }
}

function createHost() {
  const comp = new FakeComp();
  const sandbox = {
    app: { project: { activeItem: comp } },
    File: FakeFile,
    CompItem: FakeComp,
    TextDocument: FakeTextDocument,
    ParagraphJustification: { CENTER_JUSTIFY: "center" },
    GetSettingsFormat: { STRING: "STRING" }
  };
  vm.createContext(sandbox);
  vm.runInContext(hostSrc, sandbox, { filename: hostPath });
  return { sandbox, comp };
}

function writePayload(name, payload) {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, typeof payload === "string" ? payload : JSON.stringify(payload), "utf8");
  return p;
}

console.log("host caption payload IPC");

test("ES3 JSON parser reads nested values and escapes without eval", () => {
  const { sandbox } = createHost();
  const raw =
    "\uFEFF" +
    `{"s":"it's \\"fine\\"\\nline\\u2026","n":-12.5e2,"t":true,"f":false,"z":null,` +
    `"a":[1,{"k":"v"},[]],"o":{"x":"\\u00e9"}}`;
  const parsed = sandbox._capJsonParse(raw);
  assert.equal(parsed.s, "it's \"fine\"\nline\u2026");
  assert.equal(parsed.n, -1250);
  assert.equal(parsed.t, true);
  assert.equal(parsed.f, false);
  assert.equal(parsed.z, null);
  assert.equal(JSON.stringify(parsed.a), JSON.stringify([1, { k: "v" }, []]));
  assert.equal(parsed.o.x, "\u00e9");
  assert.equal(hostSrc.indexOf("eval("), -1, "host must not call eval()");
});

test("JSON parser rejects malformed payloads", () => {
  const { sandbox } = createHost();
  assert.throws(() => sandbox._capJsonParse('{"a":1,}'), /Invalid JSON/);
  assert.throws(() => sandbox._capJsonParse('{"a":1} trailing'), /Invalid JSON/);
  assert.throws(() => sandbox._capJsonParse('"unterminated'), /Invalid JSON/);
  assert.throws(() => sandbox._capJsonParse(""), /Invalid JSON/);
});

test("captionPlace reads UTF-8 JSON, places layers, applies preset, deletes temp file", () => {
  const { sandbox, comp } = createHost();
  const presetPath = path.join(tmp, "style.ffx");
  fs.writeFileSync(presetPath, "fake preset", "utf8");
  const payloadPath = writePayload("alvar_captions_payload_test.json", {
    v: 1,
    style: "abyss",
    preset: presetPath.replace(/\\/g, "/"),
    font: "Arial-BoldMT",
    size: 43.2,
    tracking: 150,
    y: 0.83,
    scale: 0.9,
    color: [219, 233, 255],
    tag: "CAPTIONS_CLONE",
    pages: [
      { in: 0, out: 2, text: "IT'S \"QUOTED\"\nLINE" },
      { in: 2, out: 4, text: "CAF\u00c9 \u2014 DONE" }
    ]
  });
  const res = sandbox.captionPlace(payloadPath.replace(/\\/g, "/"));
  assert.ok(res.indexOf("OK\t2\t0\t2") === 0, res);
  assert.equal(fs.existsSync(payloadPath), false, "temp payload file was not deleted");
  assert.equal(comp.numLayers, 2);
  const first = comp.layer(1);
  const second = comp.layer(2);
  assert.equal(first.property("Source Text").value.text, "IT'S \"QUOTED\"\nLINE");
  assert.equal(second.property("Source Text").value.text, "CAF\u00c9 \u2014 DONE");
  assert.equal(first.name, "\u2022 abyss 1");
  assert.equal(first.inPoint, 0);
  assert.equal(first.outPoint, 2);
  assert.equal(second.outPoint, 4);
  assert.ok(Math.abs(first.position[0] - 540) < 1e-6, String(first.position[0]));
  assert.ok(Math.abs(first.position[1] - 1080 * 0.83) < 1e-6, String(first.position[1]));
  assert.equal(first.appliedPresets[0], presetPath.replace(/\\/g, "/"));
  assert.equal(first.property("Source Text").value.font, "Arial-BoldMT");
  assert.ok(Math.abs(first.property("Source Text").value.fontSize - 43.2 * 0.9) < 1e-6);
  assert.equal(first.property("Source Text").value.tracking, 150);
  assert.ok(Math.abs(first.property("Source Text").value.fillColor[0] - 219 / 255) < 1e-6);
});

test("a second captionPlace replaces old captions and deletes its temp file", () => {
  const { sandbox, comp } = createHost();
  const first = writePayload("payload-one.json", {
    style: "abyss",
    pages: [
      { in: 0, out: 2, text: "ONE" },
      { in: 2, out: 4, text: "TWO" }
    ]
  });
  assert.ok(sandbox.captionPlace(first.replace(/\\/g, "/")).indexOf("OK\t2\t0\t0") === 0);
  const second = writePayload("payload-two.json", {
    style: "abyss",
    pages: [{ in: 0, out: 3, text: "ONLY \"ONE\" PAGE'S\nLINE" }]
  });
  const res = sandbox.captionPlace(second.replace(/\\/g, "/"));
  assert.ok(res.indexOf("OK\t1\t2\t0") === 0, res);
  assert.equal(fs.existsSync(first), false);
  assert.equal(fs.existsSync(second), false);
  assert.equal(comp.numLayers, 1);
  assert.equal(comp.layer(1).property("Source Text").value.text, "ONLY \"ONE\" PAGE'S\nLINE");
});

test("errors are explicit and still delete the temp payload file", () => {
  const { sandbox, comp } = createHost();
  const missing = path.join(tmp, "missing-payload.json");
  const res = sandbox.captionPlace(missing);
  assert.ok(res.indexOf("ERROR\tno-payload\t") === 0, res);

  const bad = writePayload("bad-payload.json", "{ not json");
  const badRes = sandbox.captionPlace(bad);
  assert.ok(badRes.indexOf("ERROR\tplace\t") === 0, badRes);
  assert.equal(fs.existsSync(bad), false, "invalid payload file was not deleted");

  const empty = writePayload("empty-payload.json", { style: "abyss", pages: [] });
  const emptyRes = sandbox.captionPlace(empty);
  assert.ok(emptyRes.indexOf("ERROR\tno-pages\t") === 0, emptyRes);
  assert.equal(fs.existsSync(empty), false, "empty payload file was not deleted");
  assert.equal(comp.numLayers, 0);
});

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
