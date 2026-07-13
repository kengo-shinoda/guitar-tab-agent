import { fretDotId } from "../fretboard/geometry";
import type { RenderedTabEventPayload } from "../core/pipeline";

export interface ScheduledNote {
  readonly event: RenderedTabEventPayload;
  readonly noteStart: number;
  readonly noteEnd: number;
  readonly duration: number;
  readonly releaseStart: number;
}

export interface PlaybackHighlightTarget {
  readonly id: string;
  readonly noteStart: number;
  readonly noteEnd: number;
}

export interface PlaybackHandle {
  readonly latestEnd: number;
}

export interface PlaybackOptions {
  readonly volumeFactor?: number;
}

const MIN_GAIN = 0.0001;
const DEFAULT_PEAK_GAIN = 0.16;

let audioContext: AudioContext | null = null;
let activeOscillators: OscillatorNode[] = [];
let activeGains: GainNode[] = [];
let playbackTimers: ReturnType<typeof setTimeout>[] = [];
let clearHighlightsCallback: (() => void) | null = null;
let playbackEndCallback: (() => void) | null = null;

export function midiToFrequency(pitchMidi: number): number {
  return 440 * 2 ** ((pitchMidi - 69) / 12);
}

export function peakGainForVolumeFactor(volumeFactor = 1): number {
  const peak = DEFAULT_PEAK_GAIN * volumeFactor;
  if (!Number.isFinite(peak)) {
    return DEFAULT_PEAK_GAIN;
  }
  return Math.min(1, Math.max(MIN_GAIN, peak));
}

export function scheduledNotesForEvents(
  events: readonly RenderedTabEventPayload[],
  scheduleStart: number
): ScheduledNote[] {
  const starts = events.map((event) => Number(event.start)).filter(Number.isFinite);
  const baseStart = starts.length ? Math.min(...starts) : 0;
  const notes: ScheduledNote[] = [];
  for (const event of events) {
    const pitchMidi = Number(event.pitch_midi);
    const startSeconds = Number(event.start);
    const endSeconds = Number(event.end);
    if (
      !Number.isFinite(pitchMidi) ||
      !Number.isFinite(startSeconds) ||
      !Number.isFinite(endSeconds)
    ) {
      continue;
    }
    const noteStart = scheduleStart + Math.max(0, startSeconds - baseStart);
    const duration = Math.max(0.05, endSeconds - startSeconds);
    const noteEnd = noteStart + duration;
    const releaseStart = Math.max(noteStart + 0.01, noteEnd - 0.02);
    notes.push({ event, noteStart, noteEnd, duration, releaseStart });
  }
  return notes;
}

export function highlightTargetsForEvents(
  events: readonly RenderedTabEventPayload[],
  scheduleStart: number
): PlaybackHighlightTarget[] {
  return scheduledNotesForEvents(events, scheduleStart).flatMap((note) => {
    const stringNumber = Number(note.event.string);
    const fret = Number(note.event.fret);
    if (!Number.isFinite(stringNumber) || !Number.isFinite(fret)) {
      return [];
    }
    return [{
      id: fretDotId(stringNumber, fret),
      noteStart: note.noteStart,
      noteEnd: note.noteEnd
    }];
  });
}

export async function playEvents(
  events: readonly RenderedTabEventPayload[],
  callbacks: {
    readonly setHighlight: (id: string, active: boolean) => void;
    readonly clearHighlights: () => void;
    readonly onEnded: () => void;
  },
  options: PlaybackOptions = {}
): Promise<PlaybackHandle | null> {
  if (events.length === 0) {
    return null;
  }

  stopPlayback();
  clearHighlightsCallback = callbacks.clearHighlights;
  playbackEndCallback = callbacks.onEnded;
  audioContext = audioContext ?? new AudioContext();
  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }

  const scheduleStart = audioContext.currentTime + 0.05;
  const scheduledNotes = scheduledNotesForEvents(events, scheduleStart);
  const peakGain = peakGainForVolumeFactor(options.volumeFactor);
  let latestEnd = scheduleStart;

  for (const target of highlightTargetsForEvents(events, scheduleStart)) {
    const startDelayMs = Math.max(0, target.noteStart - audioContext.currentTime) * 1000;
    const endDelayMs = Math.max(0, target.noteEnd - audioContext.currentTime) * 1000;
    playbackTimers.push(setTimeout(() => callbacks.setHighlight(target.id, true), startDelayMs));
    playbackTimers.push(setTimeout(() => callbacks.setHighlight(target.id, false), endDelayMs));
  }

  for (const scheduledNote of scheduledNotes) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(
      midiToFrequency(scheduledNote.event.pitch_midi),
      scheduledNote.noteStart
    );
    gain.gain.setValueAtTime(MIN_GAIN, scheduledNote.noteStart);
    gain.gain.exponentialRampToValueAtTime(peakGain, scheduledNote.noteStart + 0.01);
    gain.gain.setValueAtTime(peakGain, scheduledNote.releaseStart);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, scheduledNote.noteEnd);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(scheduledNote.noteStart);
    oscillator.stop(scheduledNote.noteEnd + 0.01);
    oscillator.addEventListener("ended", () => {
      disconnectNode(oscillator);
      disconnectNode(gain);
    });
    activeOscillators.push(oscillator);
    activeGains.push(gain);
    latestEnd = Math.max(latestEnd, scheduledNote.noteEnd);
  }

  const resetTimer = setTimeout(() => {
    activeOscillators = [];
    activeGains = [];
    playbackTimers = [];
    callbacks.clearHighlights();
    callbacks.onEnded();
  }, Math.max(0, latestEnd - audioContext.currentTime) * 1000 + 50);
  playbackTimers.push(resetTimer);
  return { latestEnd };
}

export function stopPlayback(): void {
  for (const timer of playbackTimers) {
    clearTimeout(timer);
  }
  playbackTimers = [];
  for (const oscillator of activeOscillators) {
    try {
      oscillator.stop();
    } catch {
      // Oscillator may already have stopped.
    }
    disconnectNode(oscillator);
  }
  for (const gain of activeGains) {
    disconnectNode(gain);
  }
  activeOscillators = [];
  activeGains = [];
  clearHighlightsCallback?.();
  playbackEndCallback?.();
}

function disconnectNode(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // Node may already be disconnected after Stop.
  }
}
