import { describe, expect, it } from "vitest";

import {
  highlightTargetsForEvents,
  midiToFrequency,
  scheduledNotesForEvents
} from "../src/audio/playback";

describe("playback pure helpers", () => {
  it("converts MIDI pitch to equal-tempered frequency", () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(81)).toBe(880);
  });

  it("normalizes note starts from the first event and applies envelope timings", () => {
    const notes = scheduledNotesForEvents(
      [
        { index: 1, start: 2, end: 2.01, pitch_midi: 64, string: 1, fret: 0 },
        { index: 2, start: 2.5, end: 2.8, pitch_midi: 67, string: 2, fret: 8 }
      ],
      10.05
    );

    expect(notes[0].noteStart).toBe(10.05);
    expect(notes[0].duration).toBe(0.05);
    expect(notes[0].noteEnd).toBe(10.100000000000001);
    expect(notes[0].releaseStart).toBe(10.080000000000002);
    expect(notes[1].noteStart).toBe(10.55);
    expect(notes[1].duration).toBeCloseTo(0.3);
    expect(notes[1].releaseStart).toBeCloseTo(10.83);
  });

  it("computes fretboard highlight targets from scheduled events", () => {
    expect(
      highlightTargetsForEvents(
        [{ index: 1, start: 1, end: 1.2, pitch_midi: 52, string: 5, fret: 3 }],
        4.05
      )
    ).toEqual([
      {
        id: "fret-dot-5-3",
        noteStart: 4.05,
        noteEnd: 4.25
      }
    ]);
  });
});
