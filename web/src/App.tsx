import { useEffect, useState } from "react";

import { decodeAudioFileToMono22050 } from "./audio/decodeAudio";
import { playEvents, stopPlayback } from "./audio/playback";
import { transcribeAudioBufferToNotes, type BasicPitchProgress } from "./audio/basicPitchAdapter";
import {
  AdvancedSettings,
  type AdvancedSettingsState
} from "./components/AdvancedSettings";
import { CandidateList } from "./components/CandidateList";
import { Fretboard } from "./components/Fretboard";
import { ResultsToolbar } from "./components/ResultsToolbar";
import { TabGrid } from "./components/TabGrid";
import { UploadCard } from "./components/UploadCard";
import {
  adjacentPosition,
  applyCorrection,
  renderTabFromEvents,
  type MoveDirection
} from "./core/correction";
import {
  appendCorrectionRecord,
  buildCorrectionRecord
} from "./core/correctionHistory";
import {
  notesToRankedTabCandidates,
  type PipelineOptions,
  type RenderedTabEventPayload,
  type RenderedTabCandidatePayload
} from "./core/pipeline";
import { noteEventFromJson } from "./core/schema";

const DOWNLOAD_FILENAME = "guitar-tab-agent-tab.txt";
const LIMITATION =
  "Experimental alpha: output is a set of playable, reviewable TAB draft candidates, not exact ground-truth fingering.";

const DEFAULT_SETTINGS: AdvancedSettingsState = {
  minConfidence: "0.55",
  minDuration: "",
  minPitch: "",
  maxPitch: "",
  firstPosition: "",
  singleNote: false
};

