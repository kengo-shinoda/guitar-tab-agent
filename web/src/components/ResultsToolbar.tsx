interface ResultsToolbarProps {
  readonly canPlay: boolean;
  readonly canDownload: boolean;
  readonly isPlaying: boolean;
  readonly onPlay: () => void;
  readonly onStop: () => void;
  readonly onCopy: () => void;
  readonly onDownload: () => void;
}

export function ResultsToolbar({
  canPlay,
  canDownload,
  isPlaying,
  onPlay,
  onStop,
  onCopy,
  onDownload
}: ResultsToolbarProps) {
  return (
    <div id="tab-actions" className="toolbar" aria-label="TAB actions">
      <button
        id="play-tab"
        className="button-outline"
        type="button"
        disabled={!canPlay || isPlaying}
        onClick={onPlay}
      >
        Preview detected notes
      </button>
      <button
        id="stop-tab"
        className="button-secondary"
        type="button"
        disabled={!isPlaying}
        onClick={onStop}
      >
        Stop
      </button>
      <button id="copy-tab" className="button-secondary" type="button" onClick={onCopy}>
        Copy TAB
      </button>
      <button
        id="download-tab"
        className="button-secondary"
        type="button"
        disabled={!canDownload}
        onClick={onDownload}
      >
        Download TAB
      </button>
    </div>
  );
}
