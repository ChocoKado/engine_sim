"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Vehicle } from "../data/vehicles";
import type { SpatialAudioFrame } from "../hooks/useEngineAudio";
import type { AcousticEnvironment } from "../lib/acoustic-ir";
import { opponentElapsedSeconds, sampleOpponentAtTime, simulateOpponentDragRun } from "../lib/drag-race";
import { advanceFlybyPosition } from "../lib/flyby";
import { resolvePixelVehicleSpec } from "../lib/pixel-art";
import type { PixelVehicleSpec } from "../lib/pixel-art";
import { rpmFromRadiansPerSecond } from "../lib/simulation";
import type { SimulationState } from "../lib/simulation";

const STAGE_W = 320;
const STAGE_H = 112;
const ROAD_TOP_Y = 78;
const PLAYER_GROUND_Y = 98;
const OPPONENT_GROUND_Y = 85;

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

function pxRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angleRad: number,
  rimColor: string,
  caliperColor: string,
  discGlow: number,
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  // Pixelated circular tire + rim + spokes + brake rotor glow!
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      const distSq = dx * dx + dy * dy;
      if (distSq > r * r + 1) continue;
      if (distSq >= (r - 2) * (r - 2)) {
        // Tire rubber with subtle tread highlight
        ctx.fillStyle = (dx + dy) % 3 === 0 ? "#1e242d" : "#0e1218";
        ctx.fillRect(x + dx, y + dy, 1, 1);
      } else if (distSq >= (r - 3) * (r - 3)) {
        // Outer lip of alloy wheel
        ctx.fillStyle = rimColor;
        ctx.fillRect(x + dx, y + dy, 1, 1);
      } else {
        // Dark wheel well + glowing brake disc + rotating spokes!
        const spokeAngle = Math.atan2(dy, dx) - angleRad;
        const spoke = Math.abs(Math.sin(spokeAngle * 2.5)) < 0.28;
        if (distSq <= 2) {
          ctx.fillStyle = "#e2e8f0";
        } else if (spoke) {
          ctx.fillStyle = rimColor;
        } else if (discGlow > 0.08 && distSq <= (r - 3.5) ** 2) {
          ctx.fillStyle = discGlow > 0.55 ? "#ff6b2b" : "#b9381e";
        } else if (dx === -2 && dy >= -1 && dy <= 1) {
          ctx.fillStyle = caliperColor;
        } else {
          ctx.fillStyle = "#171d26";
        }
        ctx.fillRect(x + dx, y + dy, 1, 1);
      }
    }
  }
}

/**
 * Draws a right-facing (`+X` forward, `-X` tailpipe) Pixel Car Racer side-profile sprite
 * anchored around rear tire contact `(rearAxleX, groundY)`.
 */
