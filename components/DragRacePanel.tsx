"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { Vehicle } from "../data/vehicles";
import {
  ALL_TERRESTRIAL_OPPONENTS,
  pickDefaultOpponent,
  sampleOpponentAtTime,
  simulateOpponentDragRun,
} from "../lib/drag-race";
import type { CatalogOpponent } from "../lib/drag-race";
import type { PerformanceTimer } from "../lib/simulation";

const CATEGORY_OPTIONS: readonly { value: CatalogOpponent["category"]; label: string }[] = [
  { value: "motorcycle", label: "機車" },
  { value: "car", label: "汽車" },
  { value: "formula1", label: "F1" },
  { value: "endurance", label: "耐力賽" },
];

export function DragRacePanel({
  vehicle,
  perfTimer,
  currentSpeedKmh,
  onOpponentChange,
}: {
  vehicle: Vehicle;
  perfTimer: PerformanceTimer;
  currentSpeedKmh: number;
  onOpponentChange?: (opponent: Vehicle) => void;
}) {
  const defaultOpponent = useMemo(() => pickDefaultOpponent(vehicle), [vehicle]);
  const [opponentId, setOpponentId] = useState<string>(defaultOpponent.id);
  const [customLocked, setCustomLocked] = useState(false);

  useEffect(() => {
    if (!customLocked) {
      setOpponentId(defaultOpponent.id);
    }
  }, [customLocked, defaultOpponent.id]);

  const opponentEntry = useMemo(
    () => ALL_TERRESTRIAL_OPPONENTS.find((entry) => entry.vehicle.id === opponentId)
      ?? ALL_TERRESTRIAL_OPPONENTS.find((entry) => entry.vehicle.id === defaultOpponent.id)
      ?? ALL_TERRESTRIAL_OPPONENTS[0],
    [defaultOpponent.id, opponentId],
  );

  useEffect(() => {
    onOpponentChange?.(opponentEntry.vehicle);
  }, [onOpponentChange, opponentEntry.vehicle]);
  const [categoryFilter, setCategoryFilter] = useState<CatalogOpponent["category"]>(opponentEntry.category);

  useEffect(() => {
    setCategoryFilter(opponentEntry.category);
  }, [opponentEntry.category]);

  const categoryVehicles = useMemo(
    () => ALL_TERRESTRIAL_OPPONENTS.filter((entry) => entry.category === categoryFilter),
    [categoryFilter],
  );

  const opponentRun = useMemo(
    () => simulateOpponentDragRun(opponentEntry.vehicle),
    [opponentEntry.vehicle],
  );

  const userFinished = perfTimer.quarterMileSeconds !== null;
  const activeElapsed = userFinished ? perfTimer.quarterMileSeconds! : perfTimer.elapsedSeconds;
  const liveOpponent = sampleOpponentAtTime(opponentRun, activeElapsed);
  const userDistM = userFinished ? 400 : Math.min(400, perfTimer.distanceM);
  const oppDistM = liveOpponent.distanceM;
  const gapM = userDistM - oppDistM;

  const bothHaveQuarter = perfTimer.quarterMileSeconds !== null && opponentRun.quarterMileSeconds !== null;
  const timeDelta = bothHaveQuarter ? perfTimer.quarterMileSeconds! - opponentRun.quarterMileSeconds! : null;

  return (
    <div className="drag-race-panel" role="region" aria-label="0–400 公尺直線加速對手 PK">
      <div className="drag-race-header">
        <div>
          <strong>0–400 m 直線加速 PK</strong>
          <span className="drag-race-sub">對手採同一 120 Hz 物理引擎彈射全油門測試</span>
        </div>
        <div className="drag-opponent-Pickers">
          <select
            aria-label="對手分類"
            value={categoryFilter}
            onChange={(event) => {
              const nextCat = event.currentTarget.value as CatalogOpponent["category"];
              setCategoryFilter(nextCat);
              const firstInCat = ALL_TERRESTRIAL_OPPONENTS.find(
                (entry) => entry.category === nextCat && entry.vehicle.id !== vehicle.id,
              );
              if (firstInCat) {
                setCustomLocked(true);
                setOpponentId(firstInCat.vehicle.id);
              }
            }}
          >
            {CATEGORY_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select
            aria-label="選擇 PK 對手車款"
            value={opponentEntry.vehicle.id}
            onChange={(event) => {
              setCustomLocked(true);
              setOpponentId(event.currentTarget.value);
            }}
          >
            {categoryVehicles.map(({ vehicle: candidate }) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.brand} {candidate.name}
              </option>
            ))}
          </select>
          {customLocked && (
            <button
              type="button"
              className="mode-button"
              onClick={() => {
                setCustomLocked(false);
                setOpponentId(defaultOpponent.id);
              }}
            >
              同級推薦
            </button>
          )}
        </div>
      </div>

      <div className="drag-lanes">
        <div className="drag-lane" data-player="self">
          <div className="drag-lane-meta">
            <span>你 · <strong>{vehicle.name}</strong></span>
            <span>
              {userFinished
                ? `${perfTimer.quarterMileSeconds!.toFixed(2)} s @ ${Math.round(perfTimer.quarterMileSpeedKmh ?? currentSpeedKmh)} km/h`
                : `${userDistM.toFixed(0)} m · ${Math.round(currentSpeedKmh)} km/h`}
            </span>
          </div>
          <div className="drag-track" style={{ "--progress": `${(userDistM / 400) * 100}%` } as CSSProperties}>
            <span className="drag-marker" />
          </div>
        </div>

        <div className="drag-lane" data-player="opponent">
          <div className="drag-lane-meta">
            <span>對手 · <strong>{opponentEntry.vehicle.name}</strong></span>
            <span>
              {opponentRun.quarterMileSeconds !== null && (liveOpponent.finished || userFinished)
                ? `基準 ${opponentRun.quarterMileSeconds.toFixed(2)} s @ ${Math.round(opponentRun.quarterMileSpeedKmh ?? 0)} km/h`
                : `${oppDistM.toFixed(0)} m · ${Math.round(liveOpponent.speedKmh)} km/h`}
            </span>
          </div>
          <div className="drag-track" style={{ "--progress": `${(oppDistM / 400) * 100}%` } as CSSProperties}>
            <span className="drag-marker" />
          </div>
        </div>
      </div>

      <div className="drag-status-bar">
        {timeDelta !== null ? (
          <strong className="drag-verdict" data-win={timeDelta <= 0 ? "true" : "false"}>
            {timeDelta < -0.005
              ? `衝線勝出！領先 ${Math.abs(timeDelta).toFixed(2)} s`
              : timeDelta > 0.005
                ? `衝線落後 +${timeDelta.toFixed(2)} s（試試彈射起步 LC 與最佳換檔點！）`
                : "平手 Photo Finish！"}
          </strong>
        ) : perfTimer.running || userDistM > 0.5 ? (
          <strong className="drag-verdict" data-win={gapM >= 0 ? "true" : "false"}>
            {gapM >= 0 ? `目前領先 +${gapM.toFixed(1)} m` : `目前落後 ${gapM.toFixed(1)} m`}
          </strong>
        ) : (
          <span className="drag-hint">
            煞停歸零後入 1 檔全油門起步即自動同步開跑（對手 0–100：{opponentRun.zeroTo100Seconds?.toFixed(2) ?? "—"} s ／ 0–400m：{opponentRun.quarterMileSeconds?.toFixed(2) ?? "—"} s）
          </span>
        )}
      </div>
    </div>
  );
}
