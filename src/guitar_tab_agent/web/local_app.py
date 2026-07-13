"""Minimal stdlib local web UI for the audio-only MVP."""

from __future__ import annotations

import html
import json
import tempfile
import webbrowser
from collections.abc import Callable
from dataclasses import dataclass
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from guitar_tab_agent.audio.basic_pitch_adapter import BasicPitchUnavailableError
from guitar_tab_agent.fusion.simple_decoder import (
    FingeringPosition,
    parse_fingering_position,
)
from guitar_tab_agent.schema import DecodedTabEvent
from guitar_tab_agent.tab.ascii_tab import render_ascii_tab
from guitar_tab_agent.workflows import (
    RenderedTabCandidate,
    transcribe_audio_file_to_ascii_tab,
    transcribe_audio_file_to_ascii_tab_candidates,
)


DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765
MAX_UPLOAD_BYTES = 50 * 1024 * 1024
DEFAULT_TOP_K_CANDIDATES = 5

AudioToTabWorkflow = Callable[..., str]
AudioToTabCandidatesWorkflow = Callable[..., tuple[RenderedTabCandidate, ...]]


@dataclass(frozen=True)
class AudioToTabWebOptions:
    """Optional audio filtering thresholds exposed by the local web UI."""

    min_confidence: float | None = None
    min_duration: float | None = None
    min_pitch: int | None = None
    max_pitch: int | None = None
    first_position: FingeringPosition | None = None
    single_note: bool = False


def _first_query_value(
    query: dict[str, list[str]],
    key: str,
) -> str | None:
    values = query.get(key)
    if not values:
        return None
    value = values[0].strip()
    return value or None


def _optional_float(query: dict[str, list[str]], key: str) -> float | None:
    value = _first_query_value(query, key)
    return None if value is None else float(value)


def _optional_int(query: dict[str, list[str]], key: str) -> int | None:
    value = _first_query_value(query, key)
    return None if value is None else int(value)


def _optional_bool(query: dict[str, list[str]], key: str) -> bool:
    value = _first_query_value(query, key)
    return value is not None and value.lower() in {"1", "true", "on", "yes"}


def parse_audio_to_tab_options(query_string: str) -> AudioToTabWebOptions:
    """Parse web query parameters into workflow filter options."""

    query = parse_qs(query_string, keep_blank_values=True)
    first_position_value = _first_query_value(query, "first_position")
    return AudioToTabWebOptions(
        min_confidence=_optional_float(query, "min_confidence"),
        min_duration=_optional_float(query, "min_duration"),
        min_pitch=_optional_int(query, "min_pitch"),
        max_pitch=_optional_int(query, "max_pitch"),
        first_position=(
            parse_fingering_position(first_position_value)
            if first_position_value is not None
            else None
        ),
        single_note=_optional_bool(query, "single_note"),
    )


def generate_tab_from_upload(
    audio_bytes: bytes,
    *,
    filename: str,
    options: AudioToTabWebOptions,
    workflow: AudioToTabWorkflow = transcribe_audio_file_to_ascii_tab,
) -> str:
    """Persist uploaded bytes briefly and run the existing audio-to-TAB path."""

    if not audio_bytes:
        raise ValueError("audio upload is empty")

    suffix = Path(filename).suffix or ".wav"
    with tempfile.TemporaryDirectory(prefix="guitar-tab-agent-web-") as tmpdir:
        audio_path = Path(tmpdir) / f"upload{suffix}"
        audio_path.write_bytes(audio_bytes)
        return workflow(
            audio_path,
            min_confidence=options.min_confidence,
            min_duration=options.min_duration,
            min_pitch=options.min_pitch,
            max_pitch=options.max_pitch,
            first_position=options.first_position,
            single_note=options.single_note,
        )


def _event_payload(index: int, event: DecodedTabEvent) -> dict[str, object]:
    return {
        "index": index,
        "start": event.start,
        "end": event.end,
        "pitch_midi": event.pitch_midi,
        "string": event.string,
        "fret": event.fret,
    }


def _candidate_payload(candidate: RenderedTabCandidate) -> dict[str, object]:
    return {
        "rank": candidate.rank,
        "score": candidate.score,
        "tab": candidate.tab,
        "events": [
            _event_payload(index, event)
            for index, event in enumerate(candidate.events, start=1)
        ],
    }


