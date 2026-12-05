"use client";

import { useState } from "react";
import type { Vehicle } from "../data/vehicles";
import { getPartPrice, isPartOwnedOrFree, purchaseOrEquipPart } from "../lib/career-mode";
import type { CareerState, PartSlot } from "../lib/career-mode";
import { applyEngineSwap, canSwapEngine, ENGINE_SWAP_OPTIONS } from "../lib/engine-swaps";
import type { EngineSwapId } from "../lib/engine-swaps";
import { getOverallRatio } from "../lib/transmission";
import { GearTuningPanel } from "./GearTuningPanel";
import { VehicleLiveryPanel } from "./VehicleLiveryPanel";
import styles from "./TuningWorkshopPanel.module.css";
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

const SHOP_TABS = [
  { id: "power", label: "動力" },
  { id: "chassis", label: "底盤" },
  { id: "computer", label: "調校" },
  { id: "visual", label: "外觀" },
] as const;
type ShopTab = (typeof SHOP_TABS)[number]["id"];
const CARDS_PER_PAGE = 2;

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
  { value: "qualifying", tag: "攻頂", name: "排位超轉電腦", stat: "+2,050 RPM・耐久下降" },
  { value: "bangBangAntiLag", tag: "狂暴", name: "偏時點火炸街電腦", stat: "+2,450 RPM・+24%・連發回火" },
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
  { value: "quickSpool", tag: "起步", name: "低慣量快起壓套件", stat: "+32% 馬力・渦輪提早起壓" },
  { value: "goldTurbo", tag: "24K", name: "T60E 金大渦輪", stat: "+46% 馬力" },
  { value: "diamondTurbo", tag: "MAX", name: "Diamond XR 雙滾珠", stat: "+64% 狂暴增壓" },
  { value: "dragTurbo", tag: "直線", name: "高增壓巨型渦輪", stat: "+82% 馬力・高轉爆發" },
  { value: "twincharged", tag: "雙增", name: "機械＋渦輪雙增壓", stat: "+98% 馬力・全速域增壓尖叫" },
  { value: "proModBlower", tag: "神獸", name: "Pro-Mod 突出引擎蓋增壓塔", stat: "+128% 馬力・巨型紅蝴蝶閥" },
];

const FI_PULLEY_CHOICES: readonly PartChoice<ForcedInductionTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠機械增壓", stat: "原廠傳動比" },
  { value: "streetBoost", tag: "STG1", name: "街用增壓傳動", stat: "+12% 傳動比" },
  { value: "quickSpool", tag: "起步", name: "短程反應傳動", stat: "+17% 傳動比" },
  { value: "goldTurbo", tag: "24K", name: "金色高轉傳動", stat: "+24% 傳動比" },
  { value: "diamondTurbo", tag: "MAX", name: "強化賽道傳動", stat: "+34% 傳動比" },
  { value: "dragTurbo", tag: "直線", name: "競速極限傳動", stat: "+43% 傳動比" },
  { value: "twincharged", tag: "雙增", name: "雙增壓串聯大渦輪", stat: "+98% 馬力・機械＋渦輪齊鳴" },
  { value: "proModBlower", tag: "神獸", name: "Pro-Mod 突出引擎蓋巨塔", stat: "+128% 馬力・+68% 傳動比" },
];

const EXHAUST_CHOICES: readonly PartChoice<IntakeExhaustTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠觸媒排氣", stat: "基準排氣" },
  { value: "sport", tag: "STG1", name: "高流量香菇頭＋尾段", stat: "+5.5%・渾厚聲浪" },
  { value: "equalLength", tag: "共鳴", name: "等長賽道頭段", stat: "+8%・消除不等長拍頻" },
  { value: "titanium", tag: "MAX", name: "全段直通燒藍鈦砲管", stat: "+11.5%・輕量藍尾管" },
  { value: "shortPipe", tag: "側排", name: "賽道前葉子板側出短管", stat: "+14.5%・車側直噴火焰" },
  { value: "hoodExit", tag: "衝天", name: "引擎蓋直出火焰煙囪管", stat: "+19%・火焰朝天狂噴" },
];

