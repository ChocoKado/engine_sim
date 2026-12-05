import { cars } from "../data/cars.ts";
import { enduranceCars } from "../data/endurance-cars.ts";
import { formulaOneCars } from "../data/formula-one.ts";
import { vehicles } from "../data/vehicles.ts";
import type { Vehicle } from "../data/vehicles.ts";
import { createSimulationState, FIXED_STEP_SECONDS, INITIAL_SIMULATION_INPUT, stepSimulation } from "./simulation.ts";
import type { PerformanceTimer } from "./simulation.ts";

export const OPPONENT_REACTION_SECONDS = 0.115;

export function opponentElapsedSeconds(perfTimer: PerformanceTimer, greenAtMs: number | null | undefined, nowMs: number,
  reactionSeconds = OPPONENT_REACTION_SECONDS): number {
  if (greenAtMs === undefined) return perfTimer.quarterMileSeconds ?? perfTimer.elapsedSeconds;
  if (greenAtMs === null) return 0;
  return Math.max(0, (nowMs - greenAtMs) / 1000 - reactionSeconds);
}

export interface CatalogOpponent {
  category: "motorcycle" | "car" | "formula1" | "endurance";
  categoryLabel: string;
  vehicle: Vehicle;
}

export interface OpponentDragRun {
  vehicleId: string;
  sampleIntervalSeconds: number;
  distancesM: Float32Array;
  speedsKmh: Float32Array;
  zeroTo100Seconds: number | null;
  zeroTo200Seconds: number | null;
  quarterMileSeconds: number | null;
  quarterMileSpeedKmh: number | null;
  reactionTimeSeconds?: number;
  recorded?: boolean;
}

export const ALL_TERRESTRIAL_OPPONENTS: readonly CatalogOpponent[] = [
  ...vehicles.map((vehicle) => ({ category: "motorcycle" as const, categoryLabel: "機車", vehicle })),
  ...cars.map((vehicle) => ({ category: "car" as const, categoryLabel: "汽車", vehicle })),
  ...formulaOneCars.map((vehicle) => ({ category: "formula1" as const, categoryLabel: "F1", vehicle })),
  ...enduranceCars.map((vehicle) => ({ category: "endurance" as const, categoryLabel: "耐力賽", vehicle })),
];

const cachedRuns = new WeakMap<Vehicle, { dry?: OpponentDragRun; wet?: OpponentDragRun }>();

function powerToWeightScore(vehicle: Vehicle): number {
  const { peakPowerPs, curbMassKg, hybridAssist } = vehicle.physics;
  const totalPs = peakPowerPs + (hybridAssist ? hybridAssist.peakPowerKw * 1.3596 : 0);
  return totalPs / Math.max(120, curbMassKg);
}

export function pickDefaultOpponent(subject: Vehicle): Vehicle {
  const subjectCategory = subject.kind ?? "motorcycle";
  const targetScore = powerToWeightScore(subject);
  let best = ALL_TERRESTRIAL_OPPONENTS[0].vehicle;
  let bestCost = Infinity;

  for (const entry of ALL_TERRESTRIAL_OPPONENTS) {
    const candidate = entry.vehicle;
    if (candidate.id === subject.id) continue;
    const scoreDiff = Math.abs(Math.log(Math.max(0.02, powerToWeightScore(candidate)) / Math.max(0.02, targetScore)));
    const sameCategoryBonus = entry.category === subjectCategory ? 0 : 0.28;
    const sameBrandPenalty = candidate.brand === subject.brand ? 0.14 : 0;
    const twoStrokeBonus = Boolean(subject.twoStroke) && Boolean(candidate.twoStroke) ? -0.25 : 0;
    const cost = scoreDiff + sameCategoryBonus + sameBrandPenalty + twoStrokeBonus;
    if (cost < bestCost) {
      bestCost = cost;
      best = candidate;
    }
  }
  return best;
}

/**
 * Simulates a standing-start `0–400 m` drag run for `opponent` on the shared 120 Hz physics engine
 * (pre-staging Launch Control for 0.35 s, then releasing full-throttle in `AT` mode).
 */
