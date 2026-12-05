import { cars } from "../data/cars.ts";
import { enduranceCars } from "../data/endurance-cars.ts";
import { formulaOneCars } from "../data/formula-one.ts";
import { vehicles } from "../data/vehicles.ts";
import type { Vehicle } from "../data/vehicles.ts";

export type EngineSwapId =
  | "2jz"
  | "rb26"
  | "13b"
  | "lfa-v10"
  | "h2r"
  | "hellcat-v8"
  | "r26b"
  | "f2004-v10"
  | "chiron-w16";

function findDonor(id: string, catalog: readonly Vehicle[] = cars): Vehicle {
  const donor = catalog.find((vehicle) => vehicle.id === id);
  if (!donor) throw new Error(`Unknown engine donor: ${id}`);
  return donor;
}

export const ENGINE_SWAP_OPTIONS: readonly { id: EngineSwapId; label: string; vehicle: Vehicle }[] = [
  { id: "2jz", label: "2JZ-GTE 雙渦輪", vehicle: findDonor("toyota-supra-a80") },
  { id: "rb26", label: "RB26DETT 雙渦輪", vehicle: findDonor("nissan-skyline-gtr-r34") },
  { id: "13b", label: "13B-REW 雙轉子", vehicle: findDonor("mazda-rx7-spirit-r") },
  { id: "lfa-v10", label: "LFA 1LR-GUE V10", vehicle: findDonor("lexus-lfa") },
  { id: "h2r", label: "Ninja H2R 機械增壓", vehicle: findDonor("kawasaki-h2r", vehicles) },
  { id: "hellcat-v8", label: "Hellcat 6.2 魯式增壓 V8", vehicle: findDonor("dodge-challenger-hellcat") },
  { id: "r26b", label: "787B R26B 利曼四轉子", vehicle: findDonor("mazda-787b", enduranceCars) },
  { id: "f2004-v10", label: "Ferrari F2004 萬九轉 V10", vehicle: findDonor("ferrari-f2004", formulaOneCars) },
  { id: "chiron-w16", label: "Bugatti Chiron 四渦輪 W16", vehicle: findDonor("bugatti-chiron") },
];

export function canSwapEngine(vehicle: Vehicle): boolean {
  return vehicle.kind === "car" && !vehicle.physics.hybridAssist && !vehicle.physics.electricDrive;
}

// Arcade mass estimate in kg: the catalog has vehicle curb weights but no comparable dressed engine masses.
function estimateEngineMass(vehicle: Vehicle): number {
  const chambers = vehicle.geometry.rotary?.rotors ?? vehicle.audio.firingAnglesRad.length;
  return 38 + 0.035 * vehicle.displacementCc + 6 * chambers
    + (vehicle.turbocharger ? 16 : vehicle.supercharger ? 12 : 0);
}

export function applyEngineSwap(chassis: Vehicle, swapId: EngineSwapId | undefined): Vehicle {
  if (!swapId || !canSwapEngine(chassis)) return chassis;
  const donor = ENGINE_SWAP_OPTIONS.find((option) => option.id === swapId)?.vehicle;
  if (!donor || donor.id === chassis.id) return chassis;

  const engine = donor.physics;
  const fitmentAllowanceKg = donor.kind === "car" ? 15 : 25;
  return {
    ...chassis,
    engineSourceId: donor.id,
    displacementCc: donor.displacementCc,
    engine: donor.engine,
    geometry: donor.geometry,
    audio: donor.audio,
    twoStroke: donor.twoStroke,
    turbocharger: donor.turbocharger,
    supercharger: donor.supercharger,
    physics: {
      ...chassis.physics,
      curbMassKg: Math.round(chassis.physics.curbMassKg - estimateEngineMass(chassis) + estimateEngineMass(donor) + fitmentAllowanceKg),
      lowRpmTorqueRatio: engine.lowRpmTorqueRatio,
      peakTorqueNm: engine.peakTorqueNm,
      peakTorqueRpm: engine.peakTorqueRpm,
      peakTorqueEndRpm: engine.peakTorqueEndRpm,
      peakPowerPs: engine.peakPowerPs,
      peakPowerRpm: engine.peakPowerRpm,
      idleRpm: engine.idleRpm,
      referenceRpm: engine.referenceRpm,
      fuelCutRpm: engine.fuelCutRpm,
      gearFuelCutRpm: undefined,
      engineInertiaKgM2: engine.engineInertiaKgM2,
      frictionNm: engine.frictionNm,
      frictionNmPerRadPerSecond: engine.frictionNmPerRadPerSecond,
      pumpingNmPerRadPerSecond: engine.pumpingNmPerRadPerSecond,
      clutchCapacityNm: Math.max(chassis.physics.clutchCapacityNm, engine.peakTorqueNm * 1.35),
    },
  };
}
