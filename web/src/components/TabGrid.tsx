import type { CSSProperties } from "react";

import { STRING_LABELS } from "../core/asciiTab";
import { adjacentPosition, type MoveDirection } from "../core/correction";
import type { RenderedTabEventPayload } from "../core/pipeline";

const MOVE_LABELS: Readonly<Record<MoveDirection, string>> = {
  higher: "Higher string",
  lower: "Lower string"
};

interface TabGridProps {
  readonly events: readonly RenderedTabEventPayload[];
  readonly selectedEventIndex: number | null;
  readonly onSelect: (eventIndex: number) => void;
  readonly onMove: (eventIndex: number, direction: MoveDirection) => void;
}

interface TabColumn {
  readonly start: number;
  readonly events: readonly RenderedTabEventPayload[];
}

export function TabGrid({
  events,
  selectedEventIndex,
  onSelect,
  onMove
}: TabGridProps) {
  if (events.length === 0) {
    return null;
  }

  const columns = tabColumns(events);
  const strings = Object.entries(STRING_LABELS).map(([string, label]) => ({
    string: Number(string),
    label
  }));

  return (
    <section id="tab-grid-section">
      <h2>Editable TAB</h2>
      <div className="tab-grid-frame">
        <div
          className="tab-grid"
          style={{ "--tab-column-count": columns.length } as CSSProperties}
          aria-label="Editable TAB candidate"
        >
          {strings.map(({ string, label }) => (
            <div className="tab-grid-row" key={string}>
              <div className="tab-grid-string-label" aria-hidden="true">
                {label}|
              </div>
              {columns.map((column) => (
                <TabCell
                  column={column}
                  key={`${string}:${column.start}`}
                  onMove={onMove}
                  onSelect={onSelect}
                  selectedEventIndex={selectedEventIndex}
                  string={string}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function TabCell({
  column,
  string,
  selectedEventIndex,
  onSelect,
  onMove
}: {
  readonly column: TabColumn;
  readonly string: number;
  readonly selectedEventIndex: number | null;
  readonly onSelect: (eventIndex: number) => void;
  readonly onMove: (eventIndex: number, direction: MoveDirection) => void;
}) {
  const events = column.events.filter((event) => event.string === string);
  if (events.length === 0) {
    return (
      <div className="tab-grid-cell tab-grid-empty" aria-hidden="true">
        -
      </div>
    );
  }

  return (
    <div className="tab-grid-cell">
      {events.map((event) => (
        <TabNote
          event={event}
          key={event.index}
          isSelected={selectedEventIndex === event.index}
          onMove={onMove}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function TabNote({
  event,
  isSelected,
  onSelect,
  onMove
}: {
  readonly event: RenderedTabEventPayload;
  readonly isSelected: boolean;
  readonly onSelect: (eventIndex: number) => void;
  readonly onMove: (eventIndex: number, direction: MoveDirection) => void;
}) {
  const higherPosition = adjacentPosition(event, "higher");
  const lowerPosition = adjacentPosition(event, "lower");

  function move(direction: MoveDirection): void {
    onMove(event.index, direction);
  }

  return (
    <div className={isSelected ? "tab-note is-selected" : "tab-note"}>
      <button
        className="tab-note-button"
        type="button"
        aria-label={noteAriaLabel(event)}
        aria-pressed={isSelected}
        onClick={() => onSelect(event.index)}
        onFocus={() => onSelect(event.index)}
        onKeyDown={(keyEvent) => {
          if (keyEvent.key === "ArrowUp") {
            keyEvent.preventDefault();
            move("higher");
          }
          if (keyEvent.key === "ArrowDown") {
            keyEvent.preventDefault();
            move("lower");
          }
        }}
      >
        {event.fret}
      </button>
      <div className="tab-note-controls" aria-label={`Move note ${event.index}`}>
        <MoveButton
          direction="higher"
          disabled={higherPosition == null}
          onMove={move}
        />
        <MoveButton direction="lower" disabled={lowerPosition == null} onMove={move} />
      </div>
    </div>
  );
}

function MoveButton({
  direction,
  disabled,
  onMove
}: {
  readonly direction: MoveDirection;
  readonly disabled: boolean;
  readonly onMove: (direction: MoveDirection) => void;
}) {
  return (
    <button
      className="tab-move-button"
      type="button"
      aria-label={`Move to ${direction} string`}
      disabled={disabled}
      onClick={() => onMove(direction)}
    >
      {MOVE_LABELS[direction]}
    </button>
  );
}

function tabColumns(events: readonly RenderedTabEventPayload[]): TabColumn[] {
  const starts = Array.from(new Set(events.map((event) => event.start))).sort(
    (left, right) => left - right
  );
  return starts.map((start) => ({
    start,
    events: events
      .filter((event) => event.start === start)
      .sort((left, right) => left.string - right.string || left.fret - right.fret)
  }));
}

function noteAriaLabel(event: RenderedTabEventPayload): string {
  const stringLabel = STRING_LABELS[event.string] ?? String(event.string);
  return `Note ${event.index}, ${noteName(event.pitch_midi)}, string ${stringLabel} fret ${event.fret}`;
}

function noteName(pitchMidi: number): string {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const octave = Math.floor(pitchMidi / 12) - 1;
  return `${names[pitchMidi % 12]}${octave}`;
}