function drawPixelVehicle(
  ctx: CanvasRenderingContext2D,
  spec: PixelVehicleSpec,
  rearAxleX: number,
  groundY: number,
  frontAngle: number,
  rearAngle: number,
  pitchDeg: number,
  discGlow: number,
  flameStrength: number,
  nosInjecting: boolean,
  wetBlink: boolean,
  scale = 1,
) {
  ctx.save();
  ctx.translate(Math.round(rearAxleX), Math.round(groundY));
  if (scale !== 1) ctx.scale(scale, scale);

  const r = spec.wheelRadiusPx;
  const wheelbase = spec.isBike ? 36 : spec.archetype === "formula1" || spec.archetype === "enduranceProto" ? 58 : 52;
  const frontAxleX = wheelbase;

  // Ground drop shadow (stays flat on asphalt even during wheelies!)
  pxRect(ctx, -10, -1, wheelbase + 20, 2, "rgba(4, 7, 14, 0.68)");

  // Pivot around rear contact patch for motorcycle wheelies, launch squat, and brake dive!
  if (Math.abs(pitchDeg) > 0.15) {
    ctx.rotate((-pitchDeg * Math.PI) / 180);
  }

  let tailTipX = -14;
  let exhaustY = -7;

  if (spec.isBike) {
    const isClassic = spec.archetype === "classicBike";
    tailTipX = -11;
    exhaustY = -9;

    // Gold USD front fork & swingarm + gold chain
    pxRect(ctx, 2, -r - 1, 14, 3, "#64748b");
    pxRect(ctx, 2, -r + 1, 12, 1, "#eab308");
    for (let s = 0; s < 12; s += 1) {
      pxRect(ctx, frontAxleX - s * 0.65, -r - s * 1.45, 2, 2, s > 5 ? "#eab308" : "#cbd5e1");
    }

    // Engine block + radiator + exhaust pipe + upswept canister
    pxRect(ctx, 13, -r - 8, 13, 9, "#334155");
    pxRect(ctx, 15, -r - 6, 9, 5, "#94a3b8");
    pxRect(ctx, 27, -r - 9, 3, 9, "#1e293b"); // Radiator
    pxRect(ctx, 14, -5, 14, 2, "#d97706"); // Header pipe
    pxRect(ctx, -9, -11, 13, 3, "#cbd5e1"); // Muffler can
    pxRect(ctx, -10, -11, 2, 3, "#0f172a");

    // Sculpted fairing, fuel tank & upswept tail cowl with 1px pixel outline
    pxRect(ctx, 21, -r - 13, 21, 10, "#090d16");
    pxRect(ctx, 22, -r - 12, 19, 8, spec.bodyHex);
    pxRect(ctx, 24, -r - 12, 15, 2, spec.highlightHex);
    pxRect(ctx, 23, -r - 6, 14, 2, spec.accentHex);
    // Nose cone & bubble windscreen + bright LED headlight
    pxRect(ctx, 37, -r - 16, 9, 6, spec.bodyHex);
    pxRect(ctx, 35, -r - 19, 7, 3, "#7dd3fc");
    pxRect(ctx, 45, -r - 13, 2, 3, isClassic ? "#fde047" : "#f0f9ff");
    // Fuel tank + rider seat + upswept tail
    pxRect(ctx, 14, -r - 16, 12, 5, spec.bodyHex);
    pxRect(ctx, 15, -r - 16, 9, 1, spec.highlightHex);
    pxRect(ctx, 5, -r - 13, 10, 3, "#111827");
    pxRect(ctx, -8, -r - (isClassic ? 15 : 17), 14, 4, spec.bodyHex);
    pxRect(ctx, -9, -r - (isClassic ? 14 : 16), 2, 2, "#ff2a38");

    // Tucked-in Pixel Rider (helmet + visor + racing suit + boot)
    pxRect(ctx, 11, -r - 22, 15, 7, "#1e293b"); // Torso in racing leathers
    pxRect(ctx, 13, -r - 21, 10, 2, spec.accentHex);
    pxRect(ctx, 25, -r - 25, 8, 7, spec.bodyHex); // Aerodynamic Helmet
    pxRect(ctx, 30, -r - 23, 3, 3, "#38bdf8"); // Tinted Visor
    pxRect(ctx, 10, -r - 14, 5, 7, "#0f172a"); // Leg & knee slider
  } else if (spec.archetype === "formula1") {
    tailTipX = -18;
    exhaustY = -10;
    // Flat carbon floor + sculpted sidepod + airbox + front/rear multi-element wings
    pxRect(ctx, -15, -5, wheelbase + 32, 3, "#0b0f17");
    pxRect(ctx, -12, -13, wheelbase + 22, 8, spec.bodyHex);
    pxRect(ctx, 6, -14, 30, 3, spec.highlightHex);
    pxRect(ctx, 10, -10, 24, 3, spec.accentHex);
    // Tall airbox & shark fin
    pxRect(ctx, 8, -21, 16, 8, spec.bodyHex);
    pxRect(ctx, -8, -19, 17, 5, spec.shadeHex);
    // Driver helmet + Modern Halo
    pxRect(ctx, 25, -18, 6, 5, "#facc15");
    if (spec.hasHalo) {
      pxRect(ctx, 22, -19, 14, 2, "#1e293b");
      pxRect(ctx, 34, -18, 2, 5, "#1e293b");
    }
    // High Rear Wing + Low Swept Front Wing
    pxRect(ctx, -17, -23, 8, 12, spec.accentHex);
    pxRect(ctx, -18, -24, 10, 3, spec.bodyHex);
    pxRect(ctx, wheelbase + 9, -7, 11, 3, spec.accentHex);
    pxRect(ctx, -17, -9, 2, 3, wetBlink ? "#ff1e2e" : "#7f1d1d");
  } else {
    // Pixel Car Racer Authentic Side-Profile Coupe / Supercar / Proto!
    const isProto = spec.archetype === "enduranceProto";
    const isWedge = spec.archetype === "wedgeHyper";
    const isPorsche = spec.archetype === "porscheFastback";
    const isMuscle = spec.archetype === "muscleBlower";
    const isGtr = spec.archetype === "gtrCoupe";
    const isRally = spec.archetype === "rallySport";

    const rearOverhang = 16;
    const frontOverhang = isProto ? 18 : 16;
    const bodyLeft = -rearOverhang;
    const bodyW = rearOverhang + wheelbase + frontOverhang;
    const bodyH = isProto ? 10 : isWedge ? 11 : isMuscle || isGtr || isRally ? 13 : 12;
    const sillY = -4;
    const beltY = sillY - bodyH;
    tailTipX = bodyLeft - 2;
    exhaustY = -6;

    // 1. Black 1px Outer Silhouette + Carbon Splitter/Diffuser Skirts
    pxRect(ctx, bodyLeft - 1, beltY - 1, bodyW + 2, bodyH + 2, "#070a12");
    pxRect(ctx, bodyLeft - 2, -5, bodyW + 4, 2, "#111827");

    // 2. Main Lower Body Paint + Shade Skirt + Beltline Specular Highlight
    pxRect(ctx, bodyLeft, beltY, bodyW, bodyH, spec.bodyHex);
    pxRect(ctx, bodyLeft + 2, beltY, bodyW - 5, 2, spec.highlightHex);
    pxRect(ctx, bodyLeft, sillY - 3, bodyW, 3, spec.shadeHex);
    // Tapered front nose bevel
    pxRect(ctx, bodyLeft + bodyW - 4, beltY, 4, 3, "#070a12");
    pxRect(ctx, bodyLeft + bodyW - 3, beltY + 2, 3, bodyH - 3, spec.bodyHex);

    //Mazda 787B / Livery accent stripe
    if (isProto || isMuscle) {
      pxRect(ctx, bodyLeft + 8, beltY + 4, bodyW - 18, 3, spec.accentHex);
    }

    // 3. Greenhouse Roofline & Tinted Pixel Cabin Windows!
    if (!spec.isOpenTop) {
      const cabinLeft = isProto ? 12 : isWedge ? 10 : isPorsche ? 4 : 7;
      const cabinW = isProto ? 26 : isWedge ? 31 : isPorsche ? 34 : isGtr || isRally ? 33 : 31;
      const cabinH = isProto ? 7 : isWedge ? 7 : isPorsche ? 8 : 9;
      const roofY = beltY - cabinH;

      // Stepped pixel A-pillar & C-pillar fastback slope
      for (let row = 0; row < cabinH; row += 1) {
        const t = row / cabinH; // 0 at roof top -> 1 at beltline
        const leftInset = isPorsche || isWedge ? Math.round((1 - t) * 11) : Math.round((1 - t) * 7);
        const rightInset = Math.round((1 - t) * (isProto || isWedge ? 9 : 7));
        const rx = cabinLeft + leftInset;
        const rw = cabinW - leftInset - rightInset;
        pxRect(ctx, rx - 1, roofY + row, rw + 2, 1, "#070a12");
        pxRect(ctx, rx, roofY + row, rw, 1, row < 2 ? spec.highlightHex : spec.bodyHex);
        if (row >= 2 && row <= cabinH - 2 && rw > 6) {
          // Tinted glass window + B-pillar + diagonal pixel reflection!
          pxRect(ctx, rx + 2, roofY + row, rw - 4, 1, "#1e3a5f");
          pxRect(ctx, rx + rw - 6 - row, roofY + row, 2, 1, "#7dd3fc");
          if (!isProto) pxRect(ctx, rx + Math.floor(rw * 0.48), roofY + row, 2, 1, "#0b0f19");
        }
      }
    } else {
      // Carrera GT Open-Top Targa Windshield + Roll Hoops!
      for (let row = 0; row < 6; row += 1) {
        pxRect(ctx, 31 + row, beltY - 6 + row, 5, 1, "#7dd3fc");
      }
      pxRect(ctx, 13, beltY - 5, 5, 5, "#cbd5e1");
    }

    // 4. Model-Specific Pixel Aero, Scoops, Intercooler & Lights!
    if (spec.hasBlowerScoop) {
      // Gleaming Chrome Roots Supercharger Bug-Catcher!
      pxRect(ctx, 36, beltY - 6, 11, 6, "#cbd5e1");
      pxRect(ctx, 45, beltY - 5, 3, 4, "#ef4444");
    } else if (spec.hasHoodScoop) {
      pxRect(ctx, 41, beltY - 3, 8, 3, spec.bodyHex);
      pxRect(ctx, 47, beltY - 2, 2, 2, "#090d16");
    }

    if (spec.hasFrontIntercooler) {
      // PCR Signature Front-Mount Intercooler (FMIC) silver core!
      pxRect(ctx, bodyLeft + bodyW - 6, -9, 5, 4, "#cbd5e1");
      pxRect(ctx, bodyLeft + bodyW - 5, -8, 3, 1, "#64748b");
    }

    if (spec.hasBigWing) {
      const wingH = isProto ? 11 : 9;
      pxRect(ctx, bodyLeft + 2, beltY - wingH, 2, wingH, "#0f172a");
      pxRect(ctx, bodyLeft - 2, beltY - wingH - 2, 9, 3, spec.accentHex);
      pxRect(ctx, bodyLeft - 2, beltY - wingH - 3, 3, 5, spec.bodyHex);
    } else if (spec.hasHoopWing) {
      pxRect(ctx, bodyLeft + 1, beltY - 5, 2, 5, spec.bodyHex);
      pxRect(ctx, bodyLeft - 1, beltY - 6, 7, 2, spec.highlightHex);
    }

    // Pixel Headlights (`+X` nose) & Iconic Taillights (`-X` tail)
    pxRect(ctx, bodyLeft + bodyW - 3, beltY + 3, 3, 3, isMuscle ? "#fde047" : "#e0f2fe");
    if (isGtr) {
      // Twin GT-R red pixel rings!
      pxRect(ctx, bodyLeft, beltY + 2, 2, 3, "#ff1e2e");
      pxRect(ctx, bodyLeft + 3, beltY + 2, 2, 3, "#ff1e2e");
    } else if (isPorsche) {
      pxRect(ctx, bodyLeft, beltY + 3, 4, 2, "#ff2432");
    } else {
      pxRect(ctx, bodyLeft, beltY + 2, 3, 4, "#ff2432");
    }
    if (wetBlink) {
      pxRect(ctx, bodyLeft - 1, -7, 2, 2, "#ff1e2e");
    }

    // Carved black pixel wheel-arch wells around both axles
    for (const ax of [0, frontAxleX]) {
      for (let dy = -r - 2; dy <= 0; dy += 1) {
        for (let dx = -r - 2; dx <= r + 2; dx += 1) {
          if (dx * dx + dy * dy <= (r + 2) * (r + 2)) {
            ctx.fillStyle = "#070a11";
            ctx.fillRect(ax + dx, dy, 1, 1);
          }
        }
      }
    }
    // Dual chrome exhaust tip
    pxRect(ctx, bodyLeft - 2, -7, 3, 2, "#cbd5e1");
  }

  // Spinning Pixel Wheels + Brake Rotor Glow
  drawPixelWheel(ctx, 0, -r, r, rearAngle, spec.rimHex, spec.caliperHex, discGlow * 0.7);
  drawPixelWheel(ctx, frontAxleX, -r, r, frontAngle, spec.rimHex, spec.caliperHex, discGlow);

  // Jagged Pixel Exhaust Flame / Electric Cyan NOS Jet!
  const jetStrength = Math.max(flameStrength, nosInjecting ? 0.92 : 0);
  if (jetStrength > 0.06) {
    const len = Math.round((nosInjecting ? 14 : 8) + jetStrength * 16 + ((Date.now() >> 5) % 4));
    const outerColor = nosInjecting ? "#00b4d8" : "#ff4500";
    const midColor = nosInjecting ? "#00f0ff" : "#ffb703";
    const coreColor = nosInjecting ? "#e0fbfc" : "#fffbeb";
    pxRect(ctx, tailTipX - len, exhaustY - 2, len, 5, outerColor);
    pxRect(ctx, tailTipX - Math.round(len * 0.72), exhaustY - 1, Math.round(len * 0.72), 3, midColor);
    pxRect(ctx, tailTipX - Math.round(len * 0.42), exhaustY, Math.round(len * 0.42), 1, coreColor);
  }

  ctx.restore();
}

