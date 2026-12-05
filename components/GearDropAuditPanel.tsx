"use client";

import { useMemo, useState } from "react";
import { calibrationProfiles } from "../data/calibration-profiles";
import type { Vehicle } from "../data/vehicles";
import { ACOUSTIC_FINGERPRINT_CARDS } from "../lib/acoustic-calibration";
import { simulateOpponentDragRun } from "../lib/drag-race";
import { computeBenchmarkAudit, computeGearRatioTable, parseVehicleVersionMeta, simulateTopSpeedKmh } from "../lib/gear-drop-audit";

function formatPct(pct: number | null): string {
  if (pct === null) return "待補實測";
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

export function GearDropAuditPanel({
  vehicle,
  baseVehicle,
  roadSpeedLimitDisabled,
}: {
  vehicle: Vehicle;
  baseVehicle: Vehicle;
  roadSpeedLimitDisabled: boolean;
}) {
  const gearRows = useMemo(() => computeGearRatioTable(vehicle), [vehicle]);
  const simRun = useMemo(() => simulateOpponentDragRun(vehicle, false), [vehicle]);
  const simTopKmh = useMemo(() => simulateTopSpeedKmh(vehicle, roadSpeedLimitDisabled), [vehicle, roadSpeedLimitDisabled]);
  const topRow = gearRows[gearRows.length - 1];
  const audit = useMemo(
    () => computeBenchmarkAudit(baseVehicle, {
      roadSpeedLimitDisabled,
      simulatedTopKmh: simTopKmh,
      simulatedZeroTo100S: simRun.zeroTo100Seconds,
      simulatedQuarterMileS: simRun.quarterMileSeconds,
    }),
    [baseVehicle, roadSpeedLimitDisabled, simRun, simTopKmh],
  );

  const fingerprint = ACOUSTIC_FINGERPRINT_CARDS[baseVehicle.id] ?? null;
  const calProfile = calibrationProfiles[baseVehicle.id] ?? null;
  const isModified = vehicle !== baseVehicle;
  const limiterStatus = parseVehicleVersionMeta(vehicle, roadSpeedLimitDisabled).limiterStatus;
  const comparisonLabel = isModified ? "與原廠參考差距" : "誤差";
  const [view, setView] = useState<"gears" | "speed" | "sound">("gears");
  const [gearPage, setGearPage] = useState(0);
  const pageSize = 4;
  const pageCount = Math.ceil(gearRows.length / pageSize);
  const page = Math.min(gearPage, pageCount - 1);

  return (
    <div className="gear-audit-panel" aria-label="傳動齒比掉轉與實測速度核對表">
      <div className="game-view-tabs gear-audit-tabs" role="group" aria-label="校準單頁面">
        <button type="button" className="mode-button" aria-pressed={view === "gears"} onClick={() => setView("gears")}>逐檔數據</button>
        <button type="button" className="mode-button" aria-pressed={view === "speed"} onClick={() => setView("speed")}>速度核對</button>
        {(fingerprint || calProfile) && <button type="button" className="mode-button"
          aria-pressed={view === "sound"} onClick={() => setView("sound")}>聲音參考</button>}
      </div>
      {view === "gears" && <>
      <div className="gear-audit-meta-grid">
        <div>
          <span>年式／市場基準</span>
          <strong>{audit.meta.yearBasis} · {audit.meta.marketBasis}</strong>
        </div>
        <div>
          <span>限速器狀態</span>
          <strong>{limiterStatus}</strong>
        </div>
        <div>
          <span>初級／終傳減速比</span>
          <strong>{vehicle.physics.primaryRatio.toFixed(3)} × {vehicle.physics.finalDriveRatio.toFixed(3)}</strong>
        </div>
      </div>

      <div className="gear-audit-table-wrap">
        <table className="gear-audit-table">
          <thead>
            <tr>
              <th>檔位</th>
              <th>齒比 (總比)</th>
              <th>紅線車速</th>
              <th>升檔落點 (掉轉)</th>
              <th>退檔補油 ({gearRows[0]?.downshiftFromCornerRpm ?? 0}→)</th>
            </tr>
          </thead>
          <tbody>
            {gearRows.slice(page * pageSize, (page + 1) * pageSize).map((row) => (
              <tr key={row.gear}>
                <td><strong>{row.gear} 檔</strong></td>
                <td>{row.gearRatio.toFixed(3)} <small>({row.overallRatio.toFixed(2)})</small></td>
                <td>{row.speedAtRedlineKmh.toFixed(0)} km/h <small>/ 斷 {row.speedAtCutoffKmh.toFixed(0)}</small></td>
                <td>
                  {row.upshiftLandingRpm !== null && row.upshiftDropRpm !== null && row.upshiftDropPct !== null ? (
                    <>
                      <strong>{row.upshiftLandingRpm.toLocaleString("en-US")}</strong> RPM{" "}
                      <small>(-{row.upshiftDropRpm} / -{row.upshiftDropPct}%)</small>
                    </>
                  ) : (
                    <small>最高檔</small>
                  )}
                </td>
                <td>
                  {row.downshiftToGear !== null && row.downshiftRevMatchRpm !== null && row.safeDownshiftMaxKmh !== null ? (
                    <>
                      →{row.downshiftToGear}檔 <strong>{row.downshiftRevMatchRpm.toLocaleString("en-US")}</strong>{" "}
                      <small>(安全 ≤{row.safeDownshiftMaxKmh.toFixed(0)} km/h)</small>
                    </>
                  ) : (
                    <small>最低檔</small>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && <div className="game-pagination" aria-label="齒比表頁面">
        <button type="button" className="mode-button" aria-label="上一頁檔位" disabled={page === 0}
          onClick={() => setGearPage(page - 1)}>‹</button>
        <span aria-live="polite">{page + 1} / {pageCount}</span>
        <button type="button" className="mode-button" aria-label="下一頁檔位" disabled={page + 1 === pageCount}
          onClick={() => setGearPage(page + 1)}>›</button>
      </div>}
      </>}

      {view === "speed" &&
      <div className="gear-audit-benchmark-box">
        <div className="gear-audit-bench-head">
          <strong>📊 模擬性能 vs 公開實測／原廠基準{isModified ? "（目前顯示改裝後模擬值）" : ""}</strong>
          {audit.benchmark ? (
            <a href={audit.benchmark.sourceUrl} target="_blank" rel="noopener noreferrer">
              {audit.benchmark.evidenceType} ↗
            </a>
          ) : (
            <small>同版公開 VBOX／GPS 待補（僅列模擬推算）</small>
          )}
        </div>
        <div className="gear-audit-bench-metrics">
          <div>
            <span>0–100 km/h</span>
            <strong>{simRun.zeroTo100Seconds !== null ? `${simRun.zeroTo100Seconds.toFixed(2)} s` : "—"}</strong>
            <small>
              實測 {audit.benchmark?.referenceZeroTo100S ? `${audit.benchmark.referenceZeroTo100S.toFixed(1)} s` : "unknown"} · {comparisonLabel} {formatPct(audit.zeroTo100ErrorPct)}
            </small>
          </div>
          <div>
            <span>0–400 m 零四</span>
            <strong>{simRun.quarterMileSeconds !== null ? `${simRun.quarterMileSeconds.toFixed(2)} s` : "—"}</strong>
            <small>
              實測 {audit.benchmark?.referenceQuarterMileS ? `${audit.benchmark.referenceQuarterMileS.toFixed(1)} s` : "unknown"} · {comparisonLabel} {formatPct(audit.quarterMileErrorPct)}
            </small>
          </div>
          <div>
            <span>75s 模擬極速 / 實測</span>
            <strong>
              {simTopKmh.toFixed(1)} km/h
              {audit.benchmark?.referenceTopKmh ? ` / ${audit.benchmark.referenceTopKmh}` : ""}
            </strong>
            <small>
              {audit.benchmark ? `${audit.benchmark.condition}（${comparisonLabel} ${formatPct(audit.topSpeedErrorPct)}）` : `齒比極限 ${Math.round(topRow?.speedAtCutoffKmh ?? 0)} km/h · 待補公開實測`}
            </small>
          </div>
        </div>
      </div>
      }

      {view === "sound" && (fingerprint || calProfile) && (
        <div className="gear-audit-acoustic-card">
          <strong>🎧 {fingerprint ? fingerprint.title : `${baseVehicle.name} 聲學與量測卡`}{vehicle.engineSourceId ? "（原廠車參考）" : ""}</strong>
          {fingerprint && (
            <>
              <p><strong>主導階次：</strong>{fingerprint.dominantOrders}</p>
              <p><strong>怠速／負載特徵：</strong>{fingerprint.idleSignature} {fingerprint.loadAndLiftSignature}</p>
              <p><strong>手機驗收建議：</strong>{fingerprint.mobileCheckHint}</p>
            </>
          )}
          {calProfile?.bundledSampleSrc && (
            <div className="bundled-sample-row">
              <span>內建授權參考音檔：{calProfile.bundledSampleNote}</span>
              <audio controls preload="none" src={calProfile.bundledSampleSrc} aria-label="CC0 測功機參考錄音" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
