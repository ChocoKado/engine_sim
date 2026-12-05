"use client";

import { useState } from "react";
import type { Vehicle } from "../data/vehicles";
import { getPartPrice, isPartOwnedOrFree, purchaseOrEquipPart } from "../lib/career-mode";
import type { CareerState, PartSlot } from "../lib/career-mode";
import { canSwapEngine, ENGINE_SWAP_OPTIONS } from "../lib/engine-swaps";
import type { EngineSwapId } from "../lib/engine-swaps";
import { getOverallRatio } from "../lib/transmission";
import { GearTuningPanel } from "./GearTuningPanel";
import { VehicleLiveryPanel } from "./VehicleLiveryPanel";
import {
  computePerformanceRating,
  countUpgradedParts,
  isStockBuild,
  nosShotPsFor,
  STOCK_TUNING_BUILD,
} from "../lib/vehicle-builds";
import type {
  EcuTier,
  ForcedInductionTier,
  IntakeExhaustTier,
  IntercoolerTier,
  InternalsTier,
  NosTier,
  PaintPreset,
  RimStyle,
  StanceLevel,
  TireCompound,
  TuningBuild,
  WeightTier,
  WingStyle,
} from "../lib/vehicle-builds";

type ShopTab = "power" | "chassis" | "computer" | "visual";

interface PartChoice<T extends string> {
  readonly value: T;
  readonly tag: string;
  readonly name: string;
  readonly stat: string;
  readonly swatch?: string;
}

const ECU_CHOICES: readonly PartChoice<EcuTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠電腦", stat: "基準紅線" },
  { value: "typeR", tag: "STG1", name: "SF Type-R", stat: "+600 RPM・解限速" },
  { value: "vxFlux", tag: "PRO", name: "VX Flux", stat: "+1,200 RPM・+9%" },
  { value: "motecM1", tag: "MAX", name: "MoTeC M1 賽道", stat: "+1,650 RPM・+13.5%" },
];

const ORIGINAL_ENGINE: PartChoice<"stock"> = { value: "stock", tag: "OEM", name: "原廠引擎", stat: "此車出廠動力" };
const ENGINE_SWAP_CHOICES = ENGINE_SWAP_OPTIONS.map(({ id, label, vehicle }) => ({
  value: id,
  tag: "SWAP",
  name: label,
  stat: `${Math.round(vehicle.physics.peakPowerPs)} PS · ${vehicle.physics.referenceRpm.toLocaleString("en-US")} RPM 紅線`,
  donorVehicleId: vehicle.id,
})) satisfies readonly (PartChoice<EngineSwapId> & { donorVehicleId: string })[];

const FI_CHOICES: readonly PartChoice<ForcedInductionTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠進氣／增壓", stat: "原廠設定" },
  { value: "streetBoost", tag: "STG1", name: "Reddy T38 街渦", stat: "+23% 馬力" },
  { value: "goldTurbo", tag: "24K", name: "T60E 金大渦輪", stat: "+46% 馬力" },
  { value: "diamondTurbo", tag: "MAX", name: "Diamond XR 雙滾珠", stat: "+64% 狂暴增壓" },
];

const EXHAUST_CHOICES: readonly PartChoice<IntakeExhaustTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠觸媒排氣", stat: "基準排氣" },
  { value: "sport", tag: "STG1", name: "高流量香菇頭＋尾段", stat: "+5.5%・渾厚聲浪" },
  { value: "titanium", tag: "MAX", name: "全段直通燒藍鈦砲管", stat: "+11.5%・輕量藍尾管" },
];

const INTERNALS_CHOICES: readonly PartChoice<InternalsTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠活塞連桿", stat: "基準慣量" },
  { value: "forged", tag: "STG1", name: "VX 鍛造活塞組", stat: "+11%・拉轉輕快" },
  { value: "billet", tag: "PRO", name: "Titan 鈦連桿＋輕飛輪", stat: "+22%・-30% 慣量" },
  { value: "strokerRace", tag: "MAX", name: "賽道擴缸腹內＋高凸", stat: "+31%・極速拉轉" },
];

