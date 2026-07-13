import { describe, expect, it } from "vitest";

import {
  FRETBOARD_ABSOLUTE_MAX_FRET,
  FRETBOARD_DEFAULT_MAX_FRET,
  FRETBOARD_DOT_RADIUS,
  FRETBOARD_FRET_WIDTH,
  FRETBOARD_OPEN_LANE_WIDTH,
  FRETBOARD_STRING_SPACING,
  FRETBOARD_TOP_MARGIN,
  distinctFretboardPositions,
  fretDotId,
  fretboardDotX,
  fretboardMaxFret,
  fretboardNutX,
  fretboardOpenLaneX,
  fretboardStringY
} from "../src/fretboard/geometry";

describe("fretboard geometry", () => {
  it("maps string numbers top-to-bottom with string 1 at the top", () => {
    expect(fretboardStringY(1)).toBe(FRETBOARD_TOP_MARGIN);
    expect(fretboardStringY(6)).toBe(
      FRETBOARD_TOP_MARGIN + 5 * FRETBOARD_STRING_SPACING
    );
  });

  it("places open-string dots in the open lane and fretted dots mid-fret", () => {
    expect(fretboardOpenLaneX()).toBe(12 + FRETBOARD_OPEN_LANE_WIDTH / 2);
    expect(fretboardDotX(0)).toBe(fretboardOpenLaneX());
    expect(fretboardDotX(5)).toBe(fretboardNutX() + 4.5 * FRETBOARD_FRET_WIDTH);
  });

  it("extends max fret from candidate events and caps at 24", () => {
    expect(fretboardMaxFret([])).toBe(FRETBOARD_DEFAULT_MAX_FRET);
    expect(fretboardMaxFret([{ fret: 18 }])).toBe(18);
    expect(fretboardMaxFret([{ fret: 31 }])).toBe(FRETBOARD_ABSOLUTE_MAX_FRET);
  });

  it("deduplicates identical string and fret positions", () => {
    expect(
      distinctFretboardPositions([
        { string: 1, fret: 0 },
        { string: 1, fret: 0 },
        { string: 2, fret: 3 }
      ])
    ).toEqual([
      {
        id: fretDotId(1, 0),
        string: 1,
        fret: 0,
        x: fretboardOpenLaneX(),
        y: fretboardStringY(1)
      },
      {
        id: fretDotId(2, 3),
        string: 2,
        fret: 3,
        x: fretboardDotX(3),
        y: fretboardStringY(2)
      }
    ]);
    expect(FRETBOARD_DOT_RADIUS).toBe(6);
  });
});
