import { describe, expect, it } from "vitest";

import {
  candidatePositionsForMidi,
  DEFAULT_MAX_FRET
} from "../src/core/candidates";
import { STANDARD_TUNING_MIDI } from "../src/core/schema";

describe("candidatePositionsForMidi", () => {
  it("uses the default max fret from Python", () => {
    expect(DEFAULT_MAX_FRET).toBe(24);
  });

  it("matches standard-tuning open strings with maxFret zero", () => {
    for (const [string, pitchMidi] of Object.entries(STANDARD_TUNING_MIDI)) {
      expect(candidatePositionsForMidi(pitchMidi, 0)).toEqual([
        {
          string: Number(string),
          fret: 0,
          pitchMidi
        }
      ]);
    }
  });

  it("enumerates all E4 positions in ascending string order", () => {
    expect(candidatePositionsForMidi(64)).toEqual([
      { string: 1, fret: 0, pitchMidi: 64 },
      { string: 2, fret: 5, pitchMidi: 64 },
      { string: 3, fret: 9, pitchMidi: 64 },
      { string: 4, fret: 14, pitchMidi: 64 },
      { string: 5, fret: 19, pitchMidi: 64 },
      { string: 6, fret: 24, pitchMidi: 64 }
    ]);
  });

  it("returns only low E open for MIDI 40", () => {
    expect(candidatePositionsForMidi(40)).toEqual([
      { string: 6, fret: 0, pitchMidi: 40 }
    ]);
  });

  it("returns no positions below guitar range or above default max fret range", () => {
    expect(candidatePositionsForMidi(39)).toEqual([]);
    expect(candidatePositionsForMidi(89)).toEqual([]);
  });

  it("includes high range positions when maxFret allows them", () => {
    expect(candidatePositionsForMidi(89, 25)).toEqual([
      { string: 1, fret: 25, pitchMidi: 89 }
    ]);
  });

  it("applies maxFret as an inclusive cutoff", () => {
    expect(candidatePositionsForMidi(64, 4)).toEqual([
      { string: 1, fret: 0, pitchMidi: 64 }
    ]);
    expect(candidatePositionsForMidi(64, 5)).toEqual([
      { string: 1, fret: 0, pitchMidi: 64 },
      { string: 2, fret: 5, pitchMidi: 64 }
    ]);
  });

  it("rejects invalid pitch and maxFret values", () => {
    expect(() => candidatePositionsForMidi(128)).toThrow("midi_pitch");
    expect(() => candidatePositionsForMidi(-1)).toThrow("midi_pitch");
    expect(() => candidatePositionsForMidi(64, -1)).toThrow("max_fret");
  });
});
