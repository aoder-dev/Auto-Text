/*
 * Audio pipeline helpers shared by the panel and Node tests.
 *
 * The active comp is rendered to AIFF by After Effects. Whisper.cpp needs a
 * 16 kHz mono WAV, so ffmpeg converts that AIFF before transcription.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CaptionAudio = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function to16kMonoArgs(input, output) {
    return ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-ar", "16000", "-ac", "1", output];
  }

  /** True when the file starts with an AIFF or AIFF-C header (FORM....AIFF/AIFC). */
  function isAiffFile(fs, filePath) {
    var fd;
    try {
      if (!fs || !filePath || !fs.existsSync(filePath)) return false;
      fd = fs.openSync(filePath, "r");
      // Use Uint8Array instead of Buffer: CEP panels do not always expose the
      // Node Buffer global in the browser context.
      var buf = new Uint8Array(12);
      var got = fs.readSync(fd, buf, 0, 12, 0);
      if (got < 12) return false;
      var isForm = buf[0] === 0x46 && buf[1] === 0x4f && buf[2] === 0x52 && buf[3] === 0x4d;
      var isAiff = buf[8] === 0x41 && buf[9] === 0x49 && buf[10] === 0x46 && buf[11] === 0x46;
      var isAifc = buf[8] === 0x41 && buf[9] === 0x49 && buf[10] === 0x46 && buf[11] === 0x43;
      return isForm && (isAiff || isAifc);
    } catch (e) {
      return false;
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch (e) {}
      }
    }
  }

  return { to16kMonoArgs: to16kMonoArgs, isAiffFile: isAiffFile };
});
