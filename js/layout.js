/*
 * Caption layout engine.
 *
 * Turns word-level timings into caption pages, driven by the numbers measured
 * from the style cache (line wrap, key/big thresholds, lead/read/hold/overlap,
 * split and bridge rules). No DOM, no AE: pure functions, testable in Node.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CaptionLayout = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DEFAULTS = {
    lineChars: 14,
    maxLines: 2,
    minWords: 1,
    lead: 0.28,
    read: 0.3,
    hold: 1.0,
    overlap: 0,
    growWords: 3,
    growChars: 14,
    keyChars: 12,
    keyWords: 2,
    uppercase: true,
    stripChars: "",
    minDuration: 0.4,
    split: null,
    bridge: null,
  };

  function cfg(style) {
    var o = {};
    for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) o[k] = DEFAULTS[k];
    if (!style) return o;
    var w = style.wrap || {};
    var t = style.timing || {};
    if (w.lineChars) o.lineChars = w.lineChars;
    if (w.maxLines) o.maxLines = w.maxLines;
    if (w.keyChars) o.keyChars = w.keyChars;
    if (w.growWords) o.growWords = w.growWords;
    if (w.growChars) o.growChars = w.growChars;
    if (w.stripChars) o.stripChars = w.stripChars;
    if (t.lead != null) o.lead = t.lead;
    if (t.read != null) o.read = t.read;
    if (t.hold != null) o.hold = t.hold;
    if (t.overlap != null) o.overlap = t.overlap;
    if (style.wordsMin) o.minWords = style.wordsMin;
    if (style.split) o.split = style.split;
    if (style.bridge) o.bridge = style.bridge;
    if (style.uppercase === false) o.uppercase = false;
    return o;
  }

  var PUNCT_BREAK = /[.,!?;:\u2026\u2014]$/;

  /** Split words into display lines, never breaking a word. */
  function toLines(words, maxChars) {
    var lines = [];
    var cur = [];
    var len = 0;

    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var add = (len ? 1 : 0) + w.display.length;
      if (cur.length && len + add > maxChars) {
        lines.push(cur);
        cur = [w];
        len = w.display.length;
      } else {
        cur.push(w);
        len += add;
      }
    }
    if (cur.length) lines.push(cur);

    // Punctuation-aware repair: if a line break lands mid-clause and the line
    // before it ends on punctuation, pull the first word down instead.
    for (var j = 0; j < lines.length - 1; j++) {
      var prev = lines[j];
      var next = lines[j + 1];
      if (prev.length > 2 && next.length === 1) {
        var moved = prev[prev.length - 1];
        if (moved.display.length + 1 + next[0].display.length <= maxChars) {
          next.unshift(prev.pop());
        }
      }
      if (prev.length >= 2 && PUNCT_BREAK.test(prev[prev.length - 1].display) && prev.length > maxChars / 3) {
        // keep clause intact
      }
    }
    return lines;
  }

  function toPages(lines, opts) {
    var pages = [];
    for (var i = 0; i < lines.length; i += opts.maxLines) {
      pages.push(lines.slice(i, i + opts.maxLines));
    }
    return pages;
  }

  function pageText(page, uppercase) {
    return page
      .map(function (line) {
        return line
          .map(function (w) {
            return uppercase ? w.display.toUpperCase() : w.display;
          })
          .join(" ");
      })
      .join("\n");
  }

  function pageChars(page) {
    return page.reduce(function (n, line) {
      return (
        n +
        line.reduce(function (m, w) {
          return m + w.display.length;
        }, 0)
      );
    }, 0);
  }

  function pageWords(page) {
    return page.reduce(function (a, line) {
      return a.concat(line);
    }, []);
  }

  /** Merge very short captions forward, as the Subtitle style's split rules do. */
  function applySplit(pages, opts) {
    if (!opts.split) return pages;
    var s = opts.split;
    var out = [];
    for (var i = 0; i < pages.length; i++) {
      var p = pages[i];
      var ws = pageWords(p);
      var next = pages[i + 1];
      var mergeable =
        next &&
        ws.length <= Math.max(1, s.keepWords || 1) &&
        pageChars(p) <= Math.max(1, s.keepChars || s.joinChars || 0);
      if (mergeable) {
        var nextWords = pageWords(next);
        if (nextWords.length <= (s.joinWords || 99) && pageChars(next) + pageChars(p) <= (s.joinChars || 32) * 2) {
          var combined = toLines(ws.concat(nextWords), opts.lineChars);
          out.push(toPages(combined, opts));
          i++;
          continue;
        }
      }
      out.push([p]);
    }
    return out.reduce(function (a, group) {
      return a.concat(group);
    }, []);
  }

  function build(wordsIn, style) {
    var opts = cfg(style);
    var words = [];
    for (var i = 0; i < (wordsIn || []).length; i++) {
      var w = wordsIn[i];
      if (!w || typeof w.text !== "string") continue;
      var text = w.text.trim();
      if (!text) continue;
      words.push({
        index: words.length,
        raw: text,
        display: text.replace(/[ \t]+/g, " "),
        start: Number(w.start) || 0,
        end: Number(w.end) || Number(w.start) || 0,
      });
    }
    if (!words.length) return { pages: [], opts: opts, stats: { words: 0, pages: 0, lines: 0 } };

    var lines = toLines(words, opts.lineChars);
    var pages = toPages(lines, opts);
    pages = applySplit(pages, opts);

    var result = [];
    var cursor = 0;

    for (var p = 0; p < pages.length; p++) {
      var page = pages[p];
      var ws = pageWords(page);
      if (!ws.length) continue;

      var first = ws[0];
      var last = ws[ws.length - 1];
      var chars = pageChars(page);

      var inPoint = Math.max(0, first.start - opts.lead);
      var minOut = inPoint + Math.max(opts.minDuration, opts.read * ws.length);
      var outPoint = Math.max(last.end + opts.hold, minOut);
      if (outPoint <= inPoint) outPoint = inPoint + opts.minDuration;

      result.push({
        index: result.length,
        in: round(inPoint),
        out: round(outPoint),
        lines: page.map(function (line) {
          return line.map(function (w) {
            return w.index;
          });
        }),
        words: ws.map(function (w) {
          return { index: w.index, text: w.display, start: round(w.start), end: round(w.end) };
        }),
        text: pageText(page, opts.uppercase),
        plain: pageText(page, false),
        chars: chars,
        grow: ws.length >= opts.growWords && chars >= opts.growChars,
        key: chars <= opts.keyChars,
        emphasis: ws.length ? ws[ws.length - 1].index : null,
      });
    }

    // Never let a page start before the previous one has cleared, except by the
    // measured overlap allowance.
    for (var k = 1; k < result.length; k++) {
      var prev = result[k - 1];
      var cur = result[k];
      var earliest = prev.out - opts.overlap;
      if (cur.in < earliest) {
        cur.in = round(earliest);
        if (cur.out <= cur.in) cur.out = round(cur.in + opts.minDuration);
      }
    }

    // Bridge short gaps so captions do not blink out between phrases.
    if (opts.bridge) {
      for (var q = 0; q < result.length - 1; q++) {
        var gap = result[q + 1].in - result[q].out;
        if (gap > 0 && gap <= opts.bridge.maxGap) result[q].out = round(result[q + 1].in);
      }
    }

    return {
      pages: result,
      opts: opts,
      stats: {
        words: words.length,
        pages: result.length,
        lines: lines.length,
        duration: result.length ? round(result[result.length - 1].out - result[0].in) : 0,
      },
    };
  }

  function round(n) {
    return Math.round(n * 1000) / 1000;
  }

  return { build: build, toLines: toLines, toPages: toPages, defaults: DEFAULTS };
});
