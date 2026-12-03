"use client";

import type { Vehicle } from "../data/vehicles";
import { getOverallRatio } from "../lib/transmission";
import {
  computePerformanceRating,
  isStockBuild,
  nosShotPsFor,
  STOCK_TUNING_BUILD,
} from "../lib/vehicle-builds";
import type {
  EcuTier,
  ForcedInductionTier,
  InternalsTier,
  NosTier,
  TuningBuild,
  WeightTier,
} from "../lib/vehicle-builds";

const ECU_OPTIONS: readonly { value: EcuTier; label: string }[] = [
  { value: "stock", label: "原廠 ECU" },
  { value: "typeR", label: "SF Type-R (+600 RPM・解限速)" },
  { value: "vxFlux", label: "VX Flux 全取代 (+1,200 RPM・2-Step)" },
];

const FI_OPTIONS: readonly { value: ForcedInductionTier; label: string }[] = [
  { value: "stock", label: "原廠進氣／增壓" },
  { value: "streetBoost", label: "Reddy T38 街道渦輪／高增壓 (+23%)" },
  { value: "goldTurbo", label: "Reddy T60E 24K 金大渦輪 (+46%)" },
];

const INTERNALS_OPTIONS: readonly { value: InternalsTier; label: string }[] = [
  { value: "stock", label: "原廠腹內組件" },
  { value: "forged", label: "VX 鍛造活塞＋高流量進氣 (+11%)" },
  { value: "billet", label: "VX Titan 鈦連桿＋輕飛輪 (+22%)" },
];

const WEIGHT_OPTIONS: readonly { value: WeightTier; label: string }[] = [
  { value: "stock", label: "原廠車重" },
  { value: "stage1", label: "Stage 1 街頭偷輕 (-7%)" },
  { value: "stage2", label: "Stage 2 全碳纖維輕量化 (-14%)" },
];

const NOS_OPTIONS: readonly { value: NosTier; label: string }[] = [
  { value: "none", label: "未裝備 NOS" },
  { value: "shot100", label: "N2O Street 氮氣瓶" },
  { value: "demon250", label: "Demon 250 狂暴氮氣系統" },
];