def generate_tab_response_from_upload(
    audio_bytes: bytes,
    *,
    filename: str,
    options: AudioToTabWebOptions,
    top_k: int = DEFAULT_TOP_K_CANDIDATES,
    workflow: AudioToTabCandidatesWorkflow = transcribe_audio_file_to_ascii_tab_candidates,
) -> dict[str, object]:
    """Run the top-k audio-to-TAB path and return a web response payload."""

    if not audio_bytes:
        raise ValueError("audio upload is empty")
    if top_k <= 0:
        raise ValueError("top_k must be positive")

    suffix = Path(filename).suffix or ".wav"
    with tempfile.TemporaryDirectory(prefix="guitar-tab-agent-web-") as tmpdir:
        audio_path = Path(tmpdir) / f"upload{suffix}"
        audio_path.write_bytes(audio_bytes)
        candidates = workflow(
            audio_path,
            top_k=top_k,
            min_confidence=options.min_confidence,
            min_duration=options.min_duration,
            min_pitch=options.min_pitch,
            max_pitch=options.max_pitch,
            first_position=options.first_position,
            single_note=options.single_note,
        )

    candidate_payloads = [_candidate_payload(candidate) for candidate in candidates]
    tab = candidate_payloads[0]["tab"] if candidate_payloads else render_ascii_tab([])
    return {
        "tab": tab,
        "candidates": candidate_payloads,
    }


def error_response_for_exception(exc: Exception) -> tuple[HTTPStatus, dict[str, str]]:
    """Return a readable JSON error response for local UI failures."""

    if isinstance(exc, BasicPitchUnavailableError):
        return HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(exc)}
    if isinstance(exc, ValueError):
        return HTTPStatus.BAD_REQUEST, {"error": str(exc)}
    return HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"unexpected error: {exc}"}


