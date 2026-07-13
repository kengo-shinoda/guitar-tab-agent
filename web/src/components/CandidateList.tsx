import type { RenderedTabCandidatePayload } from "../core/pipeline";

interface CandidateListProps {
  readonly candidates: readonly RenderedTabCandidatePayload[];
  readonly selectedRank: number | null;
  readonly onSelect: (candidate: RenderedTabCandidatePayload) => void;
}

export function CandidateList({
  candidates,
  selectedRank,
  onSelect
}: CandidateListProps) {
  if (candidates.length === 0) {
    return null;
  }

  return (
    <section id="candidate-section">
      <h2>Candidate TABs</h2>
      <div id="candidate-list">
        {candidates.map((candidate) => (
          <label
            className="candidate-option"
            key={candidate.rank}
            data-selected={candidate.rank === selectedRank ? "true" : undefined}
          >
            <input
              type="radio"
              className="candidate-radio"
              name="tab-candidate"
              value={candidate.rank}
              checked={candidate.rank === selectedRank}
              onChange={() => onSelect(candidate)}
            />
            <span className="candidate-title">
              <span className="candidate-rank">Candidate {candidate.rank}</span>
              <span className="candidate-score">
                score {Number(candidate.score).toFixed(3)}
              </span>
            </span>
            <pre>{candidate.tab}</pre>
          </label>
        ))}
      </div>
    </section>
  );
}