const INTERNALS_CHOICES: readonly PartChoice<InternalsTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠活塞連桿", stat: "基準慣量" },
  { value: "forged", tag: "STG1", name: "VX 鍛造活塞組", stat: "+11%・拉轉輕快" },
  { value: "billet", tag: "PRO", name: "Titan 鈦連桿＋輕飛輪", stat: "+22%・-30% 慣量" },
  { value: "highRev", tag: "高轉", name: "高轉氣門組＋超輕飛輪", stat: "+750 RPM・慣量減半" },
  { value: "boostBlock", tag: "耐久", name: "強化缸體與活塞組", stat: "負荷耐受 ×1.9・抗高增壓" },
  { value: "strokerRace", tag: "MAX", name: "賽道擴缸腹內＋高凸", stat: "+31%・極速拉轉" },
];

const TIRE_CHOICES: readonly PartChoice<TireCompound>[] = [
  { value: "street", tag: "OEM", name: "運動街胎", stat: "1.00× 抓地" },
  { value: "semiSlick", tag: "R-COMP", name: "半熱熔街賽胎", stat: "+15% 起步抓地" },
  { value: "rainCompetition", tag: "雨戰", name: "全雨胎", stat: "+34% 暴雨抓地" },
  { value: "dragRadial", tag: "SLICK", name: "Mickey 直線胖胖胎", stat: "+32% 彈射神胎" },
  { value: "fullSlick", tag: "乾地", name: "無溝全熱熔", stat: "+46% 乾地抓力・濕地易滑" },
  { value: "proDragWrinkle", tag: "NHRA", name: "皺壁巨胎＋防孤輪架", stat: "+68% 乾地抓力・附車尾防翹架" },
];

const COOLING_CHOICES: readonly PartChoice<IntercoolerTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠水箱散熱", stat: "標準散熱" },
  { value: "raceCore", tag: "PRO", name: "競技加大水箱＋前置中冷", stat: "+48% 散熱・露中冷器" },
  { value: "iceTank", tag: "低溫", name: "冰水箱循環套件", stat: "+88% 散熱・壓制猛爆笑氣熱衰" },
];

const WEIGHT_CHOICES: readonly PartChoice<WeightTier>[] = [
  { value: "stock", tag: "OEM", name: "原廠內裝車重", stat: "0% 減重" },
  { value: "stage1", tag: "STG1", name: "拆後座街頭偷輕", stat: "-7% 車重" },
  { value: "stage2", tag: "PRO", name: "全碳纖維鈑件", stat: "-14% 車重" },
  { value: "tubeChassis", tag: "MAX", name: "賽道管陣車架偷輕", stat: "-21% 極限輕量" },
  { value: "carbonShell", tag: "極輕", name: "全碳單體競技車殼", stat: "-27% 模擬車重" },
];

const NOS_CHOICES: readonly PartChoice<NosTier>[] = [
  { value: "none", tag: "OFF", name: "未裝備氮氣", stat: "0 PS" },
  { value: "shot100", tag: "N2O", name: "Street 濕式氮氣", stat: "瞬間噴射增壓" },
  { value: "demon250", tag: "MAX", name: "Demon 250 雙瓶氮氣", stat: "狂暴推進＋藍焰" },
  { value: "tripleShot", tag: "三瓶", name: "三瓶高流量 NOS", stat: "最大 +330 PS・高熱負荷" },
  { value: "purgeQuad", tag: "電漿", name: "四階段狂暴電漿笑氣", stat: "最大 +480 PS・紫紅電漿焰" },
];

const STANCE_CHOICES: readonly PartChoice<StanceLevel>[] = [
  { value: "stock", tag: "OEM", name: "原廠避震高度", stat: "標準行程" },
  { value: "lowered", tag: "SPORT", name: "道路短彈簧套裝", stat: "微降車身 -2px" },
  { value: "slammed", tag: "SLAM", name: "Air 氣壓避震藏輪", stat: "極低趴姿態 -4px" },
  { value: "dragRake", tag: "DRAG", name: "直線前傾戰鬥姿態", stat: "前低後高俯衝角度" },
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
  { value: "sakuraPink", tag: "DRIFT", name: "櫻花粉 Sakura", stat: "亮粉車漆", swatch: "#ec4899" },
  { value: "goldChrome", tag: "24K", name: "24K 土豪金鍍鉻", stat: "鏡面黃金塗裝", swatch: "#f59e0b" },
  { value: "chameleon", tag: "PRISM", name: "幻彩變色龍紫青", stat: "紫青雙色炫光", swatch: "#7c3aed" },
];

