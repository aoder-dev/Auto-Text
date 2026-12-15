# Auto-Text — After Effects Extension Plan

Status: reference analysis complete and plan updated on 15 December 2026. The AIFF render step is implemented in the existing Auto Captions CEP extension in this repository (`com.alvarcaptions.clone`, commit `541d01a`). The Auto-Text presets and review workflow below remain planned. The existing extension's README covers install and use.
Analysis date: 15 December 2026.

## 1. Source material

| File | Format | Audio | Overview sheet |
|---|---|---|---|
| `father.mp4` | 270×270, 60 fps, 9.98 s | AAC, 48 kHz, stereo | [father-overview.jpg](contact-sheets/father-overview.jpg) |
| `Vem Tambien_1080p_quality_fps.mp4` | 1080×1080, 60 fps, 25.00 s | AAC, 48 kHz, stereo | [vem-tambien-overview.jpg](contact-sheets/vem-tambien-overview.jpg) |
| `retire_final_1080p.mp4_quality_fps.mp4` | 1080×1080, 60 fps, 18.50 s | AAC, 48 kHz, stereo | [retire-overview.jpg](contact-sheets/retire-overview.jpg) |

The sheets use frames pulled with ffmpeg. Timestamps are shown under each tile in yellow.

Detail sheets:

- father: [dense 0.25 s](contact-sheets/father-dense.jpg), [phrases 0–4.75 s](contact-sheets/father-phrases-a.jpg), [phrases 6.25–9.85 s](contact-sheets/father-phrases-b.jpg)
- Vem Tambien: [0.6–4.4 s, 0.2 s steps](contact-sheets/vem-tambien-a.jpg), [5.8–9.6 s, 0.2 s steps](contact-sheets/vem-tambien-b.jpg)
- retire: [0–3.6 s, 0.15 s steps](contact-sheets/retire-a.jpg), [3.0–6.6 s, 0.15 s steps](contact-sheets/retire-b.jpg), [phrases 0–4.5 s](contact-sheets/retire-phrases-a.jpg), [phrases 4.5–9.9 s](contact-sheets/retire-phrases-b.jpg)

Key frames:

- [father: “A SERIAL KILLER.”](key-frames/father-a-serial-killer.png)
- [Vem Tambien: caption and tag](key-frames/vem-tambien-caption.png)
- [Vem Tambien: green outro](key-frames/vem-tambien-outro.png)
- [retire: banner and caption](key-frames/retire-banner-caption.png)
- [retire: later caption](key-frames/retire-caption.png)

## 2. What is on screen

### father.mp4 — “Kinetic Glow”

A black frame with four centered phrase cards in a thin-to-medium serif, all capitals, with wide letter spacing. The text has a near-white tinted core and a large colored halo. There are no other visible objects.

| Time (approx.) | On screen |
|---|---|
| 0.25–1.2 s | **I AM** in blue |
| 1.25–3.75 s | **A FATHER** in amber; old blue phrase ghosts out during the change |
| 4.0–6.5 s | **A SON** in amber |
| 7.0–9.85 s | **A SERIAL KILLER.** in red; words appear left to right, then the line leaves with blur |

Behavior:

- Each card enters word by word with a soft blur and glow bloom.
- The old card exits left to right with blur and fade. The new card overlaps it briefly.
- Each card holds for roughly 1.2–1.7 s.
- The card stays centered at about 50% × 50%.
- The card width changes with the phrase.

### Vem Tambien_1080p_quality_fps.mp4 — “Clean White”

Sonic film footage. The text sits over the footage.

| Time (approx.) | On screen |
|---|---|
| 0.6 s onward | A small muted-gray **TONY** tag appears at lower center. It stays through the clip. |
| 0.8–1.7 s | **TAKE** builds to **TAKE OVER.**, then fades |
| 1.6–4.6 s | **I'LL BE / RIGHT BACK.** in two lines |
| 6.0–9.2 s | **DON'T YOU EVER GET / TIRED OF SHOWING OFF?** in two lines |
| 9.2–23.5 s | No main captions; the TONY tag remains |
| 24.0–25.0 s | Lime-green hand-lettered **Tony** logo with a butterfly on green particles |

Behavior:

- Captions are white heavy sans capitals, centered at 50% × 50%.
- New words start gray and become white.
- The reference tool reflows lines as words arrive. It leaves short-lived ghost words behind. The extension will use stable two-line layout and keep only the clean word fade.
- The TONY tag is a separate small overlay. It is not a speech caption.

