import { describe, expect, it } from "vitest";

import {
  DEFAULT_SINGLE_NOTE_ONSET_TOLERANCE,
  filterNoteEvents,
  selectSingleNoteByOnset,
  sortNoteEventsChronologically,
  validateNoteFilterThresholds
} from "../src/core/noteFiltering";
import { createNoteEvent, type NoteEvent } from "../src/core/schema";

function note(
  start: number,
  end: number,
  pitchMidi: number,
  confidence = 1.0,
  source = "test"
): NoteEvent {
  return createNoteEvent(start, end, pitchMidi, confidence, source);
}

describe("note filtering", () => {
  it("preserves all notes in input order when no thresholds are set", () => {
    const notes = [note(0.5, 0.75, 64, 0.2), note(0, 0.25, 40, 0.9)];

    expect(filterNoteEvents(notes)).toEqual(notes);
  });

  it("sorts chronologically with Python tie breaks", () => {
    const notes = [
      note(1.0, 1.25, 64),
      note(0.5, 0.75, 67),
      note(0.5, 0.7, 69),
      note(0.5, 0.7, 65)
    ];

    expect(sortNoteEventsChronologically(notes)).toEqual([
      notes[3],
      notes[2],
      notes[1],
      notes[0]
    ]);
  });

  it("filters by each threshold individually", () => {
    expect(
      filterNoteEvents([note(0, 0.25, 64, 0.54), note(0.5, 0.75, 65, 0.55)], {
        minConfidence: 0.55
      })
    ).toEqual([note(0.5, 0.75, 65, 0.55)]);

    expect(
      filterNoteEvents([note(0, 0.05, 64), note(0.5, 0.75, 65)], {
        minDuration: 0.1
      })
    ).toEqual([note(0.5, 0.75, 65)]);

    expect(
      filterNoteEvents([note(0, 0.25, 39), note(0.5, 0.75, 40)], {
        minPitch: 40
      })
    ).toEqual([note(0.5, 0.75, 40)]);

    expect(
      filterNoteEvents([note(0, 0.25, 88), note(0.5, 0.75, 89)], {
        maxPitch: 88
      })
    ).toEqual([note(0, 0.25, 88)]);
  });

  it("filters notes with null confidence when minConfidence is set", () => {
    const nullable = {
      start: 0,
      end: 0.25,
      pitchMidi: 64,
      confidence: null,
      source: "test"
    } as unknown as NoteEvent;

    expect(filterNoteEvents([nullable], { minConfidence: 0.55 })).toEqual([]);
  });

  it("uses inclusive pitch bounds and can return an empty result", () => {
    const notes = [
      note(0, 0.25, 39),
      note(0.5, 0.75, 40),
      note(1.0, 1.25, 88),
      note(1.5, 1.75, 89)
    ];

    expect(filterNoteEvents(notes, { minPitch: 40, maxPitch: 88 })).toEqual([
      notes[1],
      notes[2]
    ]);
    expect(filterNoteEvents(notes, { minPitch: 90 })).toEqual([]);
  });

  it("rejects invalid thresholds", () => {
    expect(() => validateNoteFilterThresholds({ minConfidence: 1.1 })).toThrow(
      "min_confidence"
    );
    expect(() => validateNoteFilterThresholds({ minDuration: -0.1 })).toThrow(
      "min_duration"
    );
    expect(() =>
      validateNoteFilterThresholds({ minPitch: 89, maxPitch: 88 })
    ).toThrow("min_pitch");
  });
});

describe("single-note onset selection", () => {
  it("uses Python's default onset tolerance", () => {
    expect(DEFAULT_SINGLE_NOTE_ONSET_TOLERANCE).toBe(0.05);
  });

  it("keeps the highest-confidence note for near-simultaneous onsets", () => {
    const notes = [
      note(0.01, 0.3, 67, 0.7, "later"),
      note(0, 0.25, 64, 0.9, "best"),
      note(0.02, 0.2, 69, 0.8, "other")
    ];

    expect(selectSingleNoteByOnset(notes)).toEqual([notes[1]]);
  });

  it("keeps the tolerance boundary in the same first-start anchored group", () => {
    const notes = [
      note(0, 0.2, 64, 0.5, "first"),
      note(0.05, 0.25, 65, 0.9, "boundary"),
      note(0.06, 0.3, 67, 0.8, "next")
    ];

    expect(selectSingleNoteByOnset(notes, 0.05)).toEqual([notes[1], notes[2]]);
  });

  it("does not update groupStart as the group grows", () => {
    const notes = [
      note(0, 0.2, 64, 0.5, "first"),
      note(0.04, 0.24, 65, 0.9, "within-first"),
      note(0.08, 0.28, 67, 0.8, "would-chain-if-rolling")
    ];

    expect(selectSingleNoteByOnset(notes, 0.05)).toEqual([notes[1], notes[2]]);
  });

  it("uses Python tie breaks including source string comparison", () => {
    const notes = [
      note(0, 0.2, 64, 0.9, "b-source"),
      note(0, 0.2, 64, 0.9, "a-source")
    ];

    expect(selectSingleNoteByOnset(notes)).toEqual([notes[1]]);
  });

  it("returns selected notes in chronological order", () => {
    const notes = [
      note(1.0, 1.2, 67, 0.8, "third"),
      note(0.0, 0.2, 64, 0.7, "first"),
      note(0.01, 0.18, 65, 0.9, "best-first"),
      note(0.5, 0.7, 66, 0.6, "second")
    ];

    expect(selectSingleNoteByOnset(notes)).toEqual([
      notes[2],
      notes[3],
      notes[0]
    ]);
  });

  it("rejects negative onset tolerance", () => {
    expect(() => selectSingleNoteByOnset([], -0.01)).toThrow(
      "onset_tolerance"
    );
  });
});
