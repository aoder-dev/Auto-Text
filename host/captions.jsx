/*
 * Alvar Captions clone — After Effects host bridge.
 *
 * ExtendScript (ES3). No JSON object in this dialect, so caption data arrives
 * as a UTF-8 JSON file written by the panel to a temp folder. The panel passes
 * only the file path through evalScript; captionPlace reads, parses and deletes
 * that file. _capJsonParse is a strict recursive-descent parser (no eval).
 */

var CAPTION_TAG = "CAPTIONS_CLONE";

function _capErr(where, e) {
  return "ERROR\t" + where + "\t" + (e && e.message ? e.message : String(e));
}

function _capActiveComp() {
  var item = app.project ? app.project.activeItem : null;
  if (!item || !(item instanceof CompItem)) return null;
  return item;
}

/* --------------------------------------------------------------- JSON parse */

function _capJsonParse(text) {
  if (typeof text !== "string") throw new Error("JSON input is not a string.");
  if (text.length && text.charCodeAt(0) === 0xFEFF) text = text.substring(1);
  var i = 0;
  var len = text.length;

  function fail(message) {
    throw new Error("Invalid JSON at character " + i + ": " + message);
  }

  function skipSpace() {
    while (i < len) {
      var c = text.charAt(i);
      if (c === " " || c === "\t" || c === "\r" || c === "\n") i++;
      else break;
    }
  }

  function parseString() {
    i++;
    var out = "";
    while (i < len) {
      var c = text.charAt(i++);
      if (c === "\"") return out;
      if (c === "\\") {
        if (i >= len) fail("bad escape");
        var e = text.charAt(i++);
        if (e === "\"" || e === "\\" || e === "/") out += e;
        else if (e === "b") out += "\b";
        else if (e === "f") out += "\f";
        else if (e === "n") out += "\n";
        else if (e === "r") out += "\r";
        else if (e === "t") out += "\t";
        else if (e === "u") {
          var hex = text.substring(i, i + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail("bad unicode escape");
          out += String.fromCharCode(parseInt(hex, 16));
          i += 4;
        } else fail("bad escape");
      } else {
        if (c.charCodeAt(0) < 32) fail("control character in string");
        out += c;
      }
    }
    fail("unterminated string");
  }

  function parseNumber() {
    var start = i;
    if (text.charAt(i) === "-") i++;
    if (text.charAt(i) === "0") i++;
    else if (/[1-9]/.test(text.charAt(i))) {
      i++;
      while (/[0-9]/.test(text.charAt(i))) i++;
    } else fail("bad number");
    if (text.charAt(i) === ".") {
      i++;
      if (!/[0-9]/.test(text.charAt(i))) fail("bad number");
      while (/[0-9]/.test(text.charAt(i))) i++;
    }
    if (text.charAt(i) === "e" || text.charAt(i) === "E") {
      i++;
      if (text.charAt(i) === "+" || text.charAt(i) === "-") i++;
      if (!/[0-9]/.test(text.charAt(i))) fail("bad number");
      while (/[0-9]/.test(text.charAt(i))) i++;
    }
    var n = parseFloat(text.substring(start, i));
    if (isNaN(n)) fail("bad number");
    return n;
  }

  function parseArray() {
    i++;
    var arr = [];
    skipSpace();
    if (text.charAt(i) === "]") {
      i++;
      return arr;
    }
    while (true) {
      skipSpace();
      arr.push(parseValue());
      skipSpace();
      var c = text.charAt(i);
      if (c === ",") {
        i++;
        continue;
      }
      if (c === "]") {
        i++;
        return arr;
      }
      fail("expected , or ]");
    }
  }

  function parseObject() {
    i++;
    var obj = {};
    skipSpace();
    if (text.charAt(i) === "}") {
      i++;
      return obj;
    }
    while (true) {
      skipSpace();
      if (text.charAt(i) !== "\"") fail("expected key");
      var key = parseString();
      skipSpace();
      if (text.charAt(i) !== ":") fail("expected :");
      i++;
      skipSpace();
      var value = parseValue();
      if (key !== "__proto__") obj[key] = value;
      skipSpace();
      var c = text.charAt(i);
      if (c === ",") {
        i++;
        continue;
      }
      if (c === "}") {
        i++;
        return obj;
      }
      fail("expected , or }");
    }
  }

  function parseLiteral(word, value) {
    if (text.substring(i, i + word.length) !== word) fail("unexpected token");
    i += word.length;
    return value;
  }

  function parseValue() {
    skipSpace();
    var c = text.charAt(i);
    if (c === "\"") return parseString();
    if (c === "{") return parseObject();
    if (c === "[") return parseArray();
    if (c === "t") return parseLiteral("true", true);
    if (c === "f") return parseLiteral("false", false);
    if (c === "n") return parseLiteral("null", null);
    if (c === "-" || (c >= "0" && c <= "9")) return parseNumber();
    fail("unexpected token");
  }

  skipSpace();
  var result = parseValue();
  skipSpace();
  if (i < len) fail("trailing characters");
  return result;
}

/* ---------------------------------------------------------------- comp info */

function captionCompInfo() {
  try {
    var comp = _capActiveComp();
    if (!comp) return "ERROR\tno-comp\tOpen a composition and try again.";
    return (
      "OK\t" + comp.name + "\t" + comp.width + "\t" + comp.height + "\t" +
      comp.frameRate + "\t" + comp.duration
    );
  } catch (e) {
    return _capErr("compInfo", e);
  }
}

/* ------------------------------------------------------------- audio render */

function _capAddUnique(list, name) {
  name = String(name || "");
  if (!name) return;
  for (var i = 0; i < list.length; i++) {
    if (list[i] === name) return;
  }
  list.push(name);
}

/* AIFF templates only. Never fall back to WAV or a movie format. */
function _capAiffTemplates(om) {
  var names = [];
  var preferred = [
    "AIFF 48kHz", "AIFF 48 kHz", "AIFF 44.1kHz", "AIFF 44.1 kHz",
    "_AIFF 48kHz", "AIFF 48kHz 16-bit", "AIFF"
  ];
  var i;
  for (i = 0; i < preferred.length; i++) _capAddUnique(names, preferred[i]);

  try {
    var listed = om.templates || [];
    for (i = 0; i < listed.length; i++) {
      var n = String(listed[i] || "");
      if (/AIFF/i.test(n)) _capAddUnique(names, n);
    }
  } catch (listErr) {}

  return names;
}

function _capOmFormat(item) {
  try {
    var settings = item.outputModule(1).getSettings(GetSettingsFormat.STRING);
    return settings && settings.Format ? String(settings.Format) : "";
  } catch (e) {
    return "";
  }
}

function _capSwapAudioExt(path, ext) {
  path = String(path || "");
  if (!path) return "";
  if (/\.aiff?$/i.test(path)) return path.replace(/\.aiff?$/i, ext);
  return path + ext;
}

function _capFileHasData(file) {
  try {
    return !!(file && file.exists && file.length > 0);
  } catch (e) {
    return false;
  }
}

function _capExistingFile(candidates) {
  for (var i = 0; i < candidates.length; i++) {
    var p = candidates[i];
    if (!p) continue;
    var f = new File(p);
    if (_capFileHasData(f)) return f;
  }
  return null;
}

function captionRenderAudio(outPath) {
  var comp, rq, item;
  try {
    comp = _capActiveComp();
    if (!comp) return "ERROR\tno-comp\tOpen a composition first.";
    if (!comp.hasAudio) return "ERROR\tno-audio\tThis composition has no audio to transcribe.";

    var outFile = new File(outPath);
    outFile.parent.create();

    rq = app.project.renderQueue;
    item = rq.items.add(comp);
    item.applyTemplate("Best Settings");
    try { item.render = true; } catch (renderFlagErr) {}

    var om = item.outputModule(1);
    var candidates = _capAiffTemplates(om);
    var templateApplied = false;
    var lastFormat = "";
    var lastTemplateError = "";
    for (var i = 0; i < candidates.length && !templateApplied; i++) {
      try {
        om.applyTemplate(candidates[i]);
        om = item.outputModule(1);
        var fmt = _capOmFormat(item);
        if (fmt) lastFormat = fmt;
        if (/AIFF/i.test(fmt)) templateApplied = true;
      } catch (tplErr) {
        lastTemplateError = tplErr && tplErr.message ? tplErr.message : String(tplErr);
      }
    }
    if (!templateApplied) {
      try { item.remove(); } catch (removeErr) {}
      return "ERROR\tno-aiff-template\tNo AIFF output module template is available in After Effects." +
        (lastFormat ? " Last format: " + lastFormat + "." : "") +
        (lastTemplateError ? " (" + lastTemplateError + ")" : "");
    }

    om = item.outputModule(1);
    om.file = outFile;
    try { om.includeSourceXMP = false; } catch (xmpErr) {}

    // AE can rewrite the extension to match the output module (AIFF is often
    // saved as .aif). Read the path back from the output module after setting it.
    var assignedFile = outFile;
    try { if (om.file) assignedFile = om.file; } catch (fileReadErr) {}

    rq.render();

    var renderedFile = null;
    try {
      var afterOm = item.outputModule(1);
      if (afterOm && afterOm.file) renderedFile = afterOm.file;
    } catch (afterErr) {}

    var assignedPath = assignedFile ? assignedFile.fsName : outFile.fsName;
    if (!_capFileHasData(renderedFile)) {
      renderedFile = _capExistingFile([
        assignedPath,
        outFile.fsName,
        _capSwapAudioExt(assignedPath, ".aif"),
        _capSwapAudioExt(assignedPath, ".aiff"),
        _capSwapAudioExt(assignedPath, ".aifc"),
        _capSwapAudioExt(outPath, ".aif"),
        _capSwapAudioExt(outPath, ".aiff"),
        _capSwapAudioExt(outPath, ".aifc")
      ]);
    }

    var wroteFile = _capFileHasData(renderedFile);
    var renderedPath = renderedFile ? renderedFile.fsName : assignedPath;

    // Remove the render queue item so repeated runs do not pile up.
    try { item.remove(); } catch (removeErr2) {}

    if (!wroteFile) {
      return "ERROR\tno-file\tThe AIFF render finished but wrote no usable file at " + renderedPath + ".";
    }

    return "OK\t" + comp.duration + "\t" + renderedPath + "\tAIFF";
  } catch (e) {
    try { if (item) item.remove(); } catch (cleanupErr) {}
    return _capErr("renderAudio", e);
  }
}

/* ----------------------------------------------------------- caption layers */

function _capPayloadNumber(v, fallback) {
  var n = parseFloat(v);
  return isNaN(n) ? fallback : n;
}

function _capPayloadOptions(data) {
  var rgb = data.color;
  if (typeof rgb === "string") rgb = rgb.split(",");
  if (!rgb || typeof rgb.length !== "number" || rgb.length < 3) rgb = [255, 255, 255];
  var r = _capPayloadNumber(rgb[0], 255);
  var g = _capPayloadNumber(rgb[1], 255);
  var b = _capPayloadNumber(rgb[2], 255);
  if (r < 0) r = 0; else if (r > 255) r = 255;
  if (g < 0) g = 0; else if (g > 255) g = 255;
  if (b < 0) b = 0; else if (b > 255) b = 255;
  return {
    style: String(data.style || "default"),
    preset: String(data.preset || ""),
    font: String(data.font || ""),
    size: _capPayloadNumber(data.size, 0),
    tracking: _capPayloadNumber(data.tracking, NaN),
    y: _capPayloadNumber(data.y, 0.5),
    scale: _capPayloadNumber(data.scale, 1),
    color: [r / 255, g / 255, b / 255],
    tag: String(data.tag || CAPTION_TAG)
  };
}

function _capReadJsonFile(file) {
  file.encoding = "UTF-8";
  if (!file.open("r")) throw new Error("Cannot read caption payload: " + file.fsName);
  var raw;
  try {
    raw = file.read();
  } finally {
    try { file.close(); } catch (closeErr) {}
  }
  return _capJsonParse(raw);
}

function _capSettingsFor(o, comp) {
  var settings = new TextDocument("CAPTION");
  settings.justification = ParagraphJustification.CENTER_JUSTIFY;

  if (o.size > 0) {
    settings.fontSize = o.size * o.scale;
  } else {
    settings.fontSize = Math.round(comp.height * 0.06 * o.scale);
  }
  if (!isNaN(o.tracking)) settings.tracking = o.tracking;
  if (o.font) {
    try { settings.font = o.font; } catch (fontErr) { /* keep default face */ }
  }
  settings.applyFill = true;
  settings.fillColor = o.color;
  settings.applyStroke = false;
  return settings;
}

function _capLayerTag(layer, tag) {
  try { layer.comment = tag; } catch (e) {}
}

function captionPlace(payloadPath) {
  var payloadFile = null;
  try {
    var pathStr = String(payloadPath || "");
    if (!pathStr) return "ERROR\tno-payload\tMissing caption payload path.";
    payloadFile = new File(pathStr);
    if (!payloadFile.exists) {
      return "ERROR\tno-payload\tCaption payload file not found: " + pathStr;
    }

    var data = _capReadJsonFile(payloadFile);
    if (!data || typeof data !== "object" || Object.prototype.toString.call(data) === "[object Array]") {
      return "ERROR\tbad-payload\tCaption payload must be a JSON object.";
    }
    var comp = _capActiveComp();
    if (!comp) return "ERROR\tno-comp\tOpen a composition first.";

    var o = _capPayloadOptions(data);
    var rawPages = data.pages;
    if (!rawPages || Object.prototype.toString.call(rawPages) !== "[object Array]") rawPages = [];

    if (!rawPages.length) return "ERROR\tno-pages\tNothing to place.";

    // Remove any captions this panel placed before.
    var removed = 0;
    for (var i = comp.numLayers; i >= 1; i--) {
      var l = comp.layer(i);
      if (l.comment === o.tag) { l.remove(); removed++; }
    }

    var placed = 0;
    var presetApplied = 0;
    var presetErrors = "";

    for (var p = 0; p < rawPages.length; p++) {
      var page = rawPages[p];
      if (!page || typeof page !== "object") continue;

      var tIn = parseFloat(page["in"]);
      var tOut = parseFloat(page["out"]);
      if (isNaN(tIn)) tIn = 0;
      if (isNaN(tOut)) tOut = tIn;
      var text = page.text == null ? "" : String(page.text);
      if (!text.length) continue;

      var layer = comp.layers.addText(text);
      layer.name = "\u2022 " + (o.style || "caption") + " " + (placed + 1);
      _capLayerTag(layer, o.tag);

      var sourceProp = layer.property("Source Text");
      var doc = _capSettingsFor(o, comp);
      doc.text = text;
      sourceProp.setValue(doc);

      if (o.preset && o.preset.length) {
        var pf = new File(o.preset);
        if (pf.exists) {
          try {
            layer.applyPreset(pf);
            presetApplied++;
            // Re-apply text after the preset so its look does not blank the words.
            var doc2 = sourceProp.value;
            doc2.text = text;
            sourceProp.setValue(doc2);
          } catch (presetErr) {
            presetErrors += (presetErrors ? "; " : "") + presetErr.message;
          }
        }
      }

      try {
        layer.inPoint = Math.max(0, tIn);
        layer.outPoint = Math.min(comp.duration, tOut);
      } catch (timeErr) {
        layer.inPoint = Math.max(0, tIn);
      }

      // Presets may animate position; only pin it when the preset left it static.
      try {
        var posProp = layer.property("Position");
        if (posProp.numKeys === 0) posProp.setValue([comp.width / 2, comp.height * o.y]);
      } catch (posErr) {}

      placed++;
    }

    return (
      "OK\t" + placed + "\t" + removed + "\t" + presetApplied +
      (presetErrors ? "\tpresetWarnings=" + presetErrors : "\t")
    );
  } catch (e) {
    return _capErr("place", e);
  } finally {
    if (payloadFile) {
      try {
        if (payloadFile.exists) payloadFile.remove();
      } catch (removeErr) {}
    }
  }
}

function captionClear() {
  try {
    var comp = _capActiveComp();
    if (!comp) return "ERROR\tno-comp\tOpen a composition first.";
    var removed = 0;
    for (var i = comp.numLayers; i >= 1; i--) {
      var l = comp.layer(i);
      if (l.comment === CAPTION_TAG) { l.remove(); removed++; }
    }
    return "OK\t" + removed;
  } catch (e) {
    return _capErr("clear", e);
  }
}

function captionApplyStyle(presetPath) {
  try {
    var comp = _capActiveComp();
    if (!comp) return "ERROR\tno-comp\tOpen a composition first.";
    var pf = new File(presetPath);
    if (!pf.exists) return "ERROR\tno-preset\tPreset not found: " + presetPath;

    var applied = 0;
    var sel = comp.selectedLayers;
    for (var i = 0; i < sel.length; i++) {
      try { sel[i].applyPreset(pf); applied++; } catch (e) {}
    }
    return "OK\t" + applied;
  } catch (e) {
    return _capErr("applyStyle", e);
  }
}

/* --------------------------------------------------------------- self test */

function captionSelfTest() {
  var payloadFile = null;
  try {
    var comp = app.project.items.addComp("Alvar Captions Test", 1080, 1080, 1, 6, 60);
    comp.openInViewer();
    var tempDir = String(Folder.temp.fsName).replace(/\\/g, "/");
    payloadFile = new File(tempDir + "/alvar_caption_selftest_payload.json");
    var payload =
      "{" +
      "\"v\":1," +
      "\"style\":\"abyss\"," +
      "\"preset\":\"\"," +
      "\"font\":\"\"," +
      "\"size\":0," +
      "\"tracking\":150," +
      "\"y\":0.5," +
      "\"scale\":1," +
      "\"color\":[255,255,255]," +
      "\"tag\":\"" + CAPTION_TAG + "\"," +
      "\"pages\":[" +
      "{\"in\":0,\"out\":2,\"text\":\"BUT NIGHT IS\"}," +
      "{\"in\":2,\"out\":4,\"text\":\"LONG AND COLD\"}" +
      "]" +
      "}";
    payloadFile.encoding = "UTF-8";
    if (!payloadFile.open("w")) return "ERROR\tpayload\tCannot write caption payload file.";
    payloadFile.write(payload);
    payloadFile.close();
    var r = captionPlace(String(payloadFile.fsName).replace(/\\/g, "/"));
    payloadFile = null;
    return "OK\t" + comp.name + "\t" + r;
  } catch (e) {
    if (payloadFile) {
      try { if (payloadFile.exists) payloadFile.remove(); } catch (removeErr) {}
    }
    return _capErr("selfTest", e);
  }
}