export function simulateOpponentDragRun(opponent: Vehicle, wetSurface = false): OpponentDragRun {
  const surface = wetSurface ? "wet" : "dry";
  const cached = cachedRuns.get(opponent);
  const existing = cached?.[surface];
  if (existing) return existing;

  let state = createSimulationState(opponent);
  // Warm, running engine in 1st gear (exiting pit box immediately if race vehicle).
  state = {
    ...state,
    powerOn: true,
    enginePhase: "running",
    engineOn: true,
    engineWarmth: 1,
    gear: 1,
    pitZone: state.pitZone ? "track" : null,
  };

  // Pre-stage 2-Step Launch Control in Neutral/Brake for 0.35s so turbo & launch RPM stabilize before timer starts.
  const stageSteps = 42;
  for (let i = 0; i < stageSteps; i += 1) {
    state = stepSimulation(
      state,
      { ...INITIAL_SIMULATION_INPUT, engineOn: true, throttle: 1, brake: 1, shiftMode: "AT", launchControl: true, wetSurface },
      opponent,
    );
  }
  // Reset perfTimer cleanly at the exact brake-release instant (`t = 0`).
  state = {
    ...state,
    vehicleSpeed: 0,
    wheelAngularVelocity: 0,
    perfTimer: {
      armed: true,
      running: false,
      elapsedSeconds: 0,
      distanceM: 0,
      zeroTo100Seconds: null,
      zeroTo200Seconds: null,
      quarterMileSeconds: null,
      quarterMileSpeedKmh: null,
    },
  };

  const stride = 2; // 60 Hz curve samples (every 2 physics ticks)
  const maxTicks = Math.round(25 / FIXED_STEP_SECONDS);
  const distSamples: number[] = [0];
  const speedSamples: number[] = [0];

  const launchInput = {
    ...INITIAL_SIMULATION_INPUT,
    engineOn: true,
    throttle: 1,
    brake: 0,
    shiftMode: "AT" as const,
    launchControl: false,
    wetSurface,
  };

  for (let tick = 1; tick <= maxTicks; tick += 1) {
    state = stepSimulation(state, launchInput, opponent);
    if (tick % stride === 0) {
      distSamples.push(state.perfTimer.distanceM);
      speedSamples.push(state.vehicleSpeed * 3.6);
    }
    if (state.perfTimer.distanceM >= 415) break;
  }

  const result: OpponentDragRun = {
    vehicleId: opponent.id,
    sampleIntervalSeconds: FIXED_STEP_SECONDS * stride,
    distancesM: Float32Array.from(distSamples),
    speedsKmh: Float32Array.from(speedSamples),
    zeroTo100Seconds: state.perfTimer.zeroTo100Seconds,
    zeroTo200Seconds: state.perfTimer.zeroTo200Seconds,
    quarterMileSeconds: state.perfTimer.quarterMileSeconds,
    quarterMileSpeedKmh: state.perfTimer.quarterMileSpeedKmh,
  };
  cachedRuns.set(opponent, { ...cached, [surface]: result });
  return result;
}

export function sampleOpponentAtTime(
  run: OpponentDragRun,
  elapsedSeconds: number,
): { distanceM: number; speedKmh: number; finished: boolean } {
  if (!(elapsedSeconds > 0) || run.distancesM.length === 0) {
    return { distanceM: 0, speedKmh: 0, finished: false };
  }
  if (run.quarterMileSeconds !== null && elapsedSeconds >= run.quarterMileSeconds) {
    return {
      distanceM: 400,
      speedKmh: run.quarterMileSpeedKmh ?? run.speedsKmh[run.speedsKmh.length - 1],
      finished: true,
    };
  }
  const lastSampleTime = (run.distancesM.length - 1) * run.sampleIntervalSeconds;
  if (run.recorded && run.quarterMileSeconds !== null && elapsedSeconds > lastSampleTime) {
    const distance = run.distancesM.at(-1) ?? 0;
    const speed = run.speedsKmh.at(-1) ?? 0;
    const fraction = (elapsedSeconds - lastSampleTime) / Math.max(0.001, run.quarterMileSeconds - lastSampleTime);
    return { distanceM: distance + (400 - distance) * fraction,
      speedKmh: speed + ((run.quarterMileSpeedKmh ?? speed) - speed) * fraction, finished: false };
  }
  const exactIndex = elapsedSeconds / run.sampleIntervalSeconds;
  const idx0 = Math.min(run.distancesM.length - 1, Math.floor(exactIndex));
  const idx1 = Math.min(run.distancesM.length - 1, idx0 + 1);
  const frac = Math.max(0, Math.min(1, exactIndex - idx0));
  const distanceM = Math.min(400, run.distancesM[idx0] + frac * (run.distancesM[idx1] - run.distancesM[idx0]));
  const speedKmh = run.speedsKmh[idx0] + frac * (run.speedsKmh[idx1] - run.speedsKmh[idx0]);
  return { distanceM, speedKmh, finished: distanceM >= 400 };
}
