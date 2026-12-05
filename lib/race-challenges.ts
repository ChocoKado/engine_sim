export const TRAFFIC_GOAL_M = 1200;
export const TRAFFIC_CRUISE_KMH = 95;
export const WHEELIE_MIN_DEG = 5.5;
export const WHEELIE_MAX_DEG = 18.4;

const KPH_PER_MPS = 3.6;
const TRAFFIC_LANES = [1, 2, 0, 2, 1, 0, 1, 2] as const;
const TRAFFIC_SPEEDS_MPS = [15, 20, 12, 21, 17, 14, 18, 13] as const;
const MIN_PASS_CLOSING_MPS = 12;
const MAX_FRAME_SECONDS = 0.05;

interface TrafficCar {
  readonly index: number;
  readonly lane: number;
  readonly speedMps: number;
  readonly gapM: number;
  readonly passed: boolean;
}

export interface TrafficRun {
  readonly status: "running" | "clear" | "collision" | "timeout";
  readonly elapsedSeconds: number;
  readonly distanceM: number;
  readonly lane: number;
  readonly lanePosition: number;
  readonly laneChangedAt: number;
  readonly lastNearMissAt: number;
  readonly nearMisses: number;
  readonly combo: number;
  readonly bestCombo: number;
  readonly passCash: number;
  readonly cruiseM: number;
  readonly nextSpawnM: number;
  readonly sequence: number;
  readonly cars: readonly TrafficCar[];
}

function createTrafficCar(index: number, gapM: number): TrafficCar {
  return {
    index,
    lane: TRAFFIC_LANES[index % TRAFFIC_LANES.length],
    speedMps: TRAFFIC_SPEEDS_MPS[index % TRAFFIC_SPEEDS_MPS.length],
    gapM,
    passed: false,
  };
}

export function createTrafficRun(): TrafficRun {
  return {
    status: "running",
    elapsedSeconds: 0,
    distanceM: 0,
    lane: 1,
    lanePosition: 1,
    laneChangedAt: -Infinity,
    lastNearMissAt: -Infinity,
    nearMisses: 0,
    combo: 0,
    bestCombo: 0,
    passCash: 0,
    cruiseM: 0,
    nextSpawnM: 155,
    sequence: 3,
    cars: [createTrafficCar(0, 130), createTrafficCar(1, 191), createTrafficCar(2, 254)],
  };
}

export function changeTrafficLane(run: TrafficRun, direction: -1 | 1): TrafficRun {
  const lane = Math.min(2, Math.max(0, run.lane + direction));
  if (run.status !== "running" || lane === run.lane) return run;
  return { ...run, lane, laneChangedAt: run.elapsedSeconds };
}

export function advanceTrafficRun(run: TrafficRun, speedMps: number, frameSeconds: number): TrafficRun {
  if (run.status !== "running" || !Number.isFinite(speedMps) || !Number.isFinite(frameSeconds) || frameSeconds <= 0) return run;
  const dt = Math.min(frameSeconds, MAX_FRAME_SECONDS);
  const elapsedSeconds = run.elapsedSeconds + dt;
  const speed = Math.max(0, speedMps);
  const traveled = Math.min(TRAFFIC_GOAL_M - run.distanceM, speed * dt);
  const distanceM = run.distanceM + traveled;
  const laneDelta = run.lane - run.lanePosition;
  const lanePosition = run.lanePosition + Math.sign(laneDelta) * Math.min(Math.abs(laneDelta), 3.6 * dt);
  let lastNearMissAt = run.lastNearMissAt;
  let nearMisses = run.nearMisses;
  let combo = elapsedSeconds - lastNearMissAt <= 6 ? run.combo : 0;
  let bestCombo = run.bestCombo;
  let passCash = run.passCash;
  let collision = false;

  const cars: TrafficCar[] = [];
  for (const car of run.cars) {
    const closing = speed - car.speedMps;
    const gapM = car.gapM - closing * dt;
    const sideGap = Math.abs(car.lane - lanePosition);
    const crossed = !car.passed && car.gapM > 0 && gapM <= 0;
    if (Math.min(car.gapM, gapM) <= 5 && Math.max(car.gapM, gapM) >= -4 && sideGap < 0.49) collision = true;
    if (crossed && sideGap >= 0.49 && sideGap <= 1.05
      && closing >= MIN_PASS_CLOSING_MPS && elapsedSeconds - run.laneChangedAt <= 1.15) {
      nearMisses += 1;
      lastNearMissAt = elapsedSeconds;
      combo += 1;
      bestCombo = Math.max(bestCombo, combo);
      passCash += 75 + Math.min(combo - 1, 6) * 25;
    }
    if (gapM > -9 && gapM < 440) cars.push({ ...car, gapM, passed: car.passed || crossed });
  }

  let { nextSpawnM, sequence } = run;
  if (distanceM >= nextSpawnM) {
    cars.push(createTrafficCar(sequence, 165 + (sequence % 4) * 8));
    sequence += 1;
    nextSpawnM += 92 + (sequence % 3) * 12;
  }

  const cruiseM = run.cruiseM + (speed * KPH_PER_MPS >= TRAFFIC_CRUISE_KMH ? traveled : 0);
  return {
    ...run,
    status: collision ? "collision" : distanceM >= TRAFFIC_GOAL_M ? "clear" : elapsedSeconds >= 90 ? "timeout" : "running",
    elapsedSeconds, distanceM, lanePosition, lastNearMissAt, nearMisses, combo, bestCombo, passCash,
    cruiseM, nextSpawnM, sequence, cars,
  };
}

export function trafficBounty(run: TrafficRun): number {
  if (run.status !== "clear") return 0;
  return Math.min(3500, 200 + Math.floor(run.cruiseM * 0.55) + run.passCash);
}

export interface WheelieRun {
  readonly status: "waiting" | "balancing" | "landed" | "overlift" | "timeout";
  readonly elapsedSeconds: number;
  readonly distanceM: number;
  readonly balanceSeconds: number;
  readonly angleDeg: number;
  readonly peakAngleDeg: number;
}

export function createWheelieRun(): WheelieRun {
  return { status: "waiting", elapsedSeconds: 0, distanceM: 0, balanceSeconds: 0, angleDeg: 0, peakAngleDeg: 0 };
}

export function advanceWheelieRun(run: WheelieRun, angleRad: number, speedMps: number, frameSeconds: number): WheelieRun {
  if (run.status !== "waiting" && run.status !== "balancing") return run;
  if (!Number.isFinite(angleRad) || !Number.isFinite(speedMps) || !Number.isFinite(frameSeconds) || frameSeconds <= 0) return run;
  const dt = Math.min(frameSeconds, MAX_FRAME_SECONDS);
  const angleDeg = Math.max(0, angleRad * 180 / Math.PI);
  const elapsedSeconds = run.elapsedSeconds + dt;
  const peakAngleDeg = Math.max(run.peakAngleDeg, angleDeg);
  const telemetry = { ...run, elapsedSeconds, angleDeg, peakAngleDeg };
  if (angleDeg > WHEELIE_MAX_DEG) return { ...telemetry, status: "overlift" };
  const inRange = speedMps >= 3 && angleDeg >= WHEELIE_MIN_DEG;
  if (inRange) {
    return { ...telemetry, status: "balancing", distanceM: run.distanceM + speedMps * dt, balanceSeconds: run.balanceSeconds + dt };
  }
  if (run.status === "balancing") return { ...telemetry, status: "landed" };
  return elapsedSeconds >= 60 ? { ...telemetry, status: "timeout" } : telemetry;
}
