# Browser Web Port

## Purpose

The browser version is a static, local-first version of the audio-only TAB draft
workflow. It should turn short, clean guitar audio into multiple reviewable TAB
candidates, make ambiguity visible, and keep the guitarist in the review loop.

Audio stays on the user's device. The browser app is for draft-quality TAB, not
ground-truth fingering. It is not a full-song transcription tool, dense
polyphony system, Songsterr or Soundslice replacement, notation editor, or
claim of exact observed fingering. It does not support 7-string guitar, bass
guitar, custom tunings, or video-assisted evidence in this milestone.

## Responsibilities

The Python version remains the reference implementation. It owns the `tabgen`
CLI, the existing local web UI, reusable workflows, Python Basic Pitch adapter,
future video evidence path, and regression behavior for decoding and rendering.

The browser version is a static, self-contained MVP. It reproduces the current
audio-only local web experience fully client-side: file select, in-browser audio
decode, Basic Pitch browser inference, TypeScript candidate generation and
ergonomic decoding, top-k TAB candidates, selection/playback/fretboard sync, and
copy/download. It does not call a server for inference and does not add
accounts, storage, or a database.

## Directory Layout

```text
web/
  public/
  src/
    core/
  tests/

tests/
  fixtures/
    parity/
```

`web/src/core/` holds the TypeScript port of NoteEvent-and-later logic.
`web/public/` holds static browser assets. `web/tests/` holds browser package
tests. `tests/fixtures/parity/` holds shared JSON parity vectors generated from
Python and consumed by TypeScript tests.

## Data Flow

```text
File
  -> AudioContext or OfflineAudioContext decode
  -> mono resample to 22050 Hz for @spotify/basic-pitch
  -> BasicPitch model inference
  -> note events
  -> note filtering
  -> string/fret candidates
  -> ergonomic top-k decoder
  -> ASCII TAB rendering
  -> UI
```

The browser adapter normalizes Basic Pitch notes into project `NoteEvent`
records with start seconds, end seconds, MIDI pitch, confidence, and source.
Basic Pitch amplitude maps to `confidence`.

Default filtering for the browser MVP should use `min_confidence = 0.55`, a
minimum duration threshold matching the UI setting, placeholder inclusive pitch
range `40..88`, optional single-note onset grouping, and deterministic
chronological sorting. Single-note mode groups near-simultaneous starts with the
same `0.05` second onset tolerance as Python.

## Python-to-TypeScript Core Port

Port these modules 1:1 from Python behavior after note extraction:

- `src/guitar_tab_agent/schema.py` -> `web/src/core/schema.ts`
  - `NoteEvent`
  - `StringFretCandidate`
  - `DecodedTabEvent`
  - `STANDARD_TUNING_MIDI = {1:64, 2:59, 3:55, 4:50, 5:45, 6:40}`
- `src/guitar_tab_agent/fusion/candidates.py` -> `web/src/core/candidates.ts`
  - standard-tuning candidate enumeration
  - default max fret `24`
- `src/guitar_tab_agent/fusion/simple_decoder.py` -> `web/src/core/decoder.ts`
  - all cost weights and constants
  - `FingeringPosition`
  - `5s-0f` parsing
  - position box `((fret - 1) // 4) * 4 + 1`
  - Viterbi best path
  - deterministic beam top-k with path dedupe
  - tie-breakers: sequence cost, fret, string, path key
  - selected confidence:
    `min(note.confidence, 1 / (1 + max(0, total_cost)))`
- `src/guitar_tab_agent/audio/note_filtering.py` ->
  `web/src/core/noteFiltering.ts`
  - chronological sort
  - confidence, duration, and pitch filters
  - single-note onset grouping with tolerance `0.05`
- `src/guitar_tab_agent/tab/ascii_tab.py` -> `web/src/core/asciiTab.ts`
  - labels `e/B/G/D/A/E` top-to-bottom
  - `0.25` seconds per column
  - minimum cell width `3`
  - slot assignment `max(round(start / seconds_per_column), last + 1)`
  - cell width `max(3, len(token) + 1)`

The left-hand video evidence branch in the Python decoder is not ported for
this milestone. The browser decoder should match Python behavior when
left-hand evidence is `None`.

## Basic Pitch Browser Integration

Use the `@spotify/basic-pitch` npm package. The package repository includes a
`model/` directory, and its `package.json` includes `model` in the published
files list. The browser app should serve those model assets from the same
origin as the built app, bundled or copied by Vite, not from a CDN.