export function App() {
  const [file, setFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState<RenderedTabCandidatePayload[]>([]);
  const [selectedRank, setSelectedRank] = useState<number | null>(null);
  const [workingEvents, setWorkingEvents] = useState<RenderedTabEventPayload[]>([]);
  const [selectedEventIndex, setSelectedEventIndex] = useState<number | null>(null);
  const [generatedSettings, setGeneratedSettings] =
    useState<AdvancedSettingsState | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewVolume, setPreviewVolume] = useState(100);
  const [activeDotIds, setActiveDotIds] = useState<ReadonlySet<string>>(new Set());

  const selectedCandidate =
    candidates.find((candidate) => candidate.rank === selectedRank) ?? null;
  const workingTab = renderTabFromEvents(workingEvents);

  useEffect(() => {
    return () => stopPlayback();
  }, []);

  function clearPlaybackState(): void {
    setActiveDotIds(new Set());
    setIsPlaying(false);
  }

  function selectCandidate(candidate: RenderedTabCandidatePayload | null): void {
    stopPlayback();
    clearPlaybackState();
    setSelectedRank(candidate?.rank ?? null);
    setWorkingEvents(copyEvents(candidate?.events ?? []));
    setSelectedEventIndex(null);
  }

  async function handleGenerate(): Promise<void> {
    setStatus("");
    setError("");
    setCandidates([]);
    setWorkingEvents([]);
    setSelectedEventIndex(null);
    setGeneratedSettings(null);
    selectCandidate(null);

    if (file == null) {
      setError("Choose an audio file first.");
      return;
    }

    const settingsSnapshot = { ...settings };
    setIsRunning(true);
    setStatus("Analyzing audio...");
    try {
      const audioBuffer = await decodeAudioFileToMono22050(file);
      const noteJson = await transcribeAudioBufferToNotes(audioBuffer, {
        onProgress: handleProgress
      });
      const nextCandidates = notesToRankedTabCandidates(
        noteJson.map(noteEventFromJson),
        optionsFromSettings(settingsSnapshot)
      );
      setCandidates(nextCandidates);
      setSelectedRank(nextCandidates[0]?.rank ?? null);
      setWorkingEvents(copyEvents(nextCandidates[0]?.events ?? []));
      setSelectedEventIndex(null);
      setGeneratedSettings(settingsSnapshot);
      setStatus("");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setIsRunning(false);
    }
  }

  async function handlePlay(): Promise<void> {
    if (selectedCandidate == null || workingEvents.length === 0) {
      return;
    }
    const handle = await playEvents(
      workingEvents,
      {
        setHighlight: (id, active) => {
          setActiveDotIds((current) => {
            const next = new Set(current);
            if (active) {
              next.add(id);
            } else {
              next.delete(id);
            }
            return next;
          });
        },
        clearHighlights: () => setActiveDotIds(new Set()),
        onEnded: () => setIsPlaying(false)
      },
      { volumeFactor: previewVolume / 100 }
    );
    setIsPlaying(handle !== null);
  }

  function handleStop(): void {
    stopPlayback();
    clearPlaybackState();
  }

  async function handleCopy(): Promise<void> {
    if (workingTab) {
      await navigator.clipboard.writeText(workingTab);
    }
  }

  function handleDownload(): void {
    if (!workingTab) {
      return;
    }
    const blob = new Blob([workingTab], {
      type: "text/plain;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = DOWNLOAD_FILENAME;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleProgress(progress: BasicPitchProgress): void {
    if (progress.stage === "model_loading") {
      setStatus("Loading model...");
      return;
    }
    setStatus(`Analyzing audio... ${formatPercent(progress.percent)}`);
  }

  function handleMove(eventIndex: number, direction: MoveDirection): void {
    if (selectedRank == null || generatedSettings == null) {
      return;
    }

    try {
      const event = workingEvents.find(
        (candidateEvent) => candidateEvent.index === eventIndex
      );
      if (event == null) {
        throw new Error(`event_index ${eventIndex} was not found`);
      }
      const nextPosition = adjacentPosition(event, direction);
      if (nextPosition == null) {
        return;
      }
      const nextEvents = applyCorrection(workingEvents, {
        eventIndex,
        string: nextPosition.string,
        fret: nextPosition.fret
      });
      setWorkingEvents(nextEvents);
      setSelectedEventIndex(eventIndex);
      appendCorrectionRecord(
        buildCorrectionRecord({
          candidate_rank: selectedRank,
          event_index: event.index,
          start: event.start,
          end: event.end,
          pitch_midi: event.pitch_midi,
          original_string: event.string,
          original_fret: event.fret,
          corrected_string: nextPosition.string,
          corrected_fret: nextPosition.fret,
          settings: generatedSettings
        })
      );
      setError("");
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <>
      <header className="page-header">
        <h1>guitar-tab-agent</h1>
        <p className="muted">{LIMITATION}</p>
      </header>
      <form
        id="tab-form"
        onSubmit={(event) => {
          event.preventDefault();
          void handleGenerate();
        }}
      >
        <UploadCard
          file={file}
          isDragOver={isDragOver}
          isRunning={isRunning}
          onFileChange={setFile}
          onDragOverChange={setIsDragOver}
          onStatusChange={setStatus}
          onErrorChange={setError}
        />
        <AdvancedSettings settings={settings} onChange={setSettings} />
      </form>
      <p
        id="message"
        className={error ? "status-line error" : "status-line"}
        aria-live="polite"
      >
        {error || status}
      </p>
      {selectedCandidate ? (
        <>
          <ResultsToolbar
            canPlay={workingEvents.length > 0}
            canDownload={Boolean(workingTab)}
            isPlaying={isPlaying}
            onPlay={() => void handlePlay()}
            onStop={handleStop}
            onCopy={() => void handleCopy()}
            onDownload={handleDownload}
            previewVolume={previewVolume}
            onPreviewVolumeChange={setPreviewVolume}
          />
          <TabGrid
            events={workingEvents}
            selectedEventIndex={selectedEventIndex}
            onSelect={setSelectedEventIndex}
            onMove={handleMove}
          />
          <Fretboard events={workingEvents} activeDotIds={activeDotIds} />
          <CandidateList
            candidates={candidates}
            selectedRank={selectedRank}
            onSelect={selectCandidate}
          />
        </>
      ) : null}
      <footer className="page-footer muted">
        Experimental alpha. Audio is processed in your browser and never uploaded.
        Feedback:{" "}
        <a
          href="https://github.com/kengo-shinoda/guitar-tab-agent/issues"
          target="_blank"
          rel="noopener"
        >
          GitHub Issues
        </a>
      </footer>
    </>
  );
}

function optionsFromSettings(settings: AdvancedSettingsState): PipelineOptions {
  return {
    minConfidence: optionalNumber(settings.minConfidence),
    minDuration: optionalNumber(settings.minDuration),
    minPitch: optionalNumber(settings.minPitch),
    maxPitch: optionalNumber(settings.maxPitch),
    firstPosition: optionalString(settings.firstPosition),
    singleNote: settings.singleNote,
    topK: 5
  };
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed);
}

function optionalString(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function copyEvents(
  events: readonly RenderedTabEventPayload[]
): RenderedTabEventPayload[] {
  return events.map((event) => ({ ...event }));
}

function formatPercent(percent: number): string {
  const normalized = percent <= 1 ? percent * 100 : percent;
  return `${Math.round(normalized)}%`;
}

function errorMessage(caught: unknown): string {
  if (caught instanceof Error) {
    if (
      caught.message === "Audio file is empty" ||
      caught.message === "Audio data could not be decoded"
    ) {
      return caught.message;
    }
    if (caught.message.includes("first_position")) {
      return caught.message;
    }
  }
  return "Failed to generate TAB.";
}
