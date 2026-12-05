"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Vehicle } from "../data/vehicles";
import type { SpatialAudioFrame } from "../hooks/useEngineAudio";
import type { AcousticEnvironment } from "../lib/acoustic-ir";
import { opponentElapsedSeconds, sampleOpponentAtTime, simulateOpponentDragRun } from "../lib/drag-race";
import type { OpponentDragRun } from "../lib/drag-race";
import { advanceFlybyPosition } from "../lib/flyby";
import { PIXEL_STAGE_HEIGHT, PIXEL_STAGE_WIDTH, resolvePixelVehicleSpec, resolvePixelViewport } from "../lib/pixel-art";
import type { PixelVehicleSpec } from "../lib/pixel-art";
import { rpmFromRadiansPerSecond } from "../lib/simulation";
import type { SimulationState } from "../lib/simulation";
import type { TuningBuild } from "../lib/vehicle-builds";
import styles from "./PixelStage.module.css";

export type PixelSceneMode = "garage" | "dyno" | "race";

const STAGE_W = PIXEL_STAGE_WIDTH;
const STAGE_H = PIXEL_STAGE_HEIGHT;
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

function firstTile(left: number, spacing: number, offset = 0) {
  return Math.floor((left + offset) / spacing) * spacing - offset;
}

function drawPixelWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angleRad: number,
  rimColor: string,
  rimLipColor: string,
  caliperColor: string,
  discGlow: number,
  dragSlick: boolean,
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const innerRimSq = dragSlick ? (r - 3) * (r - 3) : (r - 2) * (r - 2);
  const spokeOuterSq = dragSlick ? (r - 4) * (r - 4) : (r - 3) * (r - 3);

  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      const distSq = dx * dx + dy * dy;
      if (distSq > r * r + 1) continue;
      if (distSq >= innerRimSq) {
        // Tire sidewall (with yellow sidewall lettering flash on Mickey Drag Slicks!)
        const slickLetter = dragSlick && distSq >= (r - 2) * (r - 2) && Math.abs(Math.sin(Math.atan2(dy, dx) - angleRad)) > 0.92;
        ctx.fillStyle = slickLetter ? "#fde047" : (dx + dy) % 3 === 0 ? "#1e242d" : "#0d1117";
        ctx.fillRect(x + dx, y + dy, 1, 1);
      } else if (distSq >= spokeOuterSq) {
        ctx.fillStyle = rimLipColor;
        ctx.fillRect(x + dx, y + dy, 1, 1);
      } else {
        const spokeAngle = Math.atan2(dy, dx) - angleRad;
        const spoke = Math.abs(Math.sin(spokeAngle * 3)) < 0.27;
        if (distSq <= 2) {
          ctx.fillStyle = "#f1f5f9";
        } else if (spoke) {
          ctx.fillStyle = rimColor;
        } else if (discGlow > 0.08 && distSq <= (r - 3.5) ** 2) {
          ctx.fillStyle = discGlow > 0.55 ? "#ff6b2b" : "#b9381e";
        } else if (dx === -2 && dy >= -1 && dy <= 1) {
          ctx.fillStyle = caliperColor;
        } else {
          ctx.fillStyle = "#151b24";
        }
        ctx.fillRect(x + dx, y + dy, 1, 1);
      }
    }
  }
}

const RACE_DIGITS = [
  "111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
  "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111",
] as const;

function drawRaceNumber(ctx: CanvasRenderingContext2D, number: number, x: number, y: number) {
  const digits = String(number);
  pxRect(ctx, x - 1, y - 1, digits.length * 4 + 1, 7, "#f8fafc");
  for (let index = 0; index < digits.length; index += 1) {
    const glyph = RACE_DIGITS[Number(digits[index])];
    for (let cell = 0; cell < glyph.length; cell += 1) {
      if (glyph[cell] === "1") pxRect(ctx, x + index * 4 + cell % 3, y + Math.floor(cell / 3), 1, 1, "#0f172a");
    }
  }
}

function drawRainbowTip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  pxRect(ctx, x, y, 7, 3, "#38bdf8");
  pxRect(ctx, x, y, 2, 3, "#a855f7");
  pxRect(ctx, x + 4, y, 2, 3, "#facc15");
  pxRect(ctx, x, y + 1, 1, 1, "#1e1735");
}

