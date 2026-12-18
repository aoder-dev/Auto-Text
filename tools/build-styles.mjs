#!/usr/bin/env node
/**
 * Phase 0 — style cache intake.
 *
 * Reads the user's licensed style cache, normalises every .looks.json into the
 * shape the layout engine consumes, collapses byte-identical .ffx presets, and
 * writes an index the panel loads at runtime.
 *
 * Preset files are never copied or rewritten: the index stores only portable
 * file names. The panel resolves the cache folder from config.json, or the
 * default Documents folder when config.json has no cacheDir.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const DEFAULT_CACHE = path.join(os.homedir(), "Documents", "Alvar Suite", "cache", "alvar_style_cache_v1");

function configCacheDir() {
  const scriptDir = path.dirname(path.resolve(process.argv[1] || "."));
  const candidates = [
    path.join(process.cwd(), "config.json"),
    path.join(scriptDir, "config.json"),
    path.join(scriptDir, "..", "config.json"),
    path.join(os.homedir(), ".alvar-captions", "config.json"),
  ];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const cfg = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
      if (cfg && cfg.cacheDir && fs.existsSync(cfg.cacheDir)) return cfg.cacheDir;
    } catch (e) { /* try next */ }
  }
  return "";
}

const CACHE = process.argv[2] || process.env.ALVAR_STYLE_CACHE || configCacheDir() || DEFAULT_CACHE;
const OUT = process.argv[3] || path.join(process.cwd(), "presets");

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const num = (v, d) => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : d;
};

function num2d(v, d0, d1) {
  if (Array.isArray(v)) return [num(v[0], d0), num(v[1], d1)];
  return [d0, d1];
}

/** Which look role the style uses as its primary surface. */
function primaryLook(spec) {
  const name = spec.roles?.plain;
  if (name && spec.looks?.[name]) return { name, look: spec.looks[name] };
  const first = spec.looks && Object.keys(spec.looks)[0];
  return first ? { name: first, look: spec.looks[first] } : { name: null, look: null };
}

function normalize(spec, file) {
  const { name: roleName, look } = primaryLook(spec);
  const comp = look?.comps?.[0] || null;
  const layer = Array.isArray(comp?.layers) ? comp.layers[0] : null;
  const stack = spec.roles?.stack || {};
  const grow = stack.grow || {};
  const timing = spec.roles?.timing || {};
  const split = spec.roles?.split || null;
  const bridge = spec.roles?.bridge || null;

  const lineChars = num(
    split?.joinChars,
    num(spec.wrapPlain, num(look?.maxTextW, 14) > 100 ? 32 : 14)
  );

  return {
    id: spec._style_id || path.basename(file, ".looks.json"),
    family: spec.roles?.family || null,
    brand: spec.brand || null,
    source: path.basename(file),
    measuredFrom: spec.from || null,
    manualOnly: !!spec.roles?.manualOnly,
    roleName,
    availableLooks: Object.keys(spec.looks || {}),

    geometry: comp
      ? {
          width: num(comp.w, 1080),
          height: num(comp.h, 1080),
          fps: num(comp.fps, 60),
          duration: num(comp.dur, 2.766667),
          motionBlur: !!comp.mb,
          sourceLayer: comp.srcName || null,
        }
      : { width: 1080, height: 1080, fps: 60, duration: 2.766667, motionBlur: true, sourceLayer: null },

    timing: {
      hold: num(timing.hold, 1),
      overlap: num(timing.overlap, 0),
      lead: num(timing.lead, 0.28),
      read: num(timing.read, 0.3),
      wait: num(timing.wait, 0),
      tail: num(look?.tail, 2.15),
      timingBy: spec.roles?.timingBy || null,
    },

    wrap: {
      lineChars,
      plain: num(spec.wrapPlain, lineChars),
      stripChars: spec.stripChars || "",
      sideChars: num(stack.sideChars, 40),
      sideWrap: num(stack.sideWrap, 20),
      keyChars: num(stack.keyChars, 12),
      bigChars: num(stack.bigChars, 12),
      keyWords: num(stack.keyWords, 2),
      bigWords: num(stack.bigWords, 3),
      minSmall: num(stack.minSmall, 2),
      keyScale: num(stack.keyScale, 2.35),
      growWords: num(stack.growWords, num(grow.words, 3)),
      growChars: num(stack.growChars, num(grow.chars, 14)),
      growAt: num(stack.growAt, num(grow.growAt, 1.1)),
      growCharEm: num(grow.charEm, 0.87),
      growSpaceEm: num(grow.spaceEm, 0.4),
      collapseCards: !!spec.collapseCards,
    },

    split: split
      ? {
          joinWords: num(split.joinWords, 99),
          joinChars: num(split.joinChars, 32),
          keepWords: num(split.keepWords, 0),
          keepChars: num(split.keepChars, 0),
        }
      : null,

    bridge: bridge ? { maxGap: num(bridge.maxGap, 3), fade: num(bridge.fade, 0.3) } : null,

    placement: {
      y: num(spec.place?.y, 0.5),
      scaleAll: num(spec.scaleAll, 1),
      edgeFade: num(look?.edgeFade?.feather, 0),
      rollY: look?.switchOff?.y ? num2d(look.switchOff.y, -10, 1210) : null,
      length: num(look?.len, num(look?.refDur, 2.766667)),
    },

    type: layer
      ? {
          font: pickFont(layer),
          fontSize: num(layer.doc?.fontSize, 43.2),
          tracking: num(layer.doc?.tracking, 150),
        }
      : null,

    fx: (look?.outer?.fx || []).map((f) => ({ name: f.name, matchName: f.mn, on: !!f.on })),
    wordsMin: num(spec.roles?.wordsMin, 1),
  };
}

