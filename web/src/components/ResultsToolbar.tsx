interface ResultsToolbarProps {
  readonly canPlay: boolean;
  readonly canDownload: boolean;
  readonly isPlaying: boolean;
  readonly previewVolume: number;
  readonly onPlay: () => void;
  readonly onStop: () => void;
  readonly onCopy: () => void;
  readonly onDownload: () => void;
  readonly onPreviewVolumeChange: (volume: number) => void;
}

export function ResultsToolbar({
  canPlay,
  canDownload,
  isPlaying,
  previewVolume,
  onPlay,
  onStop,
  onCopy,
  onDownload,
  onPreviewVolumeChange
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
      <label className="volume-control">
        <span>Volume</span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={previewVolume}
          onChange={(event) => onPreviewVolumeChange(Number(event.currentTarget.value))}
        />
      </label>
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
