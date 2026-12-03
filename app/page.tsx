"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { DragRacePanel } from "../components/DragRacePanel";
import { EngineView } from "../components/EngineView";
import { LiveDynoChart } from "../components/LiveDynoChart";
import { OfflineStatus } from "../components/OfflineStatus";
import { RecordingComparison } from "../components/RecordingComparison";
import { RidingControls, ShiftModeControls } from "../components/RidingControls";
import { ShiftLightBar } from "../components/ShiftLightBar";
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
import { useSimulation } from "../hooks/useSimulation";
import type { AcousticEnvironment } from "../lib/acoustic-ir";
import { PIT_ENTRY_LENGTH_M, PIT_EXIT_LENGTH_M, PIT_SPEED_LIMIT_KMH, rpmFromRadiansPerSecond, targetLaunchRpm } from "../lib/simulation";
import type { SimulationState } from "../lib/simulation";
import { resolveTransmissionType, TRANSMISSION_LABELS } from "../lib/transmission";
import {
  applyTuningBuild,
  computePerformanceRating,
  isStockBuild,
  nosShotPsFor,
  STOCK_TUNING_BUILD,
} from "../lib/vehicle-builds";
import type { TuningBuild } from "../lib/vehicle-builds";

type UiTheme = "redline" | "wangan" | "arcade";
const THEME_OPTIONS: readonly { id: UiTheme; label: string }[] = [
  { id: "redline", label: "🔥 熱血紅線" },
  { id: "wangan", label: "⚡ 灣岸霓虹" },
  { id: "arcade", label: "🕹️ 街機像素" },
];

const simulationModes = {
  motorcycle: { label: "機車", heading: "騎乘控制台" },
  car: { label: "汽車", heading: "駕駛控制台" },
  formula1: { label: "F1", heading: "F1 引擎控制台" },
  endurance: { label: "耐力賽", heading: "耐力賽引擎控制台" },
  aircraft: { label: "飛機", heading: "飛機引擎控制台" },
  space: { label: "航天", heading: "航天引擎控制台" },
} as const;
type SimulationMode = keyof typeof simulationModes;
type RoadMode = "motorcycle" | "car" | "formula1" | "endurance";
const modeOptions = Object.keys(simulationModes) as SimulationMode[];
const roadCatalogs: Record<RoadMode, readonly Vehicle[]> = {
  motorcycle: vehicles, car: cars, formula1: formulaOneCars, endurance: enduranceCars,
};
const AerospaceConsole = dynamic(() => import("../components/AerospaceConsole").then((module) => module.AerospaceConsole), {
  loading: () => <p className="panel" role="status">載入引擎控制台</p>,
});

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

