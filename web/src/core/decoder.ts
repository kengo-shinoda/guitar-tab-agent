import { candidatePositionsForMidi } from "./candidates";
import {
  createDecodedTabEvent,
  type DecodedTabEvent,
  type NoteEvent,
  type StringFretCandidate
} from "./schema";

export const INITIAL_FRET_COST_WEIGHT = 1.0;
export const FRET_MOVEMENT_COST_WEIGHT = 1.0;
export const STRING_MOVEMENT_COST_WEIGHT = 0.25;
export const POSITION_SHIFT_COST_WEIGHT = 0.5;
export const POSITION_BOX_SHIFT_COST_WEIGHT = 0.5;
export const REPEATED_NOTE_SWITCH_COST_WEIGHT = 2.0;
export const OPEN_STRING_COST_WEIGHT = 3.0;
export const HIGH_FRET_COST_WEIGHT = 0.05;
export const HIGH_FRET_EXTRA_THRESHOLD = 17;
export const HIGH_FRET_EXTRA_COST_WEIGHT = 0.15;
export const NON_FIRST_STRING_VERY_HIGH_FRET_THRESHOLD = 21;
export const NON_FIRST_STRING_VERY_HIGH_FRET_COST = 3.0;

const FINGERING_POSITION_PATTERN = /^([1-6])s-(\d+)f$/;

export interface FingeringPosition {
  readonly string: number;
  readonly fret: number;
}

export interface ErgonomicDecoderWeights {
  readonly initialFret: number;
  readonly fretMovement: number;
  readonly stringMovement: number;
  readonly positionShift: number;
  readonly positionBoxShift: number;
  readonly repeatedNoteSwitch: number;
  readonly openString: number;
  readonly highFret: number;
}

export interface CandidateScoreBreakdown {
  readonly candidate: StringFretCandidate;
  readonly baseCost: number;
  readonly initialFretCost: number;
  readonly fretMovementCost: number;
  readonly stringMovementCost: number;
  readonly positionShiftCost: number;
  readonly candidatePositionBoxStart: number | null;
  readonly previousPositionBoxStart: number | null;
  readonly positionBoxShiftCost: number;
  readonly repeatedNoteSwitchCost: number;
  readonly openStringCost: number;
  readonly highFretCost: number;
  readonly leftHandLikelihood: number | null;
  readonly leftHandCost: number;
  readonly totalCost: number;
  readonly sequenceCost: number;
  readonly tieBreakFret: number;
  readonly tieBreakString: number;
  readonly previousCandidate: StringFretCandidate | null;
}

export interface DecodedNoteDebug {
  readonly note: NoteEvent;
  readonly selected: DecodedTabEvent;
  readonly candidateScores: readonly CandidateScoreBreakdown[];
}

export interface DecodedTabCandidate {
  readonly events: readonly DecodedTabEvent[];
  readonly totalScore: number;
  readonly rank: number;
}

interface PathState {
  readonly score: CandidateScoreBreakdown;
  readonly previousIndex: number | null;
}

interface TopKPathState {
  readonly scores: readonly CandidateScoreBreakdown[];
}

const DEFAULT_WEIGHTS: ErgonomicDecoderWeights = Object.freeze({
  initialFret: INITIAL_FRET_COST_WEIGHT,
  fretMovement: FRET_MOVEMENT_COST_WEIGHT,
  stringMovement: STRING_MOVEMENT_COST_WEIGHT,
  positionShift: POSITION_SHIFT_COST_WEIGHT,
  positionBoxShift: POSITION_BOX_SHIFT_COST_WEIGHT,
  repeatedNoteSwitch: REPEATED_NOTE_SWITCH_COST_WEIGHT,
  openString: OPEN_STRING_COST_WEIGHT,
  highFret: HIGH_FRET_COST_WEIGHT
});

export function parseFingeringPosition(value: string): FingeringPosition {
  const match = FINGERING_POSITION_PATTERN.exec(value.trim());
  if (match == null) {
    throw new Error(
      "first_position must use format '<string>s-<fret>f', such as '5s-0f'"
    );
  }
  return createFingeringPosition(Number(match[1]), Number(match[2]));
}

export function createFingeringPosition(
  string: number,
  fret: number
): FingeringPosition {
  if (!(1 <= string && string <= 6)) {
    throw new Error("string must be between 1 and 6");
  }
  if (fret < 0) {
    throw new Error("fret must be non-negative");
  }
  return Object.freeze({ string, fret });
}

