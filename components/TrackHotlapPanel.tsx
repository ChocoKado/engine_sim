"use client";

import { sampleTrackMapPosition, TRACK_CIRCUITS } from "../lib/track-circuit";
import type { TrackCircuit, TrackPilotTelemetry } from "../lib/track-circuit";

function formatLapTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—:—.——";
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  return `${mins}:${rem.toFixed(2).padStart(5, "0")}`;
}

export function TrackHotlapPanel({
  pilot,
  disabled = false,
  onSelectCircuit,
  onTogglePilot,
}: {
  pilot: TrackPilotTelemetry;
  disabled?: boolean;
  onSelectCircuit: (circuitId: TrackCircuit["id"]) => void;
  onTogglePilot: () => void;
}) {
  const circuit = TRACK_CIRCUITS.find((c) => c.id === pilot.circuitId) ?? TRACK_CIRCUITS[0];
  const [dotX, dotY] = sampleTrackMapPosition(circuit, pilot.lapDistanceM);
  const polylinePoints = circuit.mapPoints.map(([x, y]) => `${x},${y}`).join(" ");

  return (
    <div className="track-hotlap-panel" role="region" aria-label="知名賽道 AI 自動刷圈模擬">
      <div className="track-hotlap-header">
        <div>
          <strong>賽道刷圈模擬 · {circuit.name}</strong>
          <span className="drag-race-sub">{circuit.subtitle}</span>
        </div>
        <div className="track-hotlap-controls">
          <select
            aria-label="選擇模擬賽道"
            value={circuit.id}
            onChange={(event) => onSelectCircuit(event.currentTarget.value as TrackCircuit["id"])}
          >
            {TRACK_CIRCUITS.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <button
            type="button"
            className={`mode-button${pilot.active ? " hotlap-active-btn" : ""}`}
            aria-pressed={pilot.active}
            disabled={disabled}
            onClick={onTogglePilot}
          >
            {pilot.active ? "停止 AI 刷圈" : "啟動 AI 刷圈"}
          </button>
        </div>
      </div>

      <div className="track-hotlap-body">
        <svg className="track-minimap" viewBox="0 0 100 100" aria-label={`${circuit.name} 即時位置小地圖`}>
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="rgba(165, 190, 212, 0.28)"
            strokeWidth="5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#5cb8ff"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx={circuit.mapPoints[0][0]} cy={circuit.mapPoints[0][1]} r="2.6" fill="#ffd166" />
          <circle cx={dotX} cy={dotY} r="4.2" fill="#ff4d3d" stroke="#ffffff" strokeWidth="1.2" />
        </svg>

        <dl className="track-telemetry-grid">
          <div>
            <dt>目前區段</dt>
            <dd>{pilot.zoneName}</dd>
          </div>
          <div>
            <dt>單圈進度</dt>
            <dd>L{pilot.lapNumber} · {Math.round(pilot.lapDistanceM % circuit.lengthM)} / {circuit.lengthM} m</dd>
          </div>
          <div>
            <dt>當圈計時</dt>
            <dd>{formatLapTime(pilot.currentLapSeconds)}</dd>
          </div>
          <div>
            <dt>最佳單圈</dt>
            <dd>{formatLapTime(pilot.bestLapSeconds ?? pilot.lastLapSeconds)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
