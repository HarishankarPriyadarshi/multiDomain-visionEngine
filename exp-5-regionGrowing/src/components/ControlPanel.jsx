export function ControlPanel({ sim }) {
  const hasSeed = Boolean(sim.seed);

  return (
    <div className="sim-left-panel-stack">
      <div className="sim-panel-subbox">
        <div className="sim-subbox-header">
          <h4>Generate Grayscale Image</h4>
        </div>
        <div className="sim-subbox-body">
          <section className="sim-control-section">
            <label className="sim-section-label" htmlFor="sim-grid-size">
              Grid Size
            </label>
            <select
              id="sim-grid-size"
              className="sim-grid-size-select"
              value={sim.size}
              onChange={(e) => sim.changeSize(Number(e.target.value))}
            >
              <option value={8}>8 × 8</option>
              <option value={16}>16 × 16</option>
            </select>

            <button
              className="sim-wide-button sim-button-primary"
              onClick={sim.generate}
            >
              Generate Image
            </button>
          </section>
        </div>
      </div>

      <div className="sim-panel-subbox">
        <div className="sim-subbox-header">
          <h4>Region Growing Parameters</h4>
        </div>
        <div className="sim-subbox-body">
          <section className="sim-control-section">
            <label className="sim-section-label" htmlFor="sim-connectivity">
              Connectivity
            </label>
            <select
              id="sim-connectivity"
              className="sim-connectivity-select"
              value={sim.connectivity}
              onChange={(e) => sim.setConnectivity(Number(e.target.value))}
            >
              <option value={4}>4-connectivity</option>
              <option value={8}>8-connectivity</option>
            </select>

            <div className="sim-range-heading sim-control-heading">
              <label
                className="sim-section-label"
                htmlFor="sim-threshold-slider"
              >
                Threshold
              </label>
              <span className="sim-range-value">{sim.threshold}</span>
            </div>
            <input
              id="sim-threshold-slider"
              className="sim-threshold-slider"
              type="range"
              min="0"
              max="100"
              value={sim.threshold}
              onChange={(e) => sim.setThreshold(Number(e.target.value))}
            />
            <div className="sim-range-endpoints">
              <span>0</span>
              <span>100</span>
            </div>
            <p className="sim-section-label">Select Seed</p>
            <div
              className={`sim-seed-status ${hasSeed ? "sim-seed-status--success" : "sim-seed-status--warning"}`}
              aria-live="polite"
              aria-atomic="true"
            >
              {hasSeed ? (
                <>
                  <span className="sim-seed-status__icon">✓</span>
                  <span>
                    <strong>Seed Selected</strong>
                    <small>
                      Row {sim.seed.row + 1} · Column {sim.seed.col + 1} ·
                      Intensity {sim.seed.intensity}
                    </small>
                  </span>
                </>
              ) : (
                <>
                  <span className="sim-seed-status__icon">✖</span>
                  <span>
                    <strong>No seed selected</strong>
                    <small>
                      Click a pixel in the grayscale image to select the seed.
                    </small>
                  </span>
                </>
              )}
            </div>
            <div className="sim-range-heading sim-control-heading">
              <p className="sim-section-label">
                Homogeneity Criterion:
              </p>
            </div>
            <p className="sim-section-heading-p">
              Absolute Intensity Difference
              <br />
              <strong>|I(p) − I(seed)| ≤ T</strong>
            </p>
          </section>
        </div>
      </div>

      <div className="sim-panel-subbox">
        <div className="sim-subbox-header">
          <h4>Simulation Controls</h4>
        </div>
        <div className="sim-subbox-body">
          <section className="sim-control-section sim-simulation-buttons">
            <div className="sim-speed-row">
              <div className="sim-speed-heading-row sim-control-heading">
                <label className="sim-section-label" htmlFor="sim-speed-slider">
                  Set Speed
                </label>
                <span className="sim-range-value">
                  {Number(sim.speed).toString()}×
                </span>
              </div>
              <input
                id="sim-speed-slider"
                className="sim-speed-slider"
                type="range"
                min="1"
                max="100"
                step="1"
                value={sim.speed}
                onChange={(e) => sim.setSpeed(Number(e.target.value))}
              />
              <div className="sim-range-endpoints">
                <span>Slow</span>
                <span>Fast</span>
              </div>
            </div>

            <div className="sim-button-grid">
              <button
                className="sim-button-secondary"
                onClick={sim.previousStep}
                disabled={!sim.history.length}
              >
                ← Previous
              </button>
              <button
                className="sim-button-primary"
                onClick={sim.step}
                disabled={!hasSeed || sim.process.phase === "COMPLETE"}
              >
                Next →
              </button>
              <button
                className="sim-button-primary"
                onClick={sim.togglePlaying}
                disabled={!hasSeed || sim.process.phase === "COMPLETE"}
              >
                {sim.isPlaying ? "❚❚ Pause" : "▶ Play"}
              </button>

              <button className="sim-button-secondary" onClick={sim.reset}>
                ↻ Reset
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