function pickFont(layer) {
  const doc = layer?.doc;
  if (!doc) return null;
  if (typeof doc.font === "string") return doc.font;
  if (Array.isArray(doc.font)) return doc.font[0];
  return null;
}

function main() {
  if (!fs.existsSync(CACHE)) {
    console.error("cache not found: " + CACHE);
    process.exit(2);
  }
  const files = fs.readdirSync(CACHE).sort();
  const looksFiles = files.filter((f) => f.endsWith(".looks.json"));
  const presetFiles = files.filter((f) => f.endsWith(".ffx"));

  const byHash = new Map();
  for (const f of presetFiles) {
    const full = path.join(CACHE, f);
    const h = sha(fs.readFileSync(full));
    if (!byHash.has(h)) byHash.set(h, { hash: h, file: f, bytes: fs.statSync(full).size, aliases: [] });
    byHash.get(h).aliases.push(f);
  }
  const presets = [...byHash.values()];
  const base = presets.find((p) => p.aliases.includes("caption_style.ffx")) || presets[0] || null;

  const styles = [];
  const problems = [];
  for (const f of looksFiles) {
    const full = path.join(CACHE, f);
    let spec;
    try {
      spec = JSON.parse(fs.readFileSync(full, "utf8").replace(/^\uFEFF/, ""));
    } catch (e) {
      problems.push(`${f}: unparseable (${e.message})`);
      continue;
    }
    const s = normalize(spec, full);
    const own = presets.find((p) => p.aliases.includes(`${s.id}.ffx`));
    s.preset = {
      hash: (own || base)?.hash || null,
      file: (own || base)?.file || null,
      distinct: !!(own && base && own.hash !== base.hash),
    };
    if (!s.geometry) problems.push(`${f}: no geometry`);
    styles.push(s);
  }

  // Styles that ship a preset but no measured spec: readable defaults, flagged.
  const known = new Set(styles.map((s) => s.id));
  for (const p of presets) {
    const id = p.file.replace(/\.ffx$/, "");
    if (known.has(id) || !id.startsWith("alvar-")) continue;
    if (id.includes(".flames.")) continue; // helper presets for the Tempest flame treatment, not styles
    styles.push({
      id,
      family: id.replace(/^alvar-/, ""),
      brand: null,
      source: null,
      measuredFrom: null,
      presetOnly: true,
      manualOnly: false,
      roleName: null,
      availableLooks: [],
      geometry: { width: 1080, height: 1080, fps: 60, duration: 2.766667, motionBlur: true, sourceLayer: null },
      timing: { hold: 1, overlap: 0, lead: 0.28, read: 0.3, wait: 0, tail: 2.15, timingBy: null },
      wrap: {
        lineChars: 14, plain: 14, stripChars: ",..", sideChars: 40, sideWrap: 20,
        keyChars: 12, bigChars: 12, keyWords: 2, bigWords: 3, minSmall: 2, keyScale: 2.35,
        growWords: 3, growChars: 14, growAt: 1.1, growCharEm: 0.87, growSpaceEm: 0.4, collapseCards: true,
      },
      split: null,
      bridge: null,
      placement: { y: 0.5, scaleAll: 1, edgeFade: 0, rollY: null, length: 2.766667 },
      type: null,
      fx: [],
      wordsMin: 1,
      preset: { hash: p.hash, file: p.file, distinct: p.hash !== base?.hash },
    });
  }

  styles.sort((a, b) => a.id.localeCompare(b.id));

  // The nine surfaces the panel shows, in the shipped order.
  const tiles = [
    { id: "default-plus", label: "Alvar Default+", spec: null, preview: "previews/default-plus.mp4", preset: "caption_style.ffx", native: false },
    { id: "cinema", label: "Alvar Cinema", spec: "alvar-film-cover", preview: "previews/cinema.mp4" },
    { id: "tempest", label: "Alvar Tempest", spec: "alvar-tempest", preview: "previews/tempest.mp4" },
    { id: "abyss", label: "Alvar Abyss", spec: "alvar-abyss", preview: "previews/abyss.mp4" },
    { id: "hardstyle", label: "Alvar Hardstyle", spec: "alvar-hardstyle", preview: "previews/hardstyle.mp4" },
    { id: "slant", label: "Alvar Slanted", spec: "alvar-slant", preview: "previews/slant.mp4" },
    { id: "shorts", label: "Alvar Shorts", badge: "BETA", spec: "alvar-shorts", preview: "previews/shorts.mp4" },
    { id: "default", label: "Default", spec: null, preview: "previews/default.mp4", native: true },
    { id: "subtitles", label: "Alvar Subtitles", spec: "alvar-subtitles", preview: "previews/subtitles.mp4" },
    { id: "aesthetic", label: "Alvar Aesthetic", spec: "alvar-aesthetic", preview: null },
    { id: "eclipse", label: "Alvar Eclipse", spec: "alvar-eclipse", preview: null },
  ];

  const index = {
    v: 1,
    generatedAt: new Date().toISOString(),
    cache: "",
    basePresetHash: base?.hash || null,
    presets: presets.map((p) => ({ hash: p.hash, file: p.file, bytes: p.bytes, aliases: p.aliases })),
    styles,
    tiles,
  };

  fs.mkdirSync(OUT, { recursive: true });
  const outFile = path.join(OUT, "styles.json");
  fs.writeFileSync(outFile, JSON.stringify(index, null, 2) + "\n", "utf8");

  console.log(`cache   : ${CACHE}`);
  console.log(`presets : ${presets.length} unique of ${presetFiles.length} files`);
  for (const p of presets)
    console.log(`  ${p.hash.slice(0, 12)}  ${String(p.bytes).padStart(7)}  ${p.file}${p.aliases.length > 1 ? `  (+${p.aliases.length - 1})` : ""}`);
  console.log(`styles  : ${styles.length}`);
  console.log("  id                 geom            lines key  grow  y     preset");
  for (const s of styles)
    console.log(
      `  ${s.id.padEnd(18)} ${`${s.geometry.width}x${s.geometry.height}@${s.geometry.fps}`.padEnd(15)} ` +
      `${String(s.wrap.lineChars).padEnd(5)} ${String(s.wrap.keyChars).padEnd(4)} ${String(s.wrap.growWords).padEnd(5)} ` +
      `${String(s.placement.y).padEnd(5)} ${s.preset.file || "-"}${s.preset.distinct ? " (own)" : ""}${s.presetOnly ? " [preset-only]" : ""}`
    );
  console.log(`tiles   : ${tiles.length} (${tiles.filter((t) => t.native).length} native, ${tiles.filter((t) => !t.spec).length} without spec)`);
  if (problems.length) {
    console.log("PROBLEMS:");
    for (const p of problems) console.log("  " + p);
    process.exitCode = 1;
  } else {
    console.log("problems: none");
  }
  console.log(`wrote   : ${outFile}`);
}

main();
