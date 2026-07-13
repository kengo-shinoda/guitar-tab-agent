import type { DecodedTabEvent } from "./schema";

export const STRING_LABELS: Readonly<Record<number, string>> = Object.freeze({
  1: "e",
  2: "B",
  3: "G",
  4: "D",
  5: "A",
  6: "E"
});

export const DEFAULT_SECONDS_PER_COLUMN = 0.25;
export const DEFAULT_EVENT_CELL_WIDTH = 3;

export function roundHalfToEven(value: number): number {
  const lower = Math.floor(value);
  const fraction = value - lower;

  if (fraction < 0.5) {
    return lower;
  }
  if (fraction > 0.5) {
    return lower + 1;
  }
  return lower % 2 === 0 ? lower : lower + 1;
}

function timeSlot(start: number, secondsPerColumn: number): number {
  return Math.max(0, roundHalfToEven(start / secondsPerColumn));
}

function compareEvents(a: DecodedTabEvent, b: DecodedTabEvent): number {
  return (
    a.start - b.start ||
    a.end - b.end ||
    a.string - b.string ||
    a.fret - b.fret ||
    a.pitchMidi - b.pitchMidi
  );
}

function cellKey(slot: number, string: number): string {
  return `${slot}:${string}`;
}

export function renderAsciiTab(
  events: readonly DecodedTabEvent[],
  options: { readonly secondsPerColumn?: number } = {}
): string {
  const { secondsPerColumn = DEFAULT_SECONDS_PER_COLUMN } = options;
  if (secondsPerColumn <= 0) {
    throw new Error("seconds_per_column must be positive");
  }

  const sortedEvents = [...events].sort(compareEvents);
  if (sortedEvents.length === 0) {
    return Object.values(STRING_LABELS)
      .map((label) => `${label}|`)
      .join("\n");
  }

  const eventsBySlotAndString = new Map<string, string>();
  const slotWidths = new Map<number, number>();
  let lastRenderedSlot = -1;

  for (const event of sortedEvents) {
    const nominalSlot = timeSlot(event.start, secondsPerColumn);
    const slot = Math.max(nominalSlot, lastRenderedSlot + 1);
    lastRenderedSlot = slot;
    const token = String(event.fret);
    const key = cellKey(slot, event.string);

    if (!eventsBySlotAndString.has(key)) {
      eventsBySlotAndString.set(key, token);
    }
    slotWidths.set(
      slot,
      Math.max(
        slotWidths.get(slot) ?? DEFAULT_EVENT_CELL_WIDTH,
        DEFAULT_EVENT_CELL_WIDTH,
        token.length + 1
      )
    );
  }

  const maxSlot = Math.max(...slotWidths.keys());
  const widths = Array.from(
    { length: maxSlot + 1 },
    (_, slot) => slotWidths.get(slot) ?? DEFAULT_EVENT_CELL_WIDTH
  );

  return Object.entries(STRING_LABELS)
    .map(([stringNumber, label]) => {
      const body = widths
        .map((width, slot) => {
          const token = eventsBySlotAndString.get(cellKey(slot, Number(stringNumber)));
          return token == null ? "-".repeat(width) : token.padEnd(width, "-");
        })
        .join("");
      return `${label}|${body}`;
    })
    .join("\n");
}
