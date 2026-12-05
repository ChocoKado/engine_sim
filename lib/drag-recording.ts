import type { PerformanceTimer, SimulationState } from "./simulation.ts";

export const DRAG_SAMPLE_SECONDS = 0.2;
export const MAX_DRAG_SECONDS = 60;

export interface DragTrace {
  readonly timeSeconds: number;
  readonly finishSpeedKmh: number;
  readonly samples: readonly (readonly [distanceM: number, speedKmh: number])[];
}

export interface CompletedDrag extends DragTrace {
  readonly vehicleId: string;
  readonly configurationKey: string;
}

export class DragCapture {
  private samples: [number, number][] = [[0, 0]];

  step(previous: SimulationState, current: SimulationState): DragTrace | null {
    const from = previous.perfTimer;
    const to = current.perfTimer;
    if (to.armed) {
      if (this.samples.length > 1) this.samples = [[0, 0]];
      return null;
    }
    const finish = to.quarterMileSeconds;
    const end = finish ?? to.elapsedSeconds;
    if (end > MAX_DRAG_SECONDS) return null;
    while (this.samples.length * DRAG_SAMPLE_SECONDS < end - 1e-8) {
      const fraction = this.sampleFraction(from, to, this.samples.length * DRAG_SAMPLE_SECONDS);
      const distance = from.distanceM + fraction * (to.distanceM - from.distanceM);
      const speed = (previous.vehicleSpeed + fraction * (current.vehicleSpeed - previous.vehicleSpeed)) * 3.6;
      this.samples.push([Math.min(399.9, distance), speed]);
    }
    return finish === null ? null : {
      timeSeconds: finish,
      finishSpeedKmh: to.quarterMileSpeedKmh ?? current.vehicleSpeed * 3.6,
      samples: this.samples,
    };
  }

  private sampleFraction(from: PerformanceTimer, to: PerformanceTimer, seconds: number): number {
    const dt = to.elapsedSeconds - from.elapsedSeconds;
    return dt > 0 ? Math.max(0, Math.min(1, (seconds - from.elapsedSeconds) / dt)) : 1;
  }
}
