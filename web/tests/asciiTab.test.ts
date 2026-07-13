import { describe, expect, it } from "vitest";

import {
  DEFAULT_EVENT_CELL_WIDTH,
  DEFAULT_SECONDS_PER_COLUMN,
  renderAsciiTab,
  roundHalfToEven,
  STRING_LABELS
} from "../src/core/asciiTab";
import { createDecodedTabEvent } from "../src/core/schema";

describe("renderAsciiTab", () => {
  it("exposes Python renderer constants", () => {
    expect(STRING_LABELS).toEqual({
      1: "e",
      2: "B",
      3: "G",
      4: "D",
      5: "A",
      6: "E"
    });
    expect(DEFAULT_SECONDS_PER_COLUMN).toBe(0.25);
    expect(DEFAULT_EVENT_CELL_WIDTH).toBe(3);
  });

  it("renders empty input as empty tab lines", () => {
    expect(renderAsciiTab([])).toBe("e|\nB|\nG|\nD|\nA|\nE|");
  });

  it("renders a single note", () => {
    expect(
      renderAsciiTab([createDecodedTabEvent(0.0, 0.25, 1, 3, 67, 1.0)])
    ).toBe("e|3--\nB|---\nG|---\nD|---\nA|---\nE|---");
  });

  it("uses quantized time positions", () => {
    expect(
      renderAsciiTab(
        [
          createDecodedTabEvent(0.0, 0.25, 1, 0, 64, 1.0),
          createDecodedTabEvent(0.5, 0.75, 5, 0, 45, 1.0)
        ],
        { secondsPerColumn: 0.25 }
      )
    ).toBe(
      "e|0--------\nB|---------\nG|---------\nD|---------\nA|------0--\nE|---------"
    );
  });

  it("widens slots for multi-digit frets", () => {
    expect(
      renderAsciiTab(
        [
          createDecodedTabEvent(0.0, 0.25, 2, 10, 69, 0.8),
          createDecodedTabEvent(0.25, 0.5, 1, 3, 67, 0.8)
        ],
        { secondsPerColumn: 0.25 }
      )
    ).toBe("e|---3--\nB|10----\nG|------\nD|------\nA|------\nE|------");
  });

  it("keeps close sequential events in distinct columns", () => {
    const tab = renderAsciiTab(
      [
        createDecodedTabEvent(0.0, 0.2, 1, 19, 88, 1.0),
        createDecodedTabEvent(0.05, 0.25, 2, 20, 84, 1.0)
      ],
      { secondsPerColumn: 0.25 }
    );

    expect(tab).toContain("e|19----");
    expect(tab).toContain("B|---20-");
  });

  it("rejects non-positive quantization", () => {
    expect(() => renderAsciiTab([], { secondsPerColumn: 0 })).toThrow(
      "seconds_per_column must be positive"
    );
  });
});

describe("roundHalfToEven", () => {
  it("matches Python banker rounding for half values", () => {
    expect(roundHalfToEven(0.5)).toBe(0);
    expect(roundHalfToEven(1.5)).toBe(2);
    expect(roundHalfToEven(2.5)).toBe(2);
    expect(roundHalfToEven(-0.5)).toBe(0);
  });

  it("drives slot assignment through half-even rounding", () => {
    expect(
      renderAsciiTab([createDecodedTabEvent(0.125, 0.25, 1, 1, 65, 1.0)], {
        secondsPerColumn: 0.25
      }).split("\n")[0]
    ).toBe("e|1--");
    expect(
      renderAsciiTab([createDecodedTabEvent(0.375, 0.5, 1, 1, 65, 1.0)], {
        secondsPerColumn: 0.25
      }).split("\n")[0]
    ).toBe("e|------1--");
  });
});
