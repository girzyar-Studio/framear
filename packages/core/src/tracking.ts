// The contract between tracking and rendering (ADR 0001, feasibility report §5).
// Trackers produce poses; renderers consume poses; neither knows about the other.

export type TrackingState = 'initializing' | 'searching' | 'tracking' | 'limited' | 'lost';

export interface Pose {
  /** Image target id, or anchor id for surfaces. */
  targetId: string;
  state: TrackingState;
  /** 0..1 */
  confidence: number;
  /** 4x4 column-major, target space -> camera space. */
  matrix: Float32Array;
  /** Frame time, ms. */
  timestamp: number;
}

export interface TrackingBackend {
  start(): Promise<void>;
  stop(): void;
  /** Returns an unsubscribe function. */
  onPose(cb: (poses: Pose[]) => void): () => void;
}
