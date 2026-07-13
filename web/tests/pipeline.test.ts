import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { notesToRankedTabCandidates } from "../src/core/pipeline";
import { createNoteEvent, type NoteEvent } from "../src/core/schema";

interface NoteEventJson {
  readonly start: number;
  readonly end: number;
  readonly pitch_midi: number;
  readonly confidence: number;
  readonly source: string;
}

interface DecodeFixture {
  readonly input_notes: readonly NoteEventJson[];
  readonly decode_params: {
    readonly top_k: number;
    readonly first_position: string | null;
  };
  readonly expected_top_k: readonly {
    readonly rank: number;
    readonly total_score: number;
    readonly ascii_tab: string;
    readonly events: readonly {
      readonly start: number;
      readonly end: number;
      readonly pitch_midi: number;
      readonly string: number;
      readonly fret: number;
    }[];
  }[];
}

const fixtureDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../tests/fixtures/parity"
);

function noteFromJson(json: NoteEventJson): NoteEvent {
  return createNoteEvent(
    json.start,
    json.end,
    json.pitch_midi,
    json.confidence,
    json.source
  );
}

function loadDecodeFixture(fileName: string): DecodeFixture {
  return JSON.parse(readFileSync(resolve(fixtureDir, fileName), "utf-8")) as DecodeFixture;
}

describe("notesToRankedTabCandidates", () => {
  it("runs the top-k parity fixture through the pipeline entry", () => {
    const fixture = loadDecodeFixture("top_k_ascending_phrase.json");
    const candidates = notesToRankedTabCandidates(
      fixture.input_notes.map(noteFromJson),
      {
        minConfidence: null,
        minDuration: null,
        minPitch: null,
        maxPitch: null,
        topK: fixture.decode_params.top_k,
        firstPosition: fixture.decode_params.first_position
      }
    );

    expect(candidates).toHaveLength(fixture.expected_top_k.length);
    candidates.forEach((candidate, index) => {
      const expected = fixture.expected_top_k[index];
      expect(candidate.rank).toBe(expected.rank);
      expect(candidate.score).toBe(expected.total_score);
      expect(candidate.tab).toBe(expected.ascii_tab);
      expect(candidate.events).toEqual(
        expected.events.map((event, eventIndex) => ({
          index: eventIndex + 1,
          start: event.start,
          end: event.end,
          pitch_midi: event.pitch_midi,
          string: event.string,
          fret: event.fret
        }))
      );
    });
  });

  it("applies browser default filters and top-k default", () => {
    const candidates = notesToRankedTabCandidates([
      createNoteEvent(0, 0.2, 39, 0.9, "test"),
      createNoteEvent(0.2, 0.4, 40, 0.54, "test"),
      createNoteEvent(0.4, 0.6, 64, 0.8, "test"),
      createNoteEvent(0.6, 0.8, 89, 0.9, "test")
    ]);

    expect(candidates).toHaveLength(5);
    for (const candidate of candidates) {
      expect(candidate.events).toEqual([
        {
          index: 1,
          start: 0.4,
          end: 0.6,
          pitch_midi: 64,
          string: candidate.events[0].string,
          fret: candidate.events[0].fret
        }
      ]);
    }
  });

  it("can collapse near-simultaneous notes before decoding", () => {
    const candidates = notesToRankedTabCandidates(
      [
        createNoteEvent(0, 0.2, 52, 0.6, "test"),
        createNoteEvent(0.03, 0.23, 55, 0.9, "test"),
        createNoteEvent(0.2, 0.4, 57, 0.8, "test")
      ],
      { singleNote: true, minConfidence: null, minPitch: null, maxPitch: null }
    );

    expect(candidates[0].events.map((event) => event.pitch_midi)).toEqual([
      55,
      57
    ]);
  });

  it("propagates first-position parse errors", () => {
    expect(() =>
      notesToRankedTabCandidates([createNoteEvent(0, 0.2, 52, 0.8, "test")], {
        firstPosition: "not-a-position"
      })
    ).toThrow("first_position must use format");
  });
});
