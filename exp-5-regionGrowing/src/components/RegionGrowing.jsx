import "../regionGrowing.css";

import { useState } from "react";
import { useRegionGrowingSimulation } from "../hooks/useRegionGrowingSimulation";
import { ControlPanel } from "./ControlPanel";
import { PixelGrid } from "./PixelGrid";
import { Explanation } from "./Explanation";

import voice from "../assets/voice-play.png";

const Legend = () => (
  <div className="sim-legend">
    <span>
      <i className="sim-legend-seed" /> Seed
    </span>
    <span>
      <i className="sim-legend-current" /> Current
    </span>
    <span>
      <i className="sim-legend-candidate" /> Testing
    </span>
    <span>
      <i className="sim-legend-neighbour" /> Neighbour
    </span>
    <span>
      <i className="sim-legend-accepted" /> Accepted
    </span>
    <span>
      <i className="sim-legend-rejected" /> Rejected
    </span>
  </div>
);

export const RegionGrowing = ({ onClose }) => {
  const sim = useRegionGrowingSimulation();
  const [showInstructions, setShowInstructions] = useState(false);

  return (
    <main className="sim-lab-shell sim-region-growing-lab">
      <div id="sim-main-box">
        <div id="sim-top-header">
          <h2 id="sim-explanation-dialog-title" className="sim-header-heading">
            Region Growing Segmentation
          </h2>

          <div id="sim-header-button">
            <button
              id="sim-sound-btn"
              className="sim-voice-btn"
              title="Voice Play"
              onClick={() => {}}
            >
              <img
                src={voice}
                alt="voice"
                style={{ width: "40px", height: "auto" }}
              />
            </button>

            <button
              id="sim-instruction-btn"
              className="sim-instruction-btn"
              aria-haspopup="dialog"
              aria-expanded={showInstructions}
              onClick={() => setShowInstructions(true)}
            >
              Instructions
            </button>

            <button
              id="sim-guided-tutor-btn"
              className="sim-tutor-btn"
              onClick={() => {}}
            >
              Guided Tutor
            </button>

            {onClose && (
              <button
                className="sim-rg-concept-close-control"
                type="button"
                onClick={onClose}
              >
                Close
              </button>
            )}
          </div>
        </div>

        {showInstructions && (
          <div
            className="sim-instructions-overlay"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setShowInstructions(false);
              }
            }}
          >
            <section
              className="sim-instructions-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="sim-instructions-title"
            >
              <div className="sim-instructions-dialog-header">
                <h2 id="sim-instructions-title">
                  Instructions – Region Growing Segmentation
                </h2>
              </div>
              <ol className="sim-instructions-list">
                <li>
                  <strong>Generate Image:</strong> Select the grid size and
                  click Generate New Image.
                </li>
                <li>
                  <strong>Select Seed:</strong> Click any pixel to select it as
                  the seed pixel.
                </li>
                <li>
                  <strong>Set Connectivity:</strong> Select 4-connectivity or
                  8-connectivity.
                </li>
                <li>
                  <strong>Set Threshold:</strong> Adjust the threshold to
                  control pixel similarity with the seed.
                </li>
                <li>
                  <strong>Run Simulation:</strong> Click Next for step-by-step
                  execution or Play for automatic execution.
                </li>
                <li>
                  <strong>Control Speed:</strong> Use the Speed slider and click
                  Pause when needed.
                </li>
                <li>
                  <strong>Previous Step:</strong> Click Previous to view the
                  previous simulation step.
                </li>
                <li>
                  <strong>Observe the Process:</strong> Monitor the pixel grid,
                  queue, decisions, and explanation as the region grows.
                </li>
                <li>
                  <strong>Reset:</strong> Click Reset to restart the simulation.
                </li>
              </ol>

              <footer className="sim-instructions-dialog-footer">
                <p className="sim-instructions-note">
                  <strong>Note:</strong> A seed pixel must be selected before
                  starting the simulation.
                </p>
                <button
                  className="sim-instructions-close"
                  type="button"
                  onClick={() => setShowInstructions(false)}
                >
                  Close
                </button>
              </footer>
            </section>
          </div>
        )}

        <div id="sim-mainbox">
          <div className="sim-flex-container">
            <div className="sim-flex-item-left">
              <div id="sim-left-bar">
                <ControlPanel sim={sim} />
              </div>
            </div>

            <div className="sim-flex-item-right">
              <section className="sim-visual-panel">
                <div className="sim-input-output-row">
                  <div className="sim-derivative-card">
                    <div className="sim-card-header-light">
                      <h4>
                        Generated Grayscale Image ({sim.size} × {sim.size})
                      </h4>
                      {/* <p className="sim-section-heading-p">
                                                Click any pixel to establish the fixed intensity
                                                reference.
                                            </p> */}
                    </div>
                    <div className="sim-card-body-derivative">
                      <PixelGrid
                        image={sim.image}
                        seed={sim.seed}
                        process={sim.process}
                        interactive
                        onSelect={sim.selectSeed}
                      />
                      <Legend />
                    </div>
                  </div>

                  <div className="sim-visual-flow-arrow" aria-hidden="true">
                    <div id="sim-region-arrow">&#129066;</div>
                  </div>

                  <div className="sim-derivative-card">
                    <div className="sim-card-header-light">
                      <h4>
                        Pixel Intensity Matrix ({sim.size} × {sim.size})
                      </h4>
                      {/* <p className="sim-section-heading-p">
                                                        Every value exactly matches its grayscale image.
                                                    </p> */}
                    </div>
                    <div className="sim-card-body-derivative">
                      <PixelGrid
                        image={sim.image}
                        seed={sim.seed}
                        process={sim.process}
                        mode="matrix"
                      />
                    </div>
                  </div>
                </div>

                <div className="sim-process-layout">
                  <Explanation sim={sim} />
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
