"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { DragRacePanel } from "../components/DragRacePanel";
import { DragPreparation } from "../components/DragPreparation";
import { GameDialog } from "../components/GameDialog";
import { GearDropAuditPanel } from "../components/GearDropAuditPanel";
import { LiveDynoChart } from "../components/LiveDynoChart";
import { OfflineStatus } from "../components/OfflineStatus";
import { PixelStage } from "../components/PixelStage";
import { RaceChallengePanel } from "../components/RaceChallengePanel";
import { RecordingComparison } from "../components/RecordingComparison";
import { CockpitDrivingDeck, CockpitHeaderActions, RidingControls, ShiftModeControls } from "../components/RidingControls";
import { ShiftLightBar } from "../components/ShiftLightBar";
import { TournamentLadderPanel } from "../components/TournamentLadderPanel";
import { TrackHotlapPanel } from "../components/TrackHotlapPanel";
import { TuningWorkshopPanel } from "../components/TuningWorkshopPanel";
import { cars } from "../data/cars";
import { enduranceCars } from "../data/endurance-cars";
import { formulaOneCars } from "../data/formula-one";
import { tuningProfiles } from "../data/tuning";
import type { TuningProfile } from "../data/tuning";
import { vehicles } from "../data/vehicles";
import type { Vehicle } from "../data/vehicles";
import { useEngineAudio } from "../hooks/useEngineAudio";
import { useGamepadControls } from "../hooks/useGamepadControls";
import { useSimulation } from "../hooks/useSimulation";
import type { AcousticEnvironment } from "../lib/acoustic-ir";
import { CAREER_STORAGE_KEY, INITIAL_CAREER_STATE, sanitizeCareerState, TOURNAMENT_CUPS } from "../lib/career-mode";
import type { CareerState } from "../lib/career-mode";
import { repairPrice } from "../lib/drag-conditions";
import type { OpponentDragRun } from "../lib/drag-race";
import {
  PIT_ENTRY_LENGTH_M,
  PIT_EXIT_LENGTH_M,
  PIT_SPEED_LIMIT_KMH,
  rpmFromRadiansPerSecond,
  targetLaunchRpm,
} from "../lib/simulation";
import type { SimulationState } from "../lib/simulation";
import { getOverallRatio, resolveTransmissionType, TRANSMISSION_LABELS } from "../lib/transmission";
import {
  applyTuningBuild,
  computePerformanceRating,
  countUpgradedParts,
  getBuildDurability,
  nosShotPsFor,
  STOCK_TUNING_BUILD,
} from "../lib/vehicle-builds";
import type { TuningBuild } from "../lib/vehicle-builds";

type UiTheme = "redline" | "wangan" | "arcade";
type GameScene = "garage" | "dyno" | "race" | "aerospace";
type RaceSubMode = "free" | "drag" | "tournament" | "hotlap" | "traffic" | "wheelie";
type DynoSubTab = "curve" | "gears";
type RoadMode = "motorcycle" | "car" | "formula1" | "endurance";
type GarageBayTab = "parts" | "cars";

const THEME_OPTIONS: readonly { id: UiTheme; label: string }[] = [
  { id: "redline", label: "🔥 紅線" },
  { id: "wangan", label: "⚡ 灣岸" },
  { id: "arcade", label: "🕹️ 街機" },
];

const ROAD_CATEGORIES: readonly { id: RoadMode; label: string }[] = [
  { id: "motorcycle", label: "🏍️ 機車" },
  { id: "car", label: "🚗 汽車" },
  { id: "formula1", label: "🏎️ F1" },
  { id: "endurance", label: "🏆 耐力賽" },
];

const roadCatalogs: Record<RoadMode, readonly Vehicle[]> = {
  motorcycle: vehicles,
  car: cars,
  formula1: formulaOneCars,
  endurance: enduranceCars,
};
const roadVehicleCount = Object.values(roadCatalogs).reduce((count, catalog) => count + catalog.length, 0);
const GARAGE_PAGE_SIZE = 2;

const AerospaceConsole = dynamic(
  () => import("../components/AerospaceConsole").then((module) => module.AerospaceConsole),
  { loading: () => <p className="panel" role="status">載入推進台架…</p> },
);

function polarPoint(cx: number, cy: number, radius: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
}