def render_index_html() -> str:
    """Render the single-page local UI."""

    limitation = (
        "Output is a playable, reviewable TAB draft (development/regression UI; "
        "the browser app under web/ is the primary user-facing UI), not exact "
        "ground truth fingering."
    )
    escaped_limitation = html.escape(limitation)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>guitar-tab-agent local web UI</title>
  <style>
    :root {{
      --app-bg: #F5F7FA;
      --main-surface: #FFFFFF;
      --sub-surface: #EEF2F6;
      --floating-surface: #FFFFFF;
      --text: #15181D;
      --text-secondary: #667085;
      --border: #D9E0E8;
      --primary: #2563EB;
      --primary-hover: #1D4ED8;
      --accent: #0F9F92;
      --error: #DC2626;
      --success: #15803D;
      --paper-surface: #FFFFFF;
      --paper-text: #15181D;
      --paper-line: #667085;
      --paper-fret: #C9D2DD;
      --paper-fret-strong: #98A2B3;
      --paper-strong: #15181D;
      --paper-accent: #0F9F92;
      --shadow-card: 0 1px 2px rgb(16 24 40 / 0.05);
      color-scheme: light dark;
    }}
    @media (prefers-color-scheme: dark) {{
      :root {{
        --app-bg: #0E1116;
        --main-surface: #171B22;
        --sub-surface: #202630;
        --floating-surface: #202630;
        --text: #F4F6F8;
        --text-secondary: #9AA5B3;
        --border: #303946;
        --primary: #60A5FA;
        --primary-hover: #93C5FD;
        --accent: #2DD4BF;
        --error: #F87171;
        --success: #4ADE80;
        --paper-surface: #F5F7FA;
        --paper-text: #15181D;
      }}
    }}
    [hidden] {{
      display: none !important;
    }}
    * {{
      box-sizing: border-box;
    }}
    body {{
      background: var(--app-bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
        "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", "Helvetica Neue", Arial,
        sans-serif;
      font-size: 14px;
      line-height: 1.5;
      margin: 0 auto;
      max-width: min(100rem, calc(100vw - 2rem));
      padding: 28px 24px 40px;
    }}
    h1 {{
      font-size: clamp(20px, 3vw, 24px);
      font-weight: 650;
      letter-spacing: 0;
      line-height: 1.2;
      margin: 0;
    }}
    h2 {{
      font-size: 16px;
      font-weight: 600;
      letter-spacing: 0;
      line-height: 1.3;
      margin: 0 0 12px;
    }}
    label {{
      color: var(--text);
      display: block;
      font-weight: 600;
    }}
    input {{
      background: var(--main-surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font: inherit;
      margin-top: 6px;
      max-width: 24rem;
      min-height: 40px;
      padding: 8px 10px;
      width: 100%;
    }}
    input[type="checkbox"] {{
      accent-color: var(--primary);
      min-height: 0;
      width: auto;
    }}
    #audio-file {{
      border: 0;
      clip: rect(0 0 0 0);
      clip-path: inset(50%);
      height: 1px;
      margin: -1px;
      overflow: hidden;
      padding: 0;
      position: absolute;
      white-space: nowrap;
      width: 1px;
    }}
    input:focus-visible,
    button:focus-visible,
    summary:focus-visible {{
      outline: 3px solid color-mix(in srgb, var(--primary) 35%, transparent);
      outline-offset: 2px;
    }}
    button {{
      border: 1px solid var(--border);
      border-radius: 8px;
      cursor: pointer;
      font: inherit;
      font-weight: 600;
      min-height: 40px;
      padding: 8px 14px;
    }}
    button:disabled {{
      cursor: not-allowed;
      opacity: 0.55;
    }}
    .button-primary {{
      background: var(--primary);
      border-color: var(--primary);
      color: #ffffff;
    }}
    .button-primary:hover:not(:disabled),
    .file-picker-label:hover {{
      background: var(--primary-hover);
      border-color: var(--primary-hover);
    }}
    .button-outline {{
      background: transparent;
      border-color: var(--primary);
      color: var(--primary);
    }}
    .button-secondary {{
      background: var(--main-surface);
      color: var(--text);
    }}
    .page-header {{
      margin-bottom: 24px;
    }}
    .muted {{
      color: var(--text-secondary);
      font-size: 12px;
      margin: 6px 0 0;
    }}
    .panel {{
      background: var(--main-surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow-card);
      margin-top: 24px;
      padding: 20px;
    }}
    .upload-card {{
      margin-top: 0;
    }}
    .drop-zone {{
      align-items: center;
      background: var(--sub-surface);
      border: 1px dashed var(--border);
      border-radius: 16px;
      display: grid;
      gap: 10px;
      justify-items: center;
      padding: 28px 20px;
      text-align: center;
      transition: border-color 120ms ease, background-color 120ms ease;
    }}
    .drop-zone.is-dragover {{
      border-color: var(--primary);
      background: color-mix(in srgb, var(--primary) 8%, var(--sub-surface));
    }}
    .file-picker-label {{
      background: var(--primary);
      border: 1px solid var(--primary);
      border-radius: 8px;
      color: #ffffff;
      cursor: pointer;
      display: inline-flex;
      font-weight: 600;
      justify-content: center;
      min-height: 40px;
      padding: 8px 14px;
    }}
    #audio-file:focus-visible + .file-picker-label {{
      outline: 3px solid color-mix(in srgb, var(--primary) 35%, transparent);
      outline-offset: 2px;
    }}
    .upload-hint {{
      color: var(--text-secondary);
      font-size: 14px;
      margin: 0;
    }}
    .filename {{
      color: var(--text);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      margin: 0;
      min-height: 18px;
    }}
    .form-actions {{
      margin-top: 16px;
    }}
    details.panel {{
      padding: 0;
    }}
    details > summary {{
      cursor: pointer;
      font-size: 15px;
      font-weight: 600;
      list-style-position: inside;
      padding: 16px 20px;
    }}
    .advanced-grid {{
      border-top: 1px solid var(--border);
      display: grid;
      gap: 16px;
      padding: 20px;
    }}
    .checkbox-label {{
      align-items: center;
      display: flex;
      gap: 10px;
      margin-top: 22px;
    }}
    .checkbox-label input {{
      margin: 0;
    }}
    .status-line {{
      color: var(--text-secondary);
      font-size: 14px;
      margin: 16px 0 0;
      min-height: 21px;
    }}
    .error {{
      color: var(--error);
      font-weight: 600;
    }}
    .success {{
      color: var(--success);
      font-weight: 600;
    }}
    .toolbar {{
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 24px;
    }}
    #fretboard-section {{
      margin-top: 24px;
    }}
    .fretboard-frame {{
      background: var(--paper-surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow-x: auto;
      padding: 14px;
    }}
    #fretboard-svg {{
      background: var(--paper-surface);
      color: var(--paper-text);
      display: block;
      max-width: 100%;
    }}
    pre {{
      background: var(--paper-surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      color: var(--paper-text);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,
        "Liberation Mono", monospace;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      line-height: 1.55;
      max-width: 100%;
      overflow-x: auto;
      padding: 1rem;
      width: 240ch;
      white-space: pre;
    }}
    #tab-output {{
      margin-top: 24px;
    }}
    #candidate-section {{
      margin-top: 24px;
    }}
    #candidate-list {{
      display: grid;
      gap: 12px;
    }}
    .candidate-option {{
      background: var(--main-surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow-card);
      cursor: pointer;
      display: grid;
      gap: 10px;
      padding: 16px;
    }}
    .candidate-option:has(input:checked) {{
      border-color: var(--primary);
    }}
    .candidate-radio {{
      height: 1px;
      opacity: 0;
      position: absolute;
      width: 1px;
    }}
    .candidate-title {{
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: space-between;
    }}
    .candidate-rank {{
      font-weight: 600;
    }}
    .candidate-score {{
      color: var(--text-secondary);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }}
    .candidate-option pre {{
      border-radius: 8px;
      margin: 0;
    }}
    .fretboard-string {{
      stroke: var(--paper-line);
      stroke-width: 1;
    }}
    .fretboard-fret {{
      stroke: var(--paper-fret);
      stroke-width: 1;
    }}
    .fretboard-fret.is-octave {{
      stroke: var(--paper-fret-strong);
      stroke-width: 1.5;
    }}
    .fretboard-nut {{
      stroke: var(--paper-strong);
      stroke-width: 4;
    }}
    .fretboard-marker {{
      fill: var(--paper-fret);
    }}
    .fretboard-marker.is-octave {{
      fill: var(--paper-fret-strong);
    }}
    .fretboard-dot {{
      fill: var(--paper-line);
      opacity: 0.82;
      stroke: var(--paper-strong);
      stroke-width: 1;
      transition: fill 120ms ease, opacity 120ms ease;
    }}
    .fretboard-dot.active {{
      fill: var(--paper-accent);
      opacity: 1;
      stroke: var(--paper-accent);
    }}
    @media (min-width: 760px) {{
      .advanced-grid {{
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }}
    }}
  </style>
