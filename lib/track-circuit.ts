import type { Vehicle } from "../data/vehicles.ts";
import { rpmFromRadiansPerSecond } from "./simulation.ts";
import type { SimulationState } from "./simulation.ts";
import { getOverallRatio } from "./transmission.ts";

export interface CircuitZone {
  readonly name: string;
  readonly startM: number;
  readonly endM: number;
  /** Reference apex target speed for a standard sportbike / sports car (km/h); `null` = full-throttle straight. */
  readonly targetKmh: number | null;
}

export interface TrackCircuit {
  readonly id: "suzuka" | "monza" | "lemans" | "tsukuba";
  readonly name: string;
  readonly subtitle: string;
  readonly lengthM: number;
  readonly zones: readonly CircuitZone[];
  /** Closed normalized `[x, y]` loop (`0..100`) for SVG live mini-map rendering. */
  readonly mapPoints: readonly [number, number][];
}

export const TRACK_CIRCUITS: readonly TrackCircuit[] = [
  {
    id: "suzuka",
    name: "鈴鹿 GP",
    subtitle: "5.807 km · S 彎節奏、髮夾彎、130R 與減速彎連退檔",
    lengthM: 5807,
    zones: [
      { name: "起跑大直線", startM: 0, endM: 690, targetKmh: null },
      { name: "T1–T2 首彎", startM: 690, endM: 940, targetKmh: 128 },
      { name: "S 彎連續區", startM: 940, endM: 1620, targetKmh: 142 },
      { name: "鄧祿普彎", startM: 1620, endM: 1960, targetKmh: 168 },
      { name: "Degner 1–2", startM: 1960, endM: 2420, targetKmh: 112 },
      { name: "立體交叉下直線", startM: 2420, endM: 2740, targetKmh: null },
      { name: "髮夾彎 Hairpin", startM: 2740, endM: 2940, targetKmh: 66 },
      { name: "200R 加速弧線", startM: 2940, endM: 3560, targetKmh: null },
      { name: "湯匙彎 Spoon", startM: 3560, endM: 3980, targetKmh: 118 },
      { name: "西直線全油門", startM: 3980, endM: 4920, targetKmh: null },
      { name: "130R 高速彎", startM: 4920, endM: 5140, targetKmh: 225 },
      { name: "短衝刺段", startM: 5140, endM: 5310, targetKmh: null },
      { name: "日立減速彎 Chicane", startM: 5310, endM: 5520, targetKmh: 62 },
      { name: "終點直線", startM: 5520, endM: 5807, targetKmh: null },
    ],
    mapPoints: [
      [74, 72], [90, 62], [93, 46], [83, 38], [76, 46], [67, 39], [60, 48],
      [52, 42], [46, 28], [38, 22], [35, 36], [24, 34], [12, 42], [8, 58],
      [18, 68], [36, 62], [54, 56], [64, 58], [68, 68], [74, 72],
    ],
  },
  {
    id: "monza",
    name: "蒙札 Monza",
    subtitle: "5.793 km · 極速大直線 → 第一減速彎 6→1 連環退檔補油",
    lengthM: 5793,
    zones: [
      { name: "起跑超長大直線", startM: 0, endM: 1120, targetKmh: null },
      { name: "第一減速彎 Rettifilo", startM: 1120, endM: 1310, targetKmh: 64 },
      { name: "Curva Grande 全油門", startM: 1310, endM: 2180, targetKmh: null },
      { name: "第二減速彎 Roggia", startM: 2180, endM: 2370, targetKmh: 86 },
      { name: "Lesmo 1 號彎", startM: 2370, endM: 2680, targetKmh: 138 },
      { name: "Lesmo 短直線", startM: 2680, endM: 2860, targetKmh: null },
      { name: "Lesmo 2 號彎", startM: 2860, endM: 3060, targetKmh: 126 },
      { name: "Serraglio 直線", startM: 3060, endM: 3820, targetKmh: null },
      { name: "Ascari 連續彎", startM: 3820, endM: 4160, targetKmh: 152 },
      { name: "後大直線全油門", startM: 4160, endM: 5060, targetKmh: null },
      { name: "Parabolica 拋物線彎", startM: 5060, endM: 5450, targetKmh: 158 },
      { name: "衝線大直線", startM: 5450, endM: 5793, targetKmh: null },
    ],
    mapPoints: [
      [25, 82], [86, 82], [91, 74], [84, 52], [74, 34], [64, 20], [50, 18],
      [48, 30], [44, 52], [38, 58], [18, 60], [10, 72], [16, 82], [25, 82],
    ],
  },
  {
    id: "lemans",
    name: "利曼慕尚環",
    subtitle: "4.850 km · 慕尚超長極速直線、減速彎重煞與油電回充",
    lengthM: 4850,
    zones: [
      { name: "Tertre Rouge 出彎", startM: 0, endM: 260, targetKmh: 155 },
      { name: "慕尚一段極速直線", startM: 260, endM: 1920, targetKmh: null },
      { name: "PlayStation 第一減速彎", startM: 1920, endM: 2140, targetKmh: 108 },
      { name: "慕尚二段極速直線", startM: 2140, endM: 3580, targetKmh: null },
      { name: "Mulsanne 髮夾重煞", startM: 3580, endM: 3780, targetKmh: 68 },
      { name: "Indianapolis 高速段", startM: 3780, endM: 4380, targetKmh: null },
      { name: "Arnage 慢速彎", startM: 4380, endM: 4580, targetKmh: 76 },
      { name: "返場衝刺段", startM: 4580, endM: 4850, targetKmh: null },
    ],
    mapPoints: [
      [18, 76], [16, 54], [24, 22], [48, 18], [52, 26], [78, 22], [90, 32],
      [84, 62], [66, 78], [40, 82], [18, 76],
    ],
  },
  {
    id: "tsukuba",
    name: "筑波 TC2000",
    subtitle: "2.045 km · 雙髮夾緊湊彎道與後直線拉轉計時",
    lengthM: 2045,
    zones: [
      { name: "主看台直線", startM: 0, endM: 310, targetKmh: null },
      { name: "T1 號彎重煞", startM: 310, endM: 470, targetKmh: 68 },
      { name: "S 彎短銜接", startM: 470, endM: 710, targetKmh: 118 },
      { name: "第一髮夾彎", startM: 710, endM: 880, targetKmh: 60 },
      { name: "Dunlop 高速彎", startM: 880, endM: 1140, targetKmh: 126 },
      { name: "第二髮夾彎", startM: 1140, endM: 1310, targetKmh: 64 },
      { name: "後直線全油門", startM: 1310, endM: 1760, targetKmh: null },
      { name: "最終高速右彎", startM: 1760, endM: 1960, targetKmh: 132 },
      { name: "衝線段", startM: 1960, endM: 2045, targetKmh: null },
    ],
    mapPoints: [
      [26, 76], [74, 76], [84, 64], [74, 52], [52, 54], [44, 40], [58, 26],
      [82, 26], [88, 38], [62, 38], [22, 34], [12, 54], [16, 72], [26, 76],
    ],
  },
];

