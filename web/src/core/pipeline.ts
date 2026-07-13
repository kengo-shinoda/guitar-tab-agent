import { renderAsciiTab } from "./asciiTab";
import { decodeAudioNotesTopK } from "./decoder";
import { filterNoteEvents, selectSingleNoteByOnset, sortNoteEventsChronologically } from "./noteFiltering";
import {
  decodedTabEventToJson,
  type DecodedTabEvent,
  type NoteEvent
} from "./schema";
import { parseFingeringPosition } from "./decoder";

export interface PipelineOptions {
  readonly minConfidence?: number | null;
  readonly minDuration?: number | null;
  readonly minPitch?: number | null;
  readonly maxPitch?: number | null;
  readonly singleNote?: boolean;
  readonly firstPosition?: string | null;
  readonly topK?: number;
}

export interface RenderedTabEventPayload {
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly pitch_midi: number;
  readonly string: number;
  readonly fret: number;
}

export interface RenderedTabCandidatePayload {
  readonly rank: number;
  readonly score: number;
  readonly tab: string;
  readonly events: readonly RenderedTabEventPayload[];
}

export function notesToRankedTabCandidates(
  notes: readonly NoteEvent[],
  options: PipelineOptions = {}
): RenderedTabCandidatePayload[] {
  const {
    minConfidence = 0.55,
    minDuration = null,
    minPitch = 40,
    maxPitch = 88,
    singleNote = false,
    firstPosition = null,
    topK = 5
  } = options;

  let processedNotes = filterNoteEvents(notes, {
    minConfidence,
    minDuration,
    minPitch,
    maxPitch
  });
  processedNotes = sortNoteEventsChronologically(processedNotes);
  if (singleNote) {
    processedNotes = selectSingleNoteByOnset(processedNotes);
  }

  const parsedFirstPosition =
    firstPosition == null ? null : parseFingeringPosition(firstPosition);
  const candidates = decodeAudioNotesTopK(processedNotes, {
    topK,
    firstPosition: parsedFirstPosition
  });

  return candidates.map((candidate) => ({
    rank: candidate.rank,
    score: candidate.totalScore,
    tab: renderAsciiTab(candidate.events),
    events: candidate.events.map(eventToPayload)
  }));
}

function eventToPayload(
  event: DecodedTabEvent,
  index: number
): RenderedTabEventPayload {
  const json = decodedTabEventToJson(event);
  return {
    index: index + 1,
    start: json.start,
    end: json.end,
    pitch_midi: json.pitch_midi,
    string: json.string,
    fret: json.fret
  };
}