export function decodeAudioNotes(
  notes: readonly NoteEvent[],
  options: { readonly firstPosition?: FingeringPosition | null } = {}
): DecodedTabEvent[] {
  return decodeAudioNotesWithDebug(notes, options).map(
    (debugEvent) => debugEvent.selected
  );
}

export function decodeAudioNotesTopK(
  notes: readonly NoteEvent[],
  options: {
    readonly topK: number;
    readonly firstPosition?: FingeringPosition | null;
  }
): DecodedTabCandidate[] {
  const { topK, firstPosition = null } = options;
  if (topK <= 0) {
    throw new Error("top_k must be positive");
  }

  const playable = playableNotesAndCandidates(notes, firstPosition);
  if (playable.length === 0) {
    return [];
  }

  let previousStates: TopKPathState[] = [];
  for (const [note, candidates] of playable) {
    void note;
    const statesForLayer: TopKPathState[] = [];
    for (const candidate of candidates) {
      const candidateStates: TopKPathState[] = [];
      if (previousStates.length === 0) {
        const score = candidateScoreBreakdown(candidate, {
          previousCandidate: null,
          previousPitchMidi: null,
          previousSequenceCost: 0.0,
          weights: DEFAULT_WEIGHTS
        });
        candidateStates.push({ scores: [score] });
      } else {
        for (const previousState of previousStates) {
          const previousCandidate = candidateFromState(previousState);
          const score = candidateScoreBreakdown(candidate, {
            previousCandidate,
            previousPitchMidi: previousCandidate.pitchMidi,
            previousSequenceCost: sequenceCost(previousState),
            weights: DEFAULT_WEIGHTS
          });
          candidateStates.push({
            scores: [...previousState.scores, score]
          });
        }
      }
      statesForLayer.push(...dedupeTopKStates(candidateStates, topK));
    }
    previousStates = dedupeTopKStates(statesForLayer, topK);
  }

  const rankedStates = dedupeTopKStates(previousStates, topK);
  const playableNotes = playable.map(([note]) => note);
  return rankedStates.map((state, index) => ({
    events: state.scores.map((score, scoreIndex) =>
      decodedEventFromScore(playableNotes[scoreIndex], score)
    ),
    totalScore: sequenceCost(state),
    rank: index + 1
  }));
}

export function decodeAudioNotesWithDebug(
  notes: readonly NoteEvent[],
  options: { readonly firstPosition?: FingeringPosition | null } = {}
): DecodedNoteDebug[] {
  const { firstPosition = null } = options;
  const playableNotes: NoteEvent[] = [];
  const candidateScoresByNote: CandidateScoreBreakdown[][] = [];
  const layers: PathState[][] = [];

  for (const [note, candidates] of playableNotesAndCandidates(
    notes,
    firstPosition
  )) {
    const previousLayer = layers.length === 0 ? null : layers[layers.length - 1];
    const candidateScores: CandidateScoreBreakdown[] = [];
    const states: PathState[] = [];
    for (const candidate of candidates) {
      const [score, previousIndex] = bestScoreForCandidate(
        candidate,
        previousLayer,
        DEFAULT_WEIGHTS
      );
      candidateScores.push(score);
      states.push({ score, previousIndex });
    }

    playableNotes.push(note);
    candidateScoresByNote.push(candidateScores);
    layers.push(states);
  }

  const selectedIndices = selectedPathIndices(layers);
  return selectedIndices.map((selectedIndex, index) => {
    const selectedScore = layers[index][selectedIndex].score;
    return {
      note: playableNotes[index],
      selected: decodedEventFromScore(playableNotes[index], selectedScore),
      candidateScores: candidateScoresByNote[index]
    };
  });
}

