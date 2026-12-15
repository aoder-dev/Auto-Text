/*
 * Local speech-to-text: whisper.cpp wrapper.
 *
 * No network, no account. Converts comp audio to word timings the layout engine
 * consumes. Token offsets are milliseconds; whisper emits sub-word pieces, so
 * words are rebuilt from tokens that begin with a space.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CaptionAsr = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SKIP = /^\[.*\]$/;

  function findCli(dir) {
    var fs = require("node:fs");
    var path = require("node:path");
    var candidates = [
      path.join(dir, "whisper-cli.exe"),
      path.join(dir, "whisper-cli"),
      path.join(dir, "Release", "whisper-cli.exe"),
      path.join(dir, "Release", "whisper-cli"),
      path.join(dir, "bin", "whisper-cli.exe"),
      path.join(dir, "bin", "whisper-cli"),
    ];
    for (var i = 0; i < candidates.length; i++) {
      try {
        if (fs.existsSync(candidates[i])) return candidates[i];
      } catch (e) {}
    }
    return null;
  }

  /** Rebuild words from whisper tokens: a leading space starts a new word. */
  function wordsFromSegments(segments) {
    var words = [];
    for (var s = 0; s < segments.length; s++) {
      var seg = segments[s] || {};
      var toks = seg.tokens || [];
      var cur = null;
      for (var t = 0; t < toks.length; t++) {
        var tk = toks[t] || {};
        var text = tk.text || "";
        if (!text || SKIP.test(text.trim())) continue;
        var from = (tk.offsets && tk.offsets.from) || 0;
        var to = (tk.offsets && tk.offsets.to) || 0;
        if (/^\s/.test(text) || !cur) {
          if (cur) words.push(cur);
          cur = { text: text.trim(), start: from / 1000, end: to / 1000 };
        } else {
          cur.text += text;
          if (to > cur.end * 1000) cur.end = to / 1000;
        }
      }
      if (cur) words.push(cur);
    }

    // Repair zero/negative-length spans and clamp overlaps.
    for (var i = 0; i < words.length; i++) {
      if (!(words[i].end > words[i].start)) {
        var next = words[i + 1];
        words[i].end = next ? Math.max(words[i].start + 0.06, Math.min(next.start, words[i].start + 0.4)) : words[i].start + 0.2;
      }
      if (i && words[i].start < words[i - 1].end) words[i].start = words[i - 1].end;
      words[i].start = round(words[i].start);
      words[i].end = round(Math.max(words[i].end, words[i].start + 0.05));
    }
    return words.filter(function (w) {
      return w.text.replace(/[^\w'’-]/g, "").length > 0;
    });
  }

  function transcribe(opts) {
    var fs = require("node:fs");
    var path = require("node:path");
    var cp = require("node:child_process");

    var wav = opts.wavPath;
    var model = opts.modelPath;
    if (!wav || !fs.existsSync(wav)) throw new Error("audio not found: " + wav);
    if (!model || !fs.existsSync(model)) throw new Error("model not found: " + model);

    var cli = opts.cliPath || findCli(opts.binDir || path.dirname(model));
    if (!cli) throw new Error("whisper-cli not found next to " + model);

    var base = path.join(path.dirname(wav), "asr-" + Date.now());
    var args = [
      "-m", model,
      "-f", wav,
      "-ojf",
      "-of", base,
      "-t", String(opts.threads || 4),
      "-l", opts.language || "en",
    ];
    if (opts.prompt) args.push("--prompt", String(opts.prompt));

    var started = Date.now();
    var res = cp.spawnSync(cli, args, { encoding: "utf8", windowsHide: true, timeout: opts.timeoutMs || 600000 });
    if (res.error) throw new Error("whisper failed to start: " + res.error.message);
    if (res.status !== 0) throw new Error("whisper exited " + res.status + ": " + String(res.stderr || "").slice(-400));

    var jsonPath = base + ".json";
    if (!fs.existsSync(jsonPath)) throw new Error("whisper produced no JSON at " + jsonPath);
    var raw = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    try {
      fs.unlinkSync(jsonPath);
    } catch (e) {}

    var segments = raw.transcription || [];
    var words = wordsFromSegments(segments);
    return {
      words: words,
      segments: segments.map(function (s) {
        return { from: (s.offsets && s.offsets.from) || 0, to: (s.offsets && s.offsets.to) || 0, text: s.text || "" };
      }),
      text: words.map(function (w) { return w.text; }).join(" "),
      meta: {
        model: path.basename(model),
        elapsedMs: Date.now() - started,
        language: (raw.params && raw.params.language) || opts.language || "en",
      },
    };
  }

  function round(n) {
    return Math.round(n * 1000) / 1000;
  }

  return { transcribe: transcribe, wordsFromSegments: wordsFromSegments, findCli: findCli };
});