export interface TrackPilotTelemetry {
  readonly active: boolean;
  readonly circuitId: TrackCircuit["id"];
  readonly lapNumber: number;
  readonly lapDistanceM: number;
  readonly currentLapSeconds: number;
  readonly lastLapSeconds: number | null;
  readonly bestLapSeconds: number | null;
  readonly zoneName: string;
}

export const INITIAL_TRACK_PILOT: TrackPilotTelemetry = {
  active: false,
  circuitId: "suzuka",
  lapNumber: 1,
  lapDistanceM: 0,
  currentLapSeconds: 0,
  lastLapSeconds: null,
  bestLapSeconds: null,
  zoneName: TRACK_CIRCUITS[0].zones[0].name,
};

function cornerGripMultiplier(vehicle: Vehicle): number {
  if (vehicle.kind === "formula1") return 1.52;
  if (vehicle.kind === "endurance") return 1.28;
  if (vehicle.kind === "car") return /gt3|gt4|sto|svj|720s|carrera-gt|gt-r/i.test(vehicle.id) ? 1.10 : 0.98;
  return vehicle.displacementCc <= 350 ? 0.94 : 1.02;
}

export function sampleTrackMapPosition(circuit: TrackCircuit, lapDistanceM: number): [number, number] {
  const pts = circuit.mapPoints;
  if (pts.length === 0) return [50, 50];
  const progress = ((lapDistanceM % circuit.lengthM) + circuit.lengthM) % circuit.lengthM / circuit.lengthM;
  const scaled = progress * (pts.length - 1);
  const idx = Math.min(pts.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  return [
    pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * frac,
    pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * frac,
  ];
}

export function computeTrackPilotStep(
  circuit: TrackCircuit,
  lapDistanceM: number,
  vehicle: Vehicle,
  state: SimulationState,
  shiftCooldownSeconds: number,
): { throttle: number; brake: number; shiftDirection: -1 | 0 | 1; zoneName: string } {
  const pos = ((lapDistanceM % circuit.lengthM) + circuit.lengthM) % circuit.lengthM;
  const gripMult = cornerGripMultiplier(vehicle);
  const currentZone = circuit.zones.find((z) => pos >= z.startM && pos < z.endM) ?? circuit.zones[0];

  const speedMps = state.vehicleSpeed;
  const maxBrakeDecel = (vehicle.physics.maxBrakeAccelerationG ?? 1.05) * 9.80665 * 0.84;

  // Check both active corner speed limit and lookahead braking distance to upcoming slower corners.
  let mustBrakeStrength = 0;
  let holdCornerSpeedMps: number | null = currentZone.targetKmh !== null ? (currentZone.targetKmh * gripMult) / 3.6 : null;

  for (const zone of circuit.zones) {
    if (zone.targetKmh === null) continue;
    const cornerMps = (zone.targetKmh * gripMult) / 3.6;
    if (speedMps <= cornerMps + 0.6) continue;
    let distAhead = zone.startM - pos;
    if (distAhead < 0) distAhead += circuit.lengthM;
    if (distAhead > 480) continue;
    const neededM = (speedMps * speedMps - cornerMps * cornerMps) / (2 * maxBrakeDecel);
    if (distAhead <= neededM + 8) {
      const urgency = Math.min(1, Math.max(0.35, neededM / Math.max(6, distAhead)));
      mustBrakeStrength = Math.max(mustBrakeStrength, urgency);
      holdCornerSpeedMps = holdCornerSpeedMps === null ? cornerMps : Math.min(holdCornerSpeedMps, cornerMps);
    }
  }

  let throttle = 1;
  let brake = 0;
  if (mustBrakeStrength > 0) {
    throttle = 0;
    brake = Math.min(1, 0.45 + 0.55 * mustBrakeStrength);
  } else if (holdCornerSpeedMps !== null) {
    const errorMps = holdCornerSpeedMps - speedMps;
    if (errorMps < -2.2) {
      throttle = 0;
      brake = Math.min(0.85, (-errorMps) / 14);
    } else {
      // Partial maintenance / roll-on cornering throttle.
      throttle = Math.min(0.92, Math.max(0.18, 0.42 + errorMps * 0.14));
      brake = 0;
    }
  }

  // Intelligent Motorsport Shifting (MT crisp upshifts at peak power & aggressive corner-entry rev-match downshifts).
  let shiftDirection: -1 | 0 | 1 = 0;
  if (shiftCooldownSeconds <= 0 && state.shift === null && state.shiftQueue.length === 0) {
    const rpm = rpmFromRadiansPerSecond(state.engineAngularVelocity);
    const refRpm = vehicle.physics.referenceRpm;
    if (state.gear === 0 && state.engineOn) {
      shiftDirection = 1;
    } else if (throttle > 0.68 && brake === 0 && state.gear > 0 && state.gear < vehicle.gears) {
      const upshiftRpm = Math.min(refRpm * 0.965, Math.max(vehicle.physics.peakPowerRpm * 1.02, refRpm * 0.90));
      if (rpm >= upshiftRpm) shiftDirection = 1;
    } else if ((brake > 0.18 || throttle < 0.35) && state.gear > 1) {
      const lowerRatio = getOverallRatio(vehicle, state.gear - 1);
      const wheelOmega = speedMps / vehicle.physics.rollingRadiusM;
      const projectedRpm = rpmFromRadiansPerSecond(wheelOmega * lowerRatio);
      const minPowerbandRpm = vehicle.twoStroke
        ? vehicle.twoStroke.powerbandStartRpm * 0.96
        : refRpm * (brake > 0.35 ? 0.66 : 0.54);
      if (rpm < minPowerbandRpm && projectedRpm < refRpm * 0.91) {
        shiftDirection = -1;
      }
    }
  }

  return { throttle, brake, shiftDirection, zoneName: currentZone.name };
}
