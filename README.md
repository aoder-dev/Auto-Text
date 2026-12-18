# Auto Captions (local clone)

A CEP panel for After Effects 2024 that renders a comp's audio, transcribes it on
this machine with whisper.cpp, lays the words out using the timing/wrap numbers
measured from the Alvar Suite style cache, and places text layers with the real
`.ffx` presets applied.

No account, no credits, no network calls at run time.

The panel has one tool, **Auto Captions**, in the Alvar Suite look: an AI hub
card opens the Auto Captions page. With no comp open it shows a locked card;
with a comp open it shows the style tiles, the Auto / Manual switch and the
**Generate captions** button.

## Install

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Then restart After Effects and open **Window > Extensions > Alvar Captions**.

The installer finds and updates any existing panel copy, including copies in
`C:\Program Files (x86)\Common Files\Adobe\CEP\extensions` (run PowerShell as
Administrator for that folder). If no copy exists, it installs to
`%APPDATA%\Adobe\CEP\extensions\com.alvarcaptions.clone`. Use `-Dest <folder>`
to choose a folder. It keeps an existing `config.json` and installed whisper
files.

The installer:

1. copies the panel files to the extension folder
2. copies the whisper.cpp engine and `ggml-base.en.bin` from `tools\whisper\`
   (when they are present)
3. sets `PlayerDebugMode = 1` for CSXS 9–13 (needed for an unsigned panel)
4. writes `config.json` pointing at the style cache in your Documents folder and ffmpeg (if it is missing)

The installer resolves your Documents folder at run time. No user name or profile path is hardcoded.
If an existing `config.json` has no `cacheDir` or still uses the old hardcoded Administrator cache path, the installer updates `cacheDir` and keeps your other settings. The panel and style tools use a configured `cacheDir` when it exists, then fall back to the Documents default.

## Uninstall

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```

## What it needs

| Piece | Why | Where it comes from |
|---|---|---|
| After Effects 2022+ (tested 24.2.1) | host | Adobe |
| Style cache | `.ffx` presets + measured timings | your existing `Alvar Suite\cache\alvar_style_cache_v1` |
| whisper.cpp + `ggml-base.en.bin` | local speech to text | **not in this repo** — see below |
| ffmpeg | resample the AIFF comp audio to 16 kHz mono WAV for whisper.cpp | `config.json`, else `PATH`, else `C:\ffmpeg\bin\ffmpeg.exe` |
| AIFF output-module template | audio-only AIFF render through the AE render queue | built into After Effects (for example `AIFF 48kHz`) |
| Deep Glow | used by the presets | already in your AE 2024 plug-ins |
| BCC Drop Shadow (Boris) | three instances in the presets | **not installed** — those passes are skipped |

The presets are read from the cache in place. The panel never copies, rewrites or
redistributes them.

### Speech engine (not in this repo)

