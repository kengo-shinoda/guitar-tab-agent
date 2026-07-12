export const STANDARD_TUNING_MIDI: Record<number, number> = {
  1: 64,
  2: 59,
  3: 55,
  4: 50,
  5: 45,
  6: 40
};

export interface NoteEvent {
  readonly start: number;
  readonly end: number;
  readonly pitchMidi: number;
  readonly confidence: number;
  readonly source: string;
}

export interface StringFretCandidate {
  readonly string: number;
  readonly fret: number;
  readonly pitchMidi: number;
  readonly confidence?: number;
}

export interface DecodedTabEvent {
  readonly start: number;
  readonly end: number;
  readonly string: number;
  readonly fret: number;
  readonly pitchMidi: number;
  readonly confidence: number;
}

export interface NoteEventJson {
  readonly start: number;
  readonly end: number;
  readonly pitch_midi: number;
  readonly confidence: number;
  readonly source?: string;
}

export interface StringFretCandidateJson {
  readonly string: number;
  readonly fret: number;
  readonly pitch_midi: number;
  readonly confidence?: number | null;
}

export interface DecodedTabEventJson {
  readonly start: number;
  readonly end: number;
  readonly string: number;
  readonly fret: number;
  readonly pitch_midi: number;
  readonly confidence: number;
}

export function validateTimeRange(start: number, end: number): void {
  if (start < 0) {
    throw new Error("start must be non-negative");
  }
  if (end < start) {
    throw new Error("end must be greater than or equal to start");
  }
}

export function validateMidiPitch(pitchMidi: number): void {
  if (!(0 <= pitchMidi && pitchMidi <= 127)) {
    throw new Error("pitch_midi must be in the MIDI range 0..127");
  }
}

export function validateConfidence(
  confidence: number | null | undefined,
  options: { allowNone?: boolean } = {}
): void {
  if (confidence == null) {
    if (options.allowNone === true) {
      return;
    }
    throw new Error("confidence must not be None");
  }
  if (!(0.0 <= confidence && confidence <= 1.0)) {
    throw new Error("confidence must be between 0.0 and 1.0");
  }
}

export function validateStringNumber(string: number): void {
  if (!(string in STANDARD_TUNING_MIDI)) {
    throw new Error("string must be between 1 and 6");
  }
}

export function validateFret(fret: number): void {
  if (fret < 0) {
    throw new Error("fret must be non-negative");
  }
}

export function createNoteEvent(
  start: number,
  end: number,
  pitchMidi: number,
  confidence: number,
  source = "unknown"
): NoteEvent {
  validateTimeRange(start, end);
  validateMidiPitch(pitchMidi);
  validateConfidence(confidence);
  if (!source) {
    throw new Error("source must not be empty");
  }
  return Object.freeze({ start, end, pitchMidi, confidence, source });
}

export function createStringFretCandidate(
  string: number,
  fret: number,
  pitchMidi: number,
  confidence?: number | null
): StringFretCandidate {
  validateStringNumber(string);
  validateFret(fret);
  validateMidiPitch(pitchMidi);
  validateConfidence(confidence, { allowNone: true });
  const candidate =
    confidence == null
      ? { string, fret, pitchMidi }
      : { string, fret, pitchMidi, confidence };
  return Object.freeze(candidate);
}

export function createDecodedTabEvent(
  start: number,
  end: number,
  string: number,
  fret: number,
  pitchMidi: number,
  confidence: number
): DecodedTabEvent {
  validateTimeRange(start, end);
  validateStringNumber(string);
  validateFret(fret);
  validateMidiPitch(pitchMidi);
  validateConfidence(confidence);
  return Object.freeze({ start, end, string, fret, pitchMidi, confidence });
}

export function noteEventFromJson(json: NoteEventJson): NoteEvent {
  return createNoteEvent(
    json.start,
    json.end,
    json.pitch_midi,
    json.confidence,
    json.source ?? "unknown"
  );
}

export function noteEventToJson(note: NoteEvent): Required<NoteEventJson> {
  return {
    start: note.start,
    end: note.end,
    pitch_midi: note.pitchMidi,
    confidence: note.confidence,
    source: note.source
  };
}

export function stringFretCandidateFromJson(
  json: StringFretCandidateJson
): StringFretCandidate {
  return createStringFretCandidate(
    json.string,
    json.fret,
    json.pitch_midi,
    json.confidence
  );
}

export function stringFretCandidateToJson(
  candidate: StringFretCandidate
): StringFretCandidateJson {
  return {
    string: candidate.string,
    fret: candidate.fret,
    pitch_midi: candidate.pitchMidi,
    confidence: candidate.confidence ?? null
  };
}

export function decodedTabEventFromJson(
  json: DecodedTabEventJson
): DecodedTabEvent {
  return createDecodedTabEvent(
    json.start,
    json.end,
    json.string,
    json.fret,
    json.pitch_midi,
    json.confidence
  );
}

export function decodedTabEventToJson(
  event: DecodedTabEvent
): DecodedTabEventJson {
  return {
    start: event.start,
    end: event.end,
    string: event.string,
    fret: event.fret,
    pitch_midi: event.pitchMidi,
    confidence: event.confidence
  };
}