export function TuningWorkshopPanel({
  baseVehicle,
  tunedVehicle,
  build,
  launchRpm,
  locked,
  onChangeBuild,
}: {
  baseVehicle: Vehicle;
  tunedVehicle: Vehicle;
  build: TuningBuild;
  launchRpm: number;
  locked: boolean;
  onChangeBuild: (next: TuningBuild) => void;
}) {
  const baseRating = computePerformanceRating(baseVehicle, "none");
  const tunedRating = computePerformanceRating(tunedVehicle, build.nosTier);
  const topRatio = getOverallRatio(tunedVehicle, tunedVehicle.gears);
  const theoreticalTopKmh = topRatio > 0
    ? Math.round(((tunedVehicle.physics.fuelCutRpm * Math.PI) / 30) * (tunedVehicle.physics.rollingRadiusM / topRatio) * 3.6)
    : 0;
  const nosBonusPs = nosShotPsFor(tunedVehicle, build.nosTier);

  return (
    <div className="pcr-workshop-panel" role="region" aria-label="Pixel 改裝工坊與齒比電腦調校">
      <div className="pcr-workshop-header">
        <div className="pcr-workshop-title">
          <span className={`pi-badge pi-tier-${tunedRating.tier.toLowerCase()}`}>
            {tunedRating.tier} {tunedRating.score}
          </span>
          <div>
            <strong>🔧 GARAGE 改裝調校工坊</strong>
            <span className="drag-race-sub">
              {Math.round(baseVehicle.physics.peakPowerPs)} PS → <strong>{Math.round(tunedVehicle.physics.peakPowerPs)} PS</strong>
              {nosBonusPs > 0 ? ` (+${nosBonusPs} NOS)` : ""} · {tunedVehicle.physics.curbMassKg} kg · 理論齒比極速 {theoreticalTopKmh} km/h
              {baseRating.score !== tunedRating.score ? `（原廠 ${baseRating.tier} ${baseRating.score}）` : ""}
            </span>
          </div>
        </div>
        {!isStockBuild(build) && (
          <button
            type="button"
            className="mode-button"
            disabled={locked}
            onClick={() => onChangeBuild(STOCK_TUNING_BUILD)}
          >
            還原原廠
          </button>
        )}
      </div>

      {locked && <p className="drag-race-sub">結束錄製、重播或 AI 刷圈後可調整改裝。</p>}
      <fieldset className="pcr-parts-grid" aria-label="改裝零件" disabled={locked}>
        <label>
          <span>ECU 電腦</span>
          <select
            value={build.ecuTier}
            onChange={(e) => onChangeBuild({ ...build, ecuTier: e.currentTarget.value as EcuTier })}
          >
            {ECU_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </label>
        <label>
          <span>渦輪／增壓</span>
          <select
            value={build.forcedInductionTier}
            onChange={(e) => onChangeBuild({ ...build, forcedInductionTier: e.currentTarget.value as ForcedInductionTier })}
          >
            {FI_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </label>
        <label>
          <span>腹內與飛輪</span>
          <select
            value={build.internalsTier}
            onChange={(e) => onChangeBuild({ ...build, internalsTier: e.currentTarget.value as InternalsTier })}
          >
            {INTERNALS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </label>
        <label>
          <span>輕量化</span>
          <select
            value={build.weightTier}
            onChange={(e) => onChangeBuild({ ...build, weightTier: e.currentTarget.value as WeightTier })}
          >
            {WEIGHT_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </label>
        <label>
          <span>NOS 氮氣瓶</span>
          <select
            value={build.nosTier}
            onChange={(e) => onChangeBuild({ ...build, nosTier: e.currentTarget.value as NosTier })}
          >
            {NOS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </label>
      </fieldset>

      <fieldset className="pcr-sliders-grid" aria-label="改裝參數" disabled={locked}>
        <label className="pcr-slider-row">
          <span>終傳齒比 <strong>{tunedVehicle.physics.finalDriveRatio.toFixed(2)}</strong>（{build.finalDriveScale < 0.98 ? "疏齒重尾速" : build.finalDriveScale > 1.02 ? "密齒重加速" : "原廠基準"}）</span>
          <input
            type="range"
            min={0.78}
            max={1.28}
            step={0.01}
            value={build.finalDriveScale}
            onChange={(e) => onChangeBuild({ ...build, finalDriveScale: e.currentTarget.valueAsNumber })}
          />
        </label>

        {tunedVehicle.turbocharger && (
          <label className="pcr-slider-row">
            <span>增壓壓力微調 <strong>{tunedVehicle.turbocharger.maxBoostBar.toFixed(2)} bar</strong>（{(tunedVehicle.turbocharger.maxBoostBar * 14.5038).toFixed(1)} PSI）</span>
            <input
              type="range"
              min={-0.30}
              max={0.40}
              step={0.05}
              value={build.boostTrimBar}
              onChange={(e) => onChangeBuild({ ...build, boostTrimBar: e.currentTarget.valueAsNumber })}
            />
          </label>
        )}

        <label className="pcr-slider-row">
          <span>2-Step 彈射轉速 <strong>{launchRpm} RPM</strong></span>
          <input
            type="range"
            min={Math.max(2200, Math.round(tunedVehicle.physics.idleRpm * 1.8))}
            max={Math.round(tunedVehicle.physics.referenceRpm * 0.92)}
            step={100}
            value={launchRpm}
            onChange={(e) => onChangeBuild({ ...build, customLaunchRpm: e.currentTarget.valueAsNumber })}
          />
        </label>
      </fieldset>
    </div>
  );
}
