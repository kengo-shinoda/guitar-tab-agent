import { STRING_LABELS } from "../core/asciiTab";
import { candidatePositionsForEvent } from "../core/correction";
import type { RenderedTabEventPayload } from "../core/pipeline";

interface NoteEditorProps {
  readonly events: readonly RenderedTabEventPayload[];
  readonly onCorrect: (eventIndex: number, string: number, fret: number) => void;
}

export function NoteEditor({ events, onCorrect }: NoteEditorProps) {
  if (events.length === 0) {
    return null;
  }

  return (
    <section id="note-editor-section">
      <h2>Detected notes</h2>
      <div className="note-editor-list">
        {events.map((event) => (
          <div className="note-editor-row" key={event.index}>
            <div className="note-editor-meta">
              <span className="note-editor-index">#{event.index}</span>
              <span>{noteName(event.pitch_midi)}</span>
              <span>{event.start.toFixed(2)}s</span>
            </div>
            <div className="note-editor-current">
              {positionLabel(event.string, event.fret)}
            </div>
            <label className="note-editor-select-label">
              <span className="sr-only">Position for note {event.index}</span>
              <select
                value={positionValue(event.string, event.fret)}
                onChange={(changeEvent) => {
                  const [string, fret] = changeEvent.currentTarget.value
                    .split(":")
                    .map(Number);
                  onCorrect(event.index, string, fret);
                }}
              >
                {candidatePositionsForEvent(event).map((position) => (
                  <option
                    key={positionValue(position.string, position.fret)}
                    value={positionValue(position.string, position.fret)}
                  >
                    {positionLabel(position.string, position.fret)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
    </section>
  );
}

function positionValue(string: number, fret: number): string {
  return `${string}:${fret}`;
}

function positionLabel(string: number, fret: number): string {
  return `${STRING_LABELS[string] ?? string} / ${fret}`;
}

function noteName(pitchMidi: number): string {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const octave = Math.floor(pitchMidi / 12) - 1;
  return `${names[pitchMidi % 12]}${octave}`;
}
