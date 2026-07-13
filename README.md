# guitar-tab-agent

`guitar-tab-agent` is an experimental, local-first guitar TAB draft generator
for turning short, clean guitar audio into playable and reviewable TAB
candidates.

Unlike generic audio transcription, guitar TAB generation has a structural
ambiguity: the same pitch can usually be played on multiple string/fret
positions. This project exposes that ambiguity by generating multiple TAB
candidates for human review, rather than claiming to recover exact ground-truth
fingering from audio alone.

The current short-term focus is an audio-only browser app and CLI for clean,
monophonic or mostly single-note guitar phrases.

The Python package is `guitar_tab_agent`. The CLI command is `tabgen`.

## Current Status

The project is in experimental public alpha. The browser app under `web/` is
the primary user-facing UI. The Python local web UI (`tabgen web`) remains a
development and regression-check surface; new UX features are not
dual-implemented in both web UIs.

The known-good path is:

```text
audio input -> Basic Pitch NoteEvents -> chronological sorting
            -> ergonomic decoder -> ASCII TAB candidates
```

The output should be treated as playable, reviewable TAB candidates. It is not
a guarantee of the exact string/fret positions used by the player, and human
review is expected.

## What Works Now

- `tabgen audio-to-notes`: transcribe audio into `NoteEvent` JSON through the
  optional Basic Pitch adapter.
- `tabgen audio-to-tab`: transcribe audio and render an ASCII TAB draft.
- `tabgen notes-to-tab`: render ASCII TAB from existing `NoteEvent` JSON.
- `tabgen candidates`: list standard-tuning string/fret candidates for a MIDI
  pitch.
- `tabgen web`: run a minimal development/regression browser UI for the
  audio-to-TAB path.

## Quick Start

Install the repository for local development:

```bash
uv sync
```

Install optional audio transcription dependencies:

```bash
uv sync --extra audio
```

This installs Basic Pitch and its runtime compatibility dependency on
`setuptools`, which is needed by some Basic Pitch dependency paths that import
`pkg_resources`.

If you prefer a requirements-style install, use:

```bash
uv pip install -r requirements-audio.txt
```

You can skip the optional audio dependencies when using commands that do not
transcribe audio, such as `notes-to-tab` and `candidates`.

Inspect the CLI:

```bash
uv run tabgen --help
```

Generate a TAB draft from clean guitar audio:

```bash
uv run tabgen audio-to-tab input.wav \
  --out tab.txt \
  --min-confidence 0.55 \
  --min-pitch 40 \
  --max-pitch 88
```

Run the Python development/regression web UI:

```bash
uv run tabgen web
```

Then open the printed local URL, upload a clean guitar audio file, optionally
set the same basic filters, and generate an ASCII TAB draft. This UI uses
Python's standard library for local serving, so there is no separate web
dependency, but it is not the primary public UX surface. Real audio
transcription still requires the optional audio dependencies:

```bash
uv sync --extra audio
```

## Browser Web App

Try it: https://kengo-shinoda.github.io/guitar-tab-agent/ (experimental alpha).

The browser-only web app lives in `web/` and runs the audio-to-TAB draft flow
entirely in the browser with static assets. Audio is processed in-browser and
is never uploaded by the app. See
[Browser web setup](docs/browser_web_setup.md) for local development, checks,
and prepared GitHub Pages deployment, and
[Browser web port](docs/browser_web_port.md) for design notes and parity
boundaries.

## Scope

- Short, clean, guitar-forward audio first.
- Monophonic or mostly single-note phrases first.
- Multiple TAB candidates are generated because the same pitch can usually be
  played on multiple string/fret positions.
- There is no exact-fingering guarantee from audio alone.
- Human review is expected before using or sharing output.

## Privacy

The primary browser app processes audio in the browser and never uploads it.
The Python local web UI is intended for local development and regression
checks.

## Licenses and Attribution

The open-source core is released under the Apache License 2.0. The browser MVP
uses Spotify Basic Pitch through `@spotify/basic-pitch`, licensed under
Apache-2.0, together with its browser model assets. Preserve Spotify copyright
and license attribution when distributing the static build. See
[Browser web port](docs/browser_web_port.md) for implementation and parity
notes.

## Experimental Alpha and Feedback

This is an experimental alpha, not a complete automatic transcription system.
Please report feedback and reproducible issues through
[GitHub Issues](https://github.com/kengo-shinoda/guitar-tab-agent/issues).

Only copyright-safe audio, such as original recordings, synthetic examples,
public-domain material, or material with explicit redistribution rights, should
be used for demos.

## CLI Examples

Write `NoteEvent` JSON from audio:

```bash
uv run tabgen audio-to-notes input.wav \
  --out notes.json \
  --min-confidence 0.55 \
  --min-pitch 40 \
  --max-pitch 88
```

Write TAB directly from audio:

```bash
uv run tabgen audio-to-tab input.wav \
  --out tab.txt \
  --min-confidence 0.55 \
  --min-pitch 40 \
  --max-pitch 88
```

Render TAB from existing notes JSON:

```bash
uv run tabgen notes-to-tab notes.json --out tab.txt
```

List candidate positions for a MIDI pitch:

```bash
uv run tabgen candidates 64
```

Run the Python development/regression web UI:

```bash
uv run tabgen web --host 127.0.0.1 --port 8765
```

To open the browser automatically:

```bash
uv run tabgen web --open-browser
```

## Important Limitations

- Audio alone cannot uniquely determine exact guitar string/fret positions.
- The current decoder chooses playable ergonomic fingering candidates, not
  observed ground-truth fingering.
- The current target is clean monophonic or mostly single-note guitar phrases.
- Chords, bends, heavy distortion, full-mix source separation, and exact
  technique notation are not solved yet.
- Video-assisted evidence exists as advanced/future work, but it is not the
  public MVP path.
- The browser app is the primary user-facing UI. The Python local web UI is
  intentionally minimal and used for development/regression checks: no
  authentication, no persistence, no correction UI, no waveform display, no
  source separation, and no video/hand tracking controls.

## License and commercial use

The public repository is intended to provide the local-first engine, CLI,
browser app, development web UI, and documentation.

Hosted services, mobile applications, account systems, billing, and polished
commercial user experiences can be developed as separate layers on top of this
core. Any commercial deployment should also review the licenses of optional
third-party dependencies and avoid using unlicensed third-party audio or video
material in demos, tests, or user-facing examples.

## Deeper Docs

- [Audio-only MVP scope](docs/audio_only_mvp.md)
- [Audio-only smoke checkpoint](docs/audio_only_smoke_checkpoint.md)
- [Local web UI smoke checkpoint](docs/local_web_smoke_checkpoint.md)
- [Architecture](docs/architecture.md)
- [Current state handoff](docs/current_state.md)
- [Demo material policy](docs/demo_material_policy.md)
- [Local web upload handling review](docs/local_web_upload_handling.md)
- [Codex for OSS maintenance plan](docs/codex_for_oss_plan.md)
- [Public alpha release checklist](docs/public_alpha_release_checklist.md)
- [Competitive positioning](docs/competitive_positioning.md)
- Future/advanced video material:
  - [Real-image hand landmark smoke test](docs/real_image_hand_landmark_smoke.md)
  - [Video-assisted smoke test](docs/video_assisted_smoke_test.md)
  - [Future multimodal fusion](docs/future_multimodal_fusion.md)

## Local Development

Run tests:

```bash
uv run --no-sync pytest
```
