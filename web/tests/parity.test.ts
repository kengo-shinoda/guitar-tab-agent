import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

import {
  decodeAudioNotes,
  decodeAudioNotesTopK,
  parseFingeringPosition
} from "../src/core/decoder";
import { renderAsciiTab } from "../src/core/asciiTab";
import {
  filterNoteEvents,
  selectSingleNoteByOnset,
  sortNoteEventsChronologically
} from "../src/core/noteFiltering";
import { createNoteEvent, type DecodedTabEvent, type NoteEvent } from "../src/core/schema";

interface NoteEventJson {
  readonly start: number;
  readonly end: number;
  readonly pitch_midi: number;
  readonly confidence: number;
  readonly source: string;
}

interface DecodedTabEventJson {
  readonly start: number;
  readonly end: number;
  readonly string: number;
  readonly fret: number;
  readonly pitch_midi: number;
  readonly confidence: number;
}

interface DecodeCandidateJson {
  readonly events: readonly DecodedTabEventJson[];
  readonly total_score: number;
  readonly rank: number;
  readonly ascii_tab: string;
}

interface DecodeFixture {
  readonly fixture_type: "decode";
  readonly name: string;
  readonly input_notes: readonly NoteEventJson[];
  readonly processed_notes: readonly NoteEventJson[];
  readonly single_note_grouping: { readonly onset_tolerance: number } | null;
  readonly decode_params: {
    readonly top_k: number;
    readonly first_position: string | null;
  };
  readonly expected_top_k: readonly DecodeCandidateJson[];
  readonly expected_single_best: {
    readonly events: readonly DecodedTabEventJson[];
    readonly ascii_tab: string;
  };
}

interface FilteringFixture {
  readonly fixture_type: "filtering";
  readonly name: string;
  readonly input_notes: readonly NoteEventJson[];
  readonly filter_params: {
    readonly min_confidence: number;
    readonly min_duration: number;
    readonly min_pitch: number;
    readonly max_pitch: number;
  };
  readonly expected_filtered_notes: readonly NoteEventJson[];
}

type ParityFixture = DecodeFixture | FilteringFixture;

const fixtureDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../tests/fixtures/parity"
);
const fixtureFiles = readdirSync(fixtureDir)
  .filter((name) => name.endsWith(".json"))
  .sort();
const toleranceUses = new Set<string>();

function noteFromJson(json: NoteEventJson): NoteEvent {
  return createNoteEvent(
    json.start,
    json.end,
    json.pitch_midi,
    json.confidence,
    json.source
  );
}

function noteToJson(note: NoteEvent): NoteEventJson {
  return {
    start: note.start,
    end: note.end,
    pitch_midi: note.pitchMidi,
    confidence: note.confidence,
    source: note.source
  };
}

function eventToJson(event: DecodedTabEvent): DecodedTabEventJson {
  return {
    start: event.start,
    end: event.end,
    string: event.string,
    fret: event.fret,
    pitch_midi: event.pitchMidi,
    confidence: event.confidence
  };
}

function expectNumberParity(
  actual: number,
  expected: number,
  fixtureName: string,
  fieldName: string
): void {
  if (Object.is(actual, expected)) {
    return;
  }
  const scale = Math.max(1, Math.abs(expected));
  if (Math.abs(actual - expected) <= scale * 1e-9) {
    toleranceUses.add(`${fixtureName}:${fieldName}`);
    return;
  }
  expect(actual, `${fixtureName}:${fieldName}`).toBe(expected);
}

function expectEventsParity(
  actual: readonly DecodedTabEvent[],
  expected: readonly DecodedTabEventJson[],
  fixtureName: string,
  label: string
): void {
  expect(actual.length, `${fixtureName}:${label}:length`).toBe(expected.length);
  actual.forEach((event, index) => {
    const actualJson = eventToJson(event);
    const expectedJson = expected[index];
    expect(
      {
        start: actualJson.start,
        end: actualJson.end,
        string: actualJson.string,
        fret: actualJson.fret,
        pitch_midi: actualJson.pitch_midi
      },
      `${fixtureName}:${label}:${index}`
    ).toEqual({
      start: expectedJson.start,
      end: expectedJson.end,
      string: expectedJson.string,
      fret: expectedJson.fret,
      pitch_midi: expectedJson.pitch_midi
    });
    expectNumberParity(
      actualJson.confidence,
      expectedJson.confidence,
      fixtureName,
      `${label}.${index}.confidence`
    );
  });
}

function loadFixture(fileName: string): ParityFixture {
  return JSON.parse(
    readFileSync(resolve(fixtureDir, fileName), "utf-8")
  ) as ParityFixture;
}

afterAll(() => {
  const neededTolerance = [...toleranceUses].sort();
  console.log(
    `TS parity float tolerance cases: ${
      neededTolerance.length === 0 ? "none" : neededTolerance.join(", ")
    }`
  );
});

describe("Python parity fixtures", () => {
  for (const fileName of fixtureFiles) {
    const fixture = loadFixture(fileName);

    it(`matches ${fixture.name}`, () => {
      const inputNotes = fixture.input_notes.map(noteFromJson);

      if (fixture.fixture_type === "filtering") {
        const filtered = filterNoteEvents(inputNotes, {
          minConfidence: fixture.filter_params.min_confidence,
          minDuration: fixture.filter_params.min_duration,
          minPitch: fixture.filter_params.min_pitch,
          maxPitch: fixture.filter_params.max_pitch
        });
        expect(filtered.map(noteToJson)).toEqual(fixture.expected_filtered_notes);
        return;
      }

      let processedNotes = inputNotes;
      if (fixture.single_note_grouping != null) {
        processedNotes = selectSingleNoteByOnset(
          processedNotes,
          fixture.single_note_grouping.onset_tolerance
        );
      }
      processedNotes = sortNoteEventsChronologically(processedNotes);
      expect(processedNotes.map(noteToJson)).toEqual(fixture.processed_notes);

      const firstPosition =
        fixture.decode_params.first_position == null
          ? null
          : parseFingeringPosition(fixture.decode_params.first_position);
      const singleBest = decodeAudioNotes(processedNotes, { firstPosition });
      expectEventsParity(
        singleBest,
        fixture.expected_single_best.events,
        fixture.name,
        "single_best"
      );
      expect(renderAsciiTab(singleBest), `${fixture.name}:single_best.ascii_tab`).toBe(
        fixture.expected_single_best.ascii_tab
      );

      const candidates = decodeAudioNotesTopK(processedNotes, {
        topK: fixture.decode_params.top_k,
        firstPosition
      });
      expect(candidates.length, `${fixture.name}:top_k:length`).toBe(
        fixture.expected_top_k.length
      );
      candidates.forEach((candidate, index) => {
        const expected = fixture.expected_top_k[index];
        expect(candidate.rank, `${fixture.name}:top_k.${index}.rank`).toBe(
          expected.rank
        );
        expectEventsParity(
          candidate.events,
          expected.events,
          fixture.name,
          `top_k.${index}`
        );
        expectNumberParity(
          candidate.totalScore,
          expected.total_score,
          fixture.name,
          `top_k.${index}.total_score`
        );
        expect(
          renderAsciiTab(candidate.events),
          `${fixture.name}:top_k.${index}.ascii_tab`
        ).toBe(expected.ascii_tab);
      });
    });
  }
});
