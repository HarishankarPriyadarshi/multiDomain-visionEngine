import { useState } from "react";
import { coordinate } from "../utils/regionGrowingUtils";
import { QueueVisualizer } from "./QueueVisualizer";

const lineForPhase = {
  ADD_SEED: 1,
  DEQUEUE: 4,
  SHOW_NEIGHBOURS: 5,
  TEST_NEIGHBOUR: 6,
  CALCULATE_DIFFERENCE: 7,
  ACCEPT_OR_REJECT: 8,
  NEXT_NEIGHBOUR: 6,
  COMPLETE: 12,
};

const code = [
  "Add seed to region",
  "Add seed to queue",
  "While queue is not empty",
  "  Remove current pixel",
  "  Find neighbours",
  "  For each unvisited neighbour",
  "    Calculate difference",
  "    If difference ≤ threshold",
  "      Add neighbour to region",
  "      Add neighbour to queue",
  "    Else reject neighbour",
  "End when queue is empty",
];

export function Explanation({ sim }) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isPseudocodeOpen, setIsPseudocodeOpen] = useState(true);
  const { process, seed, threshold } = sim;
  const decision = process.decision;
  const currentVal = process.current
    ? sim.image[process.current.row][process.current.col]
    : null;
  const candidateVal = process.candidate
    ? sim.image[process.candidate.row][process.candidate.col]
    : null;

  return (
    <div className="sim-explain-stack">
      <section className="sim-card sim-explanation-card">
        <header className="sim-explanation-header">
          <span className="sim-explanation-title">
            {isExpanded ? `Explanation (Step : ${process.stepCount})` : ""}
          </span>

          <button
            className="sim-explanation-toggle"
            type="button"
            aria-expanded={isExpanded}
            aria-controls="sim-region-growing-explanation-content"
            onClick={() => setIsExpanded((expanded) => !expanded)}
          >
            {isExpanded ? "▼ Hide" : "▶ Show Explanation"}
          </button>
        </header>

        <div
          className="sim-explanation-content"
          id="sim-region-growing-explanation-content"
          hidden={!isExpanded}
        >
          <section className="sim-explanation-section">
            <p className="sim-step-message">{process.message}</p>
          </section>
          <div className="sim-state-queue-panel">
            <section className="sim-current-state-section">
              <div className="sim-current-state-rows">
                {/* Header */}
                <div className="sim-current-state-header">
                  <h5>Current State</h5>
                  <h5>Position</h5>
                  <h5>Pixel Value</h5>
                </div>

                {/* Selected Seed */}
                <div>
                  <span>Selected seed</span>
                  <b>{seed ? coordinate(seed) : "None"}</b>
                  <b>{seed ? seed.intensity : "—"}</b>
                </div>

                {/* Current Pixel */}
                <div>
                  <span>Current pixel</span>
                  <b>
                    {process.current ? coordinate(process.current) : "None"}
                  </b>
                  <b>{process.current ? currentVal : "—"}</b>
                </div>

                {/* Testing Neighbour */}
                <div>
                  <span>Testing neighbour</span>
                  <b>
                    {process.candidate ? coordinate(process.candidate) : "None"}
                  </b>
                  <b>{process.candidate ? candidateVal : "—"}</b>
                </div>

                {/* Threshold */}
                <div className="sim-threshold-row">
                  <span>Threshold</span>
                  <b></b>
                  <b>{threshold}</b>
                </div>
              </div>
            </section>
            <QueueVisualizer
              queue={sim.process.queue}
              lastDequeued={process.lastDequeued}
            />
          </div>
          {decision && (
            <section
              className={`sim-calculation ${decision.accepted ? "sim-accepted-calc" : "sim-rejected-calc"}`}
            >
              <span>Fixed-seed comparison</span>
              <strong>
                | {decision.value} − {seed ? seed.intensity : 0} | ={" "}
                {decision.difference}
              </strong>

              <b>
                {decision.difference} {decision.accepted ? "≤" : ">"}{" "}
                {threshold}
              </b>
              <p className="sim-educational-note">
                {decision
                  ? decision.accepted
                    ? "This spatially connected pixel is within the fixed seed intensity threshold, so BFS adds it to the growing region."
                    : "This connected pixel differs too much from the original seed. It remains outside the region."
                  : "Region Growing checks only connected neighbours; it never searches the whole image for similar pixels."}
              </p>
              <h5>
                Decision · {decision.accepted ? "✓ Accepted" : "✖ Rejected"}
              </h5>
            </section>
          )}
        </div>
      </section>

      {/* <div className="sim-card sim-pseudocode sim-pseudocode-disclosure">
        <div className="sim-pseudocode-header">
          <span className="sim-pseudocode-title">
            {isPseudocodeOpen ? "Queue-based BFS Algorithm" : ""}
          </span>

          <button
            type="button"
            className="sim-pseudocode-toggle"
            onClick={() => setIsPseudocodeOpen((open) => !open)}
            aria-expanded={isPseudocodeOpen}
          >
            {isPseudocodeOpen ? "▼ Hide" : "▶   Show Queue-based BFS Algorithm"}
          </button>
        </div>

        {isPseudocodeOpen && (
          <div className="sim-pseudocode-content">
            <h3>Pseudocode</h3>

            <ol>
              {code.map((text, index) => (
                <li
                  key={`${text}-${index}`}
                  className={
                    lineForPhase[process.phase] === index + 1
                      ? "sim-active-line"
                      : ""
                  }
                >
                  {text}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div> */}
    </div>
  );
}
