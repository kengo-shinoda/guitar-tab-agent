# Current state handoff

This document summarizes the current product, technical status, and near-term direction of `guitar-tab-agent`.

It is intended as the first document to read before discussing deployment, demos, marketing, product positioning, or the next development tasks.

## Product summary

`guitar-tab-agent` is a local-first guitar TAB draft generator.

The current browser MVP takes short guitar audio, extracts note-like events in the browser, decodes them into multiple playable TAB candidates, and lets the user compare, select, preview detected notes, copy, and download the result.

The generated TAB should be treated as playable, reviewable draft candidates, not exact ground-truth fingering.

## Current MVP status

The browser app under `web/` is already usable for short audio-to-TAB experiments and is the primary user-facing UI. The Python local web UI (`tabgen web`) remains a development/regression UI; new UX features are not dual-implemented in both web UIs.

Implemented capabilities include:

- static browser app in `web/`
- in-browser Basic Pitch through `@spotify/basic-pitch`
- TypeScript decoder parity from shared fixtures for `NoteEvent`-and-later behavior
- short audio upload, including file picker and drag-and-drop
- microphone recording with a 30 second cap and stream release after recording stops
- note filtering by confidence, duration, and MIDI pitch range
- top-5 TAB candidate generation
- optional first-note position hint, such as `5s-0f`
- optional single-note mode for mostly monophonic phrases
- candidate selection in the web UI
- synthetic pitch preview for detected notes in the selected candidate
- SVG fretboard view for the selected candidate, with the active note highlighted during playback
- copy/download of selected TAB
- playback-ready event payloads
- improved ASCII TAB readability for multi-digit frets
- simple ergonomic decoder scoring, including movement costs and soft penalties for very high frets
- static production build and manual GitHub Pages deployment workflow
- Python local web UI via `tabgen web` for development and regression checks

This is already useful for reducing the burden of making rough TAB drafts from audio, especially when the user is willing to review and correct the result.

## What has improved recently

Recent work changed the MVP from a bare audio-to-TAB CLI/web prototype into an interactive candidate verifier.

Key improvements:

- Top-k TAB candidates are exposed in CLI and web.
- The web UI can select a candidate rather than only showing one output.
- The user can constrain the first playable note to a known string/fret position.
- Single-note mode can suppress near-simultaneous extra detections for monophonic phrases.
- Candidate payloads contain event metadata for playback and later correction UI.
- Selected candidate synthetic pitch preview works in the browser.
- The web UI shows a fretboard view of the selected candidate, highlighting the currently sounding note in sync with playback.
- Microphone recording is available with a short-phrase cap and explicit stream release.
- The browser build can be served as static assets, with a manual GitHub Pages workflow prepared.
- TAB display blocks are wider and horizontally scrollable.
- Adjacent multi-digit frets are now spaced more readably.
- Close sequential events are displayed in distinct TAB columns.
- Very high frets, especially 21f+ on non-1st strings, receive soft ergonomic penalties.

## Key lesson learned

Audio-only transcription is useful but not sufficient for human-preferred TAB fingering.

The current system can often extract a plausible pitch/onset sequence. However, the same pitch can usually be played on multiple string/fret positions. Audio alone usually cannot determine which string/fret position a guitarist actually used or would prefer.

Core ambiguity:

- same pitch -> multiple possible string/fret positions

A human guitarist resolves this using context:

- phrase-level hand position
- local fretboard position boxes
- upcoming notes
- string crossing patterns
- open-string preference or avoidance
- economy of motion
- style and player preference
- visual evidence from the left hand when video is available

Recent local penalties improve some obviously awkward candidates, but they do not solve phrase-level fingering naturalness.

## Current limitation

The main remaining bottleneck is not ASCII rendering and not only pitch extraction.

The bottleneck is phrase-level fingering inference.

The current decoder is still mostly a path search over local string/fret candidates. It has useful costs, but it does not yet model a guitarist's hand position as a first-class state over a phrase.

This means the system can produce TAB that is pitch-plausible and playable in isolation, but not the most natural human fingering.

## Product positioning

Recommended positioning:

