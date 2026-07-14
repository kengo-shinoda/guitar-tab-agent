import { renderAsciiTab } from "./asciiTab";
import { candidatePositionsForMidi } from "./candidates";
import {
  createDecodedTabEvent,
  type DecodedTabEvent,
  type StringFretCandidate
} from "./schema";
import type { RenderedTabEventPayload } from "./pipeline";

export interface CorrectionInput {
  readonly eventIndex: number;
  readonly string: number;
  readonly fret: number;
}

export type MoveDirection = "higher" | "lower";

export function candidatePositionsForEvent(
  event: Pick<RenderedTabEventPayload, "pitch_midi">
): StringFretCandidate[] {
  return candidatePositionsForMidi(event.pitch_midi);
}

export function adjacentPosition(
  event: Pick<RenderedTabEventPayload, "pitch_midi" | "string" | "fret">,
  direction: MoveDirection
): StringFretCandidate | null {
  const positions = candidatePositionsForMidi(event.pitch_midi);
  const currentIndex = positions.findIndex(
    (position) => position.string === event.string && position.fret === event.fret
  );
  if (currentIndex === -1) {
    return null;
  }

  const nextIndex = direction === "higher" ? currentIndex - 1 : currentIndex + 1;
  return positions[nextIndex] ?? null;
}

export function applyCorrection(
  events: readonly RenderedTabEventPayload[],
  correction: CorrectionInput
): RenderedTabEventPayload[] {
  const target = events.find((event) => event.index === correction.eventIndex);
  if (target == null) {
    throw new Error(`event_index ${correction.eventIndex} was not found`);
  }
  if (!isValidPositionForPitch(target.pitch_midi, correction.string, correction.fret)) {
    throw new Error("corrected position is not valid for the event pitch");
  }

  return events.map((event) =>
    event.index === correction.eventIndex
      ? { ...event, string: correction.string, fret: correction.fret }
      : event
  );
}

export function renderTabFromEvents(
  events: readonly RenderedTabEventPayload[]
): string {
  return renderAsciiTab(events.map(eventToDecodedTabEvent));
}

function eventToDecodedTabEvent(event: RenderedTabEventPayload): DecodedTabEvent {
  return createDecodedTabEvent(
    event.start,
    event.end,
    event.string,
    event.fret,
    event.pitch_midi,
    1
  );
}

function isValidPositionForPitch(
  pitchMidi: number,
  string: number,
  fret: number
): boolean {
  return candidatePositionsForMidi(pitchMidi).some(
    (position) => position.string === string && position.fret === fret
  );
}