function drawGoldIntake(ctx: CanvasRenderingContext2D, x: number, y: number) {
  pxRect(ctx, x - 1, y - 1, 11, 5, "#301b13");
  pxRect(ctx, x, y, 9, 1, "#fef08a");
  for (let index = 0; index < 3; index += 1) {
    pxRect(ctx, x + index * 3, y + 1, 2, 2, "#d89e19");
  }
}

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
  const drop = spec.rideDropPx;
  const effectivePitchDeg = pitchDeg + spec.rakePitchDeg;

  // Ground drop shadow
  pxRect(ctx, -11, -1, wheelbase + 22, 2, "rgba(4, 7, 14, 0.72)");
  if (spec.underglowHex) {
    pxRect(ctx, 2, -2, wheelbase - 4, 8, `${spec.underglowHex}28`);
    pxRect(ctx, 7, -1, wheelbase - 14, 5, `${spec.underglowHex}68`);
    pxRect(ctx, 12, 0, wheelbase - 24, 2, `${spec.underglowHex}ad`);
  }

  if (Math.abs(effectivePitchDeg) > 0.15) {
    ctx.rotate((-effectivePitchDeg * Math.PI) / 180);
  }

  let tailTipX = -14;
  let exhaustY = -7 + drop;
  let hoodPipeX = spec.isBike ? 27 : 42;
  let hoodPipeY = spec.isBike ? -r - 15 + drop : -19 + drop;

  // Shift chassis body down by `drop` (`stanceLevel` lowered / slammed!) while wheels remain on ground!
  ctx.save();
  ctx.translate(0, drop);

  if (spec.isBike) {
    const isClassic = spec.archetype === "classicBike";
    tailTipX = -11;
    exhaustY = -9 + drop;
    hoodPipeX = 27;
    hoodPipeY = -r - 17 + drop;

    pxRect(ctx, 2, -r - 1, 14, 3, "#64748b");
    pxRect(ctx, 2, -r + 1, 12, 1, "#eab308");
    for (let s = 0; s < 12; s += 1) {
      pxRect(ctx, frontAxleX - s * 0.65, -r - s * 1.45, 2, 2, s > 5 ? "#eab308" : "#cbd5e1");
    }

    pxRect(ctx, 13, -r - 8, 13, 9, "#334155");
    pxRect(ctx, 15, -r - 6, 9, 5, "#94a3b8");
    pxRect(ctx, 27, -r - 9, 3, 9, "#1e293b");
    pxRect(ctx, 14, -5, 14, 2, "#d97706");
    // Muffler canister (burnt-blue titanium / short side dump / hood-exit chimney!)
    if (!spec.hasHoodExitPipe) {
      pxRect(ctx, spec.hasSidePipe ? 8 : -9, -11, spec.hasSidePipe ? 8 : 13, 3, spec.hasTitaniumTip ? "#38bdf8" : "#cbd5e1");
      if (spec.hasRainbowTailpipe) drawRainbowTip(ctx, -9, -11);
      else if (spec.hasTitaniumTip) pxRect(ctx, -9, -11, 4, 3, "#a855f7");
      pxRect(ctx, spec.hasSidePipe ? 7 : -10, -11, 2, 3, "#0f172a");
    }

    pxRect(ctx, 21, -r - 13, 21, 10, "#090d16");
    pxRect(ctx, 22, -r - 12, 19, 8, spec.bodyHex);
    pxRect(ctx, 24, -r - 12, 15, 2, spec.highlightHex);
    pxRect(ctx, 23, -r - 6, 14, 2, spec.lowerPaintHex ?? spec.accentHex);
    if (spec.stripeHex) pxRect(ctx, 23, -r - 9, 17, 1, spec.stripeHex);
    pxRect(ctx, 37, -r - 16, 9, 6, spec.bodyHex);
    pxRect(ctx, 35, -r - 19, 7, 3, "#7dd3fc");
    pxRect(ctx, 45, -r - 13, 2, 3, spec.yellowHeadlights ? "#fbbf24" : isClassic ? "#fde047" : "#f0f9ff");
    pxRect(ctx, 14, -r - 16, 12, 5, spec.bodyHex);
    pxRect(ctx, 15, -r - 16, 9, 1, spec.highlightHex);
    pxRect(ctx, 5, -r - 13, 10, 3, "#111827");
    pxRect(ctx, -8, -r - (isClassic ? 15 : 17), 14, 4, spec.bodyHex);
    pxRect(ctx, -9, -r - (isClassic ? 14 : 16), 2, 2, "#ff2a38");

    if (spec.hasGiantProBlower) {
      pxRect(ctx, 26, -r - 18, 9, 5, "#e2e8f0");
      pxRect(ctx, 33, -r - 17, 3, 3, "#ef4444");
    }
    if (spec.hasHoodExitPipe) {
      pxRect(ctx, 26, -r - 18, 3, 6, "#1e293b");
      pxRect(ctx, 26, -r - 18, 3, 2, "#38bdf8");
    }

    pxRect(ctx, 11, -r - 22, 15, 7, "#1e293b");
    pxRect(ctx, 13, -r - 21, 10, 2, spec.accentHex);
    pxRect(ctx, 25, -r - 25, 8, 7, spec.bodyHex);
    pxRect(ctx, 30, -r - 23, 3, 3, "#38bdf8");
    pxRect(ctx, 10, -r - 14, 5, 7, "#0f172a");
    if (spec.raceNumber !== undefined) drawRaceNumber(ctx, spec.raceNumber, 29, -r - 12);
    if (spec.hasGoldManifold) drawGoldIntake(ctx, 15, -r - 3);
  } else if (spec.archetype === "formula1") {
    tailTipX = -18;
    exhaustY = -10 + drop;
    hoodPipeX = 11;
    hoodPipeY = -23 + drop;
    pxRect(ctx, -15, -5, wheelbase + 32, 3, "#0b0f17");
    pxRect(ctx, -12, -13, wheelbase + 22, 8, spec.bodyHex);
    pxRect(ctx, 6, -14, 30, 3, spec.highlightHex);
    pxRect(ctx, 10, -10, 24, 3, spec.lowerPaintHex ?? spec.accentHex);
    if (spec.stripeHex) {
      pxRect(ctx, -12, -13, 20, 1, spec.stripeHex);
      pxRect(ctx, 32, -13, wheelbase - 24, 1, spec.stripeHex);
    }
    pxRect(ctx, 8, -21, 16, 8, spec.bodyHex);
    pxRect(ctx, -8, -19, 17, 5, spec.shadeHex);
    pxRect(ctx, 25, -18, 6, 5, "#facc15");
    if (spec.hasHalo) {
      pxRect(ctx, 22, -19, 14, 2, "#1e293b");
      pxRect(ctx, 34, -18, 2, 5, "#1e293b");
    }
    if (spec.hasHoodExitPipe) {
      pxRect(ctx, 10, -24, 3, 5, "#1e293b");
      pxRect(ctx, 10, -24, 3, 2, "#38bdf8");
    }
    pxRect(ctx, -17, -23, 8, 12, spec.accentHex);
    pxRect(ctx, -18, -24, 10, 3, spec.bodyHex);
    pxRect(ctx, wheelbase + 9, -7, 11, 3, spec.accentHex);
    pxRect(ctx, -17, -9, 2, 3, wetBlink ? "#ff1e2e" : "#7f1d1d");
    if (spec.raceNumber !== undefined) drawRaceNumber(ctx, spec.raceNumber, 34, -12);
    if (spec.hasGoldManifold) drawGoldIntake(ctx, -5, -16);
    if (spec.hasRainbowTailpipe) drawRainbowTip(ctx, -19, -11);
  } else {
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
    tailTipX = spec.hasSidePipe ? frontAxleX - 10 : bodyLeft - 2;
    exhaustY = -6 + drop;
    hoodPipeX = isProto || isWedge || isPorsche ? 9 : 43;
    hoodPipeY = beltY - 6 + drop;

    pxRect(ctx, bodyLeft - 1, beltY - 1, bodyW + 2, bodyH + 2, "#070a12");
    pxRect(ctx, bodyLeft - 2, -5, bodyW + 4, 2, "#111827");
    if (spec.hasTimeAttackAero) {
      // Aggressive protruding carbon Time Attack front splitter + dive-plane canard!
      pxRect(ctx, bodyLeft + bodyW - 2, -5, 8, 2, "#0f172a");
      pxRect(ctx, bodyLeft + bodyW + 2, -5, 4, 1, spec.accentHex);
      pxRect(ctx, bodyLeft + bodyW - 5, -9, 5, 2, "#1e293b");
    }

    pxRect(ctx, bodyLeft, beltY, bodyW, bodyH, spec.bodyHex);
    pxRect(ctx, bodyLeft + 2, beltY, bodyW - 5, 2, spec.highlightHex);
    pxRect(ctx, bodyLeft, sillY - (spec.lowerPaintHex ? 5 : 3), bodyW, spec.lowerPaintHex ? 5 : 3,
      spec.lowerPaintHex ?? spec.shadeHex);
    pxRect(ctx, bodyLeft + bodyW - 4, beltY, 4, 3, "#070a12");
    pxRect(ctx, bodyLeft + bodyW - 3, beltY + 2, 3, bodyH - 3, spec.bodyHex);

    if (isProto || isMuscle) {
      pxRect(ctx, bodyLeft + 8, beltY + 4, bodyW - 18, 3, spec.accentHex);
    }
    if (spec.stripeHex) {
      pxRect(ctx, bodyLeft + 2, beltY - 1, 16, 2, spec.stripeHex);
      pxRect(ctx, 44, beltY - 1, bodyW + bodyLeft - 48, 2, spec.stripeHex);
      pxRect(ctx, 10, beltY + 2, wheelbase - 20, 1, spec.stripeHex);
    }

    if (!spec.isOpenTop) {
      const cabinLeft = isProto ? 12 : isWedge ? 10 : isPorsche ? 4 : 7;
      const cabinW = isProto ? 26 : isWedge ? 31 : isPorsche ? 34 : isGtr || isRally ? 33 : 31;
      const cabinH = isProto ? 7 : isWedge ? 7 : isPorsche ? 8 : 9;
      const roofY = beltY - cabinH;

      for (let row = 0; row < cabinH; row += 1) {
        const t = row / cabinH;
        const leftInset = isPorsche || isWedge ? Math.round((1 - t) * 11) : Math.round((1 - t) * 7);
        const rightInset = Math.round((1 - t) * (isProto || isWedge ? 9 : 7));
        const rx = cabinLeft + leftInset;
        const rw = cabinW - leftInset - rightInset;
        pxRect(ctx, rx - 1, roofY + row, rw + 2, 1, "#070a12");
        pxRect(ctx, rx, roofY + row, rw, 1, row < 2 ? spec.highlightHex : spec.bodyHex);
        if (row >= 2 && row <= cabinH - 2 && rw > 6) {
          pxRect(ctx, rx + 2, roofY + row, rw - 4, 1, "#1e3a5f");
          pxRect(ctx, rx + rw - 6 - row, roofY + row, 2, 1, "#7dd3fc");
          if (!isProto) pxRect(ctx, rx + Math.floor(rw * 0.48), roofY + row, 2, 1, "#0b0f19");
        }
      }
      if (spec.stripeHex) {
        const roofInset = isPorsche || isWedge ? 11 : 7;
        pxRect(ctx, cabinLeft + roofInset + 1, roofY, cabinW - roofInset - 11, 1, spec.stripeHex);
      }
    } else {
      for (let row = 0; row < 6; row += 1) {
        pxRect(ctx, 31 + row, beltY - 6 + row, 5, 1, "#7dd3fc");
      }
      pxRect(ctx, 13, beltY - 5, 5, 5, "#cbd5e1");
    }

    if (spec.hasGiantProBlower) {
      // Towering Pro-Mod chrome Roots/Screw Blower + 3-butterfly red Bug-Catcher scoop!
      const bx = isProto || isWedge || isPorsche ? 6 : 36;
      pxRect(ctx, bx, beltY - 4, 13, 4, "#94a3b8");
      pxRect(ctx, bx + 1, beltY - 9, 11, 5, "#f1f5f9");
      pxRect(ctx, bx + 2, beltY - 8, 9, 1, "#38bdf8");
      pxRect(ctx, bx + 2, beltY - 13, 12, 4, "#cbd5e1");
      pxRect(ctx, bx + 11, beltY - 12, 3, 3, "#ef4444");
      pxRect(ctx, bx + 12, beltY - 11, 1, 1, "#fde047");
    } else if (spec.hasBlowerScoop) {
      pxRect(ctx, 36, beltY - 6, 11, 6, "#cbd5e1");
      pxRect(ctx, 45, beltY - 5, 3, 4, "#ef4444");
    } else if (spec.hasHoodScoop) {
      pxRect(ctx, 41, beltY - 3, 8, 3, spec.bodyHex);
      pxRect(ctx, 47, beltY - 2, 2, 2, "#090d16");
    }

    if (spec.hasHoodExitPipe) {
      const px = isProto || isWedge || isPorsche ? 8 : 42;
      pxRect(ctx, px, beltY - 6, 4, 6, "#0f172a");
      pxRect(ctx, px, beltY - 6, 4, 2, "#38bdf8");
    }

    if (spec.hasFrontIntercooler) {
      pxRect(ctx, bodyLeft + bodyW - 6, -9, 5, 4, "#e2e8f0");
      pxRect(ctx, bodyLeft + bodyW - 5, -8, 3, 1, "#38bdf8");
    }

    if (spec.hasTimeAttackAero) {
      const wingH = 14;
      pxRect(ctx, bodyLeft + 2, beltY - wingH, 2, wingH, "#0f172a");
      pxRect(ctx, bodyLeft + 6, beltY - wingH + 2, 2, wingH - 2, "#0f172a");
      pxRect(ctx, bodyLeft - 6, beltY - wingH - 2, 14, 2, spec.accentHex);
      pxRect(ctx, bodyLeft - 5, beltY - wingH + 1, 12, 2, "#e2e8f0");
      pxRect(ctx, bodyLeft - 6, beltY - wingH - 3, 3, 7, spec.bodyHex);
    } else if (spec.hasBigWing) {
      const wingH = isProto ? 11 : 10;
      pxRect(ctx, bodyLeft + 2, beltY - wingH, 2, wingH, "#0f172a");
      pxRect(ctx, bodyLeft - 3, beltY - wingH - 2, 10, 3, spec.accentHex);
      pxRect(ctx, bodyLeft - 3, beltY - wingH - 3, 3, 5, spec.bodyHex);
    } else if (spec.hasHoopWing) {
      pxRect(ctx, bodyLeft + 1, beltY - 5, 2, 5, spec.bodyHex);
      pxRect(ctx, bodyLeft - 1, beltY - 6, 7, 2, spec.highlightHex);
    } else if (spec.hasDucktail) {
      pxRect(ctx, bodyLeft - 2, beltY - 4, 5, 4, spec.bodyHex);
      pxRect(ctx, bodyLeft - 2, beltY - 4, 3, 1, spec.highlightHex);
    }

    pxRect(ctx, bodyLeft + bodyW - 3, beltY + 3, 3, 3, spec.yellowHeadlights ? "#fbbf24" : isMuscle ? "#fde047" : "#e0f2fe");
    if (isGtr) {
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

    for (const ax of [0, frontAxleX]) {
      for (let dy = -r - 2 - drop; dy <= 0; dy += 1) {
        for (let dx = -r - 2; dx <= r + 2; dx += 1) {
          if (dx * dx + (dy + drop) * (dy + drop) <= (r + 2) * (r + 2)) {
            ctx.fillStyle = "#070a11";
            ctx.fillRect(ax + dx, dy, 1, 1);
          }
        }
      }
    }
    // Exhaust tip (burnt-blue titanium cannon / side dump / chrome tip!)
    if (spec.raceNumber !== undefined) drawRaceNumber(ctx, spec.raceNumber, 24, beltY + 3);
    if (spec.hasGoldManifold) drawGoldIntake(ctx, isProto || isWedge || isPorsche ? 12 : 36, beltY - 4);
    if (spec.hasSidePipe) {
      pxRect(ctx, frontAxleX - 11, -7, 4, 3, "#38bdf8");
      pxRect(ctx, frontAxleX - 10, -6, 2, 2, "#090d16");
    } else if (!spec.hasHoodExitPipe) {
      if (spec.hasRainbowTailpipe) {
        drawRainbowTip(ctx, bodyLeft - 5, -7);
      } else if (spec.hasTitaniumTip) {
        pxRect(ctx, bodyLeft - 4, -7, 5, 3, "#38bdf8");
        pxRect(ctx, bodyLeft - 4, -7, 2, 3, "#a855f7");
      } else {
        pxRect(ctx, bodyLeft - 2, -7, 3, 2, "#cbd5e1");
      }
    }
  }
  ctx.restore();

  if (spec.hasWheelieBar) {
    // Extended NHRA triangulated chrome/gold rear Wheelie Bar + caster wheel!
    const barEnd = spec.isBike ? -22 : -26;
    pxRect(ctx, barEnd, -4, Math.abs(barEnd) - 5, 2, "#cbd5e1");
    for (let s = 0; s < 5; s += 1) {
      pxRect(ctx, -8 - s * 3, -9 + s, 3, 1, "#facc15");
    }
    pxRect(ctx, barEnd - 2, -5, 4, 4, "#0f172a");
    pxRect(ctx, barEnd - 1, -4, 2, 2, "#ef4444");
  }

  const rearRadius = spec.hasWheelieBar ? r + 1 : r;
  drawPixelWheel(ctx, 0, -rearRadius, rearRadius, rearAngle, spec.rimHex, spec.rimLipHex, spec.caliperHex, discGlow * 0.7, spec.hasDragSlicks);
  drawPixelWheel(ctx, frontAxleX, -r, r, frontAngle, spec.rimHex, spec.rimLipHex, spec.caliperHex, discGlow, false);

  const jetStrength = Math.max(flameStrength, nosInjecting ? 0.94 : 0);
  if (jetStrength > 0.06) {
    const isPlasma = nosInjecting && spec.nosFlameMode === "plasma";
    const outerColor = isPlasma ? "#c026d3" : nosInjecting ? "#00b4d8" : "#ff4500";
    const midColor = isPlasma ? "#e879f9" : nosInjecting ? "#00f0ff" : "#ffb703";
    const coreColor = isPlasma ? "#fdf4ff" : nosInjecting ? "#e0fbfc" : "#fffbeb";
    const len = Math.round((nosInjecting ? 15 : 8) + jetStrength * 16 + ((Date.now() >> 5) % 4));
    if (spec.hasHoodExitPipe) {
      // Roaring vertical skyward flame column out of the hood/fairing chimney!
      const hLen = Math.round(len * 0.85);
      pxRect(ctx, hoodPipeX - 1, hoodPipeY - hLen, 5, hLen, outerColor);
      pxRect(ctx, hoodPipeX, hoodPipeY - Math.round(hLen * 0.72), 3, Math.round(hLen * 0.72), midColor);
      pxRect(ctx, hoodPipeX + 1, hoodPipeY - Math.round(hLen * 0.42), 1, Math.round(hLen * 0.42), coreColor);
    } else {
      pxRect(ctx, tailTipX - len, exhaustY - 2, len, 5, outerColor);
      pxRect(ctx, tailTipX - Math.round(len * 0.72), exhaustY - 1, Math.round(len * 0.72), 3, midColor);
      pxRect(ctx, tailTipX - Math.round(len * 0.42), exhaustY, Math.round(len * 0.42), 1, coreColor);
    }
  }

  ctx.restore();
}

