"""Generate Python/TypeScript parity fixtures for browser-core ports."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from guitar_tab_agent.audio.note_filtering import (
    filter_note_events,
    select_single_note_by_onset,
    sort_note_events_chronologically,
)
from guitar_tab_agent.fusion.simple_decoder import (
    FingeringPosition,
    decode_audio_notes,
    decode_audio_notes_top_k,
    parse_fingering_position,
)
from guitar_tab_agent.schema import DecodedTabEvent, NoteEvent
from guitar_tab_agent.tab.ascii_tab import render_ascii_tab


DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parent


def note(
    start: float,
    pitch_midi: int,
    *,
    end: float | None = None,
    confidence: float = 1.0,
    source: str = "fixture",
) -> NoteEvent:
    return NoteEvent(
        start=start,
        end=start + 0.25 if end is None else end,
        pitch_midi=pitch_midi,
        confidence=confidence,
        source=source,
    )


def note_json(event: NoteEvent) -> dict[str, Any]:
    return {
        "start": event.start,
        "end": event.end,
        "pitch_midi": event.pitch_midi,
        "confidence": event.confidence,
        "source": event.source,
    }


def decoded_event_json(event: DecodedTabEvent) -> dict[str, Any]:
    return {
        "start": event.start,
        "end": event.end,
        "string": event.string,
        "fret": event.fret,
        "pitch_midi": event.pitch_midi,
        "confidence": event.confidence,
    }


def candidate_json(candidate: Any) -> dict[str, Any]:
    return {
        "events": [decoded_event_json(event) for event in candidate.events],
        "total_score": candidate.total_score,
        "rank": candidate.rank,
        "ascii_tab": render_ascii_tab(candidate.events),
    }


def first_position_json(first_position: FingeringPosition | None) -> str | None:
    if first_position is None:
        return None
    return f"{first_position.string}s-{first_position.fret}f"


def processed_notes(
    notes: list[NoteEvent],
    *,
    filter_params: dict[str, Any] | None = None,
    grouping_params: dict[str, Any] | None = None,
) -> list[NoteEvent]:
    filtered = (
        filter_note_events(notes, **filter_params) if filter_params is not None else notes
    )
    grouped = (
        select_single_note_by_onset(filtered, **grouping_params)
        if grouping_params is not None
        else filtered
    )
    return sort_note_events_chronologically(grouped)


def decode_fixture(
    *,
    name: str,
    notes: list[NoteEvent],
    top_k: int = 3,
    first_position: FingeringPosition | None = None,
    grouping_params: dict[str, Any] | None = None,
) -> tuple[str, dict[str, Any]]:
    selected_notes = processed_notes(notes, grouping_params=grouping_params)
    candidates = decode_audio_notes_top_k(
        selected_notes,
        top_k=top_k,
        first_position=first_position,
    )
    single_best_events = decode_audio_notes(
        selected_notes,
        first_position=first_position,
    )
    data: dict[str, Any] = {
        "fixture_type": "decode",
        "name": name,
        "input_notes": [note_json(event) for event in notes],
        "processed_notes": [note_json(event) for event in selected_notes],
        "single_note_grouping": grouping_params,
        "decode_params": {
            "top_k": top_k,
            "first_position": first_position_json(first_position),
        },
        "expected_top_k": [candidate_json(candidate) for candidate in candidates],
        "expected_single_best": {
            "events": [decoded_event_json(event) for event in single_best_events],
            "ascii_tab": render_ascii_tab(single_best_events),
        },
    }
    return name, data


def filtering_fixture() -> tuple[str, dict[str, Any]]:
    name = "filtering_mixed_confidence"
    notes = [
        note(0.0, 40, confidence=0.54, source="low-confidence"),
        note(0.25, 45, end=0.28, confidence=0.90, source="too-short"),
        note(0.5, 39, confidence=0.95, source="too-low"),
        note(0.75, 89, confidence=0.95, source="too-high"),
        note(1.0, 52, confidence=0.55, source="keep-boundary"),
        note(1.25, 64, confidence=0.88, source="keep-high"),
    ]
    filter_params = {
        "min_confidence": 0.55,
        "min_duration": 0.1,
        "min_pitch": 40,
        "max_pitch": 88,
    }
    expected = filter_note_events(notes, **filter_params)
    return name, {
        "fixture_type": "filtering",
        "name": name,
        "input_notes": [note_json(event) for event in notes],
        "filter_params": filter_params,
        "expected_filtered_notes": [note_json(event) for event in expected],
    }


def build_fixtures() -> dict[str, dict[str, Any]]:
    fragment = [52, 55, 57, 59, 62, 64]
    fragment_notes = [
        note(index * 0.25, pitch, confidence=0.96, source="ascending")
        for index, pitch in enumerate(fragment)
    ]
    fixtures = [
        decode_fixture(
            name="single_note_e3",
            notes=[note(0.0, 52, confidence=0.98, source="single-e3")],
            top_k=6,
        ),
        decode_fixture(name="ascending_phrase", notes=fragment_notes, top_k=3),
        decode_fixture(
            name="descending_phrase",
            notes=[
                note(index * 0.25, pitch, confidence=0.96, source="descending")
                for index, pitch in enumerate(reversed(fragment))
            ],
            top_k=3,
        ),
        decode_fixture(
            name="same_pitch_repeated_notes",
            notes=[
                note(0.0, 55, confidence=0.97, source="repeat-a"),
                note(0.25, 55, confidence=0.96, source="repeat-b"),
            ],
            top_k=5,
        ),
        decode_fixture(
            name="open_string_phrase",
            notes=[
                note(index * 0.25, pitch, confidence=0.95, source="open")
                for index, pitch in enumerate([40, 45, 50, 55, 59, 64])
            ],
            top_k=5,
        ),
        decode_fixture(
            name="twelfth_fret_phrase",
            notes=[
                note(index * 0.25, pitch, confidence=0.94, source="high")
                for index, pitch in enumerate([76, 78, 80])
            ],
            top_k=5,
        ),
        decode_fixture(
            name="non_first_string_very_high_fret",
            notes=[
                note(index * 0.25, pitch, confidence=0.93, source="very-high")
                for index, pitch in enumerate([80, 81])
            ],
            top_k=6,
        ),
        decode_fixture(
            name="near_simultaneous_grouped",
            notes=[
                note(0.0, 52, confidence=0.70, source="group-low"),
                note(0.02, 55, confidence=0.92, source="group-best"),
                note(0.5, 57, confidence=0.90, source="after-group"),
            ],
            top_k=4,
            grouping_params={"onset_tolerance": 0.05},
        ),
        decode_fixture(
            name="first_position_4s_2f",
            notes=fragment_notes,
            top_k=5,
            first_position=parse_fingering_position("4s-2f"),
        ),
        decode_fixture(
            name="first_position_3s_0f",
            notes=[
                note(0.0, 55, confidence=0.98, source="hint-open"),
                note(0.25, 57, confidence=0.97, source="hint-next"),
            ],
            top_k=5,
            first_position=parse_fingering_position("3s-0f"),
        ),
        decode_fixture(name="top_k_ascending_phrase", notes=fragment_notes, top_k=5),
        filtering_fixture(),
    ]
    return dict(fixtures)


def write_fixtures(output_dir: Path) -> list[Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for name, data in sorted(build_fixtures().items()):
        path = output_dir / f"{name}.json"
        path.write_text(
            json.dumps(data, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        written.append(path)
    return written


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory where parity JSON fixtures are written.",
    )
    args = parser.parse_args()
    for path in write_fixtures(args.output_dir):
        print(path)


if __name__ == "__main__":
    main()
