import type { AdvancedSettingsState } from "../components/AdvancedSettings";

export const CORRECTION_SCHEMA_VERSION = 1;
export const CORRECTION_HISTORY_STORAGE_KEY =
  "guitar-tab-agent.correction-history";
export const MODEL_VERSION = "basic-pitch@1.0.1+decoder-v1";

export interface CorrectionRecord {
  readonly schema_version: number;
  readonly model_version: string;
  readonly created_at: string;
  readonly candidate_rank: number;
  readonly event_index: number;
  readonly start: number;
  readonly end: number;
  readonly pitch_midi: number;
  readonly original_string: number;
  readonly original_fret: number;
  readonly corrected_string: number;
  readonly corrected_fret: number;
  readonly settings: AdvancedSettingsState;
}

export interface BuildCorrectionRecordInput {
  readonly candidate_rank: number;
  readonly event_index: number;
  readonly start: number;
  readonly end: number;
  readonly pitch_midi: number;
  readonly original_string: number;
  readonly original_fret: number;
  readonly corrected_string: number;
  readonly corrected_fret: number;
  readonly settings: AdvancedSettingsState;
}

export function buildCorrectionRecord(
  input: BuildCorrectionRecordInput
): CorrectionRecord {
  return {
    schema_version: CORRECTION_SCHEMA_VERSION,
    model_version: MODEL_VERSION,
    created_at: new Date().toISOString(),
    candidate_rank: input.candidate_rank,
    event_index: input.event_index,
    start: input.start,
    end: input.end,
    pitch_midi: input.pitch_midi,
    original_string: input.original_string,
    original_fret: input.original_fret,
    corrected_string: input.corrected_string,
    corrected_fret: input.corrected_fret,
    settings: { ...input.settings }
  };
}

export function appendCorrectionRecord(record: CorrectionRecord): void {
  try {
    const history = readCorrectionHistory();
    localStorage.setItem(
      CORRECTION_HISTORY_STORAGE_KEY,
      JSON.stringify([...history, record])
    );
  } catch {
    // Local-only correction history must never break the editor.
  }
}

export function readCorrectionHistory(): CorrectionRecord[] {
  try {
    const raw = localStorage.getItem(CORRECTION_HISTORY_STORAGE_KEY);
    if (raw == null) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CorrectionRecord[]) : [];
  } catch {
    return [];
  }
}