</head>
<body>
  <header class="page-header">
    <h1>guitar-tab-agent</h1>
    <p class="muted">{escaped_limitation}</p>
  </header>
  <form id="tab-form">
    <section class="panel upload-card" aria-labelledby="upload-title">
      <h2 id="upload-title">Audio upload</h2>
      <div id="drop-zone" class="drop-zone">
        <input id="audio-file" name="audio" type="file" accept="audio/*" required>
        <label class="file-picker-label" for="audio-file">Choose audio file</label>
        <p class="upload-hint">or drag &amp; drop</p>
        <span id="selected-file-name" class="filename" aria-live="polite">No file selected</span>
        <p class="muted">Accepted input: short, clean, mostly single-note guitar audio.</p>
        <p class="muted">Audio is processed locally and never leaves your machine.</p>
      </div>
      <div class="form-actions">
        <button class="button-primary" type="submit">Generate</button>
      </div>
    </section>
    <details id="advanced-settings" class="panel">
      <summary>Advanced settings</summary>
      <div class="advanced-grid">
        <label>Minimum confidence
          <input id="min-confidence" name="min_confidence" type="number" min="0" max="1" step="0.01" value="0.55">
        </label>
        <label>Minimum duration, seconds
          <input id="min-duration" name="min_duration" type="number" min="0" step="0.01" placeholder="optional">
        </label>
        <label>Minimum MIDI pitch
          <input id="min-pitch" name="min_pitch" type="number" min="0" max="127" step="1" placeholder="40">
        </label>
        <label>Maximum MIDI pitch
          <input id="max-pitch" name="max_pitch" type="number" min="0" max="127" step="1" placeholder="88">
        </label>
        <label>Optional first-note position hint
          <input id="first-position" name="first_position" type="text" placeholder="5s-0f">
        </label>
        <label class="checkbox-label">
          <input id="single-note" name="single_note" type="checkbox" value="1">
          Single-note mode
        </label>
      </div>
    </details>
  </form>
  <p id="message" class="status-line" aria-live="polite"></p>
  <div id="tab-actions" class="toolbar" aria-label="TAB actions" hidden>
    <button id="play-tab" class="button-outline" type="button" disabled>Preview detected notes</button>
    <button id="stop-tab" class="button-secondary" type="button" disabled>Stop</button>
    <button id="copy-tab" class="button-secondary" type="button">Copy TAB</button>
    <button id="download-tab" class="button-secondary" type="button" disabled>Download TAB</button>
  </div>
  <section id="fretboard-section" hidden>
    <h2>Fretboard</h2>
    <div class="fretboard-frame">
      <svg id="fretboard-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fretboard positions for the selected candidate"></svg>
    </div>
  </section>
  <pre id="tab-output" aria-live="polite" hidden></pre>
  <section id="candidate-section" hidden>
    <h2>Candidate TABs</h2>
    <div id="candidate-list"></div>
  </section>
  <script>
    const form = document.getElementById("tab-form");
    const message = document.getElementById("message");
    const output = document.getElementById("tab-output");
    const tabActions = document.getElementById("tab-actions");
    const generateButton = form.querySelector('button[type="submit"]');
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("audio-file");
    const selectedFilename = document.getElementById("selected-file-name");
    const playButton = document.getElementById("play-tab");
    const stopButton = document.getElementById("stop-tab");
    const copyButton = document.getElementById("copy-tab");
    const downloadButton = document.getElementById("download-tab");
    const candidateSection = document.getElementById("candidate-section");
    const candidateList = document.getElementById("candidate-list");
    const fretboardSection = document.getElementById("fretboard-section");
    const fretboardSvg = document.getElementById("fretboard-svg");
    const downloadFilename = "guitar-tab-agent-tab.txt";
    let selectedTabText = "";
    let selectedCandidateEvents = [];
    let audioContext = null;
    let activeOscillators = [];
    let playbackTimers = [];

    const SVG_NS = "http://www.w3.org/2000/svg";
    const FRETBOARD_STRING_COUNT = 6;
    const FRETBOARD_DEFAULT_MAX_FRET = 15;
    const FRETBOARD_ABSOLUTE_MAX_FRET = 24;
    const FRETBOARD_SINGLE_MARKER_FRETS = [3, 5, 7, 9, 15, 17, 21];
    const FRETBOARD_DOUBLE_MARKER_FRETS = [12, 24];
    const FRETBOARD_LEFT_MARGIN = 12;
    const FRETBOARD_OPEN_LANE_WIDTH = 32;
    const FRETBOARD_FRET_WIDTH = 32;
    const FRETBOARD_RIGHT_MARGIN = 16;
    const FRETBOARD_TOP_MARGIN = 16;
    const FRETBOARD_BOTTOM_MARGIN = 16;
    const FRETBOARD_STRING_SPACING = 20;
    const FRETBOARD_DOT_RADIUS = 6;

    function updateSelectedFilename() {{
      selectedFilename.textContent = fileInput.files.length ? fileInput.files[0].name : "No file selected";
    }}

    function midiToFrequency(pitchMidi) {{
      return 440 * 2 ** ((pitchMidi - 69) / 12);
    }}

    function fretDotId(stringNumber, fret) {{
      return `fret-dot-${{stringNumber}}-${{fret}}`;
    }}

    function fretboardMaxFret(events) {{
      let maxFret = FRETBOARD_DEFAULT_MAX_FRET;
      for (const event of events) {{
        const fret = Number(event.fret);
        if (Number.isFinite(fret) && fret > maxFret) {{
          maxFret = Math.min(FRETBOARD_ABSOLUTE_MAX_FRET, fret);
        }}
      }}
      return maxFret;
    }}

    function fretboardStringY(stringNumber) {{
      return FRETBOARD_TOP_MARGIN + (stringNumber - 1) * FRETBOARD_STRING_SPACING;
    }}

    function fretboardNutX() {{
      return FRETBOARD_LEFT_MARGIN + FRETBOARD_OPEN_LANE_WIDTH;
    }}

    function fretboardOpenLaneX() {{
      return FRETBOARD_LEFT_MARGIN + FRETBOARD_OPEN_LANE_WIDTH / 2;
    }}

    function fretboardFretLineX(fret) {{
      return fretboardNutX() + fret * FRETBOARD_FRET_WIDTH;
    }}

    function fretboardDotX(fret) {{
      if (fret <= 0) {{
        return fretboardOpenLaneX();
      }}
      return fretboardNutX() + (fret - 0.5) * FRETBOARD_FRET_WIDTH;
    }}

    function createSvgElement(tag, attributes) {{
      const element = document.createElementNS(SVG_NS, tag);
      for (const [key, value] of Object.entries(attributes)) {{
        element.setAttribute(key, String(value));
      }}
      return element;
    }}

    function buildFretboard(maxFret) {{
      fretboardSvg.textContent = "";
      const bottomY = fretboardStringY(FRETBOARD_STRING_COUNT);
      const width = fretboardFretLineX(maxFret) + FRETBOARD_RIGHT_MARGIN;
      const height = bottomY + FRETBOARD_BOTTOM_MARGIN;
      fretboardSvg.setAttribute("viewBox", `0 0 ${{width}} ${{height}}`);
      fretboardSvg.setAttribute("width", String(width));
      fretboardSvg.setAttribute("height", String(height));

      for (let stringNumber = 1; stringNumber <= FRETBOARD_STRING_COUNT; stringNumber += 1) {{
        const y = fretboardStringY(stringNumber);
        fretboardSvg.appendChild(createSvgElement("line", {{
          class: "fretboard-string",
          x1: FRETBOARD_LEFT_MARGIN,
          y1: y,
          x2: width - FRETBOARD_RIGHT_MARGIN,
          y2: y,
        }}));
      }}

      for (let fret = 1; fret <= maxFret; fret += 1) {{
        const x = fretboardFretLineX(fret);
        fretboardSvg.appendChild(createSvgElement("line", {{
          class: fret === 12 ? "fretboard-fret is-octave" : "fretboard-fret",
          x1: x,
          y1: fretboardStringY(1),
          x2: x,
          y2: bottomY,
        }}));
      }}

      fretboardSvg.appendChild(createSvgElement("line", {{
        class: "fretboard-nut",
        x1: fretboardNutX(),
        y1: fretboardStringY(1),
        x2: fretboardNutX(),
        y2: bottomY,
      }}));

      const markerY = bottomY + 10;
      for (const fret of FRETBOARD_SINGLE_MARKER_FRETS) {{
        if (fret > maxFret) {{
          continue;
        }}
        fretboardSvg.appendChild(createSvgElement("circle", {{
          class: "fretboard-marker",
          cx: fretboardDotX(fret),
          cy: markerY,
          r: 2.5,
        }}));
      }}
      for (const fret of FRETBOARD_DOUBLE_MARKER_FRETS) {{
        if (fret > maxFret) {{
          continue;
        }}
        const cx = fretboardDotX(fret);
        fretboardSvg.appendChild(createSvgElement("circle", {{
          class: "fretboard-marker is-octave",
          cx: cx - 4,
          cy: markerY,
          r: 3,
        }}));
        fretboardSvg.appendChild(createSvgElement("circle", {{
          class: "fretboard-marker is-octave",
          cx: cx + 4,
          cy: markerY,
          r: 3,
        }}));
      }}
    }}

    function renderFretboardDots(events) {{
      const seen = new Set();
      for (const event of events) {{
        const stringNumber = Number(event.string);
        const fret = Number(event.fret);
        if (!Number.isFinite(stringNumber) || !Number.isFinite(fret)) {{
          continue;
        }}
        const id = fretDotId(stringNumber, fret);
        if (seen.has(id)) {{
          continue;
        }}
        seen.add(id);
        fretboardSvg.appendChild(createSvgElement("circle", {{
          class: "fretboard-dot",
          id,
          cx: fretboardDotX(fret),
          cy: fretboardStringY(stringNumber),
          r: FRETBOARD_DOT_RADIUS,
        }}));
      }}
    }}

    function renderFretboard(events) {{
      if (!events.length) {{
        fretboardSection.hidden = true;
        fretboardSvg.textContent = "";
        return;
      }}
      buildFretboard(fretboardMaxFret(events));
      renderFretboardDots(events);
      fretboardSection.hidden = false;
    }}

    function clearFretboardHighlights() {{
      const activeDots = fretboardSvg.querySelectorAll(".fretboard-dot.active");
      for (const dot of activeDots) {{
        dot.classList.remove("active");
      }}
    }}

    function scheduleFretboardHighlights(events, context, baseStart, scheduleStart) {{
      for (const event of events) {{
        const stringNumber = Number(event.string);
        const fret = Number(event.fret);
        const startSeconds = Number(event.start);
        const endSeconds = Number(event.end);
        if (
          !Number.isFinite(stringNumber) ||
          !Number.isFinite(fret) ||
          !Number.isFinite(startSeconds) ||
          !Number.isFinite(endSeconds)
        ) {{
          continue;
        }}
        const dot = document.getElementById(fretDotId(stringNumber, fret));
        if (!dot) {{
          continue;
        }}
        const noteStart = scheduleStart + Math.max(0, startSeconds - baseStart);
        const duration = Math.max(0.05, endSeconds - startSeconds);
        const noteEnd = noteStart + duration;
        const startDelayMs = Math.max(0, noteStart - context.currentTime) * 1000;
        const endDelayMs = Math.max(0, noteEnd - context.currentTime) * 1000;
        const highlightOnTimer = setTimeout(() => dot.classList.add("active"), startDelayMs);
        const highlightOffTimer = setTimeout(() => dot.classList.remove("active"), endDelayMs);
        playbackTimers.push(highlightOnTimer, highlightOffTimer);
      }}
    }}

    function stopPlayback() {{
      for (const timer of playbackTimers) {{
        clearTimeout(timer);
      }}
      playbackTimers = [];
      for (const oscillator of activeOscillators) {{
        try {{
          oscillator.stop();
        }} catch (error) {{
          // Oscillator may already have stopped.
        }}
        try {{
          oscillator.disconnect();
        }} catch (error) {{
          // Oscillator may already be disconnected.
        }}
      }}
      activeOscillators = [];
      clearFretboardHighlights();
      playButton.disabled = !selectedCandidateEvents.length;
      stopButton.disabled = true;
    }}

    function setSelectedCandidate(tabText, events) {{
      stopPlayback();
      selectedTabText = tabText || "";
      selectedCandidateEvents = Array.isArray(events) ? events : [];
      output.textContent = selectedTabText;
      const hasSelectedTab = Boolean(selectedTabText);
      tabActions.hidden = !hasSelectedTab;
      output.hidden = !hasSelectedTab;
      downloadButton.disabled = !selectedTabText;
      playButton.disabled = !selectedCandidateEvents.length;
      stopButton.disabled = true;
      renderFretboard(selectedCandidateEvents);
    }}

    function renderCandidates(candidates) {{
      candidateList.textContent = "";
      candidateSection.hidden = !candidates.length;
      for (const candidate of candidates) {{
        const label = document.createElement("label");
        label.className = "candidate-option";

        const input = document.createElement("input");
        input.type = "radio";
        input.className = "candidate-radio";
        input.name = "tab-candidate";
        input.value = String(candidate.rank);
        input.checked = candidate.rank === 1;
        input.addEventListener("change", () => setSelectedCandidate(candidate.tab, candidate.events));

        const title = document.createElement("span");
        title.className = "candidate-title";

        const rank = document.createElement("span");
        rank.className = "candidate-rank";
        rank.textContent = `Candidate ${{candidate.rank}}`;

        const score = document.createElement("span");
        score.className = "candidate-score";
        score.textContent = `score ${{Number(candidate.score).toFixed(3)}}`;

        const preview = document.createElement("pre");
        preview.textContent = candidate.tab;

        title.appendChild(rank);
        title.appendChild(score);
        label.appendChild(input);
        label.appendChild(title);
        label.appendChild(preview);
        candidateList.appendChild(label);
      }}
    }}

    fileInput.addEventListener("change", updateSelectedFilename);

    dropZone.addEventListener("dragover", (event) => {{
      event.preventDefault();
      dropZone.classList.add("is-dragover");
    }});

    dropZone.addEventListener("dragleave", () => {{
      dropZone.classList.remove("is-dragover");
    }});

    dropZone.addEventListener("drop", (event) => {{
      event.preventDefault();
      dropZone.classList.remove("is-dragover");
      if (event.dataTransfer.files.length) {{
        fileInput.files = event.dataTransfer.files;
        updateSelectedFilename();
      }}
    }});

    form.addEventListener("submit", async (event) => {{
      event.preventDefault();
      message.textContent = "";
      message.classList.remove("error", "success");
      setSelectedCandidate("", []);
      renderCandidates([]);

      const file = fileInput.files[0];
      if (!file) {{
        message.classList.add("error");
        message.textContent = "Choose an audio file first.";
        return;
      }}

      const params = new URLSearchParams();
      for (const id of ["min-confidence", "min-duration", "min-pitch", "max-pitch", "first-position"]) {{
        const input = document.getElementById(id);
        if (input.value) {{
          params.set(input.name, input.value);
        }}
      }}
      const singleNoteInput = document.getElementById("single-note");
      if (singleNoteInput.checked) {{
        params.set(singleNoteInput.name, singleNoteInput.value);
      }}

      message.textContent = "Analyzing audio...";
      generateButton.disabled = true;
      try {{
        const response = await fetch(`/generate?${{params.toString()}}`, {{
          method: "POST",
          headers: {{
            "Content-Type": file.type || "application/octet-stream",
            "X-Filename": file.name,
          }},
          body: file,
        }});
        const payload = await response.json();
        if (!response.ok) {{
          message.classList.add("error");
          message.textContent = payload.error || "Failed to generate TAB.";
          return;
        }}
        message.textContent = "";
        const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
        renderCandidates(candidates);
        setSelectedCandidate(payload.tab, candidates[0] ? candidates[0].events : []);
      }} catch (error) {{
        message.classList.add("error");
        message.textContent = "Failed to generate TAB.";
      }} finally {{
        generateButton.disabled = false;
      }}
    }});

    playButton.addEventListener("click", async () => {{
      if (!selectedCandidateEvents.length) {{
        return;
      }}
      stopPlayback();
      audioContext = audioContext || new AudioContext();
      if (audioContext.state === "suspended") {{
        await audioContext.resume();
      }}

      const starts = selectedCandidateEvents.map((event) => Number(event.start)).filter(Number.isFinite);
      const baseStart = starts.length ? Math.min(...starts) : 0;
      const scheduleStart = audioContext.currentTime + 0.05;
      let latestEnd = scheduleStart;

      scheduleFretboardHighlights(selectedCandidateEvents, audioContext, baseStart, scheduleStart);

      for (const event of selectedCandidateEvents) {{
        const pitchMidi = Number(event.pitch_midi);
        const startSeconds = Number(event.start);
        const endSeconds = Number(event.end);
        if (!Number.isFinite(pitchMidi) || !Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {{
          continue;
        }}

        const noteStart = scheduleStart + Math.max(0, startSeconds - baseStart);
        const duration = Math.max(0.05, endSeconds - startSeconds);
        const noteEnd = noteStart + duration;
        const releaseStart = Math.max(noteStart + 0.01, noteEnd - 0.02);
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(midiToFrequency(pitchMidi), noteStart);
        gain.gain.setValueAtTime(0.0001, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.08, noteStart + 0.01);
        gain.gain.setValueAtTime(0.08, releaseStart);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(noteStart);
        oscillator.stop(noteEnd + 0.01);
        oscillator.addEventListener("ended", () => {{
          try {{
            oscillator.disconnect();
            gain.disconnect();
          }} catch (error) {{
            // Nodes may already be disconnected after Stop.
          }}
        }});
        activeOscillators.push(oscillator);
        latestEnd = Math.max(latestEnd, noteEnd);
      }}

      playButton.disabled = true;
      stopButton.disabled = false;
      const resetTimer = setTimeout(() => {{
        activeOscillators = [];
        playButton.disabled = !selectedCandidateEvents.length;
        stopButton.disabled = true;
      }}, Math.max(0, latestEnd - audioContext.currentTime) * 1000 + 50);
      playbackTimers.push(resetTimer);
    }});

    stopButton.addEventListener("click", stopPlayback);

    copyButton.addEventListener("click", async () => {{
      if (selectedTabText) {{
        await navigator.clipboard.writeText(selectedTabText);
      }}
    }});

    downloadButton.addEventListener("click", () => {{
      if (!selectedTabText) {{
        return;
      }}
      const blob = new Blob([selectedTabText], {{ type: "text/plain;charset=utf-8" }});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }});
  </script>
</body>
</html>
"""


def create_handler_class(
    *,
    candidates_workflow: AudioToTabCandidatesWorkflow = transcribe_audio_file_to_ascii_tab_candidates,
) -> type[BaseHTTPRequestHandler]:
    """Create a local request handler with an injectable workflow for tests."""

    class LocalWebHandler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path != "/":
                self._write_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
                return
            self._write_html(render_index_html())

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path != "/generate":
                self._write_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
                return

            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0:
                    raise ValueError("audio upload is empty")
                if length > MAX_UPLOAD_BYTES:
                    raise ValueError("audio upload is too large")

                audio_bytes = self.rfile.read(length)
                options = parse_audio_to_tab_options(parsed.query)
                filename = self.headers.get("X-Filename", "upload.wav")
                payload = generate_tab_response_from_upload(
                    audio_bytes,
                    filename=filename,
                    options=options,
                    workflow=candidates_workflow,
                )
            except Exception as exc:  # noqa: BLE001 - local UI returns readable errors.
                status, payload = error_response_for_exception(exc)
                self._write_json(status, payload)
                return

            self._write_json(HTTPStatus.OK, payload)

        def log_message(self, format: str, *args: Any) -> None:
            return

        def _write_html(self, content: str) -> None:
            body = content.encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _write_json(self, status: HTTPStatus, payload: dict[str, object]) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    return LocalWebHandler


def run_local_web_ui(
    *,
    host: str = DEFAULT_HOST,
    port: int = DEFAULT_PORT,
    open_browser: bool = False,
) -> None:
    """Run the local web UI until interrupted."""

    server = ThreadingHTTPServer((host, port), create_handler_class())
    url = f"http://{host}:{server.server_port}/"
    print(f"Local web UI running at {url}")
    if open_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping local web UI.")
    finally:
        server.server_close()


__all__ = [
    "AudioToTabWebOptions",
    "DEFAULT_HOST",
    "DEFAULT_PORT",
    "DEFAULT_TOP_K_CANDIDATES",
    "MAX_UPLOAD_BYTES",
    "create_handler_class",
    "error_response_for_exception",
    "generate_tab_from_upload",
    "generate_tab_response_from_upload",
    "parse_audio_to_tab_options",
    "render_index_html",
    "run_local_web_ui",
]
