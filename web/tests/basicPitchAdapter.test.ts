import { describe, expect, it } from "vitest";

import { normalizeBasicPitchNoteEvents } from "../src/audio/basicPitchAdapter";

describe("normalizeBasicPitchNoteEvents", () => {
  it("maps Basic Pitch note times and amplitude to project NoteEvent JSON", () => {
    const notes = normalizeBasicPitchNoteEvents([
      {
        startTimeSeconds: 0.25,
        durationSeconds: 0.5,
        pitchMidi: 64,
        amplitude: 0.72
      }
    ]);

    expect(notes).toEqual([
      {
        start: 0.25,
        end: 0.75,
        pitch_midi: 64,
        confidence: 0.72,
        source: "basic_pitch"
      }
    ]);
  });

  it("rounds MIDI pitch and clamps confidence to the schema range", () => {
    expect(
      normalizeBasicPitchNoteEvents([
        {
          startTimeSeconds: 0,
          durationSeconds: 0.1,
          pitchMidi: 60.4,
          amplitude: -0.5
        },
        {
          startTimeSeconds: 0.2,
          durationSeconds: 0.1,
          pitchMidi: 60.6,
          amplitude: 1.7
        }
      ])
    ).toEqual([
      {
        start: 0,
        end: 0.1,
        pitch_midi: 60,
        confidence: 0,
        source: "basic_pitch"
      },
      {
        start: 0.2,
        end: 0.30000000000000004,
        pitch_midi: 61,
        confidence: 1,
        source: "basic_pitch"
      }
    ]);
  });

  it("uses the schema factory validation", () => {
    expect(() =>
      normalizeBasicPitchNoteEvents([
        {
          startTimeSeconds: 1,
          durationSeconds: -0.25,
          pitchMidi: 60,
          amplitude: 0.5
        }
      ])
    ).toThrow("end must be greater than or equal to start");
  });
});