function describeArc(cx: number, cy: number, radius: number, startDeg: number, endDeg: number): string {
  const [sx, sy] = polarPoint(cx, cy, radius, startDeg);
  const [ex, ey] = polarPoint(cx, cy, radius, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

function Tachometer({
  rpm,
  referenceRpm,
  isCar,
  nosInjecting,
}: {
  rpm: number;
  referenceRpm: number;
  isCar: boolean;
  nosInjecting?: boolean;
}) {
  const rpmPerTick = isCar ? 2_000 : 3_000;
  const maxRpm = Math.max(isCar ? 8_000 : 15_000, (Math.floor(referenceRpm / rpmPerTick) + 1) * rpmPerTick);
  const tachometerTicks = Array.from({ length: maxRpm / rpmPerTick + 1 }, (_, index) => index * rpmPerTick);
  const progress = Math.min(1, Math.max(0, rpm / maxRpm));
  const redlineFrac = Math.min(0.98, Math.max(0.5, referenceRpm / maxRpm));
  const cx = 110;
  const cy = 104;
  const r = 78;
  const startDeg = 150;
  const sweepDeg = 240;
  const needleDeg = startDeg + sweepDeg * Math.min(1.03, rpm / maxRpm);
  const [nx, ny] = polarPoint(cx, cy, r - 8, needleDeg);
  const [bx, by] = polarPoint(cx, cy, -14, needleDeg);
  const arcLength = (sweepDeg / 360) * 2 * Math.PI * r;
  const scale = {
    "--rpm-position": `${progress * 100}%`,
    "--redline-position": `${redlineFrac * 100}%`,
  } as CSSProperties;

  return (
    <div className="rpm-readout" style={scale} data-redline={rpm >= referenceRpm} data-nos={nosInjecting || undefined}>
      <div className="tach-cluster">
        <svg className="tach-dial-svg" viewBox="0 0 220 176" aria-hidden="true">
          <defs>
            <linearGradient id="tachSweepGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={nosInjecting ? "#00e5ff" : "#00e676"} />
              <stop offset="58%" stopColor={nosInjecting ? "#38bdf8" : "#ffc425"} />
              <stop offset="100%" stopColor="#ff2e38" />
            </linearGradient>
          </defs>
          <path
            d={describeArc(cx, cy, r, startDeg, startDeg + sweepDeg)}
            fill="none"
            stroke="rgba(148, 168, 196, 0.16)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d={describeArc(cx, cy, r, startDeg + sweepDeg * redlineFrac, startDeg + sweepDeg)}
            fill="none"
            stroke="rgba(255, 48, 58, 0.36)"
            strokeWidth="12"
            strokeLinecap="butt"
          />
          <path
            d={describeArc(cx, cy, r, startDeg, startDeg + sweepDeg)}
            fill="none"
            stroke="url(#tachSweepGrad)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${(arcLength * progress).toFixed(2)} ${arcLength.toFixed(2)}`}
          />
          {tachometerTicks.map((tick) => {
            const frac = tick / maxRpm;
            const deg = startDeg + sweepDeg * frac;
            const [ox, oy] = polarPoint(cx, cy, r - 9, deg);
            const [ix, iy] = polarPoint(cx, cy, r - 18, deg);
            const [tx, ty] = polarPoint(cx, cy, r - 30, deg);
            const isRed = tick >= referenceRpm;
            return (
              <g key={tick}>
                <line
                  x1={ox}
                  y1={oy}
                  x2={ix}
                  y2={iy}
                  stroke={isRed ? "#ff4d4f" : "rgba(226, 236, 248, 0.72)"}
                  strokeWidth={isRed ? "2.4" : "1.8"}
                />
                <text
                  x={tx}
                  y={ty + 3.5}
                  textAnchor="middle"
                  fill={isRed ? "#ff686b" : "rgba(195, 210, 228, 0.85)"}
                  fontSize="10.5"
                  fontWeight="800"
                  fontFamily="var(--mono)"
                >
                  {tick / 1_000}
                </text>
              </g>
            );
          })}
          <line
            x1={bx}
            y1={by}
            x2={nx}
            y2={ny}
            stroke={nosInjecting ? "#00f0ff" : "#ff4438"}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="7.5" fill="#131924" stroke={nosInjecting ? "#00e5ff" : "#ffc425"} strokeWidth="2.5" />
          <text x={cx} y={cy + 34} textAnchor="middle" fill="rgba(165, 184, 208, 0.82)" fontSize="9.5" fontWeight="700" fontFamily="var(--mono)">
            ×1000 RPM
          </text>
        </svg>

        <div className="rpm-digital-stack">
          <div className="rpm-heading">
            <span className="readout-label">轉速 <span>RPM</span></span>
            <span className="readout-value">{Math.round(rpm).toLocaleString("en-US")}</span>
          </div>
          <div className="rpm-arc rpm-track" aria-hidden="true" />
          <div className="rpm-redline-meta">
            <span>REDLINE <strong>{referenceRpm.toLocaleString("en-US")}</strong></span>
            {nosInjecting && <span className="nos-live-pill">⚡ N₂O SPRAYING</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ShiftBanner {
  id: number;
  label: string;
  sub: string;
  grade: "perfect" | "great" | "early" | "revmatch" | "danger";
}

function HoldThrottlePill({
  label,
  onHoldChange,
}: {
  label: string;
  onHoldChange: (opening: number) => void;
}) {
  const [holding, setHolding] = useState(false);
  return (
    <button
      type="button"
      className="mode-button garage-rev-btn"
      aria-pressed={holding}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setHolding(true);
        onHoldChange(1);
      }}
      onPointerUp={() => {
        setHolding(false);
        onHoldChange(0);
      }}
      onPointerCancel={() => {
        setHolding(false);
        onHoldChange(0);
      }}
      onLostPointerCapture={() => {
        setHolding(false);
        onHoldChange(0);
      }}
    >
      {label}
    </button>
  );
}

function DrivingGameShell({
  scene,
  onChangeScene,
  baseVehicle,
  tuningBuild,
  onChangeTuningBuild,
  career,
  onChangeCareer,
  vehicleSelector,
}: {
  scene: "garage" | "dyno" | "race";
  onChangeScene: (next: "garage" | "dyno" | "race") => void;
  baseVehicle: Vehicle;
  tuningBuild: TuningBuild;
  onChangeTuningBuild: (next: TuningBuild) => void;
  career: CareerState;
  onChangeCareer: (next: CareerState) => void;
  vehicleSelector: ReactNode;
}) {
  const vehicle = useMemo(() => applyTuningBuild(baseVehicle, tuningBuild), [baseVehicle, tuningBuild]);
  const configurationKey = JSON.stringify(tuningBuild);
  const nosShotPs = useMemo(() => nosShotPsFor(vehicle, tuningBuild.nosTier), [vehicle, tuningBuild.nosTier]);
  const piRating = useMemo(() => computePerformanceRating(vehicle, tuningBuild.nosTier), [vehicle, tuningBuild.nosTier]);
  const upgradedCount = useMemo(() => countUpgradedParts(tuningBuild), [tuningBuild]);

  const [garageBayTab, setGarageBayTab] = useState<GarageBayTab>("parts");
  const [dynoSubTab, setDynoSubTab] = useState<DynoSubTab>("curve");
  const [raceSubMode, setRaceSubMode] = useState<RaceSubMode>("free");
  const [showSetupDrawer, setShowSetupDrawer] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(false);
  const [showGarageService, setShowGarageService] = useState(false);
  const laneControl = useRef<((direction: -1 | 1) => void) | null>(null);
  const [dragOpponent, setDragOpponent] = useState<Vehicle | null>(null);
  const [ghostOpponent, setGhostOpponent] = useState<{ run: OpponentDragRun; build: TuningBuild } | null>(null);
  const [opponentStartMs, setOpponentStartMs] = useState<number | null>();
  const [tuning, setTuning] = useState<TuningProfile>(tuningProfiles[0]);
  const [acousticEnv, setAcousticEnv] = useState<AcousticEnvironment>("open");
  const [turboFlutterEnabled, setTurboFlutterEnabled] = useState(false);
  const [rotaryPortEnabled, setRotaryPortEnabled] = useState(false);
  const [launchControlEnabled, setLaunchControlEnabled] = useState(false);
  const [advancedTraction, setAdvancedTraction] = useState(false);
  const [tcsEnabled, setTcsEnabled] = useState(true);
  const [burnoutMode, setBurnoutMode] = useState(false);
  const [wetSurface, setWetSurface] = useState(false);
  const [manualBlipChallenge, setManualBlipChallenge] = useState(false);
  const [tireChallenge, setTireChallenge] = useState(true);
  const [durabilityChallenge, setDurabilityChallenge] = useState(true);
  const [serviceNotice, setServiceNotice] = useState("");
  const servicePending = useRef(false);
  const [shiftBanner, setShiftBanner] = useState<ShiftBanner | null>(null);
  const lastShiftRef = useRef<SimulationState["lastShift"]>(null);
  const shiftChirp = useRef(0);
  const pendingIgnition = useRef<object | null>(null);

  const canToggleRotaryPort = Boolean(vehicle.geometry.rotary);
  const canToggleTurboFlutter = Boolean(vehicle.turbocharger && (vehicle.kind === "car" || vehicle.turbocharger.releaseStyle !== "subtle"));
  const txType = resolveTransmissionType(vehicle);
  const launchRpm = targetLaunchRpm(vehicle);
  const dragThermals = scene === "race" && (raceSubMode === "drag" || raceSubMode === "tournament") && tireChallenge;
  const wheelieChallenge = scene === "race" && raceSubMode === "wheelie" && !vehicle.kind;
  const durabilityStrength = !durabilityChallenge || vehicle.physics.electricDrive ? 0 : getBuildDurability(tuningBuild);
  const updateDragOpponent = useCallback((opponent: Vehicle, run?: OpponentDragRun, build?: TuningBuild) => {
    setDragOpponent(opponent);
    setGhostOpponent(run && build ? { run, build } : null);
  }, []);

  useEffect(() => {
    if (!canToggleRotaryPort && rotaryPortEnabled) setRotaryPortEnabled(false);
    if (!canToggleTurboFlutter && turboFlutterEnabled) setTurboFlutterEnabled(false);
  }, [canToggleRotaryPort, canToggleTurboFlutter, rotaryPortEnabled, turboFlutterEnabled]);

  useEffect(() => () => { pendingIgnition.current = null; }, [vehicle.id, vehicle.engineSourceId]);

  // Aftermarket exhaust, anti-lag ECU & twin/blower boost automatically enrich harmonic bite & turbo flutter!
  const effectiveTuning = useMemo<TuningProfile>(() => {
    const exhaustTier = tuningBuild.intakeExhaustTier ?? "stock";
    const isDefaultVoicing = tuning.id === tuningProfiles[0].id;
    const baseHarmonics = !isDefaultVoicing
      ? tuning.voicing.harmonics
      : exhaustTier === "hoodExit"
        ? 1.44
        : exhaustTier === "shortPipe"
          ? 1.36
          : exhaustTier === "titanium"
            ? 1.32
            : exhaustTier === "equalLength"
              ? 1.24
              : exhaustTier === "sport"
                ? 1.14
                : tuning.voicing.harmonics;
    const ecuHarmonicBoost = tuningBuild.ecuTier === "bangBangAntiLag" ? 0.12 : 0;
    const fi = tuningBuild.forcedInductionTier;
    const highBoostFlutter = fi === "goldTurbo" || fi === "diamondTurbo" || fi === "dragTurbo"
      || fi === "twincharged" || fi === "proModBlower";
    return {
      ...tuning,
      voicing: {
        ...tuning.voicing,
        harmonics: Math.min(1.65, baseHarmonics + ecuHarmonicBoost),
        turboFlutter: canToggleTurboFlutter && (turboFlutterEnabled || highBoostFlutter) ? 1 : 0,
        rotaryPort: canToggleRotaryPort && rotaryPortEnabled ? 1 : 0,
      },
    };
  }, [canToggleRotaryPort, canToggleTurboFlutter, rotaryPortEnabled, tuning, tuningBuild.ecuTier, tuningBuild.forcedInductionTier, tuningBuild.intakeExhaustTier, turboFlutterEnabled]);

  const effectiveAcousticEnv: AcousticEnvironment = scene === "dyno" ? "dyno" : acousticEnv;

  const {
    audioStatus, sendAudioState, updateSpatialAudio, toggleAudio, startIgnitionAudio,
    volume, changeVolume, listeningMode, changeListeningMode, readExhaustFlame,
  } = useEngineAudio(vehicle, effectiveTuning, true, effectiveAcousticEnv);
  const {
    snapshot, readState, pedalReset, setPedal, shift, setShiftMode, setRoadSpeedLimitDisabled, nosActive, setNosActive,
    toggleEngine, requestPitReturn, resetSimulation,
    replayStatus, activeRecordedRun, toggleRunRecording, toggleRunReplay,
    trackPilot, selectTrackCircuit, toggleTrackPilot,
    prepareDragRace, readDragLaunchTimestamp, completedDrag, repairEngine,
  } = useSimulation(
    vehicle,
    sendAudioState,
    canToggleRotaryPort && rotaryPortEnabled,
    launchControlEnabled,
    advancedTraction || wheelieChallenge,
    tcsEnabled && !wheelieChallenge,
    burnoutMode,
    wetSurface,
    nosShotPs,
    manualBlipChallenge,
    configurationKey,
    dragThermals,
    durabilityStrength,
  );
  const { setPedal: setCockpitPedal, connected: gamepadConnected, vibrate } = useGamepadControls({
    enabled: scene === "race", onPedalChange: setPedal, onShift: shift, resetKey: pedalReset,
    onLaneChange: (direction) => laneControl.current?.(direction),
  });

  const {
    engineAngularVelocity, vehicleSpeed, gear, powerOn, enginePhase, engineWarmth, shiftMode, shift: pendingShift, lastShift, engineFailed,
    roadSpeedLimitDisabled, hybridEnergyKj, hybridPowerKw, electricEnergyKj, electricPowerKw, turboBoostBar,
    coolantTempC, nosBottlePct, nosInjecting, rearLockChirp, mechanicalOverRev,
    pitZone, pitDistanceM, vtecEngagement, vvaEngagement, superchargerAngularVelocity, launchActive, perfTimer,
    tireSlipRatio, wheelieAngleRad, tcsCut, burnoutActive,
    rearTireTempC, engineServiceWear,
  } = snapshot;

  const hybrid = vehicle.physics.hybridAssist;
  const electric = vehicle.physics.electricDrive;
  const speedKmh = vehicleSpeed * 3.6;
  const swapLocked = powerOn || vehicleSpeed > 0.08;
  const serviceCost = career.mode === "career" ? repairPrice(engineServiceWear) : 0;
  const requiresService = engineFailed && engineServiceWear > 0;

  async function serviceEngine() {
    if (servicePending.current) return;
    const latest = readState();
    if (latest.powerOn || latest.vehicleSpeed > 0.08) {
      setServiceNotice("請先停妥熄火再維修。");
      return;
    }
    const cost = career.mode === "career" ? repairPrice(latest.engineServiceWear) : 0;
    if (cost > career.cash) {
      setServiceNotice(`賞金不足，尚差 $${cost - career.cash}。可用其他車參賽。`);
      return;
    }
    servicePending.current = true;
    try {
      if (await repairEngine()) {
        if (cost) onChangeCareer({ ...career, cash: career.cash - cost });
        setBurnoutMode(false);
        setServiceNotice("整備完成，可重新發動。");
      } else setServiceNotice("結束錄製、重播或 AI 刷圈後可維修。");
    } finally {
      servicePending.current = false;
    }
  }

  function resetOrService() {
    if (readState().engineFailed && readState().engineServiceWear > 0) void serviceEngine();
    else {
      setBurnoutMode(false);
      resetSimulation();
    }
  }

  function toggleBurnoutMode() {
    if (!burnoutMode) setLaunchControlEnabled(false);
    setBurnoutMode(!burnoutMode);
  }

  const servicePanel = engineServiceWear > 0 || serviceNotice ? (
    <div className="replay-controls">
      {engineServiceWear > 0 && <span>{requiresService ? "引擎過載故障" : "引擎損耗"} · {Math.round(engineServiceWear * 100)}%</span>}
      {engineServiceWear > 0 && <button type="button" className="mode-button" disabled={swapLocked} onClick={() => void serviceEngine()}>
        維修引擎{serviceCost ? ` $${serviceCost}` : "（沙盒）"}
      </button>}
      {serviceNotice && <span role="status">{serviceNotice}</span>}
    </div>
  ) : null;
  const vva = vehicle.geometry.vva;
  const currentRpm = rpmFromRadiansPerSecond(engineAngularVelocity);
  const impellerRpm = Math.round(rpmFromRadiansPerSecond(superchargerAngularVelocity));
  const wheelieDeg = Math.round((wheelieAngleRad * 180) / Math.PI);

  useEffect(() => {
    if (pendingShift && shiftMode === "MT") shiftChirp.current = Math.max(shiftChirp.current, rearLockChirp);
    const previousShift = lastShiftRef.current;
    if (lastShift === previousShift || (lastShift && previousShift
      && lastShift.fromGear === previousShift.fromGear
      && lastShift.targetGear === previousShift.targetGear
      && lastShift.startRpm === previousShift.startRpm
      && lastShift.endRpm === previousShift.endRpm)) return;
    lastShiftRef.current = lastShift;
    const chirp = Math.max(shiftChirp.current, rearLockChirp);
    shiftChirp.current = 0;
    if (lastShift && scene === "race") vibrate(0.18);
    if (!lastShift || shiftMode !== "MT") {
      setShiftBanner(null);
      return;
    }

    const refRpm = vehicle.physics.referenceRpm;
    let nextBanner: ShiftBanner | null = null;
    if (lastShift.fromGear > 0 && lastShift.targetGear > lastShift.fromGear) {
      const ratio = lastShift.startRpm / refRpm;
      if (ratio >= 0.91 && ratio <= 1.03) {
        nextBanner = { id: Date.now(), label: "⚡ PERFECT SHIFT!", sub: `${lastShift.fromGear}→${lastShift.targetGear} · ${Math.round(lastShift.startRpm)} RPM 巔峰換檔`, grade: "perfect" };
      } else if (ratio >= 0.80) {
        nextBanner = { id: Date.now(), label: "🔥 GREAT SHIFT!", sub: `${lastShift.fromGear}→${lastShift.targetGear} · ${Math.round(lastShift.startRpm)} RPM`, grade: "great" };
      } else if (ratio >= 0.50) {
        nextBanner = { id: Date.now(), label: "⏱️ EARLY SHIFT", sub: `${lastShift.fromGear}→${lastShift.targetGear} · 提早升檔`, grade: "early" };
      }
    } else if (lastShift.targetGear > 0 && lastShift.targetGear < lastShift.fromGear) {
      if (mechanicalOverRev || lastShift.endRpm > vehicle.physics.fuelCutRpm * 1.02) {
        nextBanner = { id: Date.now(), label: "⚠️ OVER-REV DANGER!", sub: `退檔機械超轉 ${Math.round(lastShift.endRpm)} RPM!`, grade: "danger" };
      } else if (chirp > 0.15) {
        nextBanner = { id: Date.now(), label: "🛞 退檔反拖", sub: "未補油退檔・後輪反拖尖叫（示意）", grade: "early" };
      } else if (lastShift.endRpm >= refRpm * 0.65) {
        nextBanner = { id: Date.now(), label: "🎯 REV-MATCH DOWNSHIFT!", sub: `${lastShift.fromGear}→${lastShift.targetGear} · 精準退檔進甜蜜點`, grade: "revmatch" };
      }
    }
    setShiftBanner(nextBanner);
  }, [lastShift, mechanicalOverRev, pendingShift, rearLockChirp, scene, shiftMode, vehicle.physics.fuelCutRpm, vehicle.physics.referenceRpm, vibrate]);

  useEffect(() => {
    if (!shiftBanner) return;
    const timer = setTimeout(() => setShiftBanner(null), 1850);
    return () => clearTimeout(timer);
  }, [shiftBanner]);

  function toggleIgnition() {
    if (pendingIgnition.current) return;
    const ready = powerOn ? undefined : startIgnitionAudio();
    if (!ready) {
      toggleEngine();
      return;
    }
    const request = {};
    pendingIgnition.current = request;
    function startEngine() {
      if (pendingIgnition.current !== request) return;
      pendingIgnition.current = null;
      if (!readState().powerOn) toggleEngine();
    }
    void ready.then(startEngine, startEngine);
  }

  const ignitionLabel = enginePhase === "electric" ? (vehicleSpeed > 0.3 ? "電力出站" : "電力待命")
    : enginePhase === "cranking" ? "啟動中"
    : nosInjecting ? `⚡ NOS 氮氣全開 (+${nosShotPs} PS)`
    : burnoutActive ? "🔥 原地燒胎暖胎中"
    : launchActive ? (vehicle.turbocharger ? "💥 偏時彈射待命" : "🚀 彈射起步待命")
    : trackPilot.active ? `🏁 AI 刷圈・${trackPilot.zoneName}`
    : enginePhase === "running" ? (engineWarmth < 0.9 && gear === 0 && snapshot.throttle === 0 ? "暖車中" : "引擎運轉")
    : "動力關閉";
  const gears = vehicle.kind ? Array.from({ length: vehicle.gears + 1 }, (_, index) => index)
    : [1, 0, ...Array.from({ length: Math.max(0, vehicle.gears - 1) }, (_, index) => index + 2)];

  const coolantPct = Math.min(100, Math.max(5, ((coolantTempC - 20) / 100) * 100));
  const boostPsi = turboBoostBar * 14.5038;
  const maxBoostBar = vehicle.turbocharger?.maxBoostBar ?? 1.5;
  const topRatio = getOverallRatio(vehicle, vehicle.gears);
  const topGearCutoff = vehicle.physics.gearFuelCutRpm?.[vehicle.gears] ?? vehicle.physics.fuelCutRpm;
  const theoreticalTopKmh = topRatio > 0
    ? Math.round(((topGearCutoff * Math.PI) / 30) * (vehicle.physics.rollingRadiusM / topRatio) * 3.6)
    : 0;

  // SCENE 1: GARAGE SHOWROOM & PARTS SHOP
  if (scene === "garage") {
    return (
      <div className="game-garage-layout" onContextMenu={(e) => e.preventDefault()}>
        <section className="panel garage-showroom-card" aria-label="車庫展示台">
          <div className="dashboard-heading">
            <div className="dashboard-title-group">
              <span className={`pi-badge pi-tier-${piRating.tier.toLowerCase()}`}>
                {piRating.tier} {piRating.score}
              </span>
              <div>
                <h2>{vehicle.brand} {vehicle.name}</h2>
                <small className="garage-version-line">{vehicle.version} · <a href={vehicle.source} target="_blank" rel="noopener noreferrer">原廠資料</a></small>
                {vehicle.engineSourceId && <small className="garage-version-line">移植引擎 · {vehicle.engine}</small>}
              </div>
            </div>
            <div className="dashboard-actions">
              {(engineServiceWear > 0 || serviceNotice) && (
                <button type="button" className="mode-button" onClick={() => setShowGarageService(true)}>
                  🔧 整備{requiresService ? " !" : ""}
                </button>
              )}
              <CockpitHeaderActions
                powerOn={powerOn}
                pitControls={pitZone !== null}
                engineFailed={engineFailed}
                audioStatus={audioStatus}
                onToggleAudio={toggleAudio}
                onToggleEngine={toggleIgnition}
                onReset={resetOrService}
              />
            </div>
          </div>

          {showGarageService && (
            <GameDialog title="引擎整備與損耗檢修" onClose={() => setShowGarageService(false)}>
              {servicePanel ?? <p>目前引擎狀態良好，無須維修。</p>}
            </GameDialog>
          )}

          <PixelStage
            vehicle={vehicle}
            tuningBuild={tuningBuild}
            sceneMode="garage"
            acousticEnvironment={effectiveAcousticEnv}
            readState={readState}
            readExhaustFlame={readExhaustFlame}
            onSpatialAudio={updateSpatialAudio}
          />

          <div className="garage-stats-strip">
            <div><span>峰值馬力</span><strong>{Math.round(vehicle.physics.peakPowerPs)}{nosShotPs > 0 ? `+${nosShotPs}` : ""} PS</strong></div>
            <div><span>峰值扭力</span><strong>{Math.round(vehicle.physics.peakTorqueNm)} Nm</strong></div>
            <div><span>裝備車重</span><strong>{vehicle.physics.curbMassKg} kg</strong></div>
            <div><span>最高檔理論斷油</span><strong>{theoreticalTopKmh} km/h</strong></div>
          </div>

          <div className="garage-quick-actions">
            <HoldThrottlePill
              label={powerOn ? `💨 按住空催試聽 (${Math.round(currentRpm)} RPM)` : "💡 先點右上「啟動」可空催試聽排氣"}
              onHoldChange={(val) => setPedal("throttle", val)}
            />
            <button
              type="button"
              className="go-race-cta"
              onClick={() => onChangeScene("race")}
            >
              🏁 出發上路 GO RACE!
            </button>
          </div>
        </section>

        <section className="panel garage-bay-card" aria-label="車庫選車與改裝商店">
          <div className="garage-bay-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={garageBayTab === "parts"}
              className="garage-bay-tab"
              onClick={() => setGarageBayTab("parts")}
            >
              🔧 改裝零件廠{upgradedCount > 0 ? ` (${upgradedCount})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={garageBayTab === "cars"}
              className="garage-bay-tab"
              onClick={() => setGarageBayTab("cars")}
            >
              🚗 選車 ({roadVehicleCount})
            </button>
          </div>

          {garageBayTab === "parts" ? (
            <TuningWorkshopPanel
              baseVehicle={baseVehicle}
              tunedVehicle={vehicle}
              build={tuningBuild}
              launchRpm={launchRpm}
              locked={replayStatus !== "idle" || trackPilot.active}
              swapLocked={swapLocked}
              career={career}
              onChangeCareer={onChangeCareer}
              onGoTournament={() => {
                setRaceSubMode("tournament");
                onChangeScene("race");
              }}
              onChangeBuild={(next) => {
                if (next.engineSwapId !== tuningBuild.engineSwapId) {
                  const live = readState();
                  if (pendingIgnition.current || live.powerOn || live.vehicleSpeed > 0.08) return false;
                }
                onChangeTuningBuild(next);
              }}
            />
          ) : (
            vehicleSelector
          )}
        </section>
      </div>
    );
  }

  // SCENE 2: DYNO TEST ROOM
  if (scene === "dyno") {
    const liveWheelPs = powerOn
      ? Math.max(0, (snapshot.combustionTorqueNm * engineAngularVelocity + Math.max(0, electricPowerKw + hybridPowerKw) * 1000) / 735.49875)
      : 0;
    return (
      <div className="game-dyno-layout" onContextMenu={(e) => e.preventDefault()}>
        <section className="panel dyno-stage-card" aria-label="馬力機滾輪測試台">
          <div className="dashboard-heading">
            <div className="dashboard-title-group">
              <span className={`pi-badge pi-tier-${piRating.tier.toLowerCase()}`}>{piRating.tier} {piRating.score}</span>
              <div>
                <h2>📈 馬力機房 · {vehicle.name}</h2>
                <p className="ignition-readout cockpit-status-inline" data-phase={enginePhase}>
                  <span aria-hidden="true" />{Math.round(currentRpm).toLocaleString("en-US")} RPM · {gear || "N"} 檔 · {Math.round(speedKmh)} km/h
                </p>
              </div>
            </div>
            <div className="dashboard-actions">
              <ShiftModeControls mode={shiftMode} onModeChange={setShiftMode} />
              <CockpitHeaderActions
                powerOn={powerOn}
                pitControls={pitZone !== null}
                engineFailed={engineFailed}
                audioStatus={audioStatus}
                onToggleAudio={toggleAudio}
                onToggleEngine={toggleIgnition}
                onReset={resetOrService}
              />
            </div>
          </div>

          <PixelStage
            vehicle={vehicle}
            tuningBuild={tuningBuild}
            sceneMode="dyno"
            acousticEnvironment="dyno"
            readState={readState}
            readExhaustFlame={readExhaustFlame}
            onSpatialAudio={updateSpatialAudio}
          />
          <ShiftLightBar
            rpm={currentRpm}
            referenceRpm={vehicle.physics.referenceRpm}
            limiterCut={snapshot.limiterCut}
            launchActive={launchActive}
            engineOn={snapshot.engineOn}
          />

          <div className="dyno-bench-controls">
            <button type="button" className="mode-button" disabled={shiftMode === "AT"} onClick={() => shift(-1)}>− 降檔</button>
            <HoldThrottlePill
              label={powerOn ? "🔥 按住全油門拉馬力 (WOT PULL)" : "請先點右上「啟動」引擎"}
              onHoldChange={(val) => setPedal("throttle", val)}
            />
            <button type="button" className="mode-button" disabled={shiftMode === "AT"} onClick={() => shift(1)}>+ 升檔</button>
          </div>
        </section>

        <section className="panel dyno-chart-card" aria-label="即時馬力與齒比校準單">
          <div className="dyno-sub-tabs" role="tablist" aria-label="馬力房資訊分頁">
            <button
              type="button"
              role="tab"
              aria-selected={dynoSubTab === "curve"}
              className="shop-tab-btn"
              onClick={() => setDynoSubTab("curve")}
            >
              📈 馬力扭力曲線
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dynoSubTab === "gears"}
              className="shop-tab-btn"
              onClick={() => setDynoSubTab("gears")}
            >
              ⚙️ 齒比掉轉／實測核對
            </button>
          </div>
          <div className="dyno-chart-body" data-tab={dynoSubTab}>
            {dynoSubTab === "curve" ? (
              <>
                <div className="garage-stats-strip">
                  <div><span>即時輸出</span><strong>{Math.round(liveWheelPs)} PS</strong></div>
                  <div><span>峰值馬力</span><strong>{Math.round(vehicle.physics.peakPowerPs)} PS @ {vehicle.physics.peakPowerRpm}</strong></div>
                  <div><span>峰值扭力</span><strong>{Math.round(vehicle.physics.peakTorqueNm)} Nm @ {vehicle.physics.peakTorqueRpm}</strong></div>
                  <div><span>水溫</span><strong>{Math.round(coolantTempC)}°C</strong></div>
                </div>
                <LiveDynoChart vehicle={vehicle} snapshot={snapshot} />
              </>
            ) : (
              <GearDropAuditPanel
                vehicle={vehicle}
                baseVehicle={baseVehicle}
                roadSpeedLimitDisabled={roadSpeedLimitDisabled}
              />
            )}
          </div>
          <div className="dyno-footer-actions">
            <button type="button" className="mode-button" onClick={() => onChangeScene("garage")}>🔧 回改裝廠微調</button>
            <button type="button" className="go-race-cta" onClick={() => onChangeScene("race")}>🏁 上賽道實測 →</button>
          </div>
        </section>
      </div>
    );
  }

  // SCENE 3: FULL-VIEWPORT RACING COCKPIT (FREE RUN / DRAG PK / TOURNAMENT / CIRCUIT HOTLAP)
  const hybridLabel = hybridPowerKw < -0.5 ? (snapshot.brake > 0.02 ? "ERS 煞車回充" : "ERS 收油回充") : "ERS 輔助";
  const electricLabel = electricPowerKw < -0.5 ? (snapshot.brake > 0.02 ? "電力煞車回充" : "電力收油回充") : "電力輸出";

  return (
    <div className="racing-console-stack" onContextMenu={(event) => event.preventDefault()}>
      <section className="panel dashboard cockpit-arena" aria-labelledby="dashboard-title">
        <div className="race-cockpit-topbar">
          <div className="dashboard-title-group">
            <span className={`pi-badge pi-tier-${piRating.tier.toLowerCase()}`}>
              {piRating.tier} {piRating.score}
            </span>
            <div>
              <h2 id="dashboard-title">{vehicle.name}</h2>
              <p className="ignition-readout cockpit-status-inline" data-phase={enginePhase}>
                <span aria-hidden="true" />{ignitionLabel}
              </p>
            </div>
          </div>

          <div className="race-submode-pills" role="tablist" aria-label="競速子模式">
            <button
              type="button"
              role="tab"
              aria-selected={raceSubMode === "free"}
              className="race-submode-btn"
              onClick={() => setRaceSubMode("free")}
            >
              🛣️ 自由炸街
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={raceSubMode === "drag"}
              className="race-submode-btn"
              onClick={() => setRaceSubMode("drag")}
            >
              🚦 直線 PK
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={raceSubMode === "tournament"}
              className="race-submode-btn"
              onClick={() => setRaceSubMode("tournament")}
            >
              🏆 錦標賽
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={raceSubMode === "hotlap"}
              className="race-submode-btn"
              onClick={() => setRaceSubMode("hotlap")}
            >
              🗺️ 賽道刷圈
            </button>
            <button type="button" role="tab" className="race-submode-btn" aria-selected={raceSubMode === "traffic"}
              disabled={trackPilot.active || replayStatus !== "idle"} onClick={() => setRaceSubMode("traffic")}>🌃 灣岸車流</button>
            {!vehicle.kind && <button type="button" role="tab" className="race-submode-btn" aria-selected={raceSubMode === "wheelie"}
              disabled={trackPilot.active || replayStatus !== "idle"} onClick={() => setRaceSubMode("wheelie")}>🏍️ 孤輪距離</button>}
          </div>

          <div className="dashboard-actions">
            <ShiftModeControls mode={shiftMode} onModeChange={setShiftMode} />
            <button
              type="button"
              className="mode-button"
              aria-pressed={showSetupDrawer}
              onClick={() => setShowSetupDrawer((prev) => !prev)}
            >
              {replayStatus === "recording" ? "● 錄製中" : replayStatus === "replaying" ? "▶ 重播中" : "⚙️ 電控／音訊"}
            </button>
            <button type="button" className="mode-button race-data-button" onClick={() => setShowTelemetry(true)}>
              數據{requiresService ? " !" : ""}
            </button>
            <CockpitHeaderActions
              powerOn={powerOn}
              pitControls={pitZone !== null}
              engineFailed={engineFailed}
              audioStatus={audioStatus}
              onToggleAudio={toggleAudio}
              onToggleEngine={toggleIgnition}
              onReset={resetOrService}
            />
          </div>
        </div>

        {showSetupDrawer && (
          <GameDialog title="電控／音訊" onClose={() => setShowSetupDrawer(false)}>
            <RidingControls
              title="音訊、聽感保護與電控快速設定"
              shiftMode={shiftMode}
              volume={volume}
              onVolumeChange={changeVolume}
              tuning={tuning}
              onTuningChange={setTuning}
              availableTunings={tuningProfiles}
              listeningMode={listeningMode}
              onListeningModeChange={changeListeningMode}
              acousticEnvironment={acousticEnv}
              onAcousticEnvironmentChange={setAcousticEnv}
              canToggleRotaryPort={canToggleRotaryPort}
              rotaryPortEnabled={rotaryPortEnabled}
              onToggleRotaryPort={() => setRotaryPortEnabled((prev) => !prev)}
              canToggleTurboFlutter={canToggleTurboFlutter}
              turboFlutterEnabled={turboFlutterEnabled}
              onToggleTurboFlutter={() => setTurboFlutterEnabled((prev) => !prev)}
              launchControlEnabled={launchControlEnabled}
              launchRpm={launchRpm}
              onToggleLaunchControl={() => {
                setLaunchControlEnabled((prev) => {
                  if (!prev) setBurnoutMode(false);
                  return !prev;
                });
              }}
              advancedTractionEnabled={advancedTraction}
              onToggleAdvancedTraction={() => setAdvancedTraction((prev) => !prev)}
              tcsEnabled={tcsEnabled}
              onToggleTcs={() => setTcsEnabled((prev) => !prev)}
              burnoutEnabled={burnoutMode}
              onToggleBurnout={toggleBurnoutMode}
              wetSurfaceEnabled={wetSurface}
              onToggleWetSurface={() => setWetSurface((prev) => !prev)}
              manualBlipEnabled={manualBlipChallenge}
              onToggleManualBlip={() => setManualBlipChallenge((prev) => !prev)}
              nosShotPs={nosShotPs}
              driveSettings={<>
                <button type="button" className="mode-button" aria-pressed={durabilityChallenge}
                  onClick={() => setDurabilityChallenge((prev) => !prev)}>引擎過載挑戰</button>
                {vehicle.physics.speedLimitKmh !== undefined && (
                  <label className="road-limiter">
                    <input type="checkbox" checked={roadSpeedLimitDisabled}
                      onChange={(event) => setRoadSpeedLimitDisabled(event.currentTarget.checked)} />
                    模擬解除 {vehicle.physics.speedLimitKmh} km/h 道路限速
                  </label>
                )}
              </>}
              recordingComparison={
                <RecordingComparison
                  vehicleId={vehicle.id}
                  replayStatus={replayStatus}
                  recordedRun={activeRecordedRun}
                  disabled={trackPilot.active}
                  onToggleRunRecording={toggleRunRecording}
                  onToggleRunReplay={toggleRunReplay}
                />
              }
            />
          </GameDialog>
        )}

        <div className="race-field" data-mode={raceSubMode} data-sided={raceSubMode !== "free" && raceSubMode !== "traffic" || undefined}>
        {raceSubMode !== "traffic" && <PixelStage
          vehicle={vehicle}
          tuningBuild={tuningBuild}
          sceneMode="race"
          opponentVehicle={raceSubMode === "drag" || raceSubMode === "tournament" ? dragOpponent : null}
          opponentStartMs={raceSubMode === "drag" || raceSubMode === "tournament" ? opponentStartMs : undefined}
          opponentRun={raceSubMode === "drag" ? ghostOpponent?.run : undefined}
          opponentBuild={raceSubMode === "drag" ? ghostOpponent?.build : undefined}
          acousticEnvironment={effectiveAcousticEnv}
          readState={readState}
          readExhaustFlame={readExhaustFlame}
          onSpatialAudio={updateSpatialAudio}
        />}

        {raceSubMode === "traffic" && (
          <RaceChallengePanel key={`${vehicle.id}/${configurationKey}/${raceSubMode}`} mode={raceSubMode}
            vehicle={vehicle} readState={readState} laneControl={laneControl} gamepadConnected={gamepadConnected} onVibrate={vibrate}
            onAwardCash={career.mode === "career" ? (amount) => onChangeCareer({ ...career, cash: career.cash + amount }) : undefined} />
        )}

        {raceSubMode !== "free" && raceSubMode !== "traffic" && <div className="race-event">
        {raceSubMode === "wheelie" && !vehicle.kind && (
          <RaceChallengePanel key={`${vehicle.id}/${configurationKey}/wheelie`} mode="wheelie"
            vehicle={vehicle} readState={readState} laneControl={laneControl} gamepadConnected={gamepadConnected} onVibrate={vibrate}
            onAwardCash={career.mode === "career" ? (amount) => onChangeCareer({ ...career, cash: career.cash + amount }) : undefined} />
        )}

        {(raceSubMode === "drag" || raceSubMode === "tournament") && (
          <DragPreparation enabled={tireChallenge} temperatureC={rearTireTempC} burnout={burnoutMode}
            canBurnout={powerOn && vehicleSpeed < 0.08 && replayStatus === "idle" && !trackPilot.active}
            onToggleThermals={() => setTireChallenge((prev) => !prev)} onToggleBurnout={toggleBurnoutMode} />
        )}

        {raceSubMode === "drag" && (
          <DragRacePanel
            key={`${vehicle.id}/${configurationKey}/${wetSurface}`}
            vehicle={vehicle}
            baseVehicle={baseVehicle}
            build={tuningBuild}
            completedDrag={completedDrag?.vehicleId === vehicle.id && completedDrag.configurationKey === configurationKey ? completedDrag : null}
            onApplyRecipe={career.mode === "sandbox" ? (build) => {
              const live = readState();
              if (live.powerOn || live.vehicleSpeed > 0.08 || replayStatus !== "idle" || trackPilot.active) return false;
              const livery = build.livery && { ...build.livery,
                collectibles: build.livery.collectibles?.filter((item) => career.bossCollectibles?.includes(item)) };
              onChangeTuningBuild({ ...build, livery });
              return true;
            } : undefined}
            perfTimer={perfTimer}
            currentSpeedKmh={speedKmh}
            wetSurface={Boolean(snapshot.wetSurface)}
            nosTier={tuningBuild.nosTier}
            onPrepareRace={prepareDragRace}
            readLaunchTimestamp={readDragLaunchTimestamp}
            onOpponentStartChange={setOpponentStartMs}
            onOpponentChange={updateDragOpponent}
            onEarnCash={(cashEarned, won) => {
              onChangeCareer({
                ...career,
                cash: career.cash + cashEarned,
                wins: career.wins + (won ? 1 : 0),
                totalRaces: career.totalRaces + 1,
              });
            }}
          />
        )}

        {raceSubMode === "tournament" && (
          <TournamentLadderPanel
            key={`cup/${vehicle.id}/${configurationKey}/${wetSurface}`}
            vehicle={vehicle}
            perfTimer={perfTimer}
            currentSpeedKmh={speedKmh}
            wetSurface={Boolean(snapshot.wetSurface)}
            nosTier={tuningBuild.nosTier}
            career={career}
            onChangeCareer={onChangeCareer}
            onPrepareRace={prepareDragRace}
            readLaunchTimestamp={readDragLaunchTimestamp}
            onOpponentStartChange={setOpponentStartMs}
            onOpponentChange={setDragOpponent}
          />
        )}

        {raceSubMode === "hotlap" && (
          <TrackHotlapPanel
            pilot={trackPilot}
            disabled={replayStatus === "recording"}
            onSelectCircuit={selectTrackCircuit}
            onTogglePilot={() => {
              if (!trackPilot.active && !powerOn) void startIgnitionAudio();
              toggleTrackPilot();
            }}
          />
        )}
        </div>}
        {pitZone && (
          <div className="pit-readout" data-zone={pitZone}>
            {pitZone === "box" && <p>維修區停車位</p>}
            {pitZone === "exit" && <p>出站限速 {PIT_SPEED_LIMIT_KMH} km/h・剩餘 {Math.ceil(PIT_EXIT_LENGTH_M - pitDistanceM)} m</p>}
            {pitZone === "entry" && <p>進站限速 {PIT_SPEED_LIMIT_KMH} km/h・{pitDistanceM < PIT_ENTRY_LENGTH_M
              ? `剩餘 ${Math.ceil(PIT_ENTRY_LENGTH_M - pitDistanceM)} m` : "請煞停入位"}</p>}
            {pitZone === "track" && <>
              <p>{speedKmh > PIT_SPEED_LIMIT_KMH ? `賽道・減速至 ${PIT_SPEED_LIMIT_KMH} km/h 可進站` : "賽道・限速解除"}</p>
              <button type="button" className="mode-button" disabled={speedKmh > PIT_SPEED_LIMIT_KMH} onClick={requestPitReturn}>進站</button>
            </>}
          </div>
        )}
        </div>

        <ShiftLightBar
          rpm={currentRpm}
          referenceRpm={vehicle.physics.referenceRpm}
          limiterCut={snapshot.limiterCut}
          launchActive={launchActive}
          engineOn={snapshot.engineOn}
        />

        <CockpitDrivingDeck
          shiftMode={shiftMode}
          nosShotPs={nosShotPs}
          nosBottlePct={nosBottlePct}
          nosActive={nosActive}
          onNosChange={setNosActive}
          onShift={shift}
          onPedalChange={setCockpitPedal}
          resetKey={pedalReset}
        >
          <div className="readouts">
            <Tachometer
              rpm={currentRpm}
              referenceRpm={vehicle.physics.referenceRpm}
              isCar={vehicle.kind === "car" || vehicle.kind === "endurance"}
              nosInjecting={nosInjecting}
            />
            <div className="speed-readout">
              <span className="readout-label">車速 SPEED</span>
              <span className="readout-value">{Math.round(speedKmh)}</span>
              <span className="speed-unit">km/h</span>
            </div>
            <div className="gear-readout" data-neutral={gear === 0}>
              <span className="readout-label">檔位 GEAR</span>
              <output className="readout-value" aria-label="目前檔位">{gear || "N"}</output>
            </div>

            <div className="sub-gauges-row" aria-label="副儀表群">
              <div className="mini-gauge" data-danger={coolantTempC >= 106 || undefined}>
                <div className="mini-gauge-head">
                  <span>🌡️ 水溫</span>
                  <strong>{Math.round(coolantTempC)}°C{coolantTempC >= 110 ? " OVERHEAT!" : ""}</strong>
                </div>
                <div className="mini-gauge-bar">
                  <span style={{ width: `${coolantPct}%` }} className="mini-fill coolant-fill" />
                </div>
              </div>

              {vehicle.turbocharger && (
                <div className="mini-gauge">
                  <div className="mini-gauge-head">
                    <span>🐌 BOOST</span>
                    <strong>+{turboBoostBar.toFixed(2)} bar · {boostPsi.toFixed(1)} PSI</strong>
                  </div>
                  <div className="mini-gauge-bar">
                    <span
                      style={{ width: `${Math.min(100, (turboBoostBar / Math.max(0.4, maxBoostBar)) * 100)}%` }}
                      className="mini-fill boost-fill"
                    />
                  </div>
                </div>
              )}

              {nosShotPs > 0 && (
                <div className="mini-gauge" data-nos-active={nosInjecting || undefined}>
                  <div className="mini-gauge-head">
                    <span>🧪 N₂O (+{nosShotPs} PS)</span>
                    <strong>{Math.round(nosBottlePct)}%</strong>
                  </div>
                  <div className="mini-gauge-bar">
                    <span style={{ width: `${nosBottlePct}%` }} className="mini-fill nos-fill" />
                  </div>
                </div>
              )}
            </div>
          </div>

          <ol className="gear-sequence" aria-label={`${vehicle.gears} 速檔位排列`}>
            {gears.map((position) => (
              <li key={position} aria-current={position === gear ? "true" : undefined}>
                {position || "N"}
              </li>
            ))}
          </ol>

          <div className="dashboard-feedback">
            {engineFailed && <p className="engine-fault-status" role="alert">{requiresService ? "引擎過載，停妥後可維修。" : "引擎示意故障，可按重設。"}</p>}
            {!engineFailed && pendingShift && (
              <p className="shift-status">
                {pendingShift.fromGear === 0 ? "起步接合中 " : snapshot.revMatchThrottle > 0.05 ? "退檔補油 " : "換檔中 "}
                <strong>{pendingShift.targetGear || "N"}</strong>
                {pendingShift.fromGear > 0 && pendingShift.targetGear > 0 && `・預估接合 ${Math.round(pendingShift.targetRpm)} RPM`}
              </p>
            )}
            {!engineFailed && !pendingShift && lastShift && (
              <p className="shift-result">
                上次換檔 {lastShift.fromGear}→{lastShift.targetGear}・
                {Math.round(lastShift.startRpm)} → {Math.round(lastShift.endRpm)} RPM
              </p>
            )}
            {shiftBanner && !engineFailed && (
              <div key={shiftBanner.id} className="arcade-shift-popup" data-grade={shiftBanner.grade} role="status">
                <strong>{shiftBanner.label}</strong>
                <span>{shiftBanner.sub}</span>
              </div>
            )}
          </div>
        </CockpitDrivingDeck>

        {showTelemetry && <GameDialog title="即時車況" onClose={() => setShowTelemetry(false)}>
        {servicePanel}
        <dl className="drive-readout compact-telemetry-strip">
          <div><dt>變速箱</dt><dd>{TRANSMISSION_LABELS[txType]}</dd></div>
          <div><dt>馬力</dt><dd>{Math.round(vehicle.physics.peakPowerPs + (nosInjecting ? nosShotPs : 0))} PS</dd></div>
          {(advancedTraction || burnoutMode || wetSurface) && (
            <>
              <div>
                <dt>{burnoutActive ? "燒胎滑移" : wetSurface ? "濕地滑移" : "滑移"}</dt>
                <dd>{Math.round(tireSlipRatio * 100)}%{tcsCut > 0.05 ? ` · TCS -${Math.round(tcsCut * 72)}%` : ""}</dd>
              </div>
              {!vehicle.kind && <div><dt>孤輪</dt><dd>{wheelieDeg > 0 ? `+${wheelieDeg}°` : "貼地"}</dd></div>}
            </>
          )}
          {vehicle.twoStroke && (
            <div><dt>膨脹室</dt><dd>{currentRpm >= vehicle.twoStroke.powerbandStartRpm ? "開閥共振區" : `${vehicle.twoStroke.powerbandStartRpm} 起`}</dd></div>
          )}
          {vehicle.geometry.vtec && <div><dt>VTEC</dt><dd>{vtecEngagement >= 0.6 ? "高凸" : "低凸"}</dd></div>}
          {vva && <div><dt>VVA</dt><dd>{vva.switchRpm === null ? "待考" : vvaEngagement >= 0.5 ? "高揚程" : "低揚程"}</dd></div>}
          {vehicle.supercharger && <div><dt>增壓轉速</dt><dd>{impellerRpm.toLocaleString("zh-TW")} RPM</dd></div>}
          {hybrid && <>
            <div><dt>ERS</dt><dd>{Math.round(100 * hybridEnergyKj / hybrid.capacityKj)}%</dd></div>
            <div><dt>{hybridLabel}</dt><dd>{Math.round(Math.abs(hybridPowerKw))} kW</dd></div>
          </>}
          {electric && <>
            <div><dt>電量</dt><dd>{Math.round(100 * electricEnergyKj / (3600 * electric.batteryCapacityKwh))}%</dd></div>
            <div><dt>{electricLabel}</dt><dd>{Math.round(Math.abs(electricPowerKw))} kW</dd></div>
          </>}
          {(perfTimer.running || perfTimer.zeroTo100Seconds !== null || perfTimer.quarterMileSeconds !== null) && (
            <>
              <div>
                <dt>0–100</dt>
                <dd>{perfTimer.zeroTo100Seconds !== null ? `${perfTimer.zeroTo100Seconds.toFixed(2)}s` : `${perfTimer.elapsedSeconds.toFixed(1)}s…`}</dd>
              </div>
              {(perfTimer.zeroTo200Seconds !== null || speedKmh >= 100) && (
                <div>
                  <dt>0–200</dt>
                  <dd>{perfTimer.zeroTo200Seconds !== null ? `${perfTimer.zeroTo200Seconds.toFixed(2)}s` : `${perfTimer.elapsedSeconds.toFixed(1)}s…`}</dd>
                </div>
              )}
              <div>
                <dt>0–400m</dt>
                <dd>
                  {perfTimer.quarterMileSeconds !== null
                    ? `${perfTimer.quarterMileSeconds.toFixed(2)}s @ ${Math.round(perfTimer.quarterMileSpeedKmh ?? 0)}`
                    : `${Math.round(perfTimer.distanceM)}m`}
                </dd>
              </div>
            </>
          )}
        </dl>
        </GameDialog>}
      </section>
    </div>
  );
}

export default function Home() {
  const [theme, setTheme] = useState<UiTheme>("redline");
  const [gameScene, setGameScene] = useState<GameScene>("race");
  const [aeroKind, setAeroKind] = useState<"aircraft" | "space">("aircraft");
  const [roadMode, setRoadMode] = useState<RoadMode>("motorcycle");
  const [brands, setBrands] = useState<Record<RoadMode, Vehicle["brand"]>>({
    motorcycle: vehicles[0].brand,
    car: cars[0].brand,
    formula1: formulaOneCars[0].brand,
    endurance: enduranceCars[0].brand,
  });
  const [selectedVehicles, setSelectedVehicles] = useState<Partial<Record<string, Vehicle>>>({});
  const [buildsByVehicle, setBuildsByVehicle] = useState<Record<string, TuningBuild>>({});
  const [career, setCareer] = useState<CareerState>(INITIAL_CAREER_STATE);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CAREER_STORAGE_KEY);
      if (saved) setCareer(sanitizeCareerState(JSON.parse(saved)));
    } catch {
      // Ignore storage restrictions.
    }
  }, []);

  function updateCareer(next: CareerState) {
    setCareer(next);
    try {
      localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage restrictions.
    }
  }

  const brand = brands[roadMode];
  const catalog = roadCatalogs[roadMode];
  const vehicleBrands = [...new Set(catalog.map((vehicle) => vehicle.brand))];
  const brandVehicles = catalog.filter((vehicle) => vehicle.brand === brand);
  const selectionKey = `${roadMode}/${brand}`;
  const activeVehicle = selectedVehicles[selectionKey] ?? brandVehicles[0];
  const activeBuild = buildsByVehicle[activeVehicle.id] ?? STOCK_TUNING_BUILD;
  const [catalogPages, setCatalogPages] = useState<Record<string, number>>({});
  const catalogPageCount = Math.ceil(brandVehicles.length / GARAGE_PAGE_SIZE);
  const catalogPage = Math.min(catalogPages[selectionKey] ?? 0, catalogPageCount - 1);

  function chooseVehicle(vehicle: Vehicle) {
    setSelectedVehicles((previous) => ({ ...previous, [`${roadMode}/${vehicle.brand}`]: vehicle }));
  }

  function stepCatalogPage(direction: -1 | 1) {
    setCatalogPages((previous) => ({ ...previous, [selectionKey]: catalogPage + direction }));
  }

  const vehicleSelectorNode = (
    <div className="garage-car-selector">
      <div className="garage-cat-bar" role="group" aria-label="車輛分類">
        {ROAD_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className="mode-button"
            aria-pressed={roadMode === cat.id}
            onClick={() => setRoadMode(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="garage-catalog-controls">
        <select className="tuning-select" aria-label="車款品牌" value={brand}
          onChange={(event) => {
            const nextBrand = event.currentTarget.value;
            setBrands((previous) => ({ ...previous, [roadMode]: nextBrand }));
          }}>
          {vehicleBrands.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        {catalogPageCount > 1 && <div className="game-pagination" aria-label="車庫頁面">
          <button type="button" className="mode-button" disabled={catalogPage === 0} aria-label="上一頁車款"
            onClick={() => stepCatalogPage(-1)}>‹</button>
          <span aria-live="polite">{catalogPage + 1} / {catalogPageCount}</span>
          <button type="button" className="mode-button" disabled={catalogPage + 1 === catalogPageCount} aria-label="下一頁車款"
            onClick={() => stepCatalogPage(1)}>›</button>
        </div>}
      </div>

      <div
        key={selectionKey}
        className="garage-vehicle-grid"
        role="radiogroup"
        aria-label="選擇車型"
      >
        {brandVehicles.slice(catalogPage * GARAGE_PAGE_SIZE, (catalogPage + 1) * GARAGE_PAGE_SIZE).map((vehicle) => {
          const buildForCard = buildsByVehicle[vehicle.id];
          const effectiveCardVehicle = buildForCard ? applyTuningBuild(vehicle, buildForCard) : vehicle;
          const rating = computePerformanceRating(effectiveCardVehicle, buildForCard?.nosTier ?? "none");
          return (
            <label className="vehicle-option" key={vehicle.id}>
              <input
                type="radio"
                name="vehicle"
                value={vehicle.id}
                checked={activeVehicle.id === vehicle.id}
                onChange={() => chooseVehicle(vehicle)}
              />
              <span className="vehicle-card">
                <span className="vehicle-card-top">
                  <em className={`pi-mini pi-tier-${rating.tier.toLowerCase()}`}>{rating.tier} {rating.score}</em>
                  <span className="vehicle-hp">{Math.round(effectiveCardVehicle.physics.peakPowerPs)} PS</span>
                </span>
                <strong>{vehicle.name}</strong>
                <span className="vehicle-spec">{effectiveCardVehicle.displacementCc} cc · {effectiveCardVehicle.engine}</span>
                <span className="radio-indicator" aria-hidden="true" />
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );

  return (
    <main className="console-shell game-viewport-shell" data-theme={theme} data-scene={gameScene}>
      <header className="game-top-nav">
        <div className="game-brand-cluster">
          <strong className="wordmark">engine_sim</strong>
          <OfflineStatus />
        </div>

        <nav className="game-scene-tabs" aria-label="遊戲主場景">
          <button
            type="button"
            className="game-scene-btn"
            aria-pressed={gameScene === "garage"}
            onClick={() => setGameScene("garage")}
          >
            🏠 車庫改裝
          </button>
          <button
            type="button"
            className="game-scene-btn"
            aria-pressed={gameScene === "dyno"}
            onClick={() => setGameScene("dyno")}
          >
            📈 馬力機房
          </button>
          <button
            type="button"
            className="game-scene-btn game-scene-race"
            aria-pressed={gameScene === "race"}
            onClick={() => setGameScene("race")}
          >
            🏁 出發競速
          </button>
          <button
            type="button"
            className="game-scene-btn"
            aria-pressed={gameScene === "aerospace"}
            onClick={() => setGameScene("aerospace")}
          >
            ✈️ 航太台架
          </button>
        </nav>

        <div className="header-right-tools">
          <div className="career-wallet-cluster" aria-label="賞金錢包與模式">
            <span className="wallet-cash-badge" title="改裝賞金餘額">
              💰 ${career.cash.toLocaleString("en-US")}
            </span>
            <span className="wallet-cup-badge" title="已奪冠錦標賽獎盃">
              🏆 {career.wonCupIds.length}/{TOURNAMENT_CUPS.length}
            </span>
            <button
              type="button"
              className="economy-mode-pill"
              aria-pressed={career.mode === "sandbox"}
              title={career.mode === "sandbox" ? "目前為自由沙盒：所有改裝件免金幣試裝" : "目前為生涯模式：比賽贏取賞金購買改裝件（點擊可切自由沙盒）"}
              onClick={() => updateCareer({ ...career, mode: career.mode === "career" ? "sandbox" : "career" })}
            >
              {career.mode === "sandbox" ? "🔓 自由沙盒" : "💼 賞金生涯"}
            </button>
          </div>
          <select className="theme-picker" aria-label="視覺主題" value={theme}
            onChange={(event) => setTheme(event.currentTarget.value as UiTheme)}>
            {THEME_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
      </header>

      {gameScene === "aerospace" ? (
        <div className="aero-scene-wrap">
          <div className="garage-cat-bar" role="group" aria-label="航太台架類型">
            <button
              type="button"
              className="mode-button"
              aria-pressed={aeroKind === "aircraft"}
              onClick={() => setAeroKind("aircraft")}
            >
              ✈️ 航空渦扇／螺旋槳
            </button>
            <button
              type="button"
              className="mode-button"
              aria-pressed={aeroKind === "space"}
              onClick={() => setAeroKind("space")}
            >
              🚀 火箭液態推進
            </button>
          </div>
          <AerospaceConsole key={aeroKind} category={aeroKind} />
        </div>
      ) : (
        <DrivingGameShell
          scene={gameScene}
          onChangeScene={setGameScene}
          baseVehicle={activeVehicle}
          tuningBuild={activeBuild}
          onChangeTuningBuild={(next) => setBuildsByVehicle((prev) => ({ ...prev, [activeVehicle.id]: next }))}
          career={career}
          onChangeCareer={updateCareer}
          vehicleSelector={vehicleSelectorNode}
        />
      )}
    </main>
  );
}
