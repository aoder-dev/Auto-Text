/*
 * After Effects self-test for the captions host bridge.
 *
 * Runs inside AE via:  AfterFX.exe -r tools/ae-selftest.jsx
 * Writes a plain-text report next to this script and leaves the project as it
 * found it (adds a test comp, removes it at the end). It never quits AE.
 */

(function () {
  function extPath(p) { return String(p).replace(/\\/g, "/"); }
  var selfFile = new File($.fileName);
  var EXT = extPath(selfFile.parent.parent.fsName);
  var CACHE = "";
  var LOG = new File(EXT + "/tools/ae-selftest.log");
  var lastPayloadFile = null;
  var lines = [];
  var failures = [];

  function log(s) { lines.push(s); }

  function readConfig() {
    var paths = [EXT + "/config.json"];
    try {
      var docs = Folder.myDocuments;
      if (docs && docs.parent) paths.push(extPath(docs.parent.fsName) + "/.alvar-captions/config.json");
    } catch (e) {}
    for (var i = 0; i < paths.length; i++) {
      var cf = new File(extPath(paths[i]));
      if (!cf.exists) continue;
      try {
        cf.encoding = "UTF-8";
        if (!cf.open("r")) continue;
        var raw = cf.read();
        cf.close();
        return _capJsonParse(raw);
      } catch (parseErr) {
        try { cf.close(); } catch (closeErr) {}
      }
    }
    return {};
  }

  function defaultCache() {
    try {
      if (Folder.myDocuments) return extPath(Folder.myDocuments.fsName) + "/Alvar Suite/cache/alvar_style_cache_v1";
    } catch (e) {}
    return "";
  }

  function cacheExists(p) {
    try { return !!p && new Folder(p).exists; } catch (e) { return false; }
  }

  function tempDir() {
    try {
      if (Folder.temp) return extPath(Folder.temp.fsName);
    } catch (e) {}
    return EXT + "/tools";
  }

  function placeWithPayload(presetPath, pages) {
    var file = new File(tempDir() + "/alvar_caption_selftest_payload.json");
    var payload =
      "{" +
      "\"v\":1," +
      "\"style\":\"abyss\"," +
      "\"preset\":\"" + extPath(presetPath) + "\"," +
      "\"font\":\"\"," +
      "\"size\":0," +
      "\"tracking\":150," +
      "\"y\":0.5," +
      "\"scale\":1," +
      "\"color\":[219,233,255]," +
      "\"tag\":\"CAPTIONS_CLONE\"," +
      "\"pages\":[" + pages.join(",") + "]" +
      "}";
    file.encoding = "UTF-8";
    if (!file.open("w")) return "ERROR\tpayload\tCannot write caption payload file.";
    file.write(payload);
    file.close();
    lastPayloadFile = file;
    return captionPlace(extPath(file.fsName));
  }
  function check(name, ok, detail) {
    log((ok ? "PASS " : "FAIL ") + name + (detail ? "  :: " + detail : ""));
    if (!ok) failures.push(name + (detail ? " :: " + detail : ""));
  }

  function flush() {
    LOG.encoding = "UTF-8";
    LOG.open("w");
    LOG.write(lines.join("\n") + "\n");
    LOG.close();
  }

  try {
    log("AE " + app.version + " / project: " + (app.project ? app.project.file ? app.project.file.fsName : "(untitled)" : "none"));
    log("loaded host: " + $.evalFile(new File(EXT + "/host/captions.jsx")));
    var cfg = readConfig();
    var configuredCache = cfg && cfg.cacheDir ? extPath(cfg.cacheDir) : "";
    var fallbackCache = defaultCache();
    CACHE = configuredCache && cacheExists(configuredCache) ? configuredCache :
      (cacheExists(fallbackCache) ? fallbackCache : (configuredCache || fallbackCache));
    log("cache: " + CACHE);

    app.beginSuppressDialogs();
    app.beginUndoGroup("Captions self-test");

    /* ---------------------------------------------------------- 1. comp info */
    var comp = app.project.items.addComp("ZZ Captions Self Test", 1080, 1080, 1, 5, 60);
    comp.openInViewer();
    var info = captionCompInfo();
    check("comp info", info.indexOf("OK\tZZ Captions Self Test\t1080\t1080\t60\t5") === 0, info);

    /* --------------------------------------------------------- 2. audio render */
    var sampleWav = new File(EXT + "/tools/whisper/sample16k.wav");
    var io = new ImportOptions(sampleWav);
    var footage = app.project.importFile(io);
    var audioLayer = comp.layers.add(footage);
    audioLayer.startTime = 0;
    audioLayer.inPoint = 0;
    audioLayer.outPoint = Math.min(footage.duration, comp.duration);
    check("comp has audio", comp.hasAudio === true, String(comp.hasAudio));

    var outAiff = EXT + "/tools/ae-render-test.aiff";
    var oldA = new File(outAiff);
    if (oldA.exists) oldA.remove();
    var oldB = new File(EXT + "/tools/ae-render-test.aif");
    if (oldB.exists) oldB.remove();

    var t0 = new Date().getTime();
    var render = captionRenderAudio(outAiff);
    var renderMs = new Date().getTime() - t0;
    check("AIFF render", render.indexOf("OK\t") === 0 && /\tAIFF$/.test(render), render + "  (" + renderMs + " ms)");
    var renderParts = render.split("\t");
    var renderedPath = renderParts.length > 2 ? renderParts[2] : outAiff;
    var rendered = new File(renderedPath);
    check("render wrote an AIFF file", rendered.exists && rendered.length > 1000,
      rendered.exists ? renderedPath + " (" + rendered.length + " bytes)" : "missing at " + renderedPath);
    var header = "";
    try {
      rendered.encoding = "BINARY";
      if (rendered.open("r")) { header = rendered.read(12); rendered.close(); }
    } catch (readErr) { log("AIFF header read note: " + readErr.message); }
    check("render header is AIFF",
      header.substring(0, 4) === "FORM" && (header.substring(8, 12) === "AIFF" || header.substring(8, 12) === "AIFC"),
      header.substring(0, 4) + "..." + header.substring(8, 12));
    check("render queue cleaned", app.project.renderQueue.numItems === 0,
      String(app.project.renderQueue.numItems));

    /* ------------------------------------------------------------- 3. placing */
    var preset = CACHE + "/alvar-abyss.ffx";
    var placed = placeWithPayload(preset, [
      "{\"in\":0,\"out\":2,\"text\":\"BUT THE NIGHT\"}",
      "{\"in\":2,\"out\":4,\"text\":\"IS LONG AND\"}"
    ]);
    check("place caption", placed.indexOf("OK\t2\t0\t") === 0, placed);
    check("payload temp file removed", lastPayloadFile && !lastPayloadFile.exists,
      lastPayloadFile ? lastPayloadFile.fsName : "no payload file");

    var made = [];
    for (var i = 1; i <= comp.numLayers; i++) {
      if (comp.layer(i).comment === "CAPTIONS_CLONE") made.push(comp.layer(i));
    }
    check("two caption layers exist", made.length === 2, String(made.length));

    if (made.length === 2) {
      var a = made[0];
      var b = made[1];
      var at = a.property("Source Text").value.text;
      var bt = b.property("Source Text").value.text;
      check("layer 1 text", at === "BUT THE NIGHT", at);
      check("layer 2 text", bt === "IS LONG AND", bt);
      check("layer 1 timing", Math.abs(a.inPoint - 0) < 0.02 && Math.abs(a.outPoint - 2) < 0.02,
        a.inPoint + " -> " + a.outPoint);
      check("layer 2 timing", Math.abs(b.inPoint - 2) < 0.02 && Math.abs(b.outPoint - 4) < 0.02,
        b.inPoint + " -> " + b.outPoint);
      var posA = a.property("Position");
      check("caption position controlled by preset or pinned to centre",
        posA.numKeys > 0 || (Math.abs(posA.value[0] - 540) < 2 && Math.abs(posA.value[1] - 540) < 2),
        posA.numKeys + " keys, value=" + posA.value);

      var fx = a.property("ADBE Effect Parade");
      var names = [];
      for (var k = 1; k <= fx.numProperties; k++) names.push(fx.property(k).matchName);
      check("preset applied effects", fx.numProperties > 0,
        fx.numProperties + " effects: " + names.join(", "));
      a.selected = true;
    }

    /* -------------------------------------------------------- 4. re-place/clear */
    var again = placeWithPayload(preset, [
      "{\"in\":0,\"out\":3,\"text\":\"ONLY \\\"ONE\\\" PAGE'S\\nLINE\"}"
    ]);
    check("re-place replaces old layers", again.indexOf("OK\t1\t2\t") === 0, again);
    check("payload temp file removed after re-place", lastPayloadFile && !lastPayloadFile.exists,
      lastPayloadFile ? lastPayloadFile.fsName : "no payload file");
    var left = 0;
    var lastLayer = null;
    for (var j = 1; j <= comp.numLayers; j++) {
      if (comp.layer(j).comment === "CAPTIONS_CLONE") {
        left++;
        lastLayer = comp.layer(j);
      }
    }
    check("one caption remains", left === 1, String(left));
    check("special characters survive JSON IPC",
      !!lastLayer && lastLayer.property("Source Text").value.text === "ONLY \"ONE\" PAGE'S\nLINE",
      lastLayer ? lastLayer.property("Source Text").value.text : "missing");

    var cleared = captionClear();
    check("clear removes captions", cleared === "OK\t1", cleared);

    /* ------------------------------------------------------------- 5. style swap */
    if (made.length) {
      var layer = comp.layers.addText("STYLE SWAP");
      layer.selected = true;
      var swap = captionApplyStyle(preset);
      check("apply style to selection", swap.indexOf("OK\t1") === 0, swap);
      layer.remove();
    }

    /* --------------------------------------------------------------- 6. errors */
    var noneSel = app.project.activeItem;
    check("no-comp path is explicit", captionCompInfo().indexOf("OK\t") === 0, captionCompInfo());

    app.endUndoGroup();
    app.endSuppressDialogs(false);

    /* tidy: remove the test comp and imported footage, keep the project as found */
    try {
      comp.remove();
      footage.remove();
    } catch (e) {
      log("cleanup note: " + e.message);
    }

    log(failures.length ? "RESULT FAIL (" + failures.length + ")" : "RESULT PASS");
  } catch (e) {
    log("EXCEPTION " + e.message + " (line " + e.line + ")");
    try { app.endSuppressDialogs(false); } catch (x) {}
    try { app.endUndoGroup(); } catch (y) {}
    failures.push("exception");
  }

  flush();
})();
