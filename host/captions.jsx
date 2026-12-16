/*
 * Alvar Captions clone — After Effects host bridge.
 *
 * ExtendScript (ES3). No JSON object in this dialect, so the panel sends a flat
 * record separated by unit separators and this file parses it by hand.
 *
 * Record layout:
 *   opts | page (US page) (US page) ...
 *   opts  = "v1|style|presetPath|font|size|tracking|yN|scale|r,g,b|tag"
 *   page  = "<in>,<out>,<text>"
 *   US    = \u001F field separator, \u001E page separator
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

function _capParseOptions(str) {
  var p = str.split("|");
  var rgb = (p[8] || "255,255,255").split(",");
  return {
    v: p[0] || "v1",
    style: p[1] || "default",
    preset: p[2] || "",
    font: p[3] || "",
    size: parseFloat(p[4]) || 0,
    tracking: parseFloat(p[5]),
    y: parseFloat(p[6]) || 0.5,
    scale: parseFloat(p[7]) || 1,
    color: [
      (parseFloat(rgb[0]) || 255) / 255,
      (parseFloat(rgb[1]) || 255) / 255,
      (parseFloat(rgb[2]) || 255) / 255
    ],
    tag: p[9] || CAPTION_TAG
  };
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

function captionPlace(payload) {
  try {
    var comp = _capActiveComp();
    if (!comp) return "ERROR\tno-comp\tOpen a composition first.";

    var chunks = payload.split("\u001F");
    var o = _capParseOptions(chunks[0] || "");
    var pageStr = chunks[1] || "";
    var rawPages = pageStr.length ? pageStr.split("\u001E") : [];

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
      var rec = rawPages[p];
      if (!rec || rec.length === 0) continue;

      var a = rec.indexOf(",");
      var b = rec.indexOf(",", a + 1);
      if (a < 0 || b < 0) continue;

      var tIn = parseFloat(rec.substring(0, a));
      var tOut = parseFloat(rec.substring(a + 1, b));
      var text = rec.substring(b + 1);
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
  try {
    var comp = app.project.items.addComp("Alvar Captions Test", 1080, 1080, 1, 6, 60);
    comp.openInViewer();
    var payload =
      "v1|abyss|||0|150|0.5|1|255,255,255|" + CAPTION_TAG + "\u001F" +
      "0,2," + "BUT NIGHT IS" + "\u001E" +
      "2,4," + "LONG AND COLD";
    var r = captionPlace(payload);
    return "OK\t" + comp.name + "\t" + r;
  } catch (e) {
    return _capErr("selfTest", e);
  }
}
