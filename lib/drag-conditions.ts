export const TIRE_MIN_GRIP_C = 85;
export const TIRE_MAX_GRIP_C = 105;
export const AMBIENT_TIRE_C = 28;

function unit(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function tireGripForTemperature(temperatureC: number): number {
  if (temperatureC < TIRE_MIN_GRIP_C) return 0.62 + 0.38 * unit((temperatureC - AMBIENT_TIRE_C) / (TIRE_MIN_GRIP_C - AMBIENT_TIRE_C));
  return 1 - 0.34 * unit((temperatureC - TIRE_MAX_GRIP_C) / 40);
}

export function advanceRearTireTemperature(
  temperatureC: number, roadSpeed: number, wheelSurfaceSpeed: number, burnout: boolean, wet: boolean, dt: number,
): number {
  const slipSpeed = Math.max(0, wheelSurfaceSpeed - roadSpeed);
  const heat = burnout && slipSpeed > 1 ? Math.min(22, 3.2 + 0.28 * slipSpeed) : Math.min(2.4, 0.20 * slipSpeed);
  const cooling = (temperatureC - AMBIENT_TIRE_C) * (0.024 + 0.048 * unit(roadSpeed / 32) + (wet ? 0.038 : 0));
  return Math.max(AMBIENT_TIRE_C, Math.min(155, temperatureC + dt * (heat - cooling)));
}

export function overloadWearPerSecond(boostBar: number, coolantC: number, spraying: boolean, throttle: number, strength: number): number {
  const boostStress = unit((boostBar - (1.95 + 0.52 * (strength - 1))) / 1.45);
  const nosStress = spraying ? unit((coolantC - (104 + 5 * (strength - 1))) / 14) : 0;
  return (0.18 * boostStress ** 2 * throttle + 0.31 * nosStress ** 2) / strength;
}

export function repairPrice(wear: number): number {
  return Math.round((600 + 2_200 * unit(wear)) / 50) * 50;
}

const SERVICE_STORAGE_PREFIX = "engine_sim.service.v1/";

export function loadEngineServiceWear(vehicleId: string): number {
  try {
    const wear = Number(window.localStorage.getItem(SERVICE_STORAGE_PREFIX + vehicleId));
    return Number.isFinite(wear) ? unit(wear) : 0;
  } catch {
    return 0;
  }
}

export function saveEngineServiceWear(vehicleId: string, wear: number): void {
  try {
    const key = SERVICE_STORAGE_PREFIX + vehicleId;
    if (wear === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, String(unit(wear)));
  } catch {
    // The running simulation still retains wear if storage is blocked.
  }
}