The model should load lazily on the first Generate action. A likely Vite
mechanism is importing the package model asset URL, such as the package
`model/model.json`, and allowing Vite to include the referenced shard asset in
`dist/`. This must be verified after `npm install` because package export
metadata and asset URL handling are build-tool-specific.

The TypeScript API exposes `BasicPitch`, `outputToNotesPoly`,
`addPitchBendsToNoteEvents`, and `noteFramesToTime`. The TS example runs:

```text
BasicPitch(model).evaluateModel(audioBuffer, onComplete, onProgress)
outputToNotesPoly(frames, onsets, onsetThreshold, frameThreshold, minNoteLength)
addPitchBendsToNoteEvents(contours, notes)
noteFramesToTime(...)
```

Python `basic_pitch.inference.predict` defaults are `onset_threshold = 0.5`,
`frame_threshold = 0.3`, `minimum_note_length = 127.7 ms`,
`infer_onsets = True`, and `melodia_trick = True`. The Python minimum note
length is converted to model frames with `round(ms / 1000 * (22050 / 256))`,
which is `11` frames for the default. The matching TS call should therefore use
`outputToNotesPoly(frames, onsets, 0.5, 0.3, 11, true, null, null, true)` when
trying to approximate Python defaults. The TS README example uses
`0.25, 0.25, 5`, so the browser implementation must choose deliberately rather
than inherit the example values by accident.

The package constants require mono 22050 Hz input for `evaluateModel`. Python
`basic_pitch.inference.predict` accepts arbitrary sample rates and downmixes and
resamples internally, so the browser adapter must do that work before calling
the TS model.

Python `predict` defaults are not guaranteed to produce byte-for-byte identical
note events in the browser. The TS package documents Python feature parity, but
runtime differences can still come from Web Audio decoding, resampling,
TensorFlow.js execution, threshold defaults, pitch-bend handling, `inferOnsets`,
and `melodiaTrick` behavior. Exact parity is required only after `NoteEvent`
normalization.

## Parity Strategy

NoteEvent-and-later core logic is strict parity. Generate shared JSON fixtures
from Python for:

- note filtering
- single-note onset grouping
- candidate generation
- decoder best path
- decoder top-k ordering
- ASCII TAB rendering

TypeScript tests should load the same vectors from `tests/fixtures/parity/`.
Pure arithmetic score parity should use `1e-9` relative tolerance, with exact
equality for strings, integer fields, ordering, and path keys.

Basic Pitch inference receives integration-level sanity checks only: model loads
from same-origin assets, a short audio buffer returns plausible note events, and
the normalized events have valid times, MIDI pitches, and confidence values.

## Static Hosting

`npm run build` emits `web/dist/`. Vite uses `base: './'` so the build can be
served from a subpath such as GitHub Pages.

There is no API server. Audio never leaves the device during generation. The
only network traffic should be loading the app's own static assets from the
same origin, except that the published GitHub Pages build loads Cloudflare Web
Analytics and sends its cookieless production analytics beacon.

## Dependencies And Licenses

Runtime dependencies:

- `react`: MIT.
- `react-dom`: MIT.
- `@spotify/basic-pitch`: Apache-2.0. Its repository includes the browser
  model files under `model/` and the package manifest publishes that directory.
  Keep Spotify copyright/license attribution and cite the Basic Pitch paper
  where research or model output attribution is appropriate.

Transitive runtime dependencies from `@spotify/basic-pitch` observed in its
package manifest:

- `@tensorflow/tfjs`: Apache-2.0.
- `@tonejs/midi`: MIT.

Development dependencies:

- `typescript`: Apache-2.0.
- `vite`: MIT.
- `@vitejs/plugin-react`: MIT.
- `vitest`: MIT.
- `@types/react`: MIT.
- `@types/react-dom`: MIT.

Apache-2.0 and MIT allow static distribution when their license and attribution
requirements are preserved. Before publishing a built artifact, verify the
installed package contents and generated third-party notice requirements from
`node_modules`.

## Non-Goals For This Milestone

- Staff notation.
- Waveform display.
- Scrubber.
- Click-to-edit.
- Undo/redo.
- MusicXML export.
- GuitarPro export.
- Video input.
- Login.
- Cloud processing.
- Ads.
- Payments.
- Analytics.
- Internationalization.
- PWA or service worker.
- Full songs.

## Boundary With Future Monetization

No monetization work lands in this milestone. The static browser app must stay
fully functional without accounts, payments, ads, cloud storage, or a hosted
inference service.