const TIRE_CHOICES: readonly PartChoice<TireCompound>[] = [
  { value: "street", tag: "OEM", name: "運動街胎", stat: "1.00× 抓地" },
  { value: "semiSlick", tag: "R-COMP", name: "半熱熔街賽胎", stat: "+15% 起步抓地" },
  { value: "dragRadial", tag: "SLICK", name: "Mickey 直線胖胖胎", stat: "+32% 彈射神胎" },
];

const COOLING_CHOICES: readonly PartChoice<IntercoolerTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠水箱散熱", stat: "標準散熱" },
  { value: "raceCore", tag: "PRO", name: "競技加大水箱＋前置中冷", stat: "+48% 散熱・露中冷器" },
];

const WEIGHT_CHOICES: readonly PartChoice<WeightTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠內裝車重", stat: "0% 減重" },
  { value: "stage1", tag: "STG1", name: "拆後座街頭偷輕", stat: "-7% 車重" },
  { value: "stage2", tag: "PRO", name: "全碳纖維鈑件", stat: "-14% 車重" },
  { value: "tubeChassis", tag: "MAX", name: "賽道管陣車架偷輕", stat: "-21% 極限輕量" },
];

const NOS_CHOICES: readonly PartChoice<NosTier>[] = [
  { value: "none", tag: "OFF", name: "未裝備氮氣", stat: "0 PS" },
  { value: "shot100", tag: "N2O", name: "Street 濕式氮氣", stat: "瞬間噴射增壓" },
  { value: "demon250", tag: "MAX", name: "Demon 250 雙瓶氮氣", stat: "狂暴推進＋藍焰" },
];

const STANCE_CHOICES: readonly PartChoice<StanceLevel>[] = [
  { value: "stock", tag: "OEM", name: "原廠避震高度", stat: "標準行程" },
  { value: "lowered", tag: "SPORT", name: "道路短彈簧套裝", stat: "微降車身 -2px" },
  { value: "slammed", tag: "SLAM", name: "Air 氣壓避震藏輪", stat: "極低趴姿態 -4px" },
];

const RIM_CHOICES: readonly PartChoice<RimStyle>[] = [
  { value: "stock", tag: "OEM", name: "原廠輪框", stat: "出廠配色" },
  { value: "te37Bronze", tag: "JDM", name: "TE37 古銅鍛造框", stat: "經典六輻", swatch: "#b45309" },
  { value: "bbsGold", tag: "EURO", name: "BBS 金色拋光唇框", stat: "黃金網狀", swatch: "#eab308" },
  { value: "dragDish", tag: "DRAG", name: "Weld 深唇直線框", stat: "拋光電鍍唇", swatch: "#e2e8f0" },
  { value: "stealthBlack", tag: "DARK", name: "賽道消光黑框", stat: "黑化競技", swatch: "#334155" },
];

const PAINT_CHOICES: readonly PartChoice<PaintPreset>[] = [
  { value: "factory", tag: "OEM", name: "原廠代表塗裝", stat: "品牌經典色" },
  { value: "midnightPurple", tag: "JDM", name: "午夜紫 Midnight", stat: "灣岸傳奇色", swatch: "#5b21b6" },
  { value: "championshipWhite", tag: "TYPE-R", name: "冠軍白 White", stat: "純白賽道塗裝", swatch: "#f4f6fb" },
  { value: "rossoRed", tag: "ROSSO", name: "烈焰紅 Rosso", stat: "義式熱血紅", swatch: "#dc1f26" },
  { value: "cyberCyan", tag: "NEON", name: "電光青 Cyber", stat: "霓虹亮青", swatch: "#06b6d4" },
  { value: "matteBlack", tag: "DARK", name: "消光黑 Stealth", stat: "黑武士塗裝", swatch: "#1e2430" },
  { value: "sakuraPink", tag: "DRIFT", name: "櫻花粉akura", stat: "街頭吸睛粉", swatch: "#ec4899" },
];

