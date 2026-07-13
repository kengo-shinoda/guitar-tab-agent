import {
  addPitchBendsToNoteEvents,
  BasicPitch,
  noteFramesToTime,
  outputToNotesPoly,
  type NoteEventTime
} from "@spotify/basic-pitch";

import { createNoteEvent, type NoteEventJson, noteEventToJson } from "../core/schema";

type ProgressStage = "model_loading" | "inference";

export interface BasicPitchProgress {
  readonly stage: ProgressStage;
  readonly percent: number;
}

export interface BasicPitchCallbacks {
  readonly onProgress?: (progress: BasicPitchProgress) => void;
}

export const BASIC_PITCH_MODEL_URL = `${import.meta.env.BASE_URL}model/model.json`;

const ONSET_THRESHOLD = 0.5;
const FRAME_THRESHOLD = 0.3;
const MIN_NOTE_LENGTH_FRAMES = 11;
const INFER_ONSETS = true;
const MELODIA_TRICK = true;

let basicPitchPromise: Promise<BasicPitch> | null = null;

export async function transcribeAudioBufferToNotes(
  audioBuffer: AudioBuffer,
  callbacks: BasicPitchCallbacks = {}
): Promise<NoteEventJson[]> {
  const basicPitch = await getBasicPitch(callbacks);
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];

  await basicPitch.evaluateModel(
    audioBuffer,
    (frameBatch, onsetBatch, contourBatch) => {
      frames.push(...frameBatch);
      onsets.push(...onsetBatch);
      contours.push(...contourBatch);
    },
    (percent) => {
      callbacks.onProgress?.({ stage: "inference", percent });
    }
  );

  // Match Python basic_pitch.inference.predict defaults:
  // onset_threshold=0.5, frame_threshold=0.3, minimum_note_length=11 model
  // frames, infer_onsets=True, melodia_trick=True.
  const rawNotes = noteFramesToTime(
    addPitchBendsToNoteEvents(
      contours,
      outputToNotesPoly(
        frames,
        onsets,
        ONSET_THRESHOLD,
        FRAME_THRESHOLD,
        MIN_NOTE_LENGTH_FRAMES,
        INFER_ONSETS,
        null,
        null,
        MELODIA_TRICK
      )
    )
  );

  return normalizeBasicPitchNoteEvents(rawNotes);
}

export function normalizeBasicPitchNoteEvents(
  rawNotes: readonly BasicPitchNoteEvent[]
): NoteEventJson[] {
  return rawNotes.map((note) =>
    noteEventToJson(
      createNoteEvent(
        note.startTimeSeconds,
        note.startTimeSeconds + note.durationSeconds,
        Math.round(note.pitchMidi),
        clampConfidence(note.amplitude),
        "basic_pitch"
      )
    )
  );
}

type BasicPitchNoteEvent = Pick<
  NoteEventTime,
  "startTimeSeconds" | "durationSeconds" | "pitchMidi" | "amplitude"
>;

async function getBasicPitch(
  callbacks: BasicPitchCallbacks
): Promise<BasicPitch> {
  if (basicPitchPromise == null) {
    callbacks.onProgress?.({ stage: "model_loading", percent: 0 });
    basicPitchPromise = loadBasicPitch(callbacks);
  }
  return basicPitchPromise;
}

async function loadBasicPitch(
  callbacks: BasicPitchCallbacks
): Promise<BasicPitch> {
  const basicPitch = new BasicPitch(BASIC_PITCH_MODEL_URL);
  await basicPitch.model;
  callbacks.onProgress?.({ stage: "model_loading", percent: 1 });
  return basicPitch;
}

function clampConfidence(confidence: number): number {
  return Math.max(0, Math.min(1, confidence));
}
