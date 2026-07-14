import { describe, expect, it } from "vitest";

import { renderAsciiTab } from "../src/core/asciiTab";
import { candidatePositionsForMidi } from "../src/core/candidates";
import {
  applyCorrection,
  candidatePositionsForEvent,
  renderTabFromEvents
} from "../src/core/correction";
import type { RenderedTabEventPayload } from "../src/core/pipeline";
import { createDecodedTabEvent } from "../src/core/schema";

describe("applyCorrection", () => {
  it("updates only the selected event position without mutating input", () => {
    const events = sampleEvents();

    const corrected = applyCorrection(events, {
      eventIndex: 1,
      string: 2,
      fret: 5
    });

    expect(corrected).not.toBe(events);
    expect(corrected[0]).toEqual({
      ...events[0],
      string: 2,
      fret: 5,
      pitch_midi: 64
    });
    expect(corrected[1]).toEqual(events[1]);
    expect(corrected[1]).toBe(events[1]);
    expect(events[0]).toEqual({
      index: 1,
      start: 0,
      end: 0.25,
      pitch_midi: 64,
      string: 1,
      fret: 0
    });
  });

  it("rejects positions that are not valid for the event pitch", () => {
    expect(() =>
      applyCorrection(sampleEvents(), {
        eventIndex: 1,
        string: 1,
        fret: 1
      })
    ).toThrow("corrected position");
  });
});

describe("renderTabFromEvents", () => {
  it("matches renderAsciiTab for pristine events", () => {
    const events = sampleEvents();
    const decoded = [
      createDecodedTabEvent(0, 0.25, 1, 0, 64, 0.42),
      createDecodedTabEvent(0.5, 0.75, 5, 0, 45, 0.9)
    ];

    expect(renderTabFromEvents(events)).toBe(renderAsciiTab(decoded));
  });

  it("moves the rendered fret number after correction", () => {
    const corrected = applyCorrection(sampleEvents().slice(0, 1), {
      eventIndex: 1,
      string: 2,
      fret: 5
    });

    expect(renderTabFromEvents(corrected)).toBe(
      "e|---\nB|5--\nG|---\nD|---\nA|---\nE|---"
    );
  });
});

describe("candidatePositionsForEvent", () => {
  it("matches candidatePositionsForMidi for the event pitch", () => {
    const event = sampleEvents()[0];

    expect(candidatePositionsForEvent(event)).toEqual(
      candidatePositionsForMidi(event.pitch_midi)
    );
  });
});

function sampleEvents(): RenderedTabEventPayload[] {
  return [
    {
      index: 1,
      start: 0,
      end: 0.25,
      pitch_midi: 64,
      string: 1,
      fret: 0
    },
    {
      index: 2,
      start: 0.5,
      end: 0.75,
      pitch_midi: 45,
      string: 5,
      fret: 0
    }
  ];
}