const WING_CHOICES: readonly PartChoice<WingStyle>[] = [
  { value: "factory", tag: "OEM", name: "原廠尾翼配置", stat: "依車款預設" },
  { value: "wingless", tag: "CLEAN", name: "拆除尾翼無翼風", stat: "俐落街車線條" },
  { value: "ducktail", tag: "STREET", name: "Rocket 鴨尾擾流", stat: "復古上翹鴨尾" },
  { value: "gtWing", tag: "TIME", name: "GT 大型鵝頸尾翼", stat: "筑波刷圈大尾翼" },
];

function PartRow<T extends string>({
  title,
  slot,
  vehicleId,
  career,
  current,
  choices,
  disabled,
  onSelect,
}: {
  title: string;
  slot: PartSlot;
  vehicleId: string;
  career?: CareerState;
  current: T;
  choices: readonly PartChoice<T>[];
  disabled: boolean;
  onSelect: (value: T) => void;
}) {
  return (
    <div className="shop-part-group">
      <span className="shop-part-title">{title}</span>
      <div className="shop-part-cards" role="group" aria-label={title}>
        {choices.map((item) => {
          const active = item.value === current;
          const price = getPartPrice(slot, item.value);
          const owned = !career || isPartOwnedOrFree(career, vehicleId, slot, item.value);
          const canAfford = !career || owned || career.cash >= price;
          const priceLabel = price <= 0
            ? "原廠"
            : career?.mode === "sandbox"
              ? "沙盒免費"
              : owned
                ? "✓ 已購"
                : `$${price.toLocaleString("en-US")}`;
          return (
            <button
              key={item.value}
              type="button"
              className={`shop-part-card ${!canAfford ? "shop-card-unaffordable" : ""}`}
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onSelect(item.value)}
            >
              <span className="shop-card-top">
                <em className="shop-tier-pill">{item.tag}</em>
                <span className={`shop-price-pill ${owned && price > 0 ? "owned" : ""}`}>{priceLabel}</span>
                {item.swatch && (
                  <span className="shop-color-dot" style={{ backgroundColor: item.swatch }} aria-hidden="true" />
                )}
              </span>
              <strong className="shop-card-name">{item.name}</strong>
              <span className="shop-card-stat">{item.stat}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TuningWorkshopPanel({
  baseVehicle,
  tunedVehicle,
  build,
  launchRpm,
  locked,
  swapLocked = false,
  career,
  onChangeCareer,
  onGoTournament,
  onChangeBuild,
}: {
  baseVehicle: Vehicle;
  tunedVehicle: Vehicle;
  build: TuningBuild;
  launchRpm: number;
  locked: boolean;
  swapLocked?: boolean;
  career?: CareerState;
  onChangeCareer?: (next: CareerState) => void;
  onGoTournament?: () => void;
  onChangeBuild: (next: TuningBuild) => void | boolean;
}) {
  const [tab, setTab] = useState<ShopTab>("power");
  const [shopNotice, setShopNotice] = useState<string | null>(null);

  function equipSlot<K extends keyof TuningBuild & PartSlot>(slot: K, value: NonNullable<TuningBuild[K]>) {
    const purchase = career && onChangeCareer ? purchaseOrEquipPart(career, baseVehicle.id, slot, String(value)) : null;
    if (purchase && !purchase.ok) {
      setShopNotice(`💰 賞金不足！還差 $${purchase.shortfall.toLocaleString("en-US")}（可去「🏆 錦標賽」賺賞金，或切頂部「🔓 自由沙盒」免金幣試裝）`);
      return;
    }
    if (onChangeBuild({ ...build, [slot]: value }) === false) return;
    if (purchase && purchase.costPaid > 0) {
      onChangeCareer?.(purchase.nextCareer);
      setShopNotice(`✅ 已購入零件 (-$${purchase.costPaid.toLocaleString("en-US")}) 並安裝至 ${baseVehicle.name}！`);
    } else {
      setShopNotice(null);
    }
  }
  const baseRating = computePerformanceRating(baseVehicle, "none");
  const tunedRating = computePerformanceRating(tunedVehicle, build.nosTier);
  const topRatio = getOverallRatio(tunedVehicle, tunedVehicle.gears);
  const topGearCutoff = tunedVehicle.physics.gearFuelCutRpm?.[tunedVehicle.gears] ?? tunedVehicle.physics.fuelCutRpm;
  const theoreticalTopKmh = topRatio > 0
    ? Math.round(((topGearCutoff * Math.PI) / 30) * (tunedVehicle.physics.rollingRadiusM / topRatio) * 3.6)
    : 0;
  const nosBonusPs = nosShotPsFor(tunedVehicle, build.nosTier);
  const upgradedCount = countUpgradedParts(build);
  const isBike = !baseVehicle.kind;
  const swapDonor = ENGINE_SWAP_OPTIONS.find((option) => option.id === build.engineSwapId);

  return (
    <div className="pcr-workshop-panel" role="region" aria-label="Pixel 改裝工坊與外觀調校廠">
      <div className="pcr-workshop-header">
        <div className="pcr-workshop-title">
          <span className={`pi-badge pi-tier-${tunedRating.tier.toLowerCase()}`}>
            {tunedRating.tier} {tunedRating.score}
          </span>
          <div className="pcr-workshop-summary">
            <strong>🔧 PARTS SHOP 改裝調校廠{upgradedCount > 0 ? `（已改 ${upgradedCount} 項）` : ""}</strong>
            <span className="drag-race-sub">
              {Math.round(baseVehicle.physics.peakPowerPs)} → <strong>{Math.round(tunedVehicle.physics.peakPowerPs)} PS</strong>
              {nosBonusPs > 0 ? ` (+${nosBonusPs} NOS)` : ""} · <strong>{tunedVehicle.physics.curbMassKg} kg</strong> · 最高檔理論斷油 {theoreticalTopKmh} km/h
              {baseRating.score !== tunedRating.score ? `（原廠 ${baseRating.tier} ${baseRating.score}）` : ""}
            </span>
          </div>
        </div>
        {!isStockBuild(build) && (
          <button
            type="button"
            className="mode-button"
            disabled={locked || (swapLocked && Boolean(build.engineSwapId))}
            onClick={() => onChangeBuild(STOCK_TUNING_BUILD)}
          >
            還原原廠
          </button>
        )}
      </div>

      {locked && <p className="drag-race-sub">結束錄製、重播或 AI 刷圈後可更換改裝零件。</p>}
      {shopNotice && (
        <div className="shop-wallet-notice" role="status">
          <span>{shopNotice}</span>
          {onGoTournament && shopNotice.includes("賞金不足") && (
            <button type="button" className="mode-button" onClick={onGoTournament}>🏆 前往錦標賽賺賞金</button>
          )}
        </div>
      )}

      <div className="shop-category-tabs" role="tablist" aria-label="改裝廠分類">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "power"}
          className="shop-tab-btn"
          onClick={() => setTab("power")}
        >
          ⚡ 動力引擎
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chassis"}
          className="shop-tab-btn"
          onClick={() => setTab("chassis")}
        >
          🛞 輪胎／氮氣
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "computer"}
          className="shop-tab-btn"
          onClick={() => setTab("computer")}
        >
          🔩 齒比／電腦
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "visual"}
          className="shop-tab-btn"
          onClick={() => setTab("visual")}
        >
          🎨 外觀／避震
        </button>
      </div>

      {tab === "power" && (
        <div className="shop-tab-body">
          {canSwapEngine(baseVehicle) && (
            <section className="engine-swap-panel" aria-label="引擎移植廠">
              <PartRow
                title="🔀 異種引擎移植"
                slot="engineSwapId"
                vehicleId={baseVehicle.id}
                career={career}
                current={build.engineSwapId ?? "stock"}
                choices={[
                  ORIGINAL_ENGINE,
                  ...ENGINE_SWAP_CHOICES.filter((choice) => choice.donorVehicleId !== baseVehicle.id),
                ]}
                disabled={locked || swapLocked}
                onSelect={(donor) => {
                  if (donor === "stock") {
                    if (onChangeBuild({ ...build, engineSwapId: undefined }) !== false) setShopNotice(null);
                  } else {
                    equipSlot("engineSwapId", donor);
                  }
                }}
              />
              <p className="drag-race-sub">
                {swapDonor && <>已裝 {swapDonor.label} · 估算車重 {tunedVehicle.physics.curbMassKg} kg · 紅線 {tunedVehicle.physics.referenceRpm.toLocaleString("en-US")} RPM。{" "}</>}
                保留原車底盤與變速箱，安裝空間與車重採模擬估算。
                {swapDonor && <> <a href={swapDonor.vehicle.source} target="_blank" rel="noopener noreferrer">供體規格</a></>}
              </p>
              {swapLocked && <p className="drag-race-sub">停車熄火後可更換引擎。</p>}
            </section>
          )}
          <PartRow
            title="💻 ECU 行車電腦（轉速上限／供油點火／解限速）"
            slot="ecuTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.ecuTier}
            choices={ECU_CHOICES}
            disabled={locked}
            onSelect={(ecuTier) => equipSlot("ecuTier", ecuTier)}
          />
          <PartRow
            title="🐌 渦輪／機械增壓套件（NA 可外掛渦輪！）"
            slot="forcedInductionTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.forcedInductionTier}
            choices={FI_CHOICES}
            disabled={locked}
            onSelect={(forcedInductionTier) => equipSlot("forcedInductionTier", forcedInductionTier)}
          />
          <PartRow
            title="🎺 高流量進氣＆全段排氣管（連動聲浪共鳴與燒藍鈦尾管）"
            slot="intakeExhaustTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.intakeExhaustTier ?? "stock"}
            choices={EXHAUST_CHOICES}
            disabled={locked}
            onSelect={(intakeExhaustTier) => equipSlot("intakeExhaustTier", intakeExhaustTier)}
          />
          <PartRow
            title="⚙️ 鍛造腹內、鈦連桿＆高角度凸輪（馬力與拉轉反應）"
            slot="internalsTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.internalsTier}
            choices={INTERNALS_CHOICES}
            disabled={locked}
            onSelect={(internalsTier) => equipSlot("internalsTier", internalsTier)}
          />
        </div>
      )}

      {tab === "chassis" && (
        <div className="shop-tab-body">
          <PartRow
            title="🛞 輪胎配方（直接提升起步抓地力 μ 與加速秒數）"
            slot="tireCompound"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.tireCompound ?? "street"}
            choices={TIRE_CHOICES}
            disabled={locked}
            onSelect={(tireCompound) => equipSlot("tireCompound", tireCompound)}
          />
          <PartRow
            title="❄️ 加大水箱＆前置中冷器（抑制燒胎／NOS 高溫熱衰減）"
            slot="intercoolerTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.intercoolerTier ?? "stock"}
            choices={COOLING_CHOICES}
            disabled={locked}
            onSelect={(intercoolerTier) => equipSlot("intercoolerTier", intercoolerTier)}
          />
          <PartRow
            title="🪶 車體輕量化工程（提升馬力重量比與煞車減速度）"
            slot="weightTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.weightTier}
            choices={WEIGHT_CHOICES}
            disabled={locked}
            onSelect={(weightTier) => equipSlot("weightTier", weightTier)}
          />
          <PartRow
            title="🧪 NOS 氮氣加速系統（競速時按住 NOS 或 N 鍵噴射）"
            slot="nosTier"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.nosTier}
            choices={NOS_CHOICES}
            disabled={locked}
            onSelect={(nosTier) => equipSlot("nosTier", nosTier)}
          />
        </div>
      )}

      {tab === "computer" && (
        <div className="shop-tab-body">
          <fieldset className="pcr-sliders-grid" aria-label="齒比與電腦精細調校" disabled={locked}>
            <label className="pcr-slider-row">
              <span>
                終傳齒比 <strong>{tunedVehicle.physics.finalDriveRatio.toFixed(2)}</strong>
                （{build.finalDriveScale < 0.98 ? "疏齒重極速" : build.finalDriveScale > 1.02 ? "密齒重加速" : "原廠基準"} · 理論斷油 {theoreticalTopKmh} km/h）
              </span>
              <input
                type="range"
                min={0.78}
                max={1.28}
                step={0.01}
                value={build.finalDriveScale}
                onChange={(e) => onChangeBuild({ ...build, finalDriveScale: e.currentTarget.valueAsNumber })}
              />
            </label>

            {tunedVehicle.turbocharger ? (
              <label className="pcr-slider-row">
                <span>
                  EVC 增壓壓力微調 <strong>{tunedVehicle.turbocharger.maxBoostBar.toFixed(2)} bar</strong>
                  （{(tunedVehicle.turbocharger.maxBoostBar * 14.5038).toFixed(1)} PSI）
                </span>
                <input
                  type="range"
                  min={-0.30}
                  max={0.45}
                  step={0.05}
                  value={build.boostTrimBar}
                  onChange={(e) => onChangeBuild({ ...build, boostTrimBar: e.currentTarget.valueAsNumber })}
                />
              </label>
            ) : (
              <p className="drag-race-sub">💡 先至「⚡ 動力引擎」加裝街道渦輪或 24K 金渦輪，即可解鎖 EVC 增壓值微調！</p>
            )}

            <label className="pcr-slider-row">
              <span>
                2-Step 彈射起步轉速 <strong>{launchRpm} RPM</strong>（開啟「🚀 彈射 LC」時鎖定之起跑轉速）
              </span>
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
          <GearTuningPanel
            baseVehicle={baseVehicle}
            tunedVehicle={tunedVehicle}
            overrides={build.gearRatios}
            locked={locked}
            onChange={(gearRatios) => onChangeBuild({ ...build, gearRatios })}
          />
        </div>
      )}

      {tab === "visual" && (
        <div className="shop-tab-body">
          <VehicleLiveryPanel livery={build.livery} disabled={locked} hasHeadlamps={baseVehicle.kind !== "formula1"}
            career={career} onChangeCareer={onChangeCareer} onGoTournament={onGoTournament}
            onChange={(livery) => onChangeBuild({ ...build, livery })} />
          <PartRow
            title="⏬ 避震器車身姿態（Stance 藏輪高度）"
            slot="stanceLevel"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.stanceLevel ?? "stock"}
            choices={STANCE_CHOICES}
            disabled={locked}
            onSelect={(stanceLevel) => equipSlot("stanceLevel", stanceLevel)}
          />
          <PartRow
            title="🔘 改裝輪框款式與塗裝"
            slot="rimStyle"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.rimStyle ?? "stock"}
            choices={RIM_CHOICES}
            disabled={locked}
            onSelect={(rimStyle) => equipSlot("rimStyle", rimStyle)}
          />
          <PartRow
            title="🎨 全車烤漆配色"
            slot="paintPreset"
            vehicleId={baseVehicle.id}
            career={career}
            current={build.paintPreset ?? "factory"}
            choices={PAINT_CHOICES}
            disabled={locked}
            onSelect={(paintPreset) => equipSlot("paintPreset", paintPreset)}
          />
          {!isBike && baseVehicle.kind !== "formula1" && (
            <PartRow
              title="🦅 尾翼與空力擾流套件"
              slot="wingStyle"
              vehicleId={baseVehicle.id}
              career={career}
              current={build.wingStyle ?? "factory"}
              choices={WING_CHOICES}
              disabled={locked}
              onSelect={(wingStyle) => equipSlot("wingStyle", wingStyle)}
            />
          )}
        </div>
      )}
    </div>
  );
}
