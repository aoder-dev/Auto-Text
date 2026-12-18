/*
 * Alvar Captions — Auto Captions panel controller (Alvar Suite UI, one tool).
 *
 * Works in two places:
 *   - inside After Effects (CEP): talks to host/captions.jsx via CSInterface
 *   - in a plain browser (for verification): host calls are stubbed, layout and
 *     preview still run. Append ?view=captions to open the tool page and
 *     &comp=1 to simulate an open composition.
 *
 * Screens:
 *   hub       AI list with one tool card: Auto Captions
 *   captions  tool page: gate card (no comp open) or editor (comp open)
 */
(function () {
  "use strict";

  var IS_CEP = typeof window !== "undefined" && !!window.__adobe_cep__;
  var cs = IS_CEP ? new CSInterface() : null;

  var STATE = {
    view: "hub",
    index: null,
    styleId: "default-plus",
    mode: "auto",
    busy: false,
    lastWords: null,
    lastResult: null,
    comp: null,
    config: null,
    poll: null,
  };

  /* ------------------------------------------------------------------ utils */

  function el(id) { return document.getElementById(id); }

  function nodeRequire(name) {
    if (typeof require === "function") return require(name);
    return null;
  }

  function extDir() {
    if (!IS_CEP) return null;
    try {
      return cs.getSystemPath(SystemPath.EXTENSION);
    } catch (e) {
      return null;
    }
  }

  function joinPath() {
    var path = nodeRequire("path");
    var parts = Array.prototype.slice.call(arguments);
    if (path) return path.join.apply(path, parts);
    return parts.join("/");
  }

  function toExtendScriptPath(p) {
    return String(p == null ? "" : p).replace(/\\/g, "/");
  }

  function defaultCacheDir() {
    var os = nodeRequire("os");
    if (!os) return "";
    return joinPath(os.homedir(), "Documents", "Alvar Suite", "cache", "alvar_style_cache_v1");
  }

  function resolveCacheDir(cfg) {
    var fs = nodeRequire("fs");
    var configured = cfg && cfg.cacheDir ? String(cfg.cacheDir) : "";
    if (configured && (!fs || fs.existsSync(configured))) return configured;
    var fallback = defaultCacheDir();
    if (fallback && (!fs || fs.existsSync(fallback))) return fallback;
    return configured || fallback || "";
  }

  function setStatus(msg, kind) {
    var s = el("status");
    s.textContent = msg;
    s.className = "status" + (kind ? " " + kind : "");
  }

  function progress(pct) {
    el("bar").style.width = Math.max(0, Math.min(100, pct)) + "%";
  }

  function host(fn, arg) {
    return new Promise(function (resolve, reject) {
      if (!IS_CEP) return reject(new Error("not inside After Effects"));
      var value = arg === undefined ? undefined : toExtendScriptPath(arg);
      var expr = value === undefined ? fn + "()" : fn + "(" + JSON.stringify(value) + ")";
      cs.evalScript(expr, function (res) {
        if (!res || res === "EvalScript error.") return reject(new Error(fn + " failed: " + res));
        if (res.indexOf("ERROR\t") === 0) {
          var parts = res.split("\t");
          return reject(new Error(parts[2] || parts[1] || "host error"));
        }
        resolve(res);
      });
    });
  }

  function parseOk(res) {
    return String(res).replace(/^OK\t?/, "").split("\t");
  }

  /* --------------------------------------------------------------- indexing */

  function loadIndex() {
    var cfg = loadConfig();
    var candidates = [
      joinPath(extDir() || ".", "presets", "styles.json"),
      "presets/styles.json",
    ];
    var fs = nodeRequire("fs");
    for (var i = 0; i < candidates.length; i++) {
      try {
        if (fs && fs.existsSync(candidates[i])) {
          STATE.index = JSON.parse(fs.readFileSync(candidates[i], "utf8"));
          STATE.index.cache = resolveCacheDir(cfg) || STATE.index.cache || "";
          return Promise.resolve(STATE.index);
        }
      } catch (e) { /* try next */ }
    }
    return fetch("presets/styles.json")
      .then(function (r) { return r.json(); })
      .then(function (j) { STATE.index = j; return j; })
      .catch(function () { return null; });
  }

  function loadConfig() {
    var fs = nodeRequire("fs");
    var os = nodeRequire("os");
    var base = extDir();
    var paths = [];
    if (base) paths.push(joinPath(base, "config.json"));
    if (os) paths.push(joinPath(os.homedir(), ".alvar-captions", "config.json"));
    for (var i = 0; i < paths.length; i++) {
      try {
        if (fs && fs.existsSync(paths[i])) {
          STATE.config = JSON.parse(fs.readFileSync(paths[i], "utf8").replace(/^\uFEFF/, ""));
          return STATE.config;
        }
      } catch (e) {}
    }
    STATE.config = {};
    return STATE.config;
  }

  function styleById(id) {
    if (!STATE.index) return null;
    return STATE.index.styles.filter(function (s) { return s.id === id; })[0] || null;
  }

  function styleForTile(tile) {
    if (!tile) return null;
    if (tile.native) return { id: "native", timing: { lead: 0.1, read: 0.3, hold: 1.2 }, wrap: { lineChars: 32 } };
    if (!tile.spec) {
      // Default+ uses the base preset without a measured spec.
      var abyss = styleById("alvar-abyss");
      return abyss ? JSON.parse(JSON.stringify(abyss)) : null;
    }
    return styleById(tile.spec);
  }

  function labelFor(id) {
    var tiles = STATE.index ? STATE.index.tiles : [];
    for (var i = 0; i < tiles.length; i++) if (tiles[i].id === id) return tiles[i].label;
    return id;
  }

  function currentTile() {
    var tiles = STATE.index ? STATE.index.tiles : [];
    for (var i = 0; i < tiles.length; i++) if (tiles[i].id === STATE.styleId) return tiles[i];
    return null;
  }

  /* ------------------------------------------------------------------- tiles */

  function describeStyle(t) {
    var s = styleForTile(t);
    if (!s) return t.label || t.id;
    var w = s.wrap || {};
    return (
      (t.label || t.id) + "\n" +
      "lines: " + (w.lineChars || "?") + " chars\n" +
      "key ≤ " + (w.keyChars || "?") + " chars\n" +
      "grow at " + (w.growWords || "?") + " words / " + (w.growChars || "?") + " chars\n" +
      "lead " + (s.timing ? s.timing.lead : "?") + "s · hold " + (s.timing ? s.timing.hold : "?") + "s"
    );
  }

  function renderTiles() {
    var grid = el("styleGrid");
    grid.innerHTML = "";
    var tiles = STATE.index ? STATE.index.tiles : [];
    tiles.forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "tile" + (t.id === STATE.styleId ? " sel" : "");
      b.dataset.id = t.id;
      b.setAttribute("aria-pressed", t.id === STATE.styleId ? "true" : "false");

      var media;
      if (t.preview) {
        media = document.createElement("video");
        media.className = "tile-media";
        media.src = t.preview;
        media.muted = true;
        media.loop = true;
        media.playsInline = true;
        media.preload = "metadata";
        media.addEventListener("mouseenter", function () { try { media.play(); } catch (e) {} });
        media.addEventListener("mouseleave", function () { try { media.pause(); media.currentTime = 0; } catch (e) {} });
      } else {
        media = document.createElement("div");
        media.className = "tile-fallback";
        media.textContent = (t.label || t.id).toUpperCase();
      }
      b.appendChild(media);

      var name = document.createElement("span");
      name.className = "tile-name";
      name.textContent = t.label || t.id;
      b.appendChild(name);

      if (t.id === STATE.styleId) {
        var chk = document.createElement("span");
        chk.className = "tile-check";
        chk.textContent = "✓";
        b.appendChild(chk);
      }
      if (t.badge) {
        var badge = document.createElement("span");
        badge.className = "tile-badge";
        badge.textContent = t.badge;
        b.appendChild(badge);
      } else if (t.id === STATE.styleId) {
        var info = document.createElement("span");
        info.className = "tile-info";
        info.textContent = "i";
        info.title = describeStyle(t);
        b.appendChild(info);
      }

      b.addEventListener("click", function () { selectStyle(t.id); });
      grid.appendChild(b);
    });
    el("styleName").textContent = labelFor(STATE.styleId);
  }

  function selectStyle(id) {
    STATE.styleId = id;
    renderTiles();
    setStatus("Style: " + labelFor(id));
  }

  /* ------------------------------------------------------------- comp state */

  function compInfo() {
    return host("captionCompInfo").then(function (res) {
      var p = parseOk(res);
      STATE.comp = { name: p[0], width: +p[1], height: +p[2], fps: +p[3], duration: +p[4] };
      return STATE.comp;
    });
  }

  function refreshComp() {
    if (STATE.busy) return Promise.resolve(STATE.comp);
    if (!IS_CEP) {
      // Browser preview: fake a comp only when asked (?comp=1).
      STATE.comp = /[?&]comp\b/.test(location.search)
        ? { name: "Demo Timeline", width: 1080, height: 1080, fps: 60, duration: 10 }
        : null;
      applyCompState();
      return Promise.resolve(STATE.comp);
    }
    return compInfo()
      .then(function (c) { applyCompState(); return c; })
      .catch(function () { STATE.comp = null; applyCompState(); return null; });
  }

  function applyCompState() {
    var inCaptions = STATE.view === "captions";
    var hasComp = inCaptions && !!STATE.comp;
    var noComp = inCaptions && !STATE.comp;

    el("ctxNoComp").classList.toggle("hidden", !noComp);
    el("gateCard").classList.toggle("hidden", !noComp);
    el("ctxComp").classList.toggle("hidden", !hasComp);
    el("editor").classList.toggle("hidden", !hasComp);
    el("footer").classList.toggle("hidden", !hasComp);

    if (hasComp) {
      var c = STATE.comp;
      el("ctxCompText").textContent =
        c.name + " · " + c.width + "×" + c.height + " · " + Math.round(c.fps) + " fps";
    }
    el("btnRun").disabled = STATE.busy;
  }

  function startPolling() {
    if (STATE.poll || !IS_CEP) return;
    STATE.poll = setInterval(function () { refreshComp(); }, 1500);
  }

  function stopPolling() {
    if (STATE.poll) {
      clearInterval(STATE.poll);
      STATE.poll = null;
    }
  }

  /* ------------------------------------------------------------ navigation */

  function showView(name) {
    STATE.view = name;
    el("app").setAttribute("data-view", name);
    el("viewHub").classList.toggle("hidden", name !== "hub");
    el("viewCaptions").classList.toggle("hidden", name !== "captions");
    el("helpPop").classList.add("hidden");
    applyCompState();
    if (name === "captions") {
      refreshComp();
      startPolling();
    } else {
      stopPolling();
    }
  }

  function setMode(mode) {
    STATE.mode = mode;
    var segs = document.querySelectorAll(".seg-item");
    for (var i = 0; i < segs.length; i++) {
      var on = segs[i].dataset.mode === mode;
      segs[i].classList.toggle("active", on);
      segs[i].setAttribute("aria-selected", on ? "true" : "false");
    }
    var panes = document.querySelectorAll(".pane");
    for (var k = 0; k < panes.length; k++) {
      panes[k].classList.toggle("hidden", panes[k].dataset.pane !== mode);
    }
    el("btnRun").textContent = mode === "auto" ? "Generate captions" : "Place captions";
  }

  /* --------------------------------------------------------------- pipeline */

  function whisperPaths() {
    var base = extDir();
    var cfg = STATE.config || {};
    var bin = cfg.whisperBin || (base ? joinPath(base, "tools", "whisper", "Release", "whisper-cli.exe") : "whisper-cli.exe");
    var model = cfg.whisperModel || (base ? joinPath(base, "tools", "whisper", "ggml-base.en.bin") : "ggml-base.en.bin");
    var ffmpeg = cfg.ffmpeg || "ffmpeg";
    return { bin: bin, model: model, ffmpeg: ffmpeg };
  }

  function ffmpegTo16k(input, output) {
    var cp = nodeRequire("child_process");
    var fs = nodeRequire("fs");
    if (!cp) throw new Error("Node is not available in this panel");
    var args = window.CaptionAudio.to16kMonoArgs(input, output);
    var candidates = [whisperPaths().ffmpeg, "ffmpeg", "C:\\ffmpeg\\bin\\ffmpeg.exe"];
    var lastErr = null;
    for (var i = 0; i < candidates.length; i++) {
      try {
        var r = cp.spawnSync(candidates[i], args, { windowsHide: true });
        if (r.status === 0 && fs.existsSync(output)) return output;
        lastErr = (r.stderr || "").toString().slice(-200);
      } catch (e) {
        lastErr = e.message;
      }
    }
    throw new Error("ffmpeg could not convert the AIFF audio: " + (lastErr || "unknown"));
  }

  function runAuto() {
    if (STATE.busy) return;
    if (!IS_CEP) return setStatus("Open this panel inside After Effects to generate.", "err");
    STATE.busy = true;
    el("btnRun").disabled = true;
    progress(4);

    var os = nodeRequire("os");
    var tmp = joinPath(os.tmpdir(), "alvar-captions");
    var fs = nodeRequire("fs");
    try { fs.mkdirSync(tmp, { recursive: true }); } catch (e) {}

    var stamp = Date.now();
    var compAiff = joinPath(tmp, "comp-" + stamp + ".aiff");
    var asrWav = joinPath(tmp, "asr-" + stamp + ".wav");
    var renderedAiff = compAiff;

    function cleanupTemp() {
      try { fs.unlinkSync(compAiff); } catch (e) {}
      if (renderedAiff !== compAiff) {
        try { fs.unlinkSync(renderedAiff); } catch (e) {}
      }
      try { fs.unlinkSync(asrWav); } catch (e) {}
    }

    setStatus("Reading composition…");
    compInfo()
      .then(function (comp) {
        setStatus("Rendering AIFF audio from " + comp.name + "…");
        progress(12);
        return host("captionRenderAudio", compAiff);
      })
      .then(function (res) {
        var parts = parseOk(res);
        if (parts[1]) renderedAiff = parts[1];
        var audio = window.CaptionAudio;
        if (!audio) {
          throw new Error("Audio helper is not loaded.");
        }
        if (!audio.isAiffFile(fs, renderedAiff)) {
          throw new Error("After Effects did not render a valid AIFF file at " + renderedAiff + ".");
        }
        progress(30);
        setStatus("Converting AIFF to 16 kHz mono WAV…");
        return ffmpegTo16k(renderedAiff, asrWav);
      })
      .then(function () {
        progress(40);
        setStatus("Transcribing locally…");
        var wp = whisperPaths();
        var ASR = window.CaptionAsr;
        return new Promise(function (resolve) {
          setTimeout(function () {
            resolve(ASR.transcribe({ wavPath: asrWav, modelPath: wp.model, cliPath: wp.bin, threads: 4 }));
          }, 30);
        });
      })
      .then(function (asr) {
        STATE.lastWords = asr.words;
        progress(72);
        setStatus("Laying out " + asr.words.length + " words…");
        return placeFromWords(asr.words);
      })
      .then(function (placed) {
        cleanupTemp();
        progress(100);
        setStatus("Placed " + placed + " caption" + (placed === 1 ? "" : "s") + " · " + labelFor(STATE.styleId), "ok");
      })
      .catch(function (e) {
        cleanupTemp();
        progress(0);
        setStatus(e.message, "err");
      })
      .then(function () {
        STATE.busy = false;
        el("btnRun").disabled = false;
      });
  }

  function placeFromWords(words) {
    var tile = currentTile();
    var style = styleForTile(tile) || styleForTile(currentTile());
    var built = window.CaptionLayout.build(words, style);
    STATE.lastResult = built;
    if (!built.pages.length) throw new Error("No speech found in the selection.");
    return placePages(built.pages);
  }

  function placePages(pages) {
    var tile = currentTile();
    var style = styleForTile(tile) || {};
    var presetPath = resolvePreset(tile);
    var cfg = STATE.config || {};
    var font = cfg.font || (style.type && style.type.font) || "";
    var size = ((style.type && style.type.fontSize) || 0) * (cfg.fontScale || 1);
    var tracking = style.type && style.type.tracking != null ? style.type.tracking : 0;
    var y = (style.placement && style.placement.y) || 0.5;
    var scale = (style.placement && style.placement.scaleAll) || 1;
    var rgb = tile && tile.native ? [255, 255, 255] : VISUAL_COLORS[STATE.styleId] || [255, 255, 255];

    var payload = {
      v: 1,
      style: STATE.styleId,
      preset: presetPath ? toExtendScriptPath(presetPath) : "",
      font: font,
      size: size,
      tracking: tracking,
      y: y,
      scale: scale,
      color: rgb,
      tag: "CAPTIONS_CLONE",
      pages: pages.map(function (p) {
        return { "in": p.in, "out": p.out, "text": String(p.text) };
      }),
    };

    var fs = nodeRequire("fs");
    var os = nodeRequire("os");
    if (!fs || !os) return Promise.reject(new Error("Node is not available in this panel"));

    var payloadPath = joinPath(
      os.tmpdir(),
      "alvar_captions_payload_" + Date.now() + "_" + Math.floor(Math.random() * 1000000) + ".json"
    );
    fs.writeFileSync(payloadPath, JSON.stringify(payload), "utf8");

    function removePayload() {
      try { fs.unlinkSync(payloadPath); } catch (e) {}
    }

    return host("captionPlace", payloadPath).then(function (res) {
      removePayload();
      var p = parseOk(res);
      if (p[3] && p[3].indexOf("presetWarnings") === 0) {
        setStatus("Placed with preset warnings (missing effect plugins?) — " + p[3], "err");
      }
      return +p[0];
    }, function (err) {
      removePayload();
      throw err;
    });
  }

  function resolvePreset(tile) {
    if (!tile || tile.native) return "";
    var cache = (STATE.index && STATE.index.cache) || "";
    if (!cache) return "";
    var file = null;
    if (tile.preset) file = tile.preset;
    else if (tile.spec) {
      var s = styleById(tile.spec);
      if (s && s.preset) file = s.preset.file;
    }
    return file ? joinPath(cache, file) : "";
  }

  // Text colours per style tile (sent to the host for the caption fill).
  var VISUAL_COLORS = {
    "default-plus": [255, 244, 220],
    cinema: [255, 95, 82],
    tempest: [255, 184, 98],
    abyss: [219, 233, 255],
    hardstyle: [255, 255, 255],
    slant: [238, 240, 244],
    shorts: [255, 225, 77],
    default: [255, 255, 255],
    subtitles: [255, 255, 255],
    aesthetic: [247, 217, 255],
    eclipse: [217, 230, 255],
  };

  /* ---------------------------------------------------------- manual placing */

  function runManual() {
    if (STATE.busy) return;
    var text = el("transcript").value.trim();
    if (!text) return setStatus("Type a transcript first.", "err");
    if (!IS_CEP) return setStatus("Open this panel inside After Effects to place captions.", "err");

    var lines = text.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    STATE.busy = true;
    el("btnRun").disabled = true;
    progress(10);
    setStatus("Reading composition…");

    compInfo()
      .then(function (comp) {
        var timed = el("useTimings").checked && STATE.lastWords && STATE.lastWords.length
          ? wordsFromLinesAndTimings(lines, STATE.lastWords)
          : null;
        var pages;
        if (timed) {
          var style = styleForTile(currentTile()) || {};
          pages = window.CaptionLayout.build(timed, style).pages;
        } else {
          pages = syntheticPages(lines, comp.duration);
        }
        progress(60);
        return placePages(pages);
      })
      .then(function (n) {
        progress(100);
        setStatus("Placed " + n + " caption" + (n === 1 ? "" : "s") + " · " + labelFor(STATE.styleId), "ok");
      })
      .catch(function (e) {
        progress(0);
        setStatus(e.message, "err");
      })
      .then(function () {
        STATE.busy = false;
        el("btnRun").disabled = false;
      });
  }

  /** Reuse detected timings when the line word counts line up. */
  function wordsFromLinesAndTimings(lines, words) {
    var perLine = lines.map(function (l) { return l.split(/\s+/).filter(Boolean).length; });
    var total = perLine.reduce(function (a, b) { return a + b; }, 0);
    if (total !== words.length) return null;
    var out = [];
    var k = 0;
    lines.forEach(function (line) {
      line.split(/\s+/).filter(Boolean).forEach(function (w) {
        out.push({ text: w, start: words[k].start, end: words[k].end });
        k++;
      });
    });
    return out;
  }

  function syntheticPages(lines, duration) {
    var per = duration / Math.max(1, lines.length);
    return lines.map(function (line, i) {
      return {
        index: i,
        in: i * per,
        out: Math.min(duration, (i + 1) * per - 0.05),
        text: line.toUpperCase(),
        plain: line,
        lines: [],
        words: [],
      };
    });
  }

  /* -------------------------------------------------------------------- boot */

  function boot() {
    el("openCaptions").addEventListener("click", function () { showView("captions"); });
    el("btnBack").addEventListener("click", function () { showView("hub"); });
    el("btnHelp").addEventListener("click", function () {
      el("helpPop").classList.toggle("hidden");
    });

    var segs = document.querySelectorAll(".seg-item");
    for (var i = 0; i < segs.length; i++) {
      segs[i].addEventListener("click", function () { setMode(this.dataset.mode); });
    }

    el("btnRun").addEventListener("click", function () {
      if (STATE.mode === "auto") runAuto();
      else runManual();
    });

    loadIndex().then(function (idx) {
      if (!idx) {
        setStatus("Style index missing — run tools/build-styles.mjs", "err");
        return;
      }
      renderTiles();
      setStatus("Ready · " + idx.tiles.length + " styles");
    });

    if (!IS_CEP) {
      // Browser preview helpers.
      if (/[?&]view=captions\b/.test(location.search)) showView("captions");
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
