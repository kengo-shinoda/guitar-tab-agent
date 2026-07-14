import { afterEach, describe, expect, it } from "vitest";

import {
  appendCorrectionRecord,
  buildCorrectionRecord,
  CORRECTION_HISTORY_STORAGE_KEY,
  CORRECTION_SCHEMA_VERSION,
  readCorrectionHistory,
  type CorrectionRecord
} from "../src/core/correctionHistory";

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

describe("buildCorrectionRecord", () => {
  it("builds a versioned JSON-serializable correction record", () => {
    const record = buildCorrectionRecord(recordInput());

    expect(record).toMatchObject({
      schema_version: CORRECTION_SCHEMA_VERSION,
      candidate_rank: 1,
      event_index: 2,
      start: 0.5,
      end: 0.75,
      pitch_midi: 64,
      original_string: 1,
      original_fret: 0,
      corrected_string: 2,
      corrected_fret: 5,
      settings: recordInput().settings
    });
    expect(record.model_version).toBeTruthy();
    expect(Number.isNaN(Date.parse(record.created_at))).toBe(false);
    expect(JSON.parse(JSON.stringify(record))).toEqual(record);
  });
});

describe("correction history storage", () => {
  it("appends and reads records in insertion order", () => {
    installMockLocalStorage();
    const first = buildCorrectionRecord(recordInput());
    const second = buildCorrectionRecord({
      ...recordInput(),
      event_index: 3,
      corrected_fret: 9
    });

    appendCorrectionRecord(first);
    appendCorrectionRecord(second);

    expect(readCorrectionHistory()).toEqual([first, second]);
  });

  it("does not throw when localStorage write fails", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => "[]",
        setItem: () => {
          throw new Error("blocked");
        }
      }
    });

    expect(() =>
      appendCorrectionRecord(buildCorrectionRecord(recordInput()))
    ).not.toThrow();
  });

  it("returns an empty array for corrupted JSON", () => {
    installMockLocalStorage({ [CORRECTION_HISTORY_STORAGE_KEY]: "not-json" });

    expect(readCorrectionHistory()).toEqual([]);
  });
});

function recordInput() {
  return {
    candidate_rank: 1,
    event_index: 2,
    start: 0.5,
    end: 0.75,
    pitch_midi: 64,
    original_string: 1,
    original_fret: 0,
    corrected_string: 2,
    corrected_fret: 5,
    settings: {
      minConfidence: "0.55",
      minDuration: "",
      minPitch: "",
      maxPitch: "",
      firstPosition: "",
      singleNote: false
    }
  };
}

function installMockLocalStorage(initial: Record<string, string> = {}): void {
  const store = new Map(Object.entries(initial));
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      }
    } satisfies Pick<Storage, "getItem" | "setItem">
  });
}
