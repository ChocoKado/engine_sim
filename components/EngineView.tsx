"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { CSSProperties } from "react";
import type { Vehicle } from "../data/vehicles";
import type { SpatialAudioFrame } from "../hooks/useEngineAudio";
import { STROKE_COLORS } from "../lib/kinematics";
import type { EngineStroke } from "../lib/kinematics";
import { rpmFromRadiansPerSecond } from "../lib/simulation";
import type { SimulationState } from "../lib/simulation";
import type { SceneQuality } from "./EngineScene";
import type { CameraViewMode, VehicleShellMode } from "./VehicleChassis";
import styles from "./EngineView.module.css";

const EngineScene = dynamic(() => import("./EngineScene"), {
  ssr: false,
  loading: () => <div className="engine-scene engine-scene-fallback" role="status">載入 3D 實車與內構</div>,
});

const visualSpeeds = [
  { value: 1, label: "1× 即時" },
  { value: 1 / 10, label: "1/10×" },
  { value: 1 / 30, label: "1/30×" },
  { value: 1 / 60, label: "1/60×" },
  { value: 1 / 120, label: "1/120×" },
  { value: 1 / 240, label: "1/240×" },
] as const;

const qualityOptions: readonly { value: SceneQuality; label: string }[] = [
  { value: "low", label: "省電 (1.0×)" },
  { value: "medium", label: "標準 (1.5×)" },
  { value: "high", label: "高畫質 (2.0×)" },
];

const shellModes: readonly { value: VehicleShellMode; label: string }[] = [
  { value: "xray", label: "透視實車" },
  { value: "solid", label: "實心車殼" },
  { value: "engine", label: "純引擎" },
];

const cameraModes: readonly { value: CameraViewMode; label: string }[] = [
  { value: "orbit", label: "自由環繞" },
  { value: "pov", label: "騎士／座艙" },
  { value: "chase", label: "車尾追尾" },
  { value: "flyby", label: "場邊追焦" },
];

const strokeNames: Record<EngineStroke, string> = {
  intake: "進氣", compression: "壓縮", power: "作功", exhaust: "排氣",
};
const strokeOrder: readonly EngineStroke[] = ["intake", "compression", "power", "exhaust"];

