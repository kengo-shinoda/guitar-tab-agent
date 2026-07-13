import type { RenderedTabEventPayload } from "../core/pipeline";
import {
  FRETBOARD_DOT_RADIUS,
  FRETBOARD_LEFT_MARGIN,
  FRETBOARD_RIGHT_MARGIN,
  FRETBOARD_SINGLE_MARKER_FRETS,
  FRETBOARD_DOUBLE_MARKER_FRETS,
  fretboardDimensions,
  fretboardDotX,
  fretboardFretLineX,
  fretboardMaxFret,
  fretboardNutX,
  fretboardStringY,
  distinctFretboardPositions
} from "../fretboard/geometry";

interface FretboardProps {
  readonly events: readonly RenderedTabEventPayload[];
  readonly activeDotIds: ReadonlySet<string>;
}

export function Fretboard({ events, activeDotIds }: FretboardProps) {
  if (events.length === 0) {
    return null;
  }

  const maxFret = fretboardMaxFret(events);
  const dimensions = fretboardDimensions(maxFret);
  const positions = distinctFretboardPositions(events);
  const strings = Array.from({ length: 6 }, (_, index) => index + 1);
  const frets = Array.from({ length: maxFret }, (_, index) => index + 1);

  return (
    <section id="fretboard-section">
      <h2>Fretboard</h2>
      <div className="fretboard-frame">
        <svg
          id="fretboard-svg"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Fretboard positions for the selected candidate"
          viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
          width={dimensions.width}
          height={dimensions.height}
        >
          {strings.map((stringNumber) => (
            <line
              className="fretboard-string"
              key={`string-${stringNumber}`}
              x1={FRETBOARD_LEFT_MARGIN}
              y1={fretboardStringY(stringNumber)}
              x2={dimensions.width - FRETBOARD_RIGHT_MARGIN}
              y2={fretboardStringY(stringNumber)}
            />
          ))}
          {frets.map((fret) => (
            <line
              className={fret === 12 ? "fretboard-fret is-octave" : "fretboard-fret"}
              key={`fret-${fret}`}
              x1={fretboardFretLineX(fret)}
              y1={fretboardStringY(1)}
              x2={fretboardFretLineX(fret)}
              y2={dimensions.bottomY}
            />
          ))}
          <line
            className="fretboard-nut"
            x1={fretboardNutX()}
            y1={fretboardStringY(1)}
            x2={fretboardNutX()}
            y2={dimensions.bottomY}
          />
          {FRETBOARD_SINGLE_MARKER_FRETS.filter((fret) => fret <= maxFret).map((fret) => (
            <circle
              className="fretboard-marker"
              key={`marker-${fret}`}
              cx={fretboardDotX(fret)}
              cy={dimensions.bottomY + 10}
              r={2.5}
            />
          ))}
          {FRETBOARD_DOUBLE_MARKER_FRETS.filter((fret) => fret <= maxFret).flatMap((fret) => {
            const cx = fretboardDotX(fret);
            return [
              <circle
                className="fretboard-marker is-octave"
                key={`marker-${fret}-left`}
                cx={cx - 4}
                cy={dimensions.bottomY + 10}
                r={3}
              />,
              <circle
                className="fretboard-marker is-octave"
                key={`marker-${fret}-right`}
                cx={cx + 4}
                cy={dimensions.bottomY + 10}
                r={3}
              />
            ];
          })}
          {positions.map((position) => (
            <circle
              className={
                activeDotIds.has(position.id) ? "fretboard-dot active" : "fretboard-dot"
              }
              id={position.id}
              key={position.id}
              cx={position.x}
              cy={position.y}
              r={FRETBOARD_DOT_RADIUS}
            />
          ))}
        </svg>
      </div>
    </section>
  );
}