### retire_final_1080p.mp4_quality_fps.mp4 — “Interview + Banner”

A white bar across the top holds **JIM CARREY WHEN ANY MOVIE NEEDS HIM:** in black condensed capitals. It stays for the whole clip. Below the bar is a Jim Carrey interview, then Sonic film footage from about 10 s.

| Time (approx.) | Caption |
|---|---|
| 0.0–1.9 s | **WELL I'M / RETIRING BUT-** builds word by word |
| 1.8–3.2 s | Transitional words **YEAH UH BUT-** overlap the fading previous caption |
| 3.3–4.5 s | **YEAH PROBABLY.** |
| 4.8–6.9 s | **I HAVE / ENOUGH.** |
| 7.0–8.8 s | **I'VE DONE / ENOUGH.** |
| 9.0–9.9 s | **I AM / ENOUGH.** while the previous phrase ghosts behind it |
| 10.0–18.5 s | Sonic footage, no captions; the top banner stays |

Behavior:

- Captions use the same heavy white sans style, two lines, centered at 50% × 50%.
- The old phrase fades slowly while the next phrase fades in. This creates a short double-exposure look.
- The top banner is independent of the captions and does not move them.
- The words change on screen (“I'VE DONE” to “I AM”), so the transcript must be editable.

## 3. Style measurements

All pixel values below are for a 1080×1080 comp. Scale them when the comp size changes.

| Property | Clean White / Interview captions | Interview top banner | Kinetic Glow |
|---|---|---|---|
| Font | Heavy sans capitals. Vem is close to Arial/Helvetica Bold; retire is close to Montserrat ExtraBold. | Condensed bold sans capitals; close to Roboto Condensed Bold. | Thin-to-medium serif capitals with wide tracking; close to Cormorant Garamond Medium. |
| Cap height | 30 px (2.8% of frame); font size about 42 px | 24 px (2.2% of frame); font size about 32 px | 4.3–4.4% of frame (about 46 px); font size about 62–64 px |
| Lines | Two line bands at y=510–539 and y=542–571; baseline spacing about 32 px | One line | One line |
| Position | Block center at (50%, 50%) | Bar covers y=0–132 px (12.3%); text center at x=50%, y≈6.7% | Center at about (50%, 50%) |
| Max width seen | 543 px for “DON'T YOU EVER GET” (50.3% of frame) | 592 px (54.7% of frame) | “A SERIAL KILLER.” is about 47.4% of frame |
| Colors | White fill, soft dark shadow, faint light glow | White bar, near-black text | Near-white tinted core; blue, amber, or red halo on black |
| Extra | TONY tag at lower center, about 77–78% down; muted gray capitals | Stays for the full clip | Old cards blur out left to right |

The exact fonts cannot be confirmed from compressed frames. Font choice stays a panel setting. The names above are close starting matches.

## 4. New Auto-Text presets

These three presets are additions to the existing extension. They do not replace the 11 existing Alvar Suite style tiles. The existing tiles stay available and keep using their `.ffx` presets from the style cache.

The new presets belong in a separate `presets/auto-text.json` file. Do not add them to `presets/styles.json`, because `tools/build-styles.mjs` regenerates that file from the Alvar cache and would remove them.

### Clean White — matches Vem Tambien

- Source: automatic speech captions.
- Heavy sans capitals, white fill, soft dark shadow, faint glow.
- Two lines centered at 50% × 50%; max line width about 55%; uppercase on.
- Defaults at 1080: font about 42 px, tight line spacing.
- Word fade: gray to white over about 0.15 s at each word's start time.
- Block fade-out: about 0.3 s.
- Stable line wrapping; no reflow ghosts.
- Optional persistent tag field. Default shows “TONY” at 50% × about 77.5%, in muted gray capitals of about 28 px.

### Interview + Banner — matches retire

- Source: automatic speech captions.
- Same caption engine and base style as Clean White.
- Old phrase fade-out: about 0.4–0.6 s. New phrase fade-in: about 0.15 s. Overlap is configurable.
- Optional top bar: white rectangle, 12.3% of comp height, with centered condensed black headline text at about 32 px.
- Banner text is a separate field, for example: `JIM CARREY WHEN ANY MOVIE NEEDS HIM:`.
- Banner persists for the full comp unless a time range is set. It does not move the captions.

### Kinetic Glow — matches father

- Source: a short phrase list. The editor types it, or the extension seeds it from transcript segments. This is not continuous dialogue captioning.
- Each phrase gets one color. Default palette: blue, amber, red.
- Thin serif capitals with wide tracking, near-white tinted fill, and a large colored glow.
- Each word enters with blur, fade, and a small bloom; word stagger is about 0.15–0.25 s.
- Each card holds for roughly 0.8–1.2 s.
- Old card exits left to right with blur and fade.
- Defaults at 1080: cap height about 46 px; block centered at 50% × 50%.
- Optional period and line breaks come from the phrase text.

### Tag and outro

- The TONY tag is a separate text-layer overlay, not a speech caption. It can fade in at a set time and stay to a set time.
- The green “Tony” logo plus butterfly is hand lettering and artwork. It will not be auto-generated as text. Add it later as an optional image overlay, or leave it out of the first version.

## 5. What the existing extension already does

The repository contains a working CEP panel, **Alvar Captions** (`com.alvarcaptions.clone`). The plan builds on it instead of creating a second extension.

| Existing piece | What it does now | How this plan uses it |
|---|---|---|
| `CSXS/manifest.xml` | CEP manifest for After Effects 2022+ (tested 24.2.1), panel **Alvar Captions**, Node.js enabled. | Keep the manifest and extension ID. |
| `index.html`, `css/panel.css`, `js/panel.js` | Hub page, Auto Captions page, Auto/Manual tabs, 11 style tiles, status text, progress bar. Auto flow renders AIFF, checks it, converts it to 16 kHz mono WAV, transcribes locally, and places one text layer per page with an `.ffx` preset. Temp files are removed on success and error. | Extend this panel with the new presets and workflow. |
| `js/audio.js` | Audio helpers added for the AIFF workflow: `to16kMonoArgs` builds the ffmpeg conversion arguments; `isAiffFile` checks for an AIFF/AIFC header. | Reuse unchanged. |
| `host/captions.jsx` | `captionCompInfo`, `captionRenderAudio`, `captionPlace`, `captionClear`, `captionApplyStyle`. `captionRenderAudio` now accepts AIFF output templates only, verifies the output format, renders a `.aiff` file, and never falls back to WAV. `captionPlace` places one text layer per caption page with an `.ffx` preset; layers are tagged `CAPTIONS_CLONE`. | Keep the implemented AIFF render and `captionPlace` for existing Alvar tiles. Add a new native builder for Auto-Text presets. |
| `js/asr.js` | Local whisper.cpp transcription. Takes a WAV path and returns words with start and end times. | Reuse as is. Feed it the 16 kHz mono WAV converted from the rendered AIFF. |
| `js/layout.js` | Pure layout engine. Turns word timings into pages with configurable line length, lead, read, hold, overlap, split, and bridge rules. | Reuse for existing styles. Add optional width-based wrapping and phrase grouping for the new presets without changing defaults. |
| `presets/styles.json`, `tools/build-styles.mjs` | Index and measured specs for the Alvar Suite cache. The script regenerates the index from the cache. | Keep unchanged. Store new Auto-Text presets in a separate file. |
| `config.json` (written by `install.ps1`) | Holds cache path, whisper engine/model paths, ffmpeg path, font, and thread count. | Keep existing keys. The implemented AIFF flow uses installed AE templates and needs no new key. |
| `tools/test-layout.cjs`, `tools/test-styles.cjs`, `tools/test-audio.cjs`, `tools/test-host-audio.cjs`, `tools/test-asr.cjs`, `tools/ae-selftest.jsx` | Node tests for layout, styles, AIFF detection and conversion, host AIFF template selection, end-to-end whisper, and an After Effects self-test. | Keep existing tests passing. Add Auto-Text checks. |

The existing workflow is local and offline: no account, no credits, and no network calls.

Gaps to close in this plan:

1. Existing captions use one text layer per page with an Alvar `.ffx` preset. The new presets need word layers with timing keyframes, plus optional banner and tag layers.
2. Auto mode places captions immediately after transcription. The new presets need an editable phrase table before Generate.
3. `presets/styles.json` is generated. The new presets need their own file.
4. Existing tests cover the AIFF pipeline and the Alvar captions, but not the Auto-Text presets. Add Auto-Text tests.

## 6. Pipeline

The first step is an AIFF render through After Effects, as in the workflow the editor already uses. The rest of the pipeline reuses the existing extension.

1. **Render AIFF — implemented.** `captionRenderAudio` in `host/captions.jsx` adds the active comp to the After Effects render queue, tries AIFF output module templates (including installed templates with `AIFF` in the name), verifies that the output module reports `AIFF`, sets a temporary `.aiff` file, renders, verifies the file exists, and removes the render queue item. It returns the comp duration, rendered path, and `AIFF`. The AIFF starts at comp time zero and uses the full comp audio mix. If no AIFF output template is available, it stops with a clear error; it does not silently write WAV.
2. **Convert for speech — implemented.** `js/audio.js` checks the AIFF header and builds the ffmpeg arguments. `ffmpegTo16k` in `js/panel.js` converts the AIFF to a temporary 16 kHz mono WAV for whisper.cpp. ffmpeg is configured by `install.ps1`; it does not extract audio from video.
3. **Transcribe — existing.** Send the WAV to the existing local whisper.cpp wrapper in `js/asr.js`. It returns each word with start and end times. Times are relative to comp time zero. Keep the words in panel state for the open comp.
4. **Review — planned.** For the new Auto-Text presets, group words into phrases and show an editable phrase table. The editor can fix spelling, line breaks, timings, and colors. Existing Alvar tiles keep their current direct placement after transcription.
5. **Generate — existing for Alvar tiles, planned for Auto-Text.** For existing Alvar tiles, keep `captionPlace` and the `.ffx` presets unchanged. For Auto-Text presets, add a host builder to create native text layers, precomps, banner layers, and tag layers.
6. **Rebuild — planned for Auto-Text.** Auto-Text items get their own tag. Rebuild removes and replaces only items with that tag. Existing `CAPTIONS_CLONE` cleanup stays the same.

The panel deletes the temporary AIFF and WAV files when the run finishes, whether it succeeds or fails. This cleanup is implemented.

Why AIFF: it uses the full comp mix, including all clips, cuts, effects, and volume changes. It matches comp time exactly. It is uncompressed. ffmpeg remains in the pipeline only to convert AIFF to the 16-bit WAV format that whisper.cpp accepts.

If a future option renders only part of a comp, the tool must add the range start to every word time.

## 7. Build order

### 1. AIFF render in the existing pipeline — implemented

- `host/captions.jsx`: `captionRenderAudio` accepts only AIFF output templates, verifies that the output module reports `AIFF`, renders to a temp `.aiff` file, and removes the render queue item. It returns an error instead of writing WAV when no AIFF template exists.
- `js/audio.js`: shared `to16kMonoArgs` and `isAiffFile` helpers. `index.html` loads this script.
- `js/panel.js`: `runAuto` renders `.aiff`, checks the AIFF header, converts the file with `ffmpegTo16k` to 16 kHz mono WAV, and cleans up both temp files on success and error.
- `tools/test-audio.cjs`, `tools/test-host-audio.cjs`, `tools/ae-selftest.jsx`, and `README.md` cover the AIFF step. Existing Alvar tiles continue through `captionPlace` after transcription.
- The AE self-test still needs to run on the editor's Windows PC.

### 2. Auto-Text presets and layout

- Add `presets/auto-text.json` with Clean White and Interview + Banner. Load it next to `presets/styles.json` in `js/panel.js`. Kinetic Glow joins the file in step 5.
- Extend `js/layout.js` with optional width-based wrapping, two-line centering, and phrase grouping for the new presets. Preserve existing defaults and output shape so all current Alvar styles and tests still pass.
- Keep each word's start and end time and its line membership in page data so the host can place words and animate them.
- Add Node tests for the new presets, line wrapping, and timing. Keep the existing layout and style tests passing.

### 3. Native text builder and first presets

- Add the Auto-Text builder to `host/captions.jsx`, alongside `captionPlace`. Leave `captionPlace` unchanged for existing Alvar presets.
- Build one precomp per phrase with one native text layer per word. Place each word using text measurements from After Effects, center each line, and add opacity, blur, and position keyframes where the preset needs them.
- Add a native shape layer and text layer for the Interview + Banner top bar. Add a separate native text layer for the TONY tag.
- Use native text formatting and available effects. Deep Glow is already used by the existing presets; use stock Drop Shadow and Glow where possible. Do not depend on the missing BCC Drop Shadow.
- Tag generated Auto-Text items separately, for example `AUTOTEXT_CLONE`, so Rebuild does not touch user layers or `CAPTIONS_CLONE` layers.
- Test Clean White and Interview + Banner with hand-written word timings. Extend `tools/ae-selftest.jsx` for layer creation, text, timing, banner, tag, and repeatable Rebuild.

### 4. Panel workflow for Auto-Text

- Keep the existing hub card, Auto Captions page, Auto/Manual tabs, style grid, status text, and progress bar.
- Add an Auto-Text section to the style selector with Clean White and Interview + Banner. Kinetic Glow joins the selector in step 5. Keep the existing 11 Alvar tiles in place.
- For Auto + Auto-Text: use the implemented AIFF render, WAV conversion, and transcription steps, then show the Review phrase table and Generate. Show status for each step.
- Add banner text and tag text fields. Show them only for presets that use them.
- Add style controls for the new presets: font, size, tracking, line spacing, position, max line width, shadow, glow, fade times, and overlap. Existing Alvar tiles keep using their measured style specs.
- For Manual + Auto-Text, let the editor enter phrases with start and end times and colors. Keep existing Manual behavior for Alvar tiles.
- Keep Rebuild safe to run more than once. Do not remove layers or items that the extension did not create.

### 5. Remaining features

- Add Kinetic Glow to `presets/auto-text.json`, the style selector, and the phrase-color table. Build its word entry, hold, and blur-exit animation.
- Optional logo/outro image overlay. The hand-lettered logo is not generated as text.
- Update README and installer for any new files or config fields. `install.ps1` already copies `js`, `host`, `presets`, and `previews`.
- Windows packaging and install checks.
- Optional later work: saved user presets and a UXP migration.

## 8. Panel workflow

The panel keeps its current structure and adds the Auto-Text flow.

- Header: active comp name, comp size and frame rate.
- Style selector: existing 11 Alvar tiles, plus new Auto-Text tiles for Clean White, Interview + Banner, and Kinetic Glow.
- Auto flow: **Render AIFF → Convert → Transcribe → Review → Generate**. The first three steps exist now. Existing Alvar tiles still place captions directly after transcription. Auto-Text presets will wait for the editor to confirm the phrase table.
- Manual flow: existing one-caption-per-line transcript for Alvar tiles; editable phrase table with times and colors for Auto-Text presets.
- Phrase table columns: text, line break, start, end, color (Kinetic Glow only), and status.
- Extra fields: banner text on/off and tag text on/off, shown for the relevant presets.
- Actions: **Generate**, **Rebuild**, and **Remove generated** for Auto-Text presets. Existing tile reruns keep replacing `CAPTIONS_CLONE` layers.
- Status log: AIFF render, WAV conversion, transcription, layer count, and errors.

## 9. Technical architecture

- **Panel:** CEP, Adobe's extension system, with Node.js enabled. Build on the existing panel; keep the UI separate from the layer-building code.
- **Host:** ExtendScript in `host/captions.jsx`. It reads the active comp, renders AIFF, and builds text, shape, and precomp items.
- **Speech:** existing local whisper.cpp wrapper in `js/asr.js`; no account or network calls.
- **Audio helpers:** existing `js/audio.js` checks the AIFF header and builds the ffmpeg arguments; reuse unchanged.
- **Audio conversion:** existing ffmpeg step in `js/panel.js`, converting AIFF to 16 kHz mono WAV.
- **Layout:** existing `js/layout.js`, extended with optional width-based wrapping and phrase grouping for the new presets.
- **Presets:** existing `presets/styles.json` for Alvar tiles; new `presets/auto-text.json` for Auto-Text presets.

File map:

| File | Role | Planned change |
|---|---|---|
| `CSXS/manifest.xml` | CEP manifest, extension ID, AE 2022+ target | Keep unchanged. |
| `index.html`, `css/panel.css` | Panel layout and styles | Add Auto-Text tiles, phrase table, banner/tag fields. `index.html` already loads `js/audio.js`. |
| `js/panel.js` | Panel controller and Auto/Manual flows | AIFF render and WAV conversion are implemented; add preset loading, phrase table, and status messages. |
| `js/audio.js` | AIFF header check and ffmpeg argument helper | Reuse unchanged. |
| `js/asr.js` | Local whisper.cpp transcription | Reuse unchanged. |
| `js/layout.js` | Word timings to caption pages | Add optional width-based wrapping and phrase grouping; keep existing defaults. |
| `host/captions.jsx` | After Effects host bridge | AIFF render is implemented; keep `captionPlace` for Alvar tiles; add Auto-Text builder and cleanup tag. |
| `presets/styles.json` | Generated Alvar style index | Keep generated by `tools/build-styles.mjs`. Do not hand-edit. |
| `presets/auto-text.json` | New Auto-Text presets and timing defaults | New file. |
| `config.json` (installed) | Local tool paths and font settings | Keep existing keys; the implemented AIFF flow needs no new key. |
| `install.ps1`, `uninstall.ps1` | Windows install and cleanup | No change expected; current copy list already includes `js`, `host`, `presets`, and `previews`. |
| `tools/*` | Node tests, style index builder, AE self-test | Keep existing tests passing; AIFF tests and self-test are implemented; add Auto-Text tests. |

Data flow:

```text
Auto-Text Auto mode:
panel.js -> captionRenderAudio -> temp AIFF
         -> audio.js check + ffmpeg -> temp 16 kHz mono WAV
         -> asr.js (whisper.cpp) -> word timings
         -> layout.js -> phrases / lines        (Auto-Text layout planned)
         -> phrase table (review)              (planned)
         -> host Auto-Text builder -> word layers, precomps, banner, tag (planned)

Existing Alvar tiles (working now):
panel.js -> captionRenderAudio -> temp AIFF -> audio.js check + ffmpeg -> WAV
         -> asr.js -> layout.js -> captionPlace + .ffx preset
```

Layer structure for Auto-Text presets:

- One precomp per phrase.
- One native text layer per word inside the phrase precomp, with opacity, blur, and position keyframes.
- One shape layer and one text layer for the banner.
- One text layer for the tag.
- Generated layers and comps are tagged so Rebuild can find and replace them.

The host measures text in After Effects, so line positions do not depend on font assumptions in Node. Native text layers stay editable. The reliable edit path is to change text in the panel and rebuild.

Existing Alvar tile behavior stays intact:

- `captionPlace` places one text layer per page with the selected `.ffx` preset.
- Layer comments use `CAPTIONS_CLONE`, and reruns remove only those layers.
- `captionClear` and `captionApplyStyle` keep working as they do now.

## 10. Verification

- Node tests:
  - Existing `tools/test-layout.cjs`, `tools/test-styles.cjs`, `tools/test-audio.cjs`, and `tools/test-host-audio.cjs` pass after every change.
  - Add tests for Auto-Text preset loading, width-based wrapping, phrase grouping, and preserved word timings.
  - `tools/test-asr.cjs` runs when the local whisper model is present.
- After Effects checks on Windows:
  - Active comp renders to AIFF at comp time zero and with comp duration.
  - The AIFF converts to 16 kHz mono 16-bit WAV; both temp files are removed on success and error.
  - Existing Alvar tiles still place captions with their `.ffx` presets.
  - Clean White word fades and two-line layout match the reference sheets.
  - Interview + Banner captions overlap correctly; banner stays independent of captions.
  - Kinetic Glow word entry, hold, and blur exit match the reference.
  - TONY tag fades in and stays independent of captions.
  - Rebuild does not duplicate items, remove user layers, or remove Alvar captions.
  - Local whisper word timings line up with speech.

After Effects cannot run in this cloud workspace. The AIFF render, layer build, and visual match must be tested in After Effects on the editor's Windows PC.

## 11. Open decisions

1. Is the “TONY” tag part of what should be auto-created, or is it only creator branding from the source? The plan supports it as an optional tag layer. The green “Tony” logo and butterfly will stay an optional image overlay, not auto-generated text.
2. Which installed fonts should be the defaults for Clean White, Interview + Banner, and Kinetic Glow? The names in section 3 are starting matches. The panel font setting can override them.

Resolved by the existing extension unless changed later:

- Keep the local whisper.cpp workflow and ffmpeg audio conversion. No account, credits, or network calls.
- Target After Effects 2022+ (tested 24.2.1), matching the current manifest.
- Use 1080×1080 at 60 fps as the reference format for the first presets; scale layout by comp size where the existing engine allows it.
