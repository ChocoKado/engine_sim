export const SPEED_OF_SOUND_MPS = 343;
export const FLYBY_ENTRY_M = -145;
export const FLYBY_EXIT_M = 115;
export const FLYBY_SPAN_M = FLYBY_EXIT_M - FLYBY_ENTRY_M;
export const FLYBY_LATERAL_M = 4.4;
export const FLYBY_CAMERA_HEIGHT_M = 1.32;

export interface FlybyTelemetry {
  /** Longitudinal position along the straight relative to the trackside observer (m). */
  longitudinalM: number;
  /** Straight-line distance from vehicle to trackside observer/mic (m). */
  distanceM: number;
  /** Acoustic propagation delay `distanceM / SPEED_OF_SOUND_MPS` (seconds). */
  propagationDelaySeconds: number;
  /** Instantaneous observed/emitted frequency ratio `c / (c - v_radial)`. */
  dopplerRatio: number;
  /** Distance & pass-window amplitude gain (`0..1.25`), crossfading smoothly at wrap boundaries. */
  distanceGain: number;
  /** Air-absorption high-frequency retention (`0.22..1`). */
  airBrightness: number;
  /** Observer stereo pan (`-1` left approach -> `0` pass-by -> `+1` right departure). */
  stereoPan: number;
  /** Vehicle aspect cosine seen by observer (`+1` approaching nose/intake, `-1` receding tailpipe). */
  frontRearAspect: number;
  /** Aerodynamic boundary-layer pass-by whoosh intensity (`0..1`). */
  passWhoosh: number;
}

export function advanceFlybyPosition(currentM: number, speedMps: number, dtSeconds: number): number {
  if (!(dtSeconds > 0)) return currentM;
  if (speedMps < 1.2) {
    // Keep stationary / staging vehicles right beside the pit-wall observer for revving & launch.
    const target = -5.5;
    return currentM + (target - currentM) * Math.min(1, dtSeconds * 3.5);
  }
  let next = currentM + speedMps * dtSeconds;
  while (next > FLYBY_EXIT_M) next -= FLYBY_SPAN_M;
  while (next < FLYBY_ENTRY_M) next += FLYBY_SPAN_M;
  return next;
}

export function computeFlybyTelemetry(longitudinalM: number, speedMps: number): FlybyTelemetry {
  const s = Math.min(FLYBY_EXIT_M, Math.max(FLYBY_ENTRY_M, longitudinalM));
  const v = Math.max(0, Math.min(165, speedMps));
  const distanceM = Math.hypot(s, FLYBY_LATERAL_M);
  const propagationDelaySeconds = distanceM / SPEED_OF_SOUND_MPS;
  // Positive radialVelocity means approaching the observer (`s < 0`).
  const radialVelocity = v > 0 ? (-v * s) / distanceM : 0;
  const dopplerRatio = SPEED_OF_SOUND_MPS / Math.max(120, SPEED_OF_SOUND_MPS - radialVelocity);

  // Smooth fade-in/out near loop wrap edges so the time-of-flight delay resets silently.
  const entryFade = Math.min(1, Math.max(0, (s - FLYBY_ENTRY_M) / 22));
  const exitFade = Math.min(1, Math.max(0, (FLYBY_EXIT_M - s) / 22));
  const windowEnvelope = entryFade * exitFade;

  const inverseDistance = 7.2 / (distanceM + 2.2);
  const distanceGain = Math.min(1.22, inverseDistance ** 0.78) * windowEnvelope;
  const airBrightness = Math.min(1, Math.max(0.24, 1 - (distanceM - FLYBY_LATERAL_M) / 175));
  const stereoPan = Math.max(-0.92, Math.min(0.92, s / Math.hypot(s, 13.5)));
  const frontRearAspect = Math.max(-1, Math.min(1, -s / Math.hypot(s, FLYBY_LATERAL_M * 1.15)));
  const proximity = Math.exp(-((s / 8.5) ** 2));
  const passWhoosh = proximity * Math.min(1, (v / 52) ** 1.45) * windowEnvelope;

  return {
    longitudinalM: s,
    distanceM,
    propagationDelaySeconds,
    dopplerRatio,
    distanceGain,
    airBrightness,
    stereoPan,
    frontRearAspect,
    passWhoosh,
  };
}