function candidateScoreBreakdown(
  candidate: StringFretCandidate,
  options: {
    readonly previousCandidate: StringFretCandidate | null;
    readonly previousPitchMidi: number | null;
    readonly previousSequenceCost: number;
    readonly weights: ErgonomicDecoderWeights;
  }
): CandidateScoreBreakdown {
  const { previousCandidate, previousPitchMidi, previousSequenceCost, weights } =
    options;
  let initialFretCost = 0.0;
  let fretMovementCost = 0.0;
  let stringMovementCost = 0.0;
  let positionShiftCost = 0.0;
  const candidatePositionBoxStart = positionBoxStart(candidate.fret);
  let previousPositionBoxStart: number | null = null;
  let positionBoxShiftCost = 0.0;
  let repeatedNoteSwitchCost = 0.0;
  if (previousCandidate == null) {
    initialFretCost = weights.initialFret * candidate.fret;
  } else {
    previousPositionBoxStart = positionBoxStart(previousCandidate.fret);
    const fretDelta = Math.abs(candidate.fret - previousCandidate.fret);
    const stringDelta = Math.abs(candidate.string - previousCandidate.string);
    fretMovementCost = weights.fretMovement * fretDelta;
    stringMovementCost = weights.stringMovement * stringDelta;
    positionShiftCost = weights.positionShift * Math.max(0, fretDelta - 4);
    if (
      candidatePositionBoxStart != null &&
      previousPositionBoxStart != null
    ) {
      positionBoxShiftCost =
        weights.positionBoxShift *
        Math.abs(candidatePositionBoxStart - previousPositionBoxStart);
    }
    if (
      previousPitchMidi === candidate.pitchMidi &&
      (previousCandidate.string !== candidate.string ||
        previousCandidate.fret !== candidate.fret)
    ) {
      repeatedNoteSwitchCost = weights.repeatedNoteSwitch;
    }
  }

  const openStringCost =
    candidate.fret === 0 &&
    previousCandidate != null &&
    (previousCandidate.string !== candidate.string ||
      previousCandidate.fret !== candidate.fret)
      ? weights.openString
      : 0.0;
  let highFretCost = weights.highFret * candidate.fret;
  if (candidate.fret > HIGH_FRET_EXTRA_THRESHOLD) {
    highFretCost +=
      (candidate.fret - HIGH_FRET_EXTRA_THRESHOLD) *
      HIGH_FRET_EXTRA_COST_WEIGHT;
  }
  if (
    candidate.string !== 1 &&
    candidate.fret >= NON_FIRST_STRING_VERY_HIGH_FRET_THRESHOLD
  ) {
    highFretCost += NON_FIRST_STRING_VERY_HIGH_FRET_COST;
  }

  const baseCost =
    initialFretCost +
    fretMovementCost +
    stringMovementCost +
    positionShiftCost +
    positionBoxShiftCost +
    repeatedNoteSwitchCost +
    openStringCost +
    highFretCost;
  const leftHandLikelihood = null;
  const leftHandCost = 0.0;
  const totalCost = baseCost + leftHandCost;
  const sequenceCostValue = previousSequenceCost + totalCost;
  return {
    candidate,
    baseCost,
    initialFretCost,
    fretMovementCost,
    stringMovementCost,
    positionShiftCost,
    candidatePositionBoxStart,
    previousPositionBoxStart,
    positionBoxShiftCost,
    repeatedNoteSwitchCost,
    openStringCost,
    highFretCost,
    leftHandLikelihood,
    leftHandCost,
    totalCost,
    sequenceCost: sequenceCostValue,
    tieBreakFret: candidate.fret,
    tieBreakString: candidate.string,
    previousCandidate
  };
}

function positionBoxStart(fret: number): number | null {
  if (fret === 0) {
    return null;
  }
  return Math.floor((fret - 1) / 4) * 4 + 1;
}

function bestScoreForCandidate(
  candidate: StringFretCandidate,
  previousLayer: readonly PathState[] | null,
  weights: ErgonomicDecoderWeights
): [CandidateScoreBreakdown, number | null] {
  if (previousLayer == null) {
    return [
      candidateScoreBreakdown(candidate, {
        previousCandidate: null,
        previousPitchMidi: null,
        previousSequenceCost: 0.0,
        weights
      }),
      null
    ];
  }

  let best: [CandidateScoreBreakdown, number] | null = null;
  previousLayer.forEach((previousState, index) => {
    const score = candidateScoreBreakdown(candidate, {
      previousCandidate: previousState.score.candidate,
      previousPitchMidi: previousState.score.candidate.pitchMidi,
      previousSequenceCost: previousState.score.sequenceCost,
      weights
    });
    if (best == null || compareSequenceCost(score, best[0]) < 0) {
      best = [score, index];
    }
  });
  if (best == null) {
    throw new Error("previous layer must not be empty");
  }
  return best;
}

function compareSequenceCost(
  left: CandidateScoreBreakdown,
  right: CandidateScoreBreakdown
): number {
  if (left.sequenceCost !== right.sequenceCost) {
    return left.sequenceCost - right.sequenceCost;
  }
  if (left.tieBreakFret !== right.tieBreakFret) {
    return left.tieBreakFret - right.tieBreakFret;
  }
  return left.tieBreakString - right.tieBreakString;
}

function comparePathStates(left: PathState, right: PathState): number {
  return compareSequenceCost(left.score, right.score);
}

