import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent
} from "react";

import {
  isRecordingSupported,
  startRecording,
  type RecorderSession
} from "../audio/recorder";
import { syncFileInputToFile } from "./fileInput";

interface UploadCardProps {
  readonly file: File | null;
  readonly isDragOver: boolean;
  readonly isRunning: boolean;
  readonly onFileChange: (file: File | null) => void;
  readonly onDragOverChange: (isDragOver: boolean) => void;
  readonly onStatusChange: (message: string) => void;
  readonly onErrorChange: (message: string) => void;
}

export function UploadCard({
  file,
  isDragOver,
  isRunning,
  onFileChange,
  onDragOverChange,
  onStatusChange,
  onErrorChange
}: UploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [recorderSession, setRecorderSession] = useState<RecorderSession | null>(
    null
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hasUnsyncedRecording, setHasUnsyncedRecording] = useState(false);
  const canRecord = isRecordingSupported();
  const isRecording = recorderSession !== null;

  useEffect(() => {
    return () => recorderSession?.cancel();
  }, [recorderSession]);

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): void {
    handleInputSelection(event.currentTarget);
  }

  function handleInputSelection(input: HTMLInputElement): void {
    setHasUnsyncedRecording(false);
    onFileChange(input.files?.[0] ?? null);
    onStatusChange("");
    onErrorChange("");
  }

  function selectFileThroughInput(file: File): boolean {
    const input = inputRef.current;
    if (input === null || !syncFileInputToFile(input, file)) {
      return false;
    }

    handleInputSelection(input);
    return true;
  }

  function selectRecordedFile(recordedFile: File): void {
    if (!selectFileThroughInput(recordedFile)) {
      setHasUnsyncedRecording(true);
      onFileChange(recordedFile);
      onStatusChange("");
      onErrorChange("");
    }
    onStatusChange("Recording ready. Press Generate to analyze it.");
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    onDragOverChange(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    onDragOverChange(false);
    if (isRunning || isRecording) {
      return;
    }
    const droppedFile = event.dataTransfer.files?.[0] ?? null;
    if (droppedFile === null || !selectFileThroughInput(droppedFile)) {
      setHasUnsyncedRecording(false);
      onFileChange(droppedFile);
      onStatusChange("");
      onErrorChange("");
    }
  }

  async function handleStartRecording(): Promise<void> {
    onStatusChange("");
    onErrorChange("");
    setElapsedSeconds(0);
    try {
      const session = await startRecording({
        onElapsed: setElapsedSeconds,
        onAutoStop: (recordedFile) => {
          selectRecordedFile(recordedFile);
          setRecorderSession(null);
        }
      });
      setRecorderSession(session);
    } catch (caught) {
      onErrorChange(errorMessage(caught));
      setRecorderSession(null);
    }
  }

  async function handleStopRecording(): Promise<void> {
    const session = recorderSession;
    if (session === null) {
      return;
    }
    try {
      const recordedFile = await session.stop();
      selectRecordedFile(recordedFile);
    } catch (caught) {
      onErrorChange(errorMessage(caught));
    } finally {
      setRecorderSession(null);
    }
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
          required={!hasUnsyncedRecording}
          ref={inputRef}
          disabled={isRunning || isRecording}
          onChange={handleFileInputChange}
        />
        <label className="file-picker-label" htmlFor="audio-file">
          Choose audio file
        </label>
        <p className="upload-hint">or drag &amp; drop</p>
        <span id="selected-file-name" className="filename" aria-live="polite">
          {file?.name ?? "No file selected"}
        </span>
        {canRecord ? (
          <div className="recorder-control">
            {isRecording ? (
              <>
                <span className="recording-state" aria-live="polite">
                  <span className="recording-dot" aria-hidden="true" />
                  Recording {formatElapsed(elapsedSeconds)}
                </span>
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => void handleStopRecording()}
                >
                  Stop recording
                </button>
              </>
            ) : (
              <button
                className="text-button"
                type="button"
                disabled={isRunning}
                onClick={() => void handleStartRecording()}
              >
                Record with microphone
              </button>
            )}
            <p className="recorder-caption">Recording stays on this device.</p>
          </div>
        ) : null}
        <p className="muted">Accepted input: short, clean, mostly single-note guitar audio.</p>
        <p className="muted">Audio is processed locally and never leaves your machine.</p>
      </div>
      <div className="form-actions">
        <button
          className="button-primary"
          type="submit"
          disabled={isRunning || isRecording}
        >
          Generate
        </button>
      </div>
    </section>
  );
}

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function errorMessage(caught: unknown): string {
  if (caught instanceof Error) {
    return caught.message;
  }
  return "Could not start the microphone. Choose an audio file instead.";
}
