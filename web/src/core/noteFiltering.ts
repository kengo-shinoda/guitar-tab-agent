import type { NoteEvent } from "./schema";

export const DEFAULT_SINGLE_NOTE_ONSET_TOLERANCE = 0.05;

export interface NoteFilterThresholds {
  readonly minConfidence?: number | null;
  readonly minDuration?: number | null;
  readonly minPitch?: number | null;
  readonly maxPitch?: number | null;
}

export function sortNoteEventsChronologically(
  notes: readonly NoteEvent[]
): NoteEvent[] {
  return [...notes].sort((left, right) => {
    if (left.start !== right.start) {
      return left.start - right.start;
    }
    if (left.end !== right.end) {
      return left.end - right.end;
    }
    return left.pitchMidi - right.pitchMidi;
  });
}

export function filterNoteEvents(
  notes: readonly NoteEvent[],
  thresholds: NoteFilterThresholds = {}
): NoteEvent[] {
  const {
    minConfidence = null,
    minDuration = null,
    minPitch = null,
    maxPitch = null
  } = thresholds;

  validateNoteFilterThresholds({
    minConfidence,
    minDuration,
    minPitch,
    maxPitch
  });

  const filtered: NoteEvent[] = [];
  for (const note of notes) {
    if (minConfidence != null) {
      if (note.confidence == null || note.confidence < minConfidence) {
        continue;
      }
    }
    if (minDuration != null && note.end - note.start < minDuration) {
      continue;
    }
    if (minPitch != null && note.pitchMidi < minPitch) {
      continue;
    }
    if (maxPitch != null && note.pitchMidi > maxPitch) {
      continue;
    }
    filtered.push(note);
  }

  return filtered;
}

export function validateNoteFilterThresholds(
  thresholds: NoteFilterThresholds = {}
): void {
  const {
    minConfidence = null,
    minDuration = null,
    minPitch = null,
    maxPitch = null
  } = thresholds;

  if (
    minConfidence != null &&
    !(0.0 <= minConfidence && minConfidence <= 1.0)
  ) {
    throw new Error("min_confidence must be between 0.0 and 1.0");
  }
  if (minDuration != null && minDuration < 0) {
    throw new Error("min_duration must be non-negative");
  }
  if (minPitch != null && maxPitch != null && minPitch > maxPitch) {
    throw new Error("min_pitch must be less than or equal to max_pitch");
  }
}

export function selectSingleNoteByOnset(
  notes: readonly NoteEvent[],
  onsetTolerance = DEFAULT_SINGLE_NOTE_ONSET_TOLERANCE
): NoteEvent[] {
  if (onsetTolerance < 0) {
    throw new Error("onset_tolerance must be non-negative");
  }

  const sortedNotes = sortNoteEventsChronologically(notes);
  const selected: NoteEvent[] = [];
  let group: NoteEvent[] = [];
  let groupStart: number | null = null;

  const bestNote = (groupNotes: readonly NoteEvent[]): NoteEvent =>
    [...groupNotes].sort(compareSingleNoteSelection)[0];

  for (const note of sortedNotes) {
    if (groupStart == null) {
      groupStart = note.start;
      group = [note];
      continue;
    }
    if (note.start - groupStart <= onsetTolerance) {
      group.push(note);
      continue;
    }
    selected.push(bestNote(group));
    groupStart = note.start;
    group = [note];
  }

  if (group.length > 0) {
    selected.push(bestNote(group));
  }

  return sortNoteEventsChronologically(selected);
}

function compareSingleNoteSelection(left: NoteEvent, right: NoteEvent): number {
  if (left.confidence !== right.confidence) {
    return right.confidence - left.confidence;
  }
  if (left.start !== right.start) {
    return left.start - right.start;
  }
  if (left.end !== right.end) {
    return left.end - right.end;
  }
  if (left.pitchMidi !== right.pitchMidi) {
    return left.pitchMidi - right.pitchMidi;
  }
  return left.source < right.source ? -1 : left.source > right.source ? 1 : 0;
}
