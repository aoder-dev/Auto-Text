# Auto-Text

Planning materials for an After Effects extension that turns speech in the active comp into styled, editable text layers.

**Status:** reference analysis and plan are complete. Extension code has not been started yet.

## Reference videos

| Video | Format | Text style |
|---|---|---|
| [`father.mp4`](father.mp4) | 270×270, 60 fps, 9.98 s | Kinetic Glow: glowing serif phrase cards |
| [`Vem Tambien_1080p_quality_fps.mp4`](Vem%20Tambien_1080p_quality_fps.mp4) | 1080×1080, 60 fps, 25.0 s | Clean White captions, persistent TONY tag, green logo outro |
| [`retire_final_1080p.mp4_quality_fps.mp4`](retire_final_1080p.mp4_quality_fps.mp4) | 1080×1080, 60 fps, 18.5 s | White top banner plus Interview captions |

Contact sheets (overview):

- [father.mp4](docs/contact-sheets/father-overview.jpg)
- [Vem Tambien](docs/contact-sheets/vem-tambien-overview.jpg)
- [retire](docs/contact-sheets/retire-overview.jpg)

All sheets and key frames are in [`docs/contact-sheets`](docs/contact-sheets) and [`docs/key-frames`](docs/key-frames).

## Plan

Full analysis, measurements, presets, pipeline, build order, and open decisions: [`docs/PLAN.md`](docs/PLAN.md).

Key pipeline choice: the extension renders the active comp as an **AIFF** through the After Effects render queue before transcription. The AIFF starts at comp time zero, so word times map directly to the comp timeline. ffmpeg audio extraction is not in the main workflow.

### Build order at a glance

1. **AIFF render module** — render the active comp with the AE render queue, use a temp file, show progress and errors, return the file path, then delete the temp file.
2. **Transcription and phrase table** — send the AIFF to Whisper, get word times, build an editable phrase table.
3. **Text generator and first presets** — build the ExtendScript layer generator and the Clean White and Interview + Banner presets.
4. **Panel workflow and extras** — Render → Transcribe → Review → Generate/Rebuild, plus banner fields, the TONY tag, and saved presets.
5. **Remaining features** — Kinetic Glow preset, optional logo overlay, Windows packaging, optional offline Whisper, and a possible UXP migration.

### Open decisions

1. Hosted Whisper with your own key, or offline local Whisper? Default plan: hosted for the first version.
2. Is the “TONY” tag and end logo part of what should be auto-created, or is it only creator branding from the source?
3. Which After Effects version will you use?
