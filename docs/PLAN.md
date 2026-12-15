# Auto-Text — After Effects Extension Plan

Status: reference analysis complete. The AIFF render step is implemented in the existing Auto Captions CEP extension; the Auto-Text presets and review workflow below remain planned. The existing extension's README covers install and use.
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

### retire_final_1080p_quality_fps.mp4 — “Interview + Banner”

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

## 4. Presets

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

## 5. Pipeline

The first step is an AIFF render through After Effects, as in the workflow the editor already uses.

1. **Render AIFF.** The extension adds the active comp to the After Effects render queue. It selects an AIFF output template and renders to a temporary file. It shows progress and errors, then returns the file path. The AIFF starts at comp time zero.
2. **Transcribe.** The helper sends the AIFF to Whisper. Whisper returns each word with its start and end time. Cache the transcript for the comp.
3. **Review.** The phrase builder groups words into phrases and two-line, centered blocks. The editor fixes spelling, line breaks, timings, and colors in a table.
4. **Generate.** The ExtendScript host reads the edited phrases and builds native text layers, shape layers, and precomps.
5. **Rebuild.** A rebuild removes and replaces only items marked as generated by this extension.

Why AIFF: it uses the full comp mix, including all clips, cuts, effects, and volume changes. It matches comp time exactly. It is uncompressed. ffmpeg audio extraction is not in the main workflow.

If a future option renders only part of a comp, the tool must add the range start to every word time.

## 6. Build order

1. **AIFF render module**
   - Add the active comp to the After Effects render queue.
   - Set an AIFF output module and a temporary output path.
   - Render, show progress, and report errors.
   - Return the AIFF path to the panel and helper.
   - Delete the temp file when transcription finishes.
   - Test that the AIFF starts at comp time zero and matches the comp duration.

2. **Transcription and phrase table**
   - Send the AIFF to Whisper and receive word-level start and end times.
   - Group words into phrases using punctuation, pauses, and line width.
   - Build the editable phrase table and transcript cache.
   - Start with a hosted Whisper API; add a local Whisper provider later if needed.

3. **Text generator and first presets**
   - Build the ExtendScript generator using a hand-written transcript JSON file.
   - Add Clean White and Interview + Banner presets.
   - Test on 1080×1080, 60 fps comps and compare frames with the reference sheets.
   - Add the TONY tag and banner as native layers.

4. **Panel workflow and extras**
   - CEP panel: Render AIFF → Transcribe → Review text → Generate/Rebuild.
   - Add style controls, banner field, tag field, and saved presets.
   - Make Rebuild safe to run more than once.

5. **Remaining features**
   - Kinetic Glow preset and phrase-color table.
   - Optional logo/outro image overlay.
   - Windows packaging and install steps.
   - Optional offline Whisper provider and later UXP migration.

## 7. Panel workflow

- Header: active comp name, comp size and frame rate, audio status.
- Primary button: **Render AIFF and Transcribe**.
- Phrase table: text, start, end, color (Kinetic Glow only), and status.
- Preset selector: Clean White, Interview + Banner, Kinetic Glow.
- Style controls: font, size, tracking, line spacing, position, max line width, shadow, glow, fade times, overlap.
- Extra fields: banner text on/off, tag text on/off.
- Actions: **Generate**, **Rebuild**, **Remove generated items**.
- Status log: render status, transcription status, layer count, and errors.

## 8. Technical architecture

- **Panel:** CEP, Adobe's current extension system. UXP is the newer system and is still beta for After Effects. Build on CEP now, but keep the UI separate from the text-building code so a later UXP move is easier.
- **Host:** ExtendScript, Adobe's scripting language for After Effects. It reads the comp and builds text, shape, and precomp items.
- **Helper:** Node script for calling the transcription service and handling the AIFF file.
- **Presets:** JSON files for styles and timing.

Planned layout (not created yet):

```text
CSXS/manifest.xml
panel/                 CEP panel UI
jsx/host.jsx           ExtendScript entry point
jsx/layout.jsx         word measuring, wrapping, centering
jsx/animation.jsx      word and phrase timing
node/transcribe.js     AIFF -> Whisper -> words
presets/               JSON presets
docs/                  analysis and plan
```

Layer structure:

- One precomp per phrase.
- One native text layer per word inside the phrase precomp, with opacity, blur, and position keyframes.
- One shape layer and one text layer for the banner.
- One text layer for the tag.
- Generated items are marked so Rebuild can find and replace them.

Native text layers stay editable. The reliable edit path is to change text in the panel and rebuild.

## 9. Verification

- Node tests: phrase grouping, line wrapping, timing JSON, preset loading.
- After Effects checks on Windows:
  - Active comp renders to AIFF at comp timing.
  - Generated text matches the reference layout at 1080×1080.
  - Word timing lines up with speech.
  - Phrase overlaps look correct.
  - Rebuild does not duplicate items.
  - Banner and tag stay independent of captions.

After Effects cannot run in this cloud workspace. The layer build and visual match must be tested in After Effects on the editor's Windows PC.

## 10. Open decisions

1. Hosted Whisper with your own key, or offline local Whisper? Default plan: hosted for the first version.
2. Is the “TONY” tag and end logo part of what should be auto-created, or is it only creator branding from the source?
3. Which After Effects version will be used? The existing extension targets After Effects 2022+ (tested 24.2.1); this plan will target the same range unless told otherwise.
