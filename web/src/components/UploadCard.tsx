import type { ChangeEvent, DragEvent } from "react";

interface UploadCardProps {
  readonly file: File | null;
  readonly isDragOver: boolean;
  readonly isRunning: boolean;
  readonly onFileChange: (file: File | null) => void;
  readonly onDragOverChange: (isDragOver: boolean) => void;
}

export function UploadCard({
  file,
  isDragOver,
  isRunning,
  onFileChange,
  onDragOverChange
}: UploadCardProps) {
  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): void {
    onFileChange(event.currentTarget.files?.[0] ?? null);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    onDragOverChange(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    onDragOverChange(false);
    onFileChange(event.dataTransfer.files?.[0] ?? null);
  }

  return (
    <section className="panel upload-card" aria-labelledby="upload-title">
      <h2 id="upload-title">Audio upload</h2>
      <div
        className={isDragOver ? "drop-zone is-dragover" : "drop-zone"}
        onDragOver={handleDragOver}
        onDragLeave={() => onDragOverChange(false)}
        onDrop={handleDrop}
      >
        <input
          id="audio-file"
          name="audio"
          type="file"
          accept="audio/*"
          required
          disabled={isRunning}
          onChange={handleFileInputChange}
        />
        <label className="file-picker-label" htmlFor="audio-file">
          Choose audio file
        </label>
        <p className="upload-hint">or drag &amp; drop</p>
        <span id="selected-file-name" className="filename" aria-live="polite">
          {file?.name ?? "No file selected"}
        </span>
        <p className="muted">Accepted input: short, clean, mostly single-note guitar audio.</p>
        <p className="muted">Audio is processed locally and never leaves your machine.</p>
      </div>
      <div className="form-actions">
        <button className="button-primary" type="submit" disabled={isRunning}>
          Generate
        </button>
      </div>
    </section>
  );
}