A local-first tool that turns short guitar audio into playable, reviewable TAB draft candidates.

Safe claims:

- helps reduce manual TAB drafting effort
- generates candidate TABs from audio
- supports local review workflows
- useful for short, clean, mostly single-note guitar phrases
- designed for human-in-the-loop review and future correction

Avoid claiming:

- exact ground-truth fingering
- full song transcription
- production-quality automatic TAB
- Soundslice/Songsterr replacement
- arbitrary YouTube/video support
- robust polyphonic guitar transcription
- guaranteed string/fret accuracy from audio alone

## Deployment implications

The current app is best treated as a local-first prototype.

Near-term deployment discussion should focus on:

- local packaging
- reproducible installation
- small demo workflow
- privacy-friendly local processing
- a narrow set of supported input examples
- clear user expectations around draft quality

Avoid building public-facing claims before the correction workflow and demo constraints are clear.

Do not commit or distribute third-party copyrighted audio/video fixtures. Use owned, generated, public-domain, or properly licensed demo material for deployment and marketing examples.

## Marketing implications

The strongest story is not "perfect automatic transcription."

The stronger story is:

Audio-to-TAB is ambiguous. This tool makes the first draft fast, shows alternatives, and keeps the guitarist in control.

Possible positioning angles:

- "from audio to reviewable TAB draft candidates"
- "candidate-based guitar TAB generation"
- "local-first TAB draft assistant"
- "built for review, not blind automation"
- "designed around the same-pitch/different-string problem"

The key differentiator is acknowledging fingering ambiguity rather than pretending it does not exist.

## Near-term product direction

The next useful product improvements are:

1. Preferred position hints

   Let the user guide the decoder with a phrase-level preferred position, such as open, 3rd, 5th, 7th, 9th, or 12th position.

2. String-region hints

   Let the user indicate a rough string region, such as high strings, middle strings, or low strings.

3. Candidate-level preview improvements

   Make it faster to preview the detected pitches for each candidate, not only the selected one. Current preview tones are synthetic pitch-only tones and cannot audition audible differences between same-pitch/different-string candidates.

4. Minimal correction UI

   Allow the user to edit a chosen candidate by changing string/fret assignments.

5. Position-aware phrase-level decoder

   Model hand position as a phrase-level state rather than only scoring each string/fret candidate locally.

6. Video/left-hand evidence

   Eventually use visual left-hand information to reduce same-pitch/different-string ambiguity.

## Near-term technical direction

The next decoder step should not be more constant tuning.

A better next decoder milestone is:

- Add preferred-position hints to candidate decoding.

A scoped implementation could:

- add an optional preferred position parameter
- define position boxes, e.g. open, 3rd, 5th, 7th, 9th, 12th
- add soft penalties for candidates outside the preferred position
- expose the hint in CLI and local web UI
- keep existing first-note hard hint behavior
- preserve top-k candidate output

A later, larger milestone could be:

- Add position-aware phrase-level fingering decoder.

That should explicitly model position state and position shifts over a phrase.

## Non-goals for now

Do not spend more time on broad local penalty tuning unless tied to a specific failing example and test.

Do not treat human-like fingering as purely a rendering problem.

Do not treat audio-only output as ground truth.

Do not clone Soundslice or Songsterr UI yet.

Do not add large media fixtures to the repository.

Do not broaden scope to arbitrary video, YouTube, custom tunings, bass, or 7-string guitar yet.

## Suggested reading order for future chats

1. `docs/current_state.md`
2. `docs/audio_only_mvp.md`
3. `docs/roadmap.md`
4. Issue #93: audio-only limitation for human-playable TAB fingering
5. Recent PRs around candidate selection, playback, rendering, and high-fret penalties

## Current practical value

Even with the fingering ambiguity limitation, the current tool already reduces the effort of making a TAB draft.

The useful workflow is:

1. Upload short guitar audio.
2. Generate multiple candidates.
3. Use first-note and single-note hints where appropriate.
4. Preview the selected candidate's detected pitches.
5. Copy/download the closest candidate.
6. Manually correct fingering.

This workflow is valuable enough for private demos and early deployment planning, provided the output is framed as a draft that needs review.