export function EngineView({
  vehicle,
  opponentVehicle = null,
  opponentStartMs,
  snapshot,
  readState,
  readExhaustFlame,
  onSpatialAudio,
}: {
  vehicle: Vehicle;
  opponentVehicle?: Vehicle | null;
  opponentStartMs?: number | null;
  snapshot: SimulationState;
  readState: () => SimulationState;
  readExhaustFlame: (advanceMs?: number) => number;
  onSpatialAudio?: (frame: SpatialAudioFrame) => void;
}) {
  const [cutaway, setCutaway] = useState(true);
  const [shellMode, setShellMode] = useState<VehicleShellMode>("xray");
  const [viewMode, setViewMode] = useState<CameraViewMode>("orbit");
  const [paused, setPaused] = useState(false);
  const [visualSpeed, setVisualSpeed] = useState(1);
  const [quality, setQuality] = useState<SceneQuality>("medium");
  const [strokes, setStrokes] = useState<readonly EngineStroke[]>([]);
  const rpm = Math.round(rpmFromRadiansPerSecond(snapshot.engineAngularVelocity));
  const speedKmh = Math.round(snapshot.vehicleSpeed * 3.6);
  const gearLabel = snapshot.gear === 0 ? "N" : String(snapshot.gear);
  const impellerRpm = Math.round(rpmFromRadiansPerSecond(snapshot.superchargerAngularVelocity));
  const wheelieDeg = Math.round((snapshot.wheelieAngleRad * 180) / Math.PI);

  function handleSelectViewMode(nextMode: CameraViewMode) {
    setViewMode(nextMode);
    if (nextMode !== "orbit" && shellMode === "engine") {
      setShellMode(nextMode === "flyby" ? "solid" : "xray");
    }
  }

  return (
    <div className="engine-view">
      <EngineScene
        vehicle={vehicle}
        opponentVehicle={opponentVehicle}
        opponentStartMs={opponentStartMs}
        readState={readState}
        readExhaustFlame={readExhaustFlame}
        cutaway={cutaway}
        shellMode={shellMode}
        viewMode={viewMode}
        paused={paused}
        visualSpeed={visualSpeed}
        quality={quality}
        onStrokesChange={setStrokes}
        onSpatialAudio={onSpatialAudio}
      />
      <div className="engine-view-tools">
        <div>
          <span className="engine-rpm">{rpm} RPM · {speedKmh} km/h · 檔位 {gearLabel}</span>
          {viewMode === "flyby" && (
            <div>場邊追焦 <span className="impeller-rpm">都卜勒音效 (343 m/s) 連動中</span></div>
          )}
          {opponentVehicle && (
            <div>3D 並排對決 <span className="impeller-rpm">隔壁車道：{opponentVehicle.name}</span></div>
          )}
          {snapshot.burnoutActive && (
            <div>原地燒胎 <span className="impeller-rpm">前輪鎖定・後輪高速空轉白煙</span></div>
          )}
          {wheelieDeg >= 2 && (
            <div>前輪浮舉 <span className="impeller-rpm">孤輪 +{wheelieDeg}°</span></div>
          )}
          {vehicle.supercharger && (
            <div>增壓葉輪 <span className="impeller-rpm">{impellerRpm.toLocaleString("zh-TW")} RPM</span></div>
          )}
          {vehicle.turbocharger && <div>渦輪增壓 <span className="impeller-rpm">{snapshot.turboBoostBar.toFixed(2)} bar</span></div>}
        </div>
        <div className="engine-view-actions">
          <div className="view-pill-group" role="group" aria-label="車體顯示模式">
            {shellModes.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className="mode-button"
                aria-pressed={shellMode === value}
                onClick={() => setShellMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="view-pill-group" role="group" aria-label="鏡頭視角模式">
            {cameraModes.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className="mode-button"
                aria-pressed={viewMode === value}
                onClick={() => handleSelectViewMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" className="mode-button cutaway-toggle" aria-pressed={cutaway} onClick={() => setCutaway(!cutaway)}>
            剖面
          </button>
          <button type="button" className="mode-button pause-view" onClick={() => setPaused(!paused)}>
            {paused ? "繼續畫面" : "暫停畫面"}
          </button>
        </div>
      </div>
      <div className={styles.controlsRow}>
        <label className={styles.speedControl}>動畫速度
          <select value={visualSpeed} onChange={(event) => setVisualSpeed(Number(event.currentTarget.value))}>
            {visualSpeeds.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className={styles.speedControl}>畫質
          <select value={quality} onChange={(event) => setQuality(event.currentTarget.value as SceneQuality)}>
            {qualityOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {cutaway && (vehicle.geometry.rotary ? (
        <ul className={styles.legend} aria-label="轉子引擎色標">
          <li style={{ "--phase-color": STROKE_COLORS.intake } as CSSProperties}>進氣口</li>
          <li style={{ "--phase-color": STROKE_COLORS.power } as CSSProperties}>火星塞</li>
          <li style={{ "--phase-color": STROKE_COLORS.exhaust } as CSSProperties}>排氣口</li>
        </ul>
      ) : (
        <ul className={styles.legend} aria-label="各缸四行程">
          {strokeOrder.map((stroke) => (
            <li key={stroke} style={{ "--phase-color": STROKE_COLORS[stroke] } as CSSProperties}>
              {strokeNames[stroke]}
              <span className={styles.cylinders}>
                {strokes.flatMap((phase, index) => phase === stroke ? [index + 1] : []).join("、") || "－"}
              </span>
            </li>
          ))}
        </ul>
      ))}
      <p className="dashboard-note">
        {viewMode === "pov"
          ? "第一人稱騎士／座艙視角：隨加減速俯仰、孤輪抬頭與轉速微震動同步變化。"
          : viewMode === "chase"
            ? "車尾追尾視角：主聽尾管聲浪與放炮火焰，並可開啟「直線 PK」觀看雙車並排衝刺。"
            : viewMode === "flyby"
              ? "賽道大直線場邊追焦：入檔加速即可體驗音速 343 m/s 真實都卜勒變調與立體聲追焦。"
              : "拖曳旋轉鏡頭可改變車頭進氣／車尾排氣空間聽感；重煞時碟盤摩擦燒紅。"}
        {shellMode !== "engine" && " 曲面車體與輪組為程序化示意模型，輪速、孤輪與俯仰與物理狀態同步。"}
      </p>
    </div>
  );
}
