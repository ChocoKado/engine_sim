"use client";

import { useId, useMemo } from "react";
import type { Vehicle } from "../data/vehicles";
import { computeGearRatioTable } from "../lib/gear-drop-audit";
import { getGearRatioBounds } from "../lib/vehicle-builds";

const formatRpm = (rpm: number) => rpm.toLocaleString("en-US");

export function GearTuningPanel({
  baseVehicle,
  tunedVehicle,
  overrides,
  locked,
  onChange,
}: {
  baseVehicle: Vehicle;
  tunedVehicle: Vehicle;
  overrides?: readonly (number | null)[];
  locked: boolean;
  onChange: (ratios?: readonly (number | null)[]) => void;
}) {
  const fieldId = useId();
  const rows = useMemo(() => computeGearRatioTable(tunedVehicle), [tunedVehicle]);
  if (!rows.length) return null;
  const referenceRpm = tunedVehicle.physics.referenceRpm;
  const maxGearSpeed = Math.max(...rows.map((row) => row.speedAtRedlineKmh));
  const speedInterval = Math.max(10, Math.ceil(maxGearSpeed / 40) * 10);
  const maxSpeed = speedInterval * 4;
  const x = (speed: number) => 48 + 446 * speed / maxSpeed;
  const y = (rpm: number) => 154 - 130 * rpm / referenceRpm;
  const modified = overrides?.some((ratio) => ratio != null);

  function changeRatio(index: number, ratio: number | null) {
    const factory = baseVehicle.physics.gearRatios[index];
    const next = rows.map((_, gearIndex) => (
      gearIndex === index ? (ratio === factory ? null : ratio) : (overrides?.[gearIndex] ?? null)
    ));
    onChange(next.some((value) => value != null) ? next : undefined);
  }

  return (
    <fieldset className="gear-tuning" disabled={locked} aria-label="逐檔齒比調校">
      <div className="gear-tuning-heading">
        <strong>逐檔齒比調校</strong>
        {modified && (
          <button className="mode-button gear-reset" type="button" onClick={() => onChange(undefined)}>
            還原各檔齒比
          </button>
        )}
      </div>
      <figure className="gear-plot">
        <figcaption>各檔車速鋸齒圖 <span>紅線換檔・理論車速</span></figcaption>
        <svg viewBox="0 0 520 190" role="img" aria-label="各檔理論車速與轉速，虛線表示升檔掉轉">
          {[0, referenceRpm / 2, referenceRpm].map((rpm) => (
            <g key={rpm}>
              <line className="gear-plot-grid" x1={48} x2={494} y1={y(rpm)} y2={y(rpm)} />
              <text textAnchor="end" x={43} y={y(rpm) + 4}>{Number((rpm / 1000).toFixed(1))}k</text>
            </g>
          ))}
          {[0, 1, 2, 3, 4].map((tick) => {
            const speed = tick * speedInterval;
            return (
              <g key={tick}>
                <line className="gear-plot-grid" x1={x(speed)} x2={x(speed)} y1={24} y2={154} />
                <text textAnchor="middle" x={x(speed)} y={174}>{speed}</text>
              </g>
            );
          })}
          <text x={48} y={14}>RPM</text>
          <text textAnchor="end" x={494} y={189}>km/h</text>
          {rows.map((row, index) => {
            const previous = rows[index - 1];
            const endpoint = x(row.speedAtRedlineKmh);
            const start = x(previous?.speedAtRedlineKmh ?? 0);
            const landing = y(previous?.upshiftLandingRpm ?? 0);
            return (
              <g key={row.gear}>
                {previous && <line className="gear-plot-shift" x1={start} x2={start} y1={24} y2={landing} />}
                <line className="gear-plot-pull" x1={start} x2={endpoint} y1={landing} y2={24} />
              </g>
            );
          })}
        </svg>
      </figure>
      <div className="gear-tuning-grid">
        {rows.map((row, index) => {
          const inputId = `${fieldId}-${row.gear}`;
          const { min, max } = getGearRatioBounds(tunedVehicle, index, baseVehicle);
          const value = Math.min(max, Math.max(min, Math.round(row.gearRatio * 100) / 100));
          const factory = baseVehicle.physics.gearRatios[index];
          const canRestore = factory < (rows[index - 1]?.gearRatio ?? Infinity) && factory > (rows[index + 1]?.gearRatio ?? 0);
          return (
            <div className="gear-tuning-row" key={row.gear}>
              <div className="gear-tuning-label">
                <label htmlFor={inputId}>{row.gear} 檔齒比 <strong>{row.gearRatio.toFixed(3)}</strong></label>
                {overrides?.[index] != null && (
                  <button type="button" className="mode-button gear-reset" aria-label={`還原 ${row.gear} 檔齒比`}
                    disabled={!canRestore} onClick={() => changeRatio(index, null)}>
                    原廠
                  </button>
                )}
              </div>
              <input id={inputId} type="range" min={min} max={Math.max(min, max)} step={0.01} value={value}
                disabled={max <= min} aria-label={`${row.gear} 檔齒比`} aria-valuetext={row.gearRatio.toFixed(3)}
                onChange={(event) => changeRatio(index, event.currentTarget.valueAsNumber)} />
              <p>{Math.round(row.speedAtRedlineKmh)} km/h{row.upshiftLandingRpm !== null ? ` · 升檔落點 ${formatRpm(row.upshiftLandingRpm)} RPM` : " · 最高檔"}</p>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
