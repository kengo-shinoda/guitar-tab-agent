import {
  createStringFretCandidate,
  STANDARD_TUNING_MIDI,
  type StringFretCandidate
} from "./schema";

export const DEFAULT_MAX_FRET = 24;

export function candidatePositionsForMidi(
  midiPitch: number,
  maxFret = DEFAULT_MAX_FRET
): StringFretCandidate[] {
  if (!(0 <= midiPitch && midiPitch <= 127)) {
    throw new Error("midi_pitch must be in the MIDI range 0..127");
  }
  if (maxFret < 0) {
    throw new Error("max_fret must be non-negative");
  }

  const positions: StringFretCandidate[] = [];
  for (const string of Object.keys(STANDARD_TUNING_MIDI)
    .map((value) => Number(value))
    .sort((left, right) => left - right)) {
    const openPitch = STANDARD_TUNING_MIDI[string];
    const fret = midiPitch - openPitch;
    if (0 <= fret && fret <= maxFret) {
      positions.push(createStringFretCandidate(string, fret, midiPitch));
    }
  }
  return positions;
}
