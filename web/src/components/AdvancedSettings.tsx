export interface AdvancedSettingsState {
  readonly minConfidence: string;
  readonly minDuration: string;
  readonly minPitch: string;
  readonly maxPitch: string;
  readonly firstPosition: string;
  readonly singleNote: boolean;
}

interface AdvancedSettingsProps {
  readonly settings: AdvancedSettingsState;
  readonly onChange: (settings: AdvancedSettingsState) => void;
}

export function AdvancedSettings({ settings, onChange }: AdvancedSettingsProps) {
  return (
    <details id="advanced-settings" className="panel">
      <summary>Advanced settings</summary>
      <div className="advanced-grid">
        <label>
          Minimum confidence
          <input
            id="min-confidence"
            name="min_confidence"
            type="number"
            min="0"
            max="1"
            step="0.01"
            value={settings.minConfidence}
            onChange={(event) =>
              onChange({ ...settings, minConfidence: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Minimum duration, seconds
          <input
            id="min-duration"
            name="min_duration"
            type="number"
            min="0"
            step="0.01"
            placeholder="optional"
            value={settings.minDuration}
            onChange={(event) =>
              onChange({ ...settings, minDuration: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Minimum MIDI pitch
          <input
            id="min-pitch"
            name="min_pitch"
            type="number"
            min="0"
            max="127"
            step="1"
            placeholder="40"
            value={settings.minPitch}
            onChange={(event) =>
              onChange({ ...settings, minPitch: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Maximum MIDI pitch
          <input
            id="max-pitch"
            name="max_pitch"
            type="number"
            min="0"
            max="127"
            step="1"
            placeholder="88"
            value={settings.maxPitch}
            onChange={(event) =>
              onChange({ ...settings, maxPitch: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Optional first-note position hint
          <input
            id="first-position"
            name="first_position"
            type="text"
            placeholder="5s-0f"
            value={settings.firstPosition}
            onChange={(event) =>
              onChange({ ...settings, firstPosition: event.currentTarget.value })
            }
          />
        </label>
        <label className="checkbox-label">
          <input
            id="single-note"
            name="single_note"
            type="checkbox"
            value="1"
            checked={settings.singleNote}
            onChange={(event) =>
              onChange({ ...settings, singleNote: event.currentTarget.checked })
            }
          />
          Single-note mode
        </label>
      </div>
    </details>
  );
}