export function PixelStage({
  vehicle,
  opponentVehicle = null,
  opponentStartMs,
  acousticEnvironment = "open",
  readState,
  readExhaustFlame,
  onSpatialAudio,
}: {
  vehicle: Vehicle;
  opponentVehicle?: Vehicle | null;
  opponentStartMs?: number | null;
  acousticEnvironment?: AcousticEnvironment;
  readState: () => SimulationState;
  readExhaustFlame: (advanceMs?: number) => number;
  onSpatialAudio?: (frame: SpatialAudioFrame) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [flybyMode, setFlybyMode] = useState(false);

  const playerSpec = useMemo(() => resolvePixelVehicleSpec(vehicle), [vehicle]);
  const opponentSpec = useMemo(
    () => (opponentVehicle ? resolvePixelVehicleSpec(opponentVehicle) : null),
    [opponentVehicle],
  );
  const opponentRun = useMemo(
    () => (opponentVehicle ? simulateOpponentDragRun(opponentVehicle) : null),
    [opponentVehicle],
  );

  const liveRefs = useRef({
    vehicle,
    playerSpec,
    opponentSpec,
    opponentRun,
    opponentStartMs,
    acousticEnvironment,
    flybyMode,
    readState,
    readExhaustFlame,
    onSpatialAudio,
  });
  liveRefs.current = {
    vehicle,
    playerSpec,
    opponentSpec,
    opponentRun,
    opponentStartMs,
    acousticEnvironment,
    flybyMode,
    readState,
    readExhaustFlame,
    onSpatialAudio,
  };

  useEffect(() => {
    return () => {
      liveRefs.current.onSpatialAudio?.({
        cameraFrontRear: 0,
        stereoPan: 0,
        flybyActive: false,
        flybyPositionM: -5.5,
      });
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const rawCtx = canvas?.getContext("2d");
    if (!canvas || !rawCtx) return;
    const ctx: CanvasRenderingContext2D = rawCtx;
    ctx.imageSmoothingEnabled = false;

    let rafId = 0;
    let lastMs = performance.now();
    let worldScrollM = 0;
    let frontWheelRad = 0;
    let rearWheelRad = 0;
    let oppWheelRad = 0;
    let lastSpeedMps = 0;
    let smoothPitchDeg = 0;
    let brakeGlow = 0;
    let flybyPosM = -42;
    let smokeAccum = 0;
    const particles: PixelParticle[] = [];

    function render(nowMs: number) {
      const dt = Math.min(0.06, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const {
        vehicle: curVeh,
        playerSpec: pSpec,
        opponentSpec: oSpec,
        opponentRun: oRun,
        opponentStartMs: oppStart,
        acousticEnvironment: env,
        flybyMode: isFlyby,
        readState: getState,
        readExhaustFlame: getFlame,
        onSpatialAudio: sendSpatial,
      } = liveRefs.current;

      const state = getState();
      const speedMps = state.vehicleSpeed;
      const rpm = rpmFromRadiansPerSecond(state.engineAngularVelocity);
      const flame = getFlame(dt * 1000);

      // Update wheel angles & suspension pitch
      const radius = Math.max(0.24, curVeh.physics.rollingRadiusM);
      const frontOmega = state.burnoutActive ? 0 : speedMps / radius;
      const rearOmega = state.wheelAngularVelocity;
      frontWheelRad = (frontWheelRad + frontOmega * dt) % (Math.PI * 2);
      rearWheelRad = (rearWheelRad + rearOmega * dt) % (Math.PI * 2);

      const accelG = Math.max(-1.6, Math.min(1.6, (speedMps - lastSpeedMps) / Math.max(0.008, dt) / 9.81));
      lastSpeedMps = speedMps;
      const wheelieDeg = (state.wheelieAngleRad * 180) / Math.PI;
      const targetPitch = wheelieDeg > 1 ? wheelieDeg : accelG * (pSpec.isBike ? 2.6 : 1.7);
      smoothPitchDeg += (targetPitch - smoothPitchDeg) * (1 - Math.exp(-dt / 0.08));

      const targetBrake = state.brake > 0.05 && speedMps > 2 ? Math.min(1, state.brake * (speedMps / 28)) : 0;
      brakeGlow += (targetBrake - brakeGlow) * (1 - Math.exp(-dt / (targetBrake > brakeGlow ? 0.22 : 0.9)));

      if (isFlyby) {
        flybyPosM = advanceFlybyPosition(flybyPosM, speedMps, dt);
        sendSpatial?.({
          cameraFrontRear: flybyPosM < 0 ? -0.75 : 0.85,
          stereoPan: Math.max(-0.85, Math.min(0.85, flybyPosM / 32)),
          flybyActive: true,
          flybyPositionM: flybyPosM,
        });
      } else {
        worldScrollM += speedMps * dt;
      }

      const scrollPx = isFlyby ? 0 : worldScrollM * 18;
      const isDyno = env === "dyno" && !oSpec && !isFlyby;
      const isTunnel = env === "tunnel";

      // 1. Pixel Sky / Tunnel / Dyno Garage Backdrop
      if (isTunnel) {
        pxRect(ctx, 0, 0, STAGE_W, ROAD_TOP_Y, "#12131c");
        pxRect(ctx, 0, 0, STAGE_W, 14, "#090a10");
        // Scrolling concrete tunnel ribs & glowing sodium-amber ceiling lights!
        const tunnelOffset = Math.floor(scrollPx * 0.65) % 64;
        for (let x = -tunnelOffset; x < STAGE_W + 64; x += 64) {
          pxRect(ctx, x, 14, 4, ROAD_TOP_Y - 14, "#1b1e2b");
          pxRect(ctx, x + 22, 6, 18, 4, "#ffb703");
          pxRect(ctx, x + 18, 10, 26, 3, "rgba(255, 183, 3, 0.22)");
        }
        pxRect(ctx, 0, ROAD_TOP_Y - 8, STAGE_W, 8, "#1f2433");
      } else if (isDyno) {
        pxRect(ctx, 0, 0, STAGE_W, ROAD_TOP_Y, "#171c28");
        for (let y = 8; y < ROAD_TOP_Y - 12; y += 10) {
          pxRect(ctx, 0, y, STAGE_W, 1, "#22293a");
        }
        // PCR Garage Tool Cabinets, Lift Post, Banner & Cooling Blower
        pxRect(ctx, 18, 22, 56, 18, "#0f172a");
        pxRect(ctx, 20, 24, 52, 14, "#1e293b");
        pxRect(ctx, 24, 28, 44, 4, "#ff3d2e");
        pxRect(ctx, 26, 46, 36, 32, "#b91c1c");
        pxRect(ctx, 28, 50, 32, 5, "#cbd5e1");
        pxRect(ctx, 28, 58, 32, 5, "#cbd5e1");
        pxRect(ctx, 248, 52, 26, 26, "#334155"); // Front cooling fan box
        pxRect(ctx, 244, 56, 4, 18, "#38bdf8");
      } else {
        // Wangan Midnight Starry Sky + Parallax City Skyline + Highway Lamps!
        pxRect(ctx, 0, 0, STAGE_W, 28, "#070b18");
        pxRect(ctx, 0, 28, STAGE_W, 26, "#0d162c");
        pxRect(ctx, 0, 54, STAGE_W, ROAD_TOP_Y - 54, "#162240");
        for (let s = 0; s < 18; s += 1) {
          const sx = (s * 53 + 11) % STAGE_W;
          const sy = (s * 17 + 5) % 34;
          pxRect(ctx, sx, sy, 1, 1, s % 3 === 0 ? "#bae6fd" : "#64748b");
        }
        // Parallax buildings
        const cityScroll = Math.floor(scrollPx * 0.08);
        for (let b = -1; b < 14; b += 1) {
          const idx = ((b + Math.floor(cityScroll / 28)) % 14 + 14) % 14;
          const bx = b * 28 - (cityScroll % 28);
          const bh = 18 + ((idx * 19) % 28);
          const by = ROAD_TOP_Y - 6 - bh;
          pxRect(ctx, bx, by, 24, bh, idx % 2 === 0 ? "#0c1324" : "#10192e");
          for (let wy = by + 4; wy < ROAD_TOP_Y - 10; wy += 5) {
            for (let wx = bx + 3; wx < bx + 20; wx += 5) {
              if ((wx + wy + idx) % 4 === 0) pxRect(ctx, wx, wy, 2, 2, idx % 3 === 0 ? "#38bdf8" : "#fde047");
            }
          }
        }
        // Highway lamp posts + guardrail
        const lampScroll = Math.floor(scrollPx * 0.45) % 88;
        for (let lx = -lampScroll; lx < STAGE_W + 88; lx += 88) {
          pxRect(ctx, lx, 30, 2, ROAD_TOP_Y - 30, "#334155");
          pxRect(ctx, lx - 4, 29, 10, 2, "#64748b");
          pxRect(ctx, lx - 2, 31, 8, 2, "#fde68a");
        }
        pxRect(ctx, 0, ROAD_TOP_Y - 6, STAGE_W, 3, "#64748b");
        pxRect(ctx, 0, ROAD_TOP_Y - 3, STAGE_W, 3, "#1e293b");
      }

      // 2. Pixel Asphalt Road / Dyno Floor / 2-Lane Drag Strip
      pxRect(ctx, 0, ROAD_TOP_Y, STAGE_W, STAGE_H - ROAD_TOP_Y, state.wetSurface ? "#0d1522" : "#181e29");
      pxRect(ctx, 0, ROAD_TOP_Y, STAGE_W, 2, "#475569");
      if (isDyno) {
        for (let tx = 0; tx < STAGE_W; tx += 16) {
          pxRect(ctx, tx, ROAD_TOP_Y + 2, 8, STAGE_H - ROAD_TOP_Y - 2, tx % 32 === 0 ? "#1e2636" : "#151b26");
        }
        // Steel Dyno Rollers under rear & front wheels!
        const rollerSpin = Math.floor(rearWheelRad * 3) % 4;
        for (const rx of [112, 112 + (pSpec.isBike ? 36 : 52)]) {
          pxRect(ctx, rx - 9, PLAYER_GROUND_Y - 1, 18, 5, "#475569");
          pxRect(ctx, rx - 7 + rollerSpin, PLAYER_GROUND_Y, 4, 3, "#cbd5e1");
        }
      } else {
        const dashOffset = Math.floor(scrollPx) % 36;
        for (let dx = -dashOffset; dx < STAGE_W + 36; dx += 36) {
          pxRect(ctx, dx, oSpec ? ROAD_TOP_Y + 13 : ROAD_TOP_Y + 16, 18, 2, oSpec ? "#f8fafc" : "#eab308");
        }
        // Red & white racing kerbs on top edge
        const kerbOffset = Math.floor(scrollPx) % 24;
        for (let kx = -kerbOffset; kx < STAGE_W + 24; kx += 24) {
          pxRect(ctx, kx, ROAD_TOP_Y, 12, 2, "#dc2626");
          pxRect(ctx, kx + 12, ROAD_TOP_Y, 12, 2, "#f1f5f9");
        }
      }

      // 3. Position Vehicles & Render Opponent (Far Lane) + Player (Near Lane)
      const idleJitterY = state.engineOn && speedMps < 1.5 && (curVeh.geometry.rotary || rpm > curVeh.physics.idleRpm * 1.4)
        ? Math.round(Math.sin(nowMs * 0.055) * 0.65)
        : 0;
      const playerRearX = isFlyby
        ? Math.round(STAGE_W * 0.5 + flybyPosM * 4.2)
        : oSpec ? 88 : 112;
      const wetBlink = Boolean(state.wetSurface && Math.sin(nowMs * 0.03) > 0);

      if (oSpec && oRun && !isFlyby) {
        const userDistM = state.perfTimer.quarterMileSeconds !== null ? 400 : state.perfTimer.distanceM;
        const oppElapsed = opponentElapsedSeconds(state.perfTimer, oppStart, nowMs);
        const oppSample = sampleOpponentAtTime(oRun, oppElapsed);
        oppWheelRad = (oppWheelRad + (oppSample.speedKmh / 3.6 / 0.33) * dt) % (Math.PI * 2);
        const leadPx = Math.max(-95, Math.min(135, (oppSample.distanceM - userDistM) * 2.6));
        drawPixelVehicle(
          ctx,
          oSpec,
          playerRearX + leadPx,
          OPPONENT_GROUND_Y,
          oppWheelRad,
          oppWheelRad,
          0,
          0,
          0,
          false,
          wetBlink,
          0.86,
        );
      }

      // Wet road specular reflection under player car
      if (state.wetSurface && !isDyno) {
        pxRect(ctx, playerRearX - 10, PLAYER_GROUND_Y + 2, pSpec.lengthPx - 12, 4, "rgba(56, 189, 248, 0.14)");
        pxRect(ctx, playerRearX - 14, PLAYER_GROUND_Y + 2, 5, 3, "rgba(255, 36, 50, 0.32)");
      }

      drawPixelVehicle(
        ctx,
        pSpec,
        playerRearX,
        PLAYER_GROUND_Y + idleJitterY,
        frontWheelRad,
        rearWheelRad,
        smoothPitchDeg,
        brakeGlow,
        flame,
        state.nosInjecting,
        wetBlink,
        1,
      );

      // 4. Pixel Tire Smoke / 2-Stroke Blue Haze / Wet Spray & Speed Lines!
      const twoStrokeEmit = curVeh.twoStroke && state.engineOn ? 0.45 : 0;
      const slipEmit = state.burnoutActive ? 1 : state.tireSlipRatio > 0.15 ? 0.75 : 0;
      const wetEmit = state.wetSurface && speedMps > 6 ? 0.65 : 0;
      const emit = Math.max(twoStrokeEmit, slipEmit, wetEmit);
      smokeAccum += dt;
      if (emit > 0.1 && smokeAccum >= (state.burnoutActive ? 0.025 : 0.05) && particles.length < 42) {
        smokeAccum = 0;
        const color = slipEmit >= wetEmit && slipEmit >= twoStrokeEmit
          ? "#e2e8f0"
          : wetEmit >= twoStrokeEmit
            ? "#93c5fd"
            : "#bfdbfe";
        particles.push({
          x: playerRearX - (slipEmit > 0 || wetEmit > 0 ? 3 : 14),
          y: PLAYER_GROUND_Y - (slipEmit > 0 || wetEmit > 0 ? 3 : 8),
          vx: -(24 + speedMps * 1.8 + Math.random() * 18),
          vy: -(8 + Math.random() * 14),
          age: 0,
          life: state.burnoutActive ? 0.75 : 0.45,
          size: state.burnoutActive ? 5 : 3,
          color,
        });
      }
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const sz = Math.round(p.size + (p.age / p.life) * 4);
        ctx.globalAlpha = Math.max(0, 0.72 * (1 - p.age / p.life));
        pxRect(ctx, p.x, p.y, sz, sz, p.color);
      }
      ctx.globalAlpha = 1;

      // Pixel rain streaks & high-speed NOS / top-speed anime speed lines!
      if (state.wetSurface && !isDyno) {
        for (let rIdx = 0; rIdx < 16; rIdx += 1) {
          const rx = ((rIdx * 47 - Math.floor(nowMs * 0.25)) % STAGE_W + STAGE_W) % STAGE_W;
          const ry = ((rIdx * 29 + Math.floor(nowMs * 0.38)) % STAGE_H);
          pxRect(ctx, rx, ry, 2, 5, "rgba(147, 197, 253, 0.42)");
        }
      }
      if (state.nosInjecting || speedMps * 3.6 > 220) {
        const streakColor = state.nosInjecting ? "rgba(0, 240, 255, 0.55)" : "rgba(255, 255, 255, 0.28)";
        for (let k = 0; k < 6; k += 1) {
          const sy = 14 + ((k * 17) % (STAGE_H - 22));
          const sx = ((STAGE_W - Math.floor(nowMs * 0.8 + k * 73)) % STAGE_W + STAGE_W) % STAGE_W;
          pxRect(ctx, sx, sy, state.nosInjecting ? 26 : 16, 1, streakColor);
        }
      }

      rafId = requestAnimationFrame(render);
    }

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="pixel-stage-wrap">
      <canvas
        ref={canvasRef}
        width={STAGE_W}
        height={STAGE_H}
        className="pixel-stage-canvas"
        aria-label={`${vehicle.brand} ${vehicle.name} 像素動態畫面`}
      />
      <div className="pixel-stage-hud">
        <span className="pixel-stage-tag">
          {flybyMode
            ? "📡 343 m/s 場邊追焦"
            : opponentVehicle
              ? `🏁 VS ${opponentVehicle.name}`
              : acousticEnvironment === "dyno"
                ? "🔧 DYNO 馬力機房"
                : acousticEnvironment === "tunnel"
                  ? "🚇 隧道炸街"
                  : "🌃 灣岸夜道"}
        </span>
        <button
          type="button"
          className="pixel-cam-btn"
          aria-pressed={flybyMode}
          onClick={() => {
            setFlybyMode((prev) => {
              const next = !prev;
              if (!next) {
                onSpatialAudio?.({
                  cameraFrontRear: 0,
                  stereoPan: 0,
                  flybyActive: false,
                  flybyPositionM: -5.5,
                });
              }
              return next;
            });
          }}
        >
          {flybyMode ? "🎥 返回跟車" : "🎥 場邊追焦"}
        </button>
      </div>
    </div>
  );
}