function selectedPathIndices(layers: readonly (readonly PathState[])[]): number[] {
  if (layers.length === 0) {
    return [];
  }

  const selectedIndices = Array<number>(layers.length).fill(0);
  let selectedIndex = 0;
  for (let index = 1; index < layers[layers.length - 1].length; index += 1) {
    if (
      comparePathStates(
        layers[layers.length - 1][index],
        layers[layers.length - 1][selectedIndex]
      ) < 0
    ) {
      selectedIndex = index;
    }
  }

  for (let layerIndex = layers.length - 1; layerIndex >= 0; layerIndex -= 1) {
    selectedIndices[layerIndex] = selectedIndex;
    const previousIndex = layers[layerIndex][selectedIndex].previousIndex;
    if (previousIndex == null) {
      break;
    }
    selectedIndex = previousIndex;
  }
  return selectedIndices;
}

function decodedEventFromScore(
  note: NoteEvent,
  score: CandidateScoreBreakdown
): DecodedTabEvent {
  const selected = score.candidate;
  return createDecodedTabEvent(
    note.start,
    note.end,
    selected.string,
    selected.fret,
    note.pitchMidi,
    Math.min(note.confidence, confidenceForCost(score.totalCost))
  );
}

function confidenceForCost(totalCost: number): number {
  const confidenceCost = Math.max(0.0, totalCost);
  return Math.max(0.0, Math.min(1.0, 1.0 / (1.0 + confidenceCost)));
}

function playableNotesAndCandidates(
  notes: readonly NoteEvent[],
  firstPosition: FingeringPosition | null
): Array<[NoteEvent, StringFretCandidate[]]> {
  const playable: Array<[NoteEvent, StringFretCandidate[]]> = [];
  for (const note of notes) {
    let candidates = candidatePositionsForMidi(note.pitchMidi);
    if (candidates.length > 0) {
      if (firstPosition != null && playable.length === 0) {
        candidates = candidatesMatchingFirstPosition(
          note,
          candidates,
          firstPosition
        );
      }
      playable.push([note, candidates]);
    }
  }
  return playable;
}

function candidatesMatchingFirstPosition(
  note: NoteEvent,
  candidates: readonly StringFretCandidate[],
  firstPosition: FingeringPosition
): StringFretCandidate[] {
  const matching = candidates.filter(
    (candidate) =>
      candidate.string === firstPosition.string &&
      candidate.fret === firstPosition.fret
  );
  if (matching.length > 0) {
    return matching;
  }
  throw new Error(
    `first_position ${firstPosition.string}s-${firstPosition.fret}f is not compatible with first playable note pitch_midi=${note.pitchMidi}`
  );
}

function dedupeTopKStates(
  states: readonly TopKPathState[],
  topK: number
): TopKPathState[] {
  const deduped: TopKPathState[] = [];
  const seen = new Set<string>();
  for (const state of [...states].sort(compareTopKStateOrder)) {
    const key = serializedPathKey(state);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(state);
    if (deduped.length === topK) {
      break;
    }
  }
  return deduped;
}

function candidateFromState(state: TopKPathState): StringFretCandidate {
  return state.scores[state.scores.length - 1].candidate;
}

function sequenceCost(state: TopKPathState): number {
  return state.scores[state.scores.length - 1].sequenceCost;
}

function pathKey(state: TopKPathState): Array<[number, number]> {
  return state.scores.map((score) => [score.candidate.string, score.candidate.fret]);
}

function serializedPathKey(state: TopKPathState): string {
  return pathKey(state)
    .map(([string, fret]) => `${string}:${fret}`)
    .join("|");
}

function compareTopKStateOrder(
  left: TopKPathState,
  right: TopKPathState
): number {
  const leftCandidate = candidateFromState(left);
  const rightCandidate = candidateFromState(right);
  if (sequenceCost(left) !== sequenceCost(right)) {
    return sequenceCost(left) - sequenceCost(right);
  }
  if (leftCandidate.fret !== rightCandidate.fret) {
    return leftCandidate.fret - rightCandidate.fret;
  }
  if (leftCandidate.string !== rightCandidate.string) {
    return leftCandidate.string - rightCandidate.string;
  }
  return comparePathKey(pathKey(left), pathKey(right));
}

function comparePathKey(
  left: readonly (readonly [number, number])[],
  right: readonly (readonly [number, number])[]
): number {
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index][0] !== right[index][0]) {
      return left[index][0] - right[index][0];
    }
    if (left[index][1] !== right[index][1]) {
      return left[index][1] - right[index][1];
    }
  }
  return left.length - right.length;
}
