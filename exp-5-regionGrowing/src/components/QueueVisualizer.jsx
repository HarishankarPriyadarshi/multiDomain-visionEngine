import { coordinate } from "../utils/regionGrowingUtils";

export function QueueVisualizer({ queue = [], lastDequeued = null }) {
  return (
    <section className="sim-card sim-queue-card">
      <div className="sim-card-heading">
        <div>
          <p>Processing Queue (BFS Traversal)</p>
        </div>
        <span className="sim-queue-count">
          {queue.length} item{queue.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="sim-queue-shell">
        {lastDequeued && (
          <div className="sim-queue-animation-layer" aria-hidden="true">
            <div className="sim-queue-removed">
              <span className="sim-queue-label sim-queue-label--removed">Removed</span>
              <span className="sim-queue-item sim-queue-item--removed">{coordinate(lastDequeued)}</span>
            </div>
          </div>
        )}

        <div className="sim-queue-track">
          <span className="sim-queue-label sim-queue-label--back">Back</span>
          <div className="sim-queue-items">
            {queue.length ? (
              queue.map((p, i) => (
                <span className="sim-queue-item" key={`${p.row}-${p.col}-${i}`}>
                  {coordinate(p)}
                </span>
              ))
            ) : (
              <span className="sim-empty-queue">Queue is empty</span>
            )}
          </div>
          <span className="sim-queue-label sim-queue-label--front">Front</span>
        </div>
      </div>
    </section>
  );
}
