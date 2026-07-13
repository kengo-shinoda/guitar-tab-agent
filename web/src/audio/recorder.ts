const MIME_TYPE_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  ""
] as const;

const MAX_RECORDING_SECONDS = 30;
const ELAPSED_INTERVAL_MS = 250;

export type RecorderErrorCode =
  | "permission_denied"
  | "no_microphone"
  | "unsupported";

export interface RecorderSession {
  stop(): Promise<File>;
  cancel(): void;
  getElapsedSeconds(): number;
}

interface StartRecordingOptions {
  readonly onElapsed?: (seconds: number) => void;
  readonly onAutoStop?: (file: File) => void;
}

export class RecorderStartError extends Error {
  readonly code: RecorderErrorCode;

  constructor(code: RecorderErrorCode, message: string) {
    super(message);
    this.name = "RecorderStartError";
    this.code = code;
  }
}

export function isRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    navigator.mediaDevices?.getUserMedia != null &&
    typeof MediaRecorder !== "undefined"
  );
}

export function selectRecordingMimeType(
  mediaRecorderType: Pick<typeof MediaRecorder, "isTypeSupported">
): string {
  for (const candidate of MIME_TYPE_CANDIDATES) {
    if (candidate === "" || mediaRecorderType.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return "";
}

export function recordingFileName(now = new Date(), mimeType = ""): string {
  return `recording-${formatTimestamp(now)}.${extensionForMimeType(mimeType)}`;
}

export function extensionForMimeType(mimeType: string): string {
  if (mimeType.includes("mp4")) {
    return "m4a";
  }
  if (mimeType.includes("webm")) {
    return "webm";
  }
  return "webm";
}

export async function startRecording(
  options: StartRecordingOptions = {}
): Promise<RecorderSession> {
  if (!isRecordingSupported()) {
    throw new RecorderStartError(
      "unsupported",
      "Microphone recording is not supported in this browser."
    );
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    throw recorderErrorFromGetUserMedia(error);
  }

  if (stream.getAudioTracks().length === 0) {
    releaseStream(stream);
    throw new RecorderStartError(
      "no_microphone",
      "No microphone was found. Choose an audio file instead."
    );
  }

  const mimeType = selectRecordingMimeType(MediaRecorder);
  let recorder: MediaRecorder;
  try {
    recorder =
      mimeType === ""
        ? new MediaRecorder(stream)
        : new MediaRecorder(stream, { mimeType });
  } catch (error) {
    releaseStream(stream);
    throw new RecorderStartError(
      "unsupported",
      "Microphone recording is not supported in this browser."
    );
  }

  return createRecorderSession(recorder, stream, options);
}

function createRecorderSession(
  recorder: MediaRecorder,
  stream: MediaStream,
  options: StartRecordingOptions
): RecorderSession {
  const chunks: Blob[] = [];
  const startedAt = Date.now();
  let isSettled = false;
  let settledFile: File | null = null;
  let settledError: Error | null = null;
  let stopPromise: Promise<File> | null = null;
  let resolveStop: ((file: File) => void) | null = null;
  let rejectStop: ((error: Error) => void) | null = null;
  let elapsedTimer: ReturnType<typeof setInterval> | null = null;
  let autoStopTimer: ReturnType<typeof setTimeout> | null = null;

  function elapsedSeconds(): number {
    return Math.min(
      MAX_RECORDING_SECONDS,
      Math.floor((Date.now() - startedAt) / 1000)
    );
  }

  function clearTimers(): void {
    if (elapsedTimer !== null) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
    if (autoStopTimer !== null) {
      clearTimeout(autoStopTimer);
      autoStopTimer = null;
    }
  }

  function finish(file: File): void {
    if (isSettled) {
      return;
    }
    isSettled = true;
    settledFile = file;
    clearTimers();
    releaseStream(stream);
    resolveStop?.(file);
  }

  function fail(error: Error): void {
    if (isSettled) {
      return;
    }
    isSettled = true;
    settledError = error;
    clearTimers();
    releaseStream(stream);
    rejectStop?.(error);
  }

  function ensureStopPromise(): Promise<File> {
    if (stopPromise === null) {
      stopPromise = new Promise<File>((resolve, reject) => {
        resolveStop = resolve;
        rejectStop = reject;
        if (settledFile !== null) {
          resolve(settledFile);
        } else if (settledError !== null) {
          reject(settledError);
        }
      });
    }
    return stopPromise;
  }

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  };
  recorder.onerror = () => {
    fail(new Error("Recording failed. Choose an audio file instead."));
  };
  recorder.onstop = () => {
    const actualMimeType = recorder.mimeType || "";
    const blob = new Blob(chunks, { type: actualMimeType });
    const file = new File([blob], recordingFileName(new Date(), actualMimeType), {
      type: actualMimeType
    });
    finish(file);
  };

  try {
    recorder.start();
  } catch (error) {
    releaseStream(stream);
    throw new RecorderStartError(
      "unsupported",
      "Microphone recording is not supported in this browser."
    );
  }
  options.onElapsed?.(0);
  elapsedTimer = setInterval(() => {
    options.onElapsed?.(elapsedSeconds());
  }, ELAPSED_INTERVAL_MS);
  autoStopTimer = setTimeout(() => {
    void stop().then((file) => options.onAutoStop?.(file));
  }, MAX_RECORDING_SECONDS * 1000);

  function stop(): Promise<File> {
    const pending = ensureStopPromise();
    if (isSettled) {
      return pending;
    }
    if (recorder.state === "inactive") {
      recorder.onstop?.(new Event("stop"));
      return pending;
    }
    recorder.stop();
    return pending;
  }

  return {
    stop,
    cancel() {
      if (isSettled) {
        return;
      }
      isSettled = true;
      clearTimers();
      releaseStream(stream);
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    },
    getElapsedSeconds: elapsedSeconds
  };
}

function releaseStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function recorderErrorFromGetUserMedia(error: unknown): RecorderStartError {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return new RecorderStartError(
        "permission_denied",
        "Microphone permission was denied. Choose an audio file instead."
      );
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return new RecorderStartError(
        "no_microphone",
        "No microphone was found. Choose an audio file instead."
      );
    }
  }
  return new RecorderStartError(
    "no_microphone",
    "Could not start the microphone. Choose an audio file instead."
  );
}

function formatTimestamp(date: Date): string {
  const year = date.getFullYear();
  const month = twoDigits(date.getMonth() + 1);
  const day = twoDigits(date.getDate());
  const hour = twoDigits(date.getHours());
  const minute = twoDigits(date.getMinutes());
  const second = twoDigits(date.getSeconds());
  return `${year}${month}${day}-${hour}${minute}${second}`;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}