function DrivingConsole({
  baseVehicle,
  tuningBuild,
  onChangeTuningBuild,
}: {
  baseVehicle: Vehicle;
  tuningBuild: TuningBuild;
  onChangeTuningBuild: (next: TuningBuild) => void;
}) {
  const vehicle = useMemo(() => applyTuningBuild(baseVehicle, tuningBuild), [baseVehicle, tuningBuild]);
  const configurationKey = JSON.stringify(tuningBuild);
  const nosShotPs = useMemo(() => nosShotPsFor(vehicle, tuningBuild.nosTier), [vehicle, tuningBuild.nosTier]);
  const piRating = useMemo(() => computePerformanceRating(vehicle, tuningBuild.nosTier), [vehicle, tuningBuild.nosTier]);

  const [showEngine, setShowEngine] = useState(false);
  const [showDyno, setShowDyno] = useState(false);
  const [showWorkshop, setShowWorkshop] = useState(false);
  const [showDragPk, setShowDragPk] = useState(false);
  const [showHotlap, setShowHotlap] = useState(false);
  const [dragOpponent, setDragOpponent] = useState<Vehicle | null>(null);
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
  const [shiftBanner, setShiftBanner] = useState<ShiftBanner | null>(null);
  const lastShiftRef = useRef<SimulationState["lastShift"]>(null);
  const shiftChirp = useRef(0);
  const pendingIgnition = useRef<object | null>(null);

  const canToggleRotaryPort = Boolean(vehicle.geometry.rotary);
  const canToggleTurboFlutter = Boolean(vehicle.turbocharger && (vehicle.kind === "car" || vehicle.turbocharger.releaseStyle !== "subtle"));
  const txType = resolveTransmissionType(vehicle);
  const launchRpm = targetLaunchRpm(vehicle);

  useEffect(() => {
    if (!canToggleRotaryPort && rotaryPortEnabled) setRotaryPortEnabled(false);
    if (!canToggleTurboFlutter && turboFlutterEnabled) setTurboFlutterEnabled(false);
  }, [canToggleRotaryPort, canToggleTurboFlutter, rotaryPortEnabled, turboFlutterEnabled]);

  useEffect(() => () => { pendingIgnition.current = null; }, [vehicle.id]);

  const effectiveTuning = useMemo<TuningProfile>(() => ({
    ...tuning,
    voicing: {
      ...tuning.voicing,
      turboFlutter: canToggleTurboFlutter && turboFlutterEnabled ? 1 : 0,
      rotaryPort: canToggleRotaryPort && rotaryPortEnabled ? 1 : 0,
    },
  }), [canToggleRotaryPort, canToggleTurboFlutter, rotaryPortEnabled, tuning, turboFlutterEnabled]);

  const {
    audioStatus, sendAudioState, updateSpatialAudio, toggleAudio, startIgnitionAudio, volume, changeVolume, readExhaustFlame,
  } = useEngineAudio(vehicle, effectiveTuning, showEngine, acousticEnv);
  const {
    snapshot, readState, pedalReset, setPedal, shift, setShiftMode, setRoadSpeedLimitDisabled, nosActive, setNosActive,
    toggleEngine, requestPitReturn, resetSimulation,
    replayStatus, activeRecordedRun, toggleRunRecording, toggleRunReplay,
    trackPilot, selectTrackCircuit, toggleTrackPilot,
    prepareDragRace, readDragLaunchTimestamp,
  } = useSimulation(
    vehicle,
    sendAudioState,
    canToggleRotaryPort && rotaryPortEnabled,
    launchControlEnabled,
    advancedTraction,
    tcsEnabled,
    burnoutMode,
    wetSurface,
    nosShotPs,
    manualBlipChallenge,
    configurationKey,
  );
  const { engineAngularVelocity, vehicleSpeed, gear, powerOn, enginePhase, engineWarmth, shiftMode, shift: pendingShift, lastShift, engineFailed,
    roadSpeedLimitDisabled, hybridEnergyKj, hybridPowerKw, electricEnergyKj, electricPowerKw, turboBoostBar,
    coolantTempC, nosBottlePct, nosInjecting, rearLockChirp, mechanicalOverRev } = snapshot;
  const isRace = vehicle.kind === "formula1" || vehicle.kind === "endurance";
  const hybrid = vehicle.physics.hybridAssist;
  const electric = vehicle.physics.electricDrive;
  const speedKmh = vehicleSpeed * 3.6;
  const { pitZone, pitDistanceM, vtecEngagement, vvaEngagement, superchargerAngularVelocity, launchActive, perfTimer,
    tireSlipRatio, wheelieAngleRad, tcsCut, burnoutActive } = snapshot;
  const vva = vehicle.geometry.vva;
  const currentRpm = rpmFromRadiansPerSecond(engineAngularVelocity);
  const impellerRpm = Math.round(rpmFromRadiansPerSecond(superchargerAngularVelocity));
  const wheelieDeg = Math.round((wheelieAngleRad * 180) / Math.PI);

  useEffect(() => {
    if (pendingShift && shiftMode === "MT") shiftChirp.current = Math.max(shiftChirp.current, rearLockChirp);
    if (lastShift === lastShiftRef.current) return;
    lastShiftRef.current = lastShift;
    const chirp = Math.max(shiftChirp.current, rearLockChirp);
    shiftChirp.current = 0;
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
        nextBanner = { id: Date.now(), label: "退檔反拖", sub: "未補油退檔・後輪反拖尖叫（示意）", grade: "early" };
      } else if (lastShift.endRpm >= refRpm * 0.65) {
        nextBanner = { id: Date.now(), label: "🎯 REV-MATCH DOWNSHIFT!", sub: `${lastShift.fromGear}→${lastShift.targetGear} · 精準退檔進甜蜜點`, grade: "revmatch" };
      }
    }
    setShiftBanner(nextBanner);
  }, [lastShift, mechanicalOverRev, pendingShift, rearLockChirp, shiftMode, vehicle.physics.fuelCutRpm, vehicle.physics.referenceRpm]);

  useEffect(() => {
    if (!shiftBanner) return;
    const timer = setTimeout(() => setShiftBanner(null), 1850);
    return () => clearTimeout(timer);
  }, [shiftBanner]);

  const ignitionLabel = enginePhase === "electric" ? (vehicleSpeed > 0.3 ? "電力出站" : "電力待命")
    : enginePhase === "cranking" ? "啟動中"
    : nosInjecting ? `⚡ NOS 氮氣全開噴射 (+${nosShotPs} PS)`
    : burnoutActive ? "🔥 原地燒胎暖胎中"
    : launchActive ? (vehicle.turbocharger ? "💥 偏時彈射待命" : "🚀 彈射起步待命")
    : trackPilot.active ? `🏁 AI 賽道刷圈・${trackPilot.zoneName}`
    : enginePhase === "running" ? (engineWarmth < 0.9 && gear === 0 && snapshot.throttle === 0 ? "暖車中" : "引擎運轉")
    : "動力關閉";
  const gears = vehicle.kind ? Array.from({ length: vehicle.gears + 1 }, (_, index) => index)
    : [1, 0, ...Array.from({ length: Math.max(0, vehicle.gears - 1) }, (_, index) => index + 2)];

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

  function toggleEngineView() {
    setShowEngine(!showEngine);
  }

  const hybridLabel = hybridPowerKw < -0.5
    ? (snapshot.brake > 0.02 ? "ERS 煞車回充" : "ERS 收油回充")
    : "ERS 輔助";
  const electricLabel = electricPowerKw < -0.5
    ? (snapshot.brake > 0.02 ? "電力煞車回充" : "電力收油回充")
    : "電力輸出";

  const coolantPct = Math.min(100, Math.max(5, ((coolantTempC - 20) / 100) * 100));
  const boostPsi = turboBoostBar * 14.5038;
  const maxBoostBar = vehicle.turbocharger?.maxBoostBar ?? 1.5;

  return (
    <div className="console-layout" onContextMenu={(event) => event.preventDefault()}>
      <section className="panel dashboard" aria-labelledby="dashboard-title">
        <div className="dashboard-heading">
          <div className="dashboard-title-group">
            <span className={`pi-badge pi-tier-${piRating.tier.toLowerCase()}`}>
              {piRating.tier} {piRating.score}
            </span>
            <h2 id="dashboard-title">{showEngine ? "3D 實車與內構" : "賽車儀表座艙"}</h2>
          </div>
          <div className="dashboard-actions">
            <ShiftModeControls mode={shiftMode} onModeChange={setShiftMode} />
            <button
              type="button"
              className={`mode-button${!isStockBuild(tuningBuild) ? " workshop-tuned-btn" : ""}`}
              aria-pressed={showWorkshop}
              onClick={() => setShowWorkshop((prev) => !prev)}
            >
              🔧 改裝工坊
            </button>
            {!showEngine && (
              <button type="button" className="mode-button" aria-pressed={showDyno} onClick={() => setShowDyno((prev) => !prev)}>
                馬力圖
              </button>
            )}
            <button type="button" className="mode-button" aria-pressed={showHotlap} onClick={() => setShowHotlap((prev) => !prev)}>
              賽道刷圈
            </button>
            <button type="button" className="mode-button" aria-pressed={showDragPk} onClick={() => setShowDragPk((prev) => !prev)}>
              直線 PK
            </button>
            <button type="button" className="mode-button engine-view-toggle" onClick={toggleEngineView}>
              {showEngine ? "返回儀表" : "3D 實車"}
            </button>
          </div>
        </div>
        <ShiftLightBar
          rpm={currentRpm}
          referenceRpm={vehicle.physics.referenceRpm}
          limiterCut={snapshot.limiterCut}
          launchActive={launchActive}
          engineOn={snapshot.engineOn}
        />
        {showWorkshop && (
          <TuningWorkshopPanel
            baseVehicle={baseVehicle}
            tunedVehicle={vehicle}
            build={tuningBuild}
            launchRpm={launchRpm}
            locked={replayStatus !== "idle" || trackPilot.active}
            onChangeBuild={onChangeTuningBuild}
          />
        )}
        {showHotlap && (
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
        {showDragPk && (
          <DragRacePanel
            key={`${vehicle.id}/${configurationKey}/${wetSurface}`}
            vehicle={vehicle}
            perfTimer={perfTimer}
            currentSpeedKmh={speedKmh}
            wetSurface={Boolean(snapshot.wetSurface)}
            nosTier={tuningBuild.nosTier}
            onPrepareRace={prepareDragRace}
            readLaunchTimestamp={readDragLaunchTimestamp}
            onOpponentStartChange={setOpponentStartMs}
            onOpponentChange={setDragOpponent}
          />
        )}
        {showEngine ? (
          <EngineView
            vehicle={vehicle}
            opponentVehicle={showDragPk ? dragOpponent : null}
            opponentStartMs={opponentStartMs}
            snapshot={snapshot}
            readState={readState}
            readExhaustFlame={readExhaustFlame}
            onSpatialAudio={updateSpatialAudio}
          />
        ) : (
          <>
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

              {/* Pixel Car Racer Style Cockpit Auxiliary Gauges: Coolant °C, Turbo Boost PSI, NOS % */}
              <div className="sub-gauges-row" aria-label="副儀表群">
                <div className="mini-gauge" data-danger={coolantTempC >= 106 || undefined}>
                  <div className="mini-gauge-head">
                    <span>🌡️ 水溫 TEMP</span>
                    <strong>{Math.round(coolantTempC)}°C{coolantTempC >= 110 ? " OVERHEAT!" : ""}</strong>
                  </div>
                  <div className="mini-gauge-bar">
                    <span style={{ width: `${coolantPct}%` }} className="mini-fill coolant-fill" />
                  </div>
                </div>

                {vehicle.turbocharger && (
                  <div className="mini-gauge">
                    <div className="mini-gauge-head">
                      <span>🐌 渦輪 BOOST</span>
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
                      <span>🧪 氮氣 N₂O (+{nosShotPs} PS)</span>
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
            {showDyno && <LiveDynoChart vehicle={vehicle} snapshot={snapshot} />}
            <dl className="drive-readout">
              <div><dt>變速箱</dt><dd>{TRANSMISSION_LABELS[txType]}</dd></div>
              <div><dt>峰值馬力</dt><dd>{Math.round(vehicle.physics.peakPowerPs + (nosInjecting ? nosShotPs : 0))} PS</dd></div>
              {(advancedTraction || burnoutMode || wetSurface) && (
                <>
                  <div>
                    <dt>{burnoutActive ? "燒胎滑移" : wetSurface ? "濕地滑移" : "輪胎滑移"}</dt>
                    <dd>{Math.round(tireSlipRatio * 100)}%{tcsCut > 0.05 ? ` · TCS -${Math.round(tcsCut * 72)}%` : ""}</dd>
                  </div>
                  {!vehicle.kind && (
                    <div><dt>前輪孤輪</dt><dd>{wheelieDeg > 0 ? `+${wheelieDeg}°` : "貼地"}</dd></div>
                  )}
                </>
              )}
              {vehicle.twoStroke && (
                <div><dt>膨脹室</dt><dd>{currentRpm >= vehicle.twoStroke.powerbandStartRpm ? "開閥共振區" : `${vehicle.twoStroke.powerbandStartRpm} RPM 起`}</dd></div>
              )}
              {vehicle.geometry.vtec && <div><dt>VTEC</dt><dd>{vtecEngagement >= 0.6 ? "高角度凸輪" : "低角度凸輪"}</dd></div>}
              {vva && <div><dt>VVA</dt><dd>{vva.switchRpm === null ? "待考" : vvaEngagement >= 0.5 ? "高揚程凸輪" : "低揚程凸輪"}</dd></div>}
              {vehicle.supercharger && (
                <div>
                  <dt>{vehicle.supercharger.whineStyle === "roots" ? "魯式增壓" : "增壓葉輪"}</dt>
                  <dd>{impellerRpm.toLocaleString("zh-TW")} RPM</dd>
                </div>
              )}
              {hybrid && <>
                <div><dt>ERS 電量</dt><dd>{Math.round(100 * hybridEnergyKj / hybrid.capacityKj)}%</dd></div>
                <div><dt>{hybridLabel}</dt><dd>{Math.round(Math.abs(hybridPowerKw))} kW</dd></div>
              </>}
              {electric && <>
                <div><dt>電量</dt><dd>{Math.round(100 * electricEnergyKj / (3600 * electric.batteryCapacityKwh))}%</dd></div>
                <div><dt>{electricLabel}</dt><dd>{Math.round(Math.abs(electricPowerKw))} kW</dd></div>
              </>}
              {(perfTimer.running || perfTimer.zeroTo100Seconds !== null || perfTimer.quarterMileSeconds !== null) && (
                <>
                  <div>
                    <dt>0–100 km/h</dt>
                    <dd>{perfTimer.zeroTo100Seconds !== null ? `${perfTimer.zeroTo100Seconds.toFixed(2)} s` : `${perfTimer.elapsedSeconds.toFixed(1)} s…`}</dd>
                  </div>
                  {(perfTimer.zeroTo200Seconds !== null || speedKmh >= 100) && (
                    <div>
                      <dt>0–200 km/h</dt>
                      <dd>{perfTimer.zeroTo200Seconds !== null ? `${perfTimer.zeroTo200Seconds.toFixed(2)} s` : `${perfTimer.elapsedSeconds.toFixed(1)} s…`}</dd>
                    </div>
                  )}
                  <div>
                    <dt>0–400 m</dt>
                    <dd>
                      {perfTimer.quarterMileSeconds !== null
                        ? `${perfTimer.quarterMileSeconds.toFixed(2)} s @ ${Math.round(perfTimer.quarterMileSpeedKmh ?? 0)} km/h`
                        : `${Math.round(perfTimer.distanceM)} m`}
                    </dd>
                  </div>
                </>
              )}
            </dl>
            <p className="dashboard-note">傳動與改裝採近似物理模型，計入滾阻、風阻、輪胎摩擦極限與水溫熱衰減。物理聲學合成示意。</p>
            {((canToggleTurboFlutter && turboFlutterEnabled) || (canToggleRotaryPort && rotaryPortEnabled)) && (
              <p className="dashboard-note audio-voicing-note">
                {canToggleRotaryPort && rotaryPortEnabled && canToggleTurboFlutter && turboFlutterEnabled
                  ? "已同時啟用橋式汽口怠速脈衝（Brap）與渦輪收油顫振（Stu-tu-tu）。"
                  : canToggleTurboFlutter && turboFlutterEnabled
                    ? "增壓收油的改裝進氣顫振音色（Stu-tu-tu）。"
                    : "改裝橋式汽口的斷續怠速脈衝音色（Brap）。"}
              </p>
            )}
            {vehicle.physics.speedLimitKmh !== undefined && (
              <label className="road-limiter">
                <input
                  type="checkbox"
                  checked={roadSpeedLimitDisabled}
                  onChange={(event) => setRoadSpeedLimitDisabled(event.currentTarget.checked)}
                />
                模擬解除 {vehicle.physics.speedLimitKmh} km/h 限速
              </label>
            )}
          </>
        )}
        <p className="ignition-readout" data-phase={enginePhase}><span aria-hidden="true" />{ignitionLabel}</p>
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
        <div className="dashboard-feedback">
          {engineFailed && <p className="engine-fault-status" role="alert">引擎示意故障。按「重設」可重新操作。</p>}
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
      </section>

      <RidingControls
        title={isRace ? "賽車控制" : vehicle.kind === "car" ? "駕駛控制" : "騎乘控制"}
        powerOn={powerOn}
        pitControls={pitZone !== null}
        engineFailed={engineFailed}
        shiftMode={shiftMode}
        onToggleEngine={toggleIgnition}
        onReset={resetSimulation}
        audioStatus={audioStatus}
        onToggleAudio={toggleAudio}
        volume={volume}
        onVolumeChange={changeVolume}
        tuning={tuning}
        onTuningChange={setTuning}
        availableTunings={tuningProfiles}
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
        onToggleBurnout={() => {
          setBurnoutMode((prev) => {
            if (!prev) setLaunchControlEnabled(false);
            return !prev;
          });
        }}
        wetSurfaceEnabled={wetSurface}
        onToggleWetSurface={() => setWetSurface((prev) => !prev)}
        manualBlipEnabled={manualBlipChallenge}
        onToggleManualBlip={() => setManualBlipChallenge((prev) => !prev)}
        nosShotPs={nosShotPs}
        nosBottlePct={nosBottlePct}
        nosActive={nosActive}
        onNosChange={setNosActive}
        onShift={shift}
        onPedalChange={setPedal}
        resetKey={pedalReset}
        recordingComparison={<RecordingComparison
          vehicleId={vehicle.id}
          replayStatus={replayStatus}
          recordedRun={activeRecordedRun}
          disabled={trackPilot.active}
          onToggleRunRecording={toggleRunRecording}
          onToggleRunReplay={toggleRunReplay}
        />}
      />
    </div>
  );
}

export default function Home() {
  const [theme, setTheme] = useState<UiTheme>("redline");
  const [mode, setMode] = useState<SimulationMode>("motorcycle");
  const [brands, setBrands] = useState<Record<RoadMode, Vehicle["brand"]>>({
    motorcycle: vehicles[0].brand,
    car: cars[0].brand,
    formula1: formulaOneCars[0].brand,
    endurance: enduranceCars[0].brand,
  });
  const [selectedVehicles, setSelectedVehicles] = useState<Partial<Record<string, Vehicle>>>({});
  const [buildsByVehicle, setBuildsByVehicle] = useState<Record<string, TuningBuild>>({});
  const roadMode = mode === "aircraft" || mode === "space" ? "motorcycle" : mode;
  const brand = brands[roadMode];
  const catalog = roadCatalogs[roadMode];
  const vehicleBrands = [...new Set(catalog.map((vehicle) => vehicle.brand))];
  const brandVehicles = catalog.filter((vehicle) => vehicle.brand === brand);
  const selectionKey = `${roadMode}/${brand}`;
  const activeVehicle = selectedVehicles[selectionKey] ?? brandVehicles[0];
  const activeBuild = buildsByVehicle[activeVehicle.id] ?? STOCK_TUNING_BUILD;
  const optionList = useRef<HTMLDivElement>(null);

  function chooseVehicle(vehicle: Vehicle) {
    setSelectedVehicles((previous) => ({ ...previous, [`${roadMode}/${vehicle.brand}`]: vehicle }));
  }

  useEffect(() => {
    const list = optionList.current;
    const card = list?.querySelector("input:checked")?.closest(".vehicle-option");
    if (!list || !card) return;
    const viewport = list.getBoundingClientRect();
    const { left, right } = card.getBoundingClientRect();
    if (left < viewport.left) list.scrollLeft += left - viewport.left;
    else if (right > viewport.right) list.scrollLeft += right - viewport.right;
  }, [activeVehicle.id, mode]);

  return (
    <main className="console-shell" data-theme={theme}>
      <header className="site-header">
        <div className="site-header-bar">
          <strong className="wordmark">engine_sim</strong>
          <div className="header-right-tools">
            <div className="theme-switcher" role="group" aria-label="視覺主題">
              {THEME_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="theme-chip"
                  aria-pressed={theme === item.id}
                  onClick={() => setTheme(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="preview-status">近似模型</span>
            <OfflineStatus />
          </div>
        </div>
        <h1>{simulationModes[mode].heading}</h1>
      </header>
      <nav className="simulation-modes" aria-label="模擬類型">
        {modeOptions.map((option) => (
          <button key={option} type="button" className="mode-button" aria-pressed={mode === option} onClick={() => setMode(option)}>
            {simulationModes[option].label}
          </button>
        ))}
      </nav>
      {mode === "aircraft" || mode === "space" ? (
        <AerospaceConsole key={mode} category={mode} />
      ) : (
        <>
          <section className="vehicle-section" aria-labelledby="vehicle-title">
            <div className="section-heading">
              <div className="vehicle-heading">
                <h2 id="vehicle-title">選擇車型</h2>
                <small>{activeVehicle.version}</small>
              </div>
              <select
                className="brand-select"
                aria-label="車款品牌"
                value={brand}
                onChange={(event) => {
                  const selectedBrand = vehicleBrands.find((option) => option === event.currentTarget.value);
                  if (selectedBrand) setBrands((previous) => ({ ...previous, [roadMode]: selectedBrand }));
                }}
              >
                {vehicleBrands.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
              <a href={activeVehicle.source} target="_blank" rel="noopener noreferrer">原廠資料</a>
            </div>
            {roadMode !== "motorcycle" || brandVehicles.length > 6 ? (
              <label className="vehicle-model-picker">
                全部車款
                <select
                  className="model-select"
                  value={activeVehicle.id}
                  onChange={(event) => {
                    const vehicle = brandVehicles.find(({ id }) => id === event.currentTarget.value);
                    if (vehicle) chooseVehicle(vehicle);
                  }}
                >
                  {brandVehicles.map(({ id, name }) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <div
              key={selectionKey}
              ref={optionList}
              className={brandVehicles.length > 6 ? "vehicle-options vehicle-options-scroll" : "vehicle-options"}
              role="radiogroup"
              aria-labelledby="vehicle-title"
            >
              {brandVehicles.map((vehicle) => {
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
                      <span className="vehicle-spec">{vehicle.displacementCc} cc <span aria-hidden="true">/</span> {vehicle.engine}</span>
                      <span className="radio-indicator" aria-hidden="true" />
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          <DrivingConsole
            baseVehicle={activeVehicle}
            tuningBuild={activeBuild}
            onChangeTuningBuild={(next) => setBuildsByVehicle((prev) => ({ ...prev, [activeVehicle.id]: next }))}
          />
        </>
      )}
    </main>
  );
}
