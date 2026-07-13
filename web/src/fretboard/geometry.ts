import type { RenderedTabEventPayload } from "../core/pipeline";

export const FRETBOARD_STRING_COUNT = 6;
export const FRETBOARD_DEFAULT_MAX_FRET = 15;
export const FRETBOARD_ABSOLUTE_MAX_FRET = 24;
export const FRETBOARD_SINGLE_MARKER_FRETS = [3, 5, 7, 9, 15, 17, 21] as const;
export const FRETBOARD_DOUBLE_MARKER_FRETS = [12, 24] as const;
export const FRETBOARD_LEFT_MARGIN = 12;
export const FRETBOARD_OPEN_LANE_WIDTH = 32;
export const FRETBOARD_FRET_WIDTH = 32;
export const FRETBOARD_RIGHT_MARGIN = 16;
export const FRETBOARD_TOP_MARGIN = 16;
export const FRETBOARD_BOTTOM_MARGIN = 16;
export const FRETBOARD_STRING_SPACING = 20;
export const FRETBOARD_DOT_RADIUS = 6;

export interface FretboardDimensions {
  readonly width: number;
  readonly height: number;
  readonly bottomY: number;
}

export interface DistinctFretboardPosition {
  readonly id: string;
  readonly string: number;
  readonly fret: number;
  readonly x: number;
  readonly y: number;
}

export function fretDotId(stringNumber: number, fret: number): string {
  return `fret-dot-${stringNumber}-${fret}`;
}

export function fretboardMaxFret(
  events: readonly Pick<RenderedTabEventPayload, "fret">[]
): number {
  let maxFret = FRETBOARD_DEFAULT_MAX_FRET;
  for (const event of events) {
    const fret = Number(event.fret);
    if (Number.isFinite(fret) && fret > maxFret) {
      maxFret = Math.min(FRETBOARD_ABSOLUTE_MAX_FRET, fret);
    }
  }
  return maxFret;
}

export function fretboardStringY(stringNumber: number): number {
  return FRETBOARD_TOP_MARGIN + (stringNumber - 1) * FRETBOARD_STRING_SPACING;
}

export function fretboardNutX(): number {
  return FRETBOARD_LEFT_MARGIN + FRETBOARD_OPEN_LANE_WIDTH;
}

export function fretboardOpenLaneX(): number {
  return FRETBOARD_LEFT_MARGIN + FRETBOARD_OPEN_LANE_WIDTH / 2;
}

export function fretboardFretLineX(fret: number): number {
  return fretboardNutX() + fret * FRETBOARD_FRET_WIDTH;
}

export function fretboardDotX(fret: number): number {
  if (fret <= 0) {
    return fretboardOpenLaneX();
  }
  return fretboardNutX() + (fret - 0.5) * FRETBOARD_FRET_WIDTH;
}

export function fretboardDimensions(maxFret: number): FretboardDimensions {
  const bottomY = fretboardStringY(FRETBOARD_STRING_COUNT);
  return {
    width: fretboardFretLineX(maxFret) + FRETBOARD_RIGHT_MARGIN,
    height: bottomY + FRETBOARD_BOTTOM_MARGIN,
    bottomY
  };
}

export function distinctFretboardPositions(
  events: readonly Pick<RenderedTabEventPayload, "string" | "fret">[]
): DistinctFretboardPosition[] {
  const seen = new Set<string>();
  const positions: DistinctFretboardPosition[] = [];
  for (const event of events) {
    const stringNumber = Number(event.string);
    const fret = Number(event.fret);
    if (!Number.isFinite(stringNumber) || !Number.isFinite(fret)) {
      continue;
    }
    const id = fretDotId(stringNumber, fret);
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    positions.push({
      id,
      string: stringNumber,
      fret,
      x: fretboardDotX(fret),
      y: fretboardStringY(stringNumber)
    });
  }
  return positions;
}