`tools\whisper\` is ignored by git because the engine and the model are about
170 MB. Put both in place before you run `install.ps1`:

- `tools\whisper\Release\whisper-cli.exe` and its DLLs (the Windows build from
  whisper.cpp releases, `whisper-bin-x64.zip`)
- `tools\whisper\ggml-base.en.bin` (for example from `ggerganov/whisper.cpp` on
  Hugging Face)

Without them the panel still opens and Manual mode works; Auto mode stops with
a whisper error.

## Using it

**Auto** — open a comp that has audio, pick a style tile, press *Generate
captions*. The panel renders an AIFF through the After Effects render queue and
uses the path After Effects returns (it may save the file as `.aif` or `.aiff`).
It checks that the file is AIFF, resamples it to 16 kHz mono WAV with ffmpeg,
runs whisper locally, and places one text layer per caption page. The temp audio
files are removed after the run. If After Effects has no AIFF output-module
template, the run stops with an error instead of falling back to WAV.

Caption pages and style settings reach After Effects through a temporary UTF-8
JSON file in the system temp folder. The panel passes only the file path to
`evalScript()`. The host reads and parses that file, then deletes it in a
`try...finally` block.

**Manual** — type or paste a transcript; one line becomes one caption page. Tick
*Use last detected word timings* to reuse the timings from an Auto run for the
same word count; otherwise timing is spread evenly across the comp.

Running either mode again removes the layers from the previous run (they are
tagged in the layer Comment field) before placing new ones.

## Style mapping

| Tile | Spec | Preset |
|---|---|---|
| Alvar Default+ | abyss timing rules | `caption_style.ffx` |
| Alvar Cinema | `alvar-film-cover` (manual only) | `caption_style.ffx` |
| Alvar Tempest | `alvar-tempest` | `caption_style.ffx` |
| Alvar Abyss | `alvar-abyss` | `caption_style.ffx` |
| Alvar Hardstyle | hardstyle defaults | `alvar-hardstyle.ffx` |
| Alvar Slanted | slant defaults | `alvar-slant.ffx` |
| Alvar Shorts (BETA) | `alvar-shorts` | `caption_style.ffx` |
| Default | AE text layer, no preset | — |
| Alvar Subtitles | `alvar-subtitles` (y 0.83, 32 chars) | `caption_style.ffx` |
| Alvar Aesthetic | `alvar-aesthetic` | `caption_style.ffx` |
| Alvar Eclipse | `alvar-eclipse` | `caption_style.ffx` |

Eight of the cached presets are byte-identical (SHA `80D4E1E196AA8A22`), so the
index collapses them into one file name.

## Regenerating the style index

```powershell
node tools\build-styles.mjs
```

Without an argument the script uses
`%USERPROFILE%\Documents\Alvar Suite\cache\alvar_style_cache_v1`, resolved with
`os.homedir()`. Pass another folder as the first argument to override it.
Writes `presets/styles.json`. Rerun it if the cache changes.

## Tests

```powershell
node tools\test-layout.cjs      # layout engine, 11 cases
node tools\test-styles.cjs      # every measured style spec, 24 cases
node tools\test-audio.cjs       # AIFF header + AIFF -> 16 kHz WAV (needs ffmpeg)
node tools\test-host-audio.cjs  # AIFF-only render template selection (mock AE queue)
node tools\test-host-place.cjs  # JSON payload file IPC + ES3 JSON parser (mock AE comp)
node tools\test-asr.cjs         # whisper + layout end to end (needs the bundled model)
```

AE-side self-test: `tools\ae-selftest.jsx` runs inside After Effects and reports
to `tools\ae-selftest.log`. It renders a test comp to AIFF and checks the AIFF
header and render queue cleanup.

## Known limits

- The measured comps are 1080×1080 @ 60 fps; the layout math is resolution
  independent, but type size comes from the spec (43.2 px at 1080), so very
  different comp sizes will need the size override in `config.json`.
- Preset `.ffx` files carry BCC Drop Shadow. Without Boris, AE skips those
  passes; the text, timing, Deep Glow and the stock drop shadow still apply.
- Fonts named in the specs are placeholders (`TimesNewRomanPSMT`). Set a real
  face in `config.json` (`font`) or the text uses AE's default.
- whisper `base.en` is a good speed/accuracy balance; `small.en` or `medium.en`
  can be dropped in and selected in `config.json`.

## Reference analysis and planned extension work

The analysis of the three reference videos and the plan for the Auto-Text presets
are in [`docs/PLAN.md`](docs/PLAN.md).

- Contact sheets: [`docs/contact-sheets/`](docs/contact-sheets)
- Key frames: [`docs/key-frames/`](docs/key-frames)
- Audio pipeline (implemented): the active comp renders as AIFF through the
  After Effects render queue before transcription. The AIFF starts at comp time
  zero, so word times map directly to the comp timeline. ffmpeg then converts
  the AIFF to 16 kHz mono WAV for whisper.cpp; the temp files are removed.