const WING_CHOICES: readonly PartChoice<WingStyle>[] = [
  { value: "factory", tag: "OEM", name: "原廠尾翼配置", stat: "依車款預設" },
  { value: "wingless", tag: "CLEAN", name: "拆除尾翼無翼風", stat: "俐落街車線條" },
  { value: "ducktail", tag: "STREET", name: "Rocket 鴨尾擾流", stat: "復古上翹鴨尾" },
  { value: "gtWing", tag: "TIME", name: "GT 大型鵝頸尾翼", stat: "筑波刷圈大尾翼" },
  { value: "timeAttackAero", tag: "AERO", name: "Time Attack 前大鏟＋雙層翼", stat: "全套誇張空力套件" },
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
  const currentIndex = Math.max(0, choices.findIndex((item) => item.value === current));
  const syncKey = `${vehicleId}:${current}`;
  const [prevSync, setPrevSync] = useState(syncKey);
  const [page, setPage] = useState(Math.floor(currentIndex / CARDS_PER_PAGE));
  if (prevSync !== syncKey) {
    setPrevSync(syncKey);
    setPage(Math.floor(currentIndex / CARDS_PER_PAGE));
  }
  const pageCount = Math.ceil(choices.length / CARDS_PER_PAGE);
  const activePage = Math.min(page, pageCount - 1);
  const installed = choices[currentIndex];
  return (
    <div className="shop-part-group">
      <div className={styles.partsHeader}>
        <span className="shop-part-title">{title}</span>
        <span className={styles.installed} title={installed.name}>已裝 {installed.name}</span>
      </div>
      <div className={`shop-part-cards ${styles.cards}`} role="group" aria-label={title}>
        {choices.slice(activePage * CARDS_PER_PAGE, (activePage + 1) * CARDS_PER_PAGE).map((item) => {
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
      {pageCount > 1 && (
        <div className={styles.pager} aria-label={`${title}頁碼`}>
          <button className="mode-button" type="button" disabled={activePage === 0}
            aria-label="上一頁零件" onClick={() => setPage(activePage - 1)}>‹</button>
          <span>{activePage + 1} / {pageCount}</span>
          <button className="mode-button" type="button" disabled={activePage + 1 >= pageCount}
            aria-label="下一頁零件" onClick={() => setPage(activePage + 1)}>›</button>
        </div>
      )}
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
  const [selectedSlot, setSelectedSlot] = useState("");
  const [shopNotice, setShopNotice] = useState<string | null>(null);

  function equipSlot<K extends keyof TuningBuild & PartSlot>(slot: K, value: NonNullable<TuningBuild[K]>) {
    const purchase = career && onChangeCareer ? purchaseOrEquipPart(career, baseVehicle.id, slot, String(value)) : null;
    if (purchase && !purchase.ok) {
      setShopNotice(`賞金不足 $${purchase.shortfall.toLocaleString("en-US")}`);
      return;
    }
    if (onChangeBuild({ ...build, [slot]: value }) === false) return;
    if (purchase && purchase.costPaid > 0) {
      onChangeCareer?.(purchase.nextCareer);
      setShopNotice(`已購入並裝備 · -$${purchase.costPaid.toLocaleString("en-US")}`);
    } else {
      setShopNotice(null);
    }
  }
  const tunedRating = computePerformanceRating(tunedVehicle, build.nosTier);
  const topRatio = getOverallRatio(tunedVehicle, tunedVehicle.gears);
  const topGearCutoff = tunedVehicle.physics.gearFuelCutRpm?.[tunedVehicle.gears] ?? tunedVehicle.physics.fuelCutRpm;
  const theoreticalTopKmh = topRatio > 0
    ? Math.round(((topGearCutoff * Math.PI) / 30) * (tunedVehicle.physics.rollingRadiusM / topRatio) * 3.6)
    : 0;
  const nosBonusPs = nosShotPsFor(tunedVehicle, build.nosTier);
  const upgradedCount = countUpgradedParts(build);
  const swapAvailable = canSwapEngine(baseVehicle);
  const swappedBase = applyEngineSwap(baseVehicle, build.engineSwapId);
  const factorySupercharged = Boolean(swappedBase.supercharger);
  const hasWing = Boolean(baseVehicle.kind && baseVehicle.kind !== "formula1");
  const slots = tab === "power" ? [
    { id: "ecuTier", label: "電腦" }, { id: "forcedInductionTier", label: "增壓" },
    { id: "intakeExhaustTier", label: "排氣" }, { id: "internalsTier", label: "腹內" },
    ...(swapAvailable ? [{ id: "engineSwapId", label: "移植" }] : []),
  ] : tab === "chassis" ? [
    { id: "tireCompound", label: "輪胎" }, { id: "intercoolerTier", label: "冷卻" },
    { id: "weightTier", label: "車重" }, { id: "nosTier", label: "氮氣" },
  ] : tab === "computer" ? [
    { id: "finalDrive", label: "終傳" }, { id: "boostTrim", label: "增壓" },
    { id: "launchRpm", label: "彈射" }, { id: "gearRatios", label: "逐檔" },
  ] : [
    { id: "paintPreset", label: "車漆" }, { id: "rimStyle", label: "輪框" },
    { id: "stanceLevel", label: "車高" }, ...(hasWing ? [{ id: "wingStyle", label: "尾翼" }] : []),
    { id: "livery", label: "拉花" },
  ];
  const slot = slots.find((entry) => entry.id === selectedSlot)?.id ?? slots[0].id;

  function part<K extends PartSlot & keyof TuningBuild>(
    key: K,
    title: string,
    choices: readonly PartChoice<NonNullable<TuningBuild[K]> & string>[],
    factoryValue: NonNullable<TuningBuild[K]> & string,
  ) {
    return <PartRow key={key} title={title} slot={key} choices={choices} career={career}
      vehicleId={baseVehicle.id} current={(build[key] ?? factoryValue) as NonNullable<TuningBuild[K]> & string}
      disabled={locked} onSelect={(value) => equipSlot(key, value)} />;
  }

  return (
    <div className={`pcr-workshop-panel ${styles.panel}`} role="region" aria-label="改裝工坊">
      <header className={styles.header}>
        <span className={`pi-badge pi-tier-${tunedRating.tier.toLowerCase()}`}>
          {tunedRating.tier} {tunedRating.score}
        </span>
        <div className={styles.summary}>
          <strong>改裝工坊{upgradedCount > 0 ? ` · ${upgradedCount} 項` : ""}</strong>
          <span>{Math.round(tunedVehicle.physics.peakPowerPs)} PS{nosBonusPs > 0 ? ` + ${nosBonusPs} 氮氣` : ""} · {tunedVehicle.physics.curbMassKg} kg</span>
        </div>
        {!isStockBuild(build) && (
          <button type="button" className="mode-button" disabled={locked || (swapLocked && Boolean(build.engineSwapId))}
            onClick={() => { if (onChangeBuild(STOCK_TUNING_BUILD) !== false) setShopNotice(null); }}>還原原廠</button>
        )}
      </header>
      <div className={styles.tabs} role="tablist" aria-label="改裝廠分類">
        {SHOP_TABS.map(({ id, label }) => (
          <button key={id} type="button" role="tab" className="mode-button" aria-selected={tab === id}
            onClick={() => { setTab(id); setSelectedSlot(""); setShopNotice(null); }}>{label}</button>
        ))}
      </div>
      <div className={styles.tabs} role="group" aria-label="改裝部位">
        {slots.map(({ id, label }) => (
          <button key={id} type="button" className="mode-button" aria-pressed={id === slot}
            onClick={() => { setSelectedSlot(id); setShopNotice(null); }}>{label}</button>
        ))}
      </div>
      {locked && <p className={styles.note}>結束錄製、重播或 AI 刷圈後可更換零件。</p>}
      {shopNotice && (
        <div className={styles.notice} role="status">
          <span>{shopNotice}</span>
          {onGoTournament && shopNotice.includes("賞金不足") && (
            <button type="button" className="mode-button" onClick={onGoTournament}>錦標賽</button>
          )}
        </div>
      )}
      {slot === "ecuTier" && part("ecuTier", "行車電腦", ECU_CHOICES, "stock")}
      {slot === "forcedInductionTier" && part("forcedInductionTier",
        factorySupercharged ? "機械增壓傳動套件" : "渦輪／狂暴增壓", factorySupercharged ? FI_PULLEY_CHOICES : FI_CHOICES, "stock")}
      {slot === "intakeExhaustTier" && part("intakeExhaustTier", "進排氣", EXHAUST_CHOICES, "stock")}
      {slot === "internalsTier" && part("internalsTier", "引擎腹內", INTERNALS_CHOICES, "stock")}
      {slot === "tireCompound" && part("tireCompound", "輪胎配方", TIRE_CHOICES, "street")}
      {slot === "intercoolerTier" && part("intercoolerTier", "引擎冷卻", COOLING_CHOICES, "stock")}
      {slot === "weightTier" && part("weightTier", "車體減重", WEIGHT_CHOICES, "stock")}
      {slot === "nosTier" && part("nosTier", "NOS 氮氣", NOS_CHOICES, "none")}
      {slot === "paintPreset" && part("paintPreset", "車漆", PAINT_CHOICES, "factory")}
      {slot === "rimStyle" && part("rimStyle", "輪框", RIM_CHOICES, "stock")}
      {slot === "stanceLevel" && part("stanceLevel", "避震車高", STANCE_CHOICES, "stock")}
      {slot === "wingStyle" && part("wingStyle", "尾翼", WING_CHOICES, "factory")}
      {slot === "engineSwapId" && (
        <div>
          <PartRow key={baseVehicle.id} title="異種引擎移植" slot="engineSwapId" vehicleId={baseVehicle.id}
            career={career} current={build.engineSwapId ?? "stock"}
            choices={[ORIGINAL_ENGINE, ...ENGINE_SWAP_CHOICES.filter((choice) => choice.donorVehicleId !== baseVehicle.id)]}
            disabled={locked || swapLocked}
            onSelect={(donor) => {
              if (donor !== "stock") equipSlot("engineSwapId", donor);
              else if (onChangeBuild({ ...build, engineSwapId: undefined }) !== false) setShopNotice(null);
            }}
          />
          {swapLocked && <p className={styles.note}>停車熄火後可更換引擎。</p>}
        </div>
      )}
      {slot === "finalDrive" && (
        <label className={styles.slider}>
          <span>終傳齒比 <strong>{tunedVehicle.physics.finalDriveRatio.toFixed(2)}</strong></span>
          <input type="range" min={0.78} max={1.28} step={0.01} value={build.finalDriveScale} disabled={locked}
            onChange={(event) => onChangeBuild({ ...build, finalDriveScale: event.currentTarget.valueAsNumber })} />
          <small>最高檔理論斷油 {theoreticalTopKmh} km/h</small>
        </label>
      )}
      {slot === "boostTrim" && (tunedVehicle.turbocharger ? (
        <label className={styles.slider}>
          <span>EVC 增壓壓力 <strong>{tunedVehicle.turbocharger.maxBoostBar.toFixed(2)} bar</strong></span>
          <input type="range" min={-0.30} max={0.45} step={0.05} value={build.boostTrimBar} disabled={locked}
            onChange={(event) => onChangeBuild({ ...build, boostTrimBar: event.currentTarget.valueAsNumber })} />
        </label>
      ) : <p className={styles.note}>{tunedVehicle.supercharger ? "機械增壓透過傳動套件調整。" : "在動力區加裝渦輪後可調整增壓。"}</p>)}
      {slot === "launchRpm" && (
        <label className={styles.slider}>
          <span>彈射起步轉速 <strong>{launchRpm} RPM</strong></span>
          <input type="range" min={Math.max(2200, Math.round(tunedVehicle.physics.idleRpm * 1.8))}
            max={Math.round(tunedVehicle.physics.referenceRpm * 0.92)} step={100} value={launchRpm} disabled={locked}
            onChange={(event) => onChangeBuild({ ...build, customLaunchRpm: event.currentTarget.valueAsNumber })} />
        </label>
      )}
      {slot === "gearRatios" && (
        <GearTuningPanel baseVehicle={baseVehicle} tunedVehicle={tunedVehicle} overrides={build.gearRatios} locked={locked}
          onChange={(gearRatios) => onChangeBuild({ ...build, gearRatios })} />
      )}
      {slot === "livery" && (
        <VehicleLiveryPanel livery={build.livery} disabled={locked} hasHeadlamps={baseVehicle.kind !== "formula1"}
          career={career} onChangeCareer={onChangeCareer} onGoTournament={onGoTournament}
          onChange={(livery) => onChangeBuild({ ...build, livery })} />
      )}
    </div>
  );
}
