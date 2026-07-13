import { afterEach, describe, expect, it, vi } from "vitest";

import {
  extensionForMimeType,
  recordingFileName,
  selectRecordingMimeType,
  startRecording
} from "../src/audio/recorder";

class MockMediaRecorder {
  static instances: MockMediaRecorder[] = [];
  static isTypeSupported = vi.fn();

  readonly mimeType: string;
  state: RecordingState = "inactive";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;

  constructor(
    readonly stream: MediaStream,
    options?: MediaRecorderOptions
  ) {
    this.mimeType = options?.mimeType ?? "";
    MockMediaRecorder.instances.push(this);
  }

  start(): void {
    this.state = "recording";
  }

  stop(): void {
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob(["audio"], { type: this.mimeType })
    } as BlobEvent);
    this.onstop?.(new Event("stop"));
  }
}

describe("recorder pure helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("selects the first supported mime type in browser preference order", () => {
    const isTypeSupported = vi.fn((mimeType: string) => mimeType === "audio/webm");

    expect(selectRecordingMimeType({ isTypeSupported })).toBe("audio/webm");
    expect(isTypeSupported).toHaveBeenNthCalledWith(1, "audio/webm;codecs=opus");
    expect(isTypeSupported).toHaveBeenNthCalledWith(2, "audio/webm");
  });

  it("falls back to browser default when no explicit mime type is supported", () => {
    expect(
      selectRecordingMimeType({ isTypeSupported: vi.fn(() => false) })
    ).toBe("");
  });

  it("generates stable recording filenames with mime-derived extensions", () => {
    const date = new Date(2026, 6, 13, 9, 5, 4);

    expect(recordingFileName(date, "audio/webm;codecs=opus")).toBe(
      "recording-20260713-090504.webm"
    );
    expect(recordingFileName(date, "audio/mp4")).toBe(
      "recording-20260713-090504.m4a"
    );
    expect(extensionForMimeType("")).toBe("webm");
  });
});

describe("startRecording", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reports elapsed seconds and auto-stops at 30 seconds", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 13, 10, 0, 0));
    installRecorderMocks({ mimeType: "audio/webm" });
    const elapsed: number[] = [];
    const autoStop = vi.fn();

    await startRecording({
      onElapsed: (seconds) => elapsed.push(seconds),
      onAutoStop: autoStop
    });

    vi.advanceTimersByTime(1250);
    expect(elapsed).toContain(1);

    vi.advanceTimersByTime(28_750);
    await Promise.resolve();

    expect(autoStop).toHaveBeenCalledTimes(1);
    const file = autoStop.mock.calls[0]?.[0] as File;
    expect(file.name).toBe("recording-20260713-100030.webm");
    expect(file.type).toBe("audio/webm");
  });

  it("releases every media stream track after stop", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 13, 11, 0, 0));
    const { tracks } = installRecorderMocks({ mimeType: "audio/webm" });

    const session = await startRecording();
    const file = await session.stop();

    expect(file.name).toBe("recording-20260713-110000.webm");
    expect(tracks.map((track) => track.stop)).toEqual([
      expect.any(Function),
      expect.any(Function)
    ]);
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(tracks[1].stop).toHaveBeenCalledTimes(1);
  });

  it("releases every media stream track after cancel", async () => {
    vi.useFakeTimers();
    const { tracks } = installRecorderMocks({ mimeType: "audio/webm" });

    const session = await startRecording();
    session.cancel();

    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(tracks[1].stop).toHaveBeenCalledTimes(1);
  });

  it("releases every media stream track after recorder error", async () => {
    vi.useFakeTimers();
    const { tracks } = installRecorderMocks({ mimeType: "audio/webm" });

    const session = await startRecording();
    MockMediaRecorder.instances[0].onerror?.(new Event("error"));

    await expect(session.stop()).rejects.toThrow(
      "Recording failed. Choose an audio file instead."
    );
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(tracks[1].stop).toHaveBeenCalledTimes(1);
  });
});

function installRecorderMocks({
  mimeType
}: {
  readonly mimeType: string;
}): { readonly tracks: Array<{ readonly stop: ReturnType<typeof vi.fn> }> } {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  const stream = {
    getAudioTracks: () => [tracks[0]],
    getTracks: () => tracks
  } as unknown as MediaStream;

  MockMediaRecorder.isTypeSupported.mockImplementation(
    (candidate: string) => candidate === mimeType
  );
  MockMediaRecorder.instances = [];

  vi.stubGlobal("MediaRecorder", MockMediaRecorder);
  vi.stubGlobal("navigator", {
    mediaDevices: {
      getUserMedia: vi.fn().mockResolvedValue(stream)
    }
  });

  return { tracks };
}