export function PixelStage({
  vehicle,
  tuningBuild,
  sceneMode = "race",
  opponentVehicle = null,
  opponentBuild,
  opponentRun: recordedOpponentRun,
  opponentStartMs,
  acousticEnvironment = "open",
  readState,
  readExhaustFlame,
  onSpatialAudio,
}: {
  vehicle: Vehicle;
  tuningBuild?: TuningBuild;
  sceneMode?: PixelSceneMode;
  opponentVehicle?: Vehicle | null;
  opponentBuild?: TuningBuild;
  opponentRun?: OpponentDragRun;
  opponentStartMs?: number | null;
  acousticEnvironment?: AcousticEnvironment;
  readState: () => SimulationState;
  readExhaustFlame: (advanceMs?: number) => number;
  onSpatialAudio?: (frame: SpatialAudioFrame) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [flybyMode, setFlybyMode] = useState(false);

  const playerSpec = useMemo(() => resolvePixelVehicleSpec(vehicle, tuningBuild), [vehicle, tuningBuild]);
  const opponentSpec = useMemo(
    () => (opponentVehicle ? resolvePixelVehicleSpec(opponentVehicle, opponentBuild) : null),
    [opponentBuild, opponentVehicle],
  );
  const opponentRun = useMemo(
    () => recordedOpponentRun ?? (opponentVehicle ? simulateOpponentDragRun(opponentVehicle) : null),
    [opponentVehicle, recordedOpponentRun],
  );

  useEffect(() => {
    if (sceneMode !== "race" && flybyMode) {
      setFlybyMode(false);
      onSpatialAudio?.({
        cameraFrontRear: 0,
        stereoPan: 0,
        flybyActive: false,
        flybyPositionM: -5.5,
      });
    }
  }, [flybyMode, onSpatialAudio, sceneMode]);

  const liveRefs = useRef({
    vehicle,
    sceneMode,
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
    sceneMode,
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
    const hostEl = wrapRef.current ?? canvas;
    let viewport = resolvePixelViewport(STAGE_W, STAGE_H);
    const resizeCanvas = (width: number, height: number) => {
      const next = resolvePixelViewport(width, height);
      if (next.width === viewport.width && next.height === viewport.height
        && canvas.width === next.width && canvas.height === next.height) return;
      viewport = next;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      ctx.imageSmoothingEnabled = false;
    };
    const initialRect = hostEl.getBoundingClientRect();
    resizeCanvas(initialRect.width, initialRect.height);
    const observer = new ResizeObserver(([entry]) => resizeCanvas(entry.contentRect.width, entry.contentRect.height));
    observer.observe(hostEl);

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
        sceneMode: mode,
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
      const inGarage = mode === "garage";
      const inDyno = mode === "dyno" || (env === "dyno" && !oSpec && !isFlyby && mode === "race");
      const speedMps = inGarage ? 0 : state.vehicleSpeed;
      const rpm = rpmFromRadiansPerSecond(state.engineAngularVelocity);
      const flame = getFlame(dt * 1000);

      const radius = Math.max(0.24, curVeh.physics.rollingRadiusM);
      const frontOmega = inGarage || state.burnoutActive ? 0 : speedMps / radius;
      const rearOmega = inGarage ? 0 : state.wheelAngularVelocity;
      frontWheelRad = (frontWheelRad + frontOmega * dt) % (Math.PI * 2);
      rearWheelRad = (rearWheelRad + rearOmega * dt) % (Math.PI * 2);

      const accelG = inGarage ? 0 : Math.max(-1.6, Math.min(1.6, (speedMps - lastSpeedMps) / Math.max(0.008, dt) / 9.81));
      lastSpeedMps = speedMps;
      const wheelieDeg = inGarage ? 0 : (state.wheelieAngleRad * 180) / Math.PI;
      const targetPitch = wheelieDeg > 1 ? wheelieDeg : accelG * (pSpec.isBike ? 2.6 : 1.7);
      smoothPitchDeg += (targetPitch - smoothPitchDeg) * (1 - Math.exp(-dt / 0.08));

      const targetBrake = !inGarage && state.brake > 0.05 && speedMps > 2 ? Math.min(1, state.brake * (speedMps / 28)) : 0;
      brakeGlow += (targetBrake - brakeGlow) * (1 - Math.exp(-dt / (targetBrake > brakeGlow ? 0.22 : 0.9)));

      if (isFlyby && mode === "race") {
        flybyPosM = advanceFlybyPosition(flybyPosM, speedMps, dt);
        sendSpatial?.({
          cameraFrontRear: flybyPosM < 0 ? -0.75 : 0.85,
          stereoPan: Math.max(-0.85, Math.min(0.85, flybyPosM / 32)),
          flybyActive: true,
          flybyPositionM: flybyPosM,
        });
      } else if (!inGarage && !inDyno) {
        worldScrollM += speedMps * dt;
      }

      const scrollPx = isFlyby ? 0 : worldScrollM * 18;
      const isTunnel = !inGarage && !inDyno && env === "tunnel";
      const { width, height, left, top } = viewport;
      const right = left + width;
      ctx.setTransform(1, 0, 0, 1, -left, -top);

      // Draw the scene around a fixed camera center, with scenery continuing beyond the original 320px frame.
      if (inGarage) {
        pxRect(ctx, left, 0, width, ROAD_TOP_Y, "#141926");
        for (let y = 10; y < ROAD_TOP_Y; y += 12) {
          pxRect(ctx, left, y, width, 1, "#1e2638");
        }
        // Tiled overhead shop fluorescent light fixtures across ultra-wide desktop & phone landscape!
        for (let lx = firstTile(left - 32, 208); lx < right + 32; lx += 208) {
          pxRect(ctx, lx + 40, 4, 128, 4, "#e0f2fe");
          pxRect(ctx, lx + 36, 8, 136, 4, "rgba(186, 230, 253, 0.24)");
          pxRect(ctx, lx + 22, 12, 164, 66, "rgba(56, 189, 248, 0.04)");
        }
        // Extra multi-bay racing workshop scenery outside the central 0..320 lift bay
        for (let bayX = firstTile(left - 64, 320); bayX < right + 64; bayX += 320) {
          if (bayX === 0) continue;
          pxRect(ctx, bayX + 24, 22, 74, 22, "#0b0f1a");
          pxRect(ctx, bayX + 28, 26, 44, 4, "#f59e0b");
          pxRect(ctx, bayX + 28, 33, 58, 3, "#38bdf8");
          pxRect(ctx, bayX + 128, 44, 52, 34, "#1e293b");
          pxRect(ctx, bayX + 132, 50, 44, 4, "#ef4444");
          pxRect(ctx, bayX + 132, 58, 44, 4, "#cbd5e1");
          pxRect(ctx, bayX + 228, 52, 8, 24, "#a855f7");
          pxRect(ctx, bayX + 242, 52, 8, 24, "#0284c7");
        }
        // Blue Two-Post Hydraulic Lift Columns behind vehicle!
        pxRect(ctx, 136, 18, 9, ROAD_TOP_Y - 18, "#1d4ed8");
        pxRect(ctx, 138, 18, 2, ROAD_TOP_Y - 18, "#60a5fa");
        pxRect(ctx, 186, 18, 9, ROAD_TOP_Y - 18, "#1d4ed8");
        pxRect(ctx, 188, 18, 2, ROAD_TOP_Y - 18, "#60a5fa");
        // Neon Wall Banner + Tool Chest + Spare Rim Rack!
        pxRect(ctx, 16, 18, 66, 20, "#0b0f1a");
        pxRect(ctx, 18, 20, 62, 16, "#172033");
        pxRect(ctx, 22, 24, 24, 3, "#ff3d2e");
        pxRect(ctx, 22, 29, 46, 3, "#00e5ff");
        // Red Snap-On style pixel tool chest
        pxRect(ctx, 22, 46, 42, 32, "#dc2626");
        pxRect(ctx, 25, 50, 36, 4, "#cbd5e1");
        pxRect(ctx, 25, 57, 36, 4, "#cbd5e1");
        pxRect(ctx, 25, 64, 36, 4, "#cbd5e1");
        // Spare rims rack on right wall + NOS blue bottles!
        pxRect(ctx, 242, 26, 56, 52, "#1f2937");
        pxRect(ctx, 244, 48, 52, 3, "#475569");
        drawPixelWheel(ctx, 257, 38, 7, 0, "#eab308", "#fef08a", "#ef4444", 0, false);
        drawPixelWheel(ctx, 281, 38, 7, 0.5, "#38bdf8", "#e0f2fe", "#ef4444", 0, false);
        pxRect(ctx, 250, 56, 8, 20, "#0284c7"); // NOS Bottle 1
        pxRect(ctx, 252, 53, 4, 3, "#eab308");
        pxRect(ctx, 264, 56, 8, 20, "#0284c7"); // NOS Bottle 2
        pxRect(ctx, 266, 53, 4, 3, "#eab308");
        // Checkered Garage Showroom Tiles!
        pxRect(ctx, left, ROAD_TOP_Y, width, STAGE_H - ROAD_TOP_Y, "#161d2b");
        pxRect(ctx, left, ROAD_TOP_Y, width, 2, "#38bdf8");
        for (let ty = ROAD_TOP_Y + 2; ty < STAGE_H; ty += 8) {
          for (let tx = firstTile(left, 16); tx < right; tx += 16) {
            const odd = ((tx / 16) + Math.floor((ty - ROAD_TOP_Y) / 8)) % 2 === 0;
            pxRect(ctx, tx, ty, 16, 8, odd ? "#1e2738" : "#131926");
          }
        }
      } else if (isTunnel) {
        pxRect(ctx, left, 0, width, ROAD_TOP_Y, "#12131c");
        pxRect(ctx, left, 0, width, 14, "#090a10");
        const tunnelOffset = Math.floor(scrollPx * 0.65) % 64;
        for (let x = firstTile(left - 26, 64, tunnelOffset); x < right; x += 64) {
          pxRect(ctx, x, 14, 4, ROAD_TOP_Y - 14, "#1b1e2b");
          pxRect(ctx, x + 22, 6, 18, 4, "#ffb703");
          pxRect(ctx, x + 18, 10, 26, 3, "rgba(255, 183, 3, 0.22)");
        }
        pxRect(ctx, left, ROAD_TOP_Y - 8, width, 8, "#1f2433");
        pxRect(ctx, left, ROAD_TOP_Y, width, STAGE_H - ROAD_TOP_Y, "#181e29");
        const dashOffset = Math.floor(scrollPx) % 36;
        for (let dx = firstTile(left, 36, dashOffset); dx < right; dx += 36) {
          pxRect(ctx, dx, ROAD_TOP_Y + 16, 18, 2, "#eab308");
        }
      } else if (inDyno) {
        pxRect(ctx, left, 0, width, ROAD_TOP_Y, "#141a28");
        for (let y = 8; y < ROAD_TOP_Y - 12; y += 10) {
          pxRect(ctx, left, y, width, 1, "#1f283d");
        }
        // Tiled acoustic dyno-cell wall baffles & ceiling fixtures on wide screens!
        for (let lx = firstTile(left - 24, 176); lx < right + 24; lx += 176) {
          pxRect(ctx, lx + 34, 4, 96, 3, "#fef08a");
          pxRect(ctx, lx + 12, 16, 6, ROAD_TOP_Y - 22, "#1e293b");
        }
        pxRect(ctx, 16, 20, 62, 20, "#0b1120");
        pxRect(ctx, 18, 22, 58, 16, "#172554");
        pxRect(ctx, 22, 26, 50, 4, "#ffc425");
        pxRect(ctx, 24, 46, 38, 32, "#b91c1c");
        pxRect(ctx, 26, 51, 34, 4, "#cbd5e1");
        pxRect(ctx, 26, 59, 34, 4, "#cbd5e1");
        // High-velocity dyno ram-air blower fan in front of vehicle!
        pxRect(ctx, 250, 50, 28, 28, "#334155");
        pxRect(ctx, 245, 54, 5, 20, "#38bdf8");

        pxRect(ctx, left, ROAD_TOP_Y, width, STAGE_H - ROAD_TOP_Y, "#151b26");
        pxRect(ctx, left, ROAD_TOP_Y, width, 2, "#f59e0b");
        const rollerSpin = Math.floor(rearWheelRad * 3) % 5;
        const wb = pSpec.isBike ? 36 : pSpec.archetype === "formula1" || pSpec.archetype === "enduranceProto" ? 58 : 52;
        const dynoBaseX = pSpec.isBike ? 138 : 122;
        for (const rx of [dynoBaseX, dynoBaseX + wb]) {
          pxRect(ctx, rx - 10, PLAYER_GROUND_Y - 1, 20, 6, "#475569");
          pxRect(ctx, rx - 8 + rollerSpin, PLAYER_GROUND_Y, 5, 4, "#e2e8f0");
        }
      } else {
        // Wangan Midnight Sky + Parallax Skyline + Road
        pxRect(ctx, left, 0, width, 28, "#070b18");
        pxRect(ctx, left, 28, width, 26, "#0d162c");
        pxRect(ctx, left, 54, width, ROAD_TOP_Y - 54, "#162240");
        if (top < 34) {
          for (let x = firstTile(left, STAGE_W); x < right; x += STAGE_W) {
            for (let s = 0; s < 18; s += 1) {
              pxRect(ctx, x + (s * 53 + 11) % STAGE_W, (s * 17 + 5) % 34, 1, 1, s % 3 === 0 ? "#bae6fd" : "#64748b");
            }
          }
        }
        const cityScroll = Math.floor(scrollPx * 0.08);
        for (let b = Math.floor(left / 28) - 1; b < Math.ceil(right / 28) + 1; b += 1) {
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
        const lampScroll = Math.floor(scrollPx * 0.45) % 88;
        for (let lx = firstTile(left - 6, 88, lampScroll); lx < right + 4; lx += 88) {
          pxRect(ctx, lx, 30, 2, ROAD_TOP_Y - 30, "#334155");
          pxRect(ctx, lx - 4, 29, 10, 2, "#64748b");
          pxRect(ctx, lx - 2, 31, 8, 2, "#fde68a");
        }
        pxRect(ctx, left, ROAD_TOP_Y - 6, width, 3, "#64748b");
        pxRect(ctx, left, ROAD_TOP_Y - 3, width, 3, "#1e293b");
        pxRect(ctx, left, ROAD_TOP_Y, width, STAGE_H - ROAD_TOP_Y, state.wetSurface ? "#0d1522" : "#181e29");
        const dashOffset = Math.floor(scrollPx) % 36;
        for (let dx = firstTile(left, 36, dashOffset); dx < right; dx += 36) {
          pxRect(ctx, dx, oSpec ? ROAD_TOP_Y + 13 : ROAD_TOP_Y + 16, 18, 2, oSpec ? "#f8fafc" : "#eab308");
        }
        const kerbOffset = Math.floor(scrollPx) % 24;
        for (let kx = firstTile(left, 24, kerbOffset); kx < right; kx += 24) {
          pxRect(ctx, kx, ROAD_TOP_Y, 12, 2, "#dc2626");
          pxRect(ctx, kx + 12, ROAD_TOP_Y, 12, 2, "#f1f5f9");
        }
      }

      // 2. Render Opponent (in Race Drag PK) + Player Pixel Vehicle
      const idleJitterY = state.engineOn && speedMps < 1.5 && (curVeh.geometry.rotary || rpm > curVeh.physics.idleRpm * 1.35)
        ? Math.round(Math.sin(nowMs * 0.055) * 0.65)
        : 0;
      const playerRearX = isFlyby && mode === "race"
        ? Math.round(STAGE_W * 0.5 + flybyPosM * 4.2)
        : inGarage || inDyno
          ? (pSpec.isBike ? 138 : 122)
          : oSpec ? 88 : 112;
      const wetBlink = Boolean(!inGarage && state.wetSurface && Math.sin(nowMs * 0.03) > 0);

      if (mode === "race" && oSpec && oRun && !isFlyby) {
        const userDistM = state.perfTimer.quarterMileSeconds !== null ? 400 : state.perfTimer.distanceM;
        const oppElapsed = opponentElapsedSeconds(state.perfTimer, oppStart, nowMs, oRun.reactionTimeSeconds);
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

      if (mode === "race" && state.wetSurface && !inDyno) {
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

      // 3. Pixel Particles (Smoke / Haze / Spray) + Rain / Speed Lines
      const twoStrokeEmit = curVeh.twoStroke && state.engineOn ? 0.45 : 0;
      const slipEmit = inGarage ? 0 : (state.burnoutActive ? 1 : state.tireSlipRatio > 0.15 ? 0.75 : 0);
      const wetEmit = mode === "race" && state.wetSurface && speedMps > 6 ? 0.65 : 0;
      const emit = Math.max(twoStrokeEmit, slipEmit, wetEmit);
      const failureSmoke = state.engineFailureSmoke ?? 0;
      smokeAccum += dt;
      if (failureSmoke > 0.06 && smokeAccum >= 0.035 + (1 - failureSmoke) * 0.1 && particles.length < 42) {
        smokeAccum = 0;
        const midOrRearEngine = pSpec.archetype === "wedgeHyper" || pSpec.archetype === "porscheFastback"
          || pSpec.archetype === "enduranceProto" || pSpec.archetype === "formula1";
        particles.push({
          x: playerRearX + (pSpec.isBike ? 17 : midOrRearEngine ? 9 : 45) + Math.random() * 7,
          y: PLAYER_GROUND_Y - (pSpec.isBike ? 20 : 15),
          vx: 6 - speedMps * 1.15 + (Math.random() - 0.5) * 17,
          vy: -(12 + Math.random() * 16),
          age: 0,
          life: 0.75 + failureSmoke * 0.65,
          size: 3 + failureSmoke * 4,
          color: "#f8fafc",
        });
      } else if (failureSmoke <= 0.06 && emit > 0.1 && smokeAccum >= (state.burnoutActive ? 0.025 : 0.05) && particles.length < 42) {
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

      if (mode === "race" && state.wetSurface && !inDyno) {
        const streaks = Math.ceil(width / 20);
        for (let rIdx = 0; rIdx < streaks; rIdx += 1) {
          const rx = left + ((rIdx * 47 - Math.floor(nowMs * 0.25)) % width + width) % width;
          const ry = top + (rIdx * 29 + Math.floor(nowMs * 0.38)) % height;
          pxRect(ctx, rx, ry, 2, 5, "rgba(147, 197, 253, 0.42)");
        }
      }
      if (mode === "race" && (state.nosInjecting || speedMps * 3.6 > 220)) {
        const streakColor = state.nosInjecting
          ? (pSpec.nosFlameMode === "plasma" ? "rgba(232, 121, 249, 0.62)" : "rgba(0, 240, 255, 0.55)")
          : "rgba(255, 255, 255, 0.28)";
        for (let k = 0; k < 6; k += 1) {
          const sy = top + 14 + ((k * 17) % (height - 22));
          const sx = left + ((width - Math.floor(nowMs * 0.8 + k * 73)) % width + width) % width;
          pxRect(ctx, sx, sy, state.nosInjecting ? 26 : 16, 1, streakColor);
        }
      }

      rafId = requestAnimationFrame(render);
    }

    rafId = requestAnimationFrame(render);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, []);

  const badgeText = sceneMode === "garage"
    ? "🏠 GARAGE 改裝整備廠"
    : sceneMode === "dyno"
      ? "📈 DYNO 滾輪馬力機房"
      : flybyMode
        ? "📡 343 m/s 場邊追焦"
        : opponentVehicle
          ? `🏁 VS ${opponentVehicle.name}`
          : acousticEnvironment === "dyno"
            ? "🔧 DYNO 馬力機房"
            : acousticEnvironment === "tunnel"
              ? "🚇 隧道炸街"
              : "🌃 灣岸夜道";

  return (
    <div ref={wrapRef} className={`pixel-stage-wrap ${styles.wrap}`} data-scene={sceneMode}>
      <canvas
        ref={canvasRef}
        width={STAGE_W}
        height={STAGE_H}
        className={`pixel-stage-canvas ${styles.canvas}`}
        aria-label={`${vehicle.brand} ${vehicle.name} 像素動態畫面`}
      />
      <div className="pixel-stage-hud">
        <span className="pixel-stage-tag">{badgeText}</span>
        {sceneMode === "race" && (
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
        )}
      </div>
    </div>
  );
}
