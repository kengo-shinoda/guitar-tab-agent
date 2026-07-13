import { describe, expect, it } from "vitest";

import {
  createDecodedTabEvent,
  createNoteEvent,
  createStringFretCandidate,
  decodedTabEventToJson,
  noteEventFromJson,
  noteEventToJson,
  STANDARD_TUNING_MIDI,
  stringFretCandidateFromJson,
  stringFretCandidateToJson
} from "../src/core/schema";

describe("schema", () => {
  it("exposes standard tuning MIDI values", () => {
    expect(STANDARD_TUNING_MIDI).toEqual({
      1: 64,
      2: 59,
      3: 55,
      4: 50,
      5: 45,
      6: 40
    });
  });

  it("creates note events and maps Python JSON fields", () => {
    const event = noteEventFromJson({
      start: 1.0,
      end: 1.5,
      pitch_midi: 64,
      confidence: 0.75,
      source: "fixture"
    });

    expect(event).toEqual({
      start: 1.0,
      end: 1.5,
      pitchMidi: 64,
      confidence: 0.75,
      source: "fixture"
    });
    expect(noteEventToJson(event)).toEqual({
      start: 1.0,
      end: 1.5,
      pitch_midi: 64,
      confidence: 0.75,
      source: "fixture"
    });
  });

  it("uses Python's default note source", () => {
    expect(createNoteEvent(0, 0.25, 64, 1).source).toBe("unknown");
    expect(
      noteEventFromJson({
        start: 0,
        end: 0.25,
        pitch_midi: 64,
        confidence: 1
      }).source
    ).toBe("unknown");
  });

  it("rejects invalid note event values", () => {
    expect(() => createNoteEvent(-0.1, 1, 64, 1)).toThrow("start");
    expect(() => createNoteEvent(2, 1, 64, 1)).toThrow("end");
    expect(() => createNoteEvent(0, 1, 128, 1)).toThrow("pitch_midi");
    expect(() => createNoteEvent(0, 1, 64, 1.5)).toThrow("confidence");
    expect(() => createNoteEvent(0, 1, 64, 1, "")).toThrow("source");
  });

  it("creates string/fret candidates and maps Python JSON fields", () => {
    const candidate = createStringFretCandidate(2, 5, 64, undefined);

    expect(candidate).toEqual({ string: 2, fret: 5, pitchMidi: 64 });
    expect(
      stringFretCandidateFromJson({
        string: 2,
        fret: 5,
        pitch_midi: 64,
        confidence: null
      })
    ).toEqual(candidate);
    expect(stringFretCandidateToJson(candidate)).toEqual({
      string: 2,
      fret: 5,
      pitch_midi: 64,
      confidence: null
    });
  });

  it("rejects invalid string/fret candidate values", () => {
    expect(() => createStringFretCandidate(7, 0, 64)).toThrow("string");
    expect(() => createStringFretCandidate(1, -1, 64)).toThrow("fret");
    expect(() => createStringFretCandidate(1, 0, -1)).toThrow("pitch_midi");
    expect(() => createStringFretCandidate(1, 0, 64, 1.5)).toThrow(
      "confidence"
    );
  });

  it("creates decoded tab events and maps Python JSON fields", () => {
    const event = createDecodedTabEvent(0, 0.25, 1, 0, 64, 1);

    expect(event).toEqual({
      start: 0,
      end: 0.25,
      string: 1,
      fret: 0,
      pitchMidi: 64,
      confidence: 1
    });
    expect(decodedTabEventToJson(event)).toEqual({
      start: 0,
      end: 0.25,
      string: 1,
      fret: 0,
      pitch_midi: 64,
      confidence: 1
    });
  });

  it("rejects invalid decoded tab event values", () => {
    expect(() => createDecodedTabEvent(0.5, 0.25, 1, 0, 64, 1)).toThrow("end");
    expect(() => createDecodedTabEvent(0, 0.25, 0, 0, 64, 1)).toThrow(
      "string"
    );
    expect(() => createDecodedTabEvent(0, 0.25, 1, -1, 64, 1)).toThrow("fret");
    expect(() => createDecodedTabEvent(0, 0.25, 1, 0, 128, 1)).toThrow(
      "pitch_midi"
    );
    expect(() => createDecodedTabEvent(0, 0.25, 1, 0, 64, -0.1)).toThrow(
      "confidence"
    );
  });
});
