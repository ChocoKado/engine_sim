import type { Vehicle } from "../data/vehicles.ts";
import { createSimulationState, INITIAL_SIMULATION_INPUT, stepSimulation } from "./simulation.ts";
import { getOverallRatio } from "./transmission.ts";

const topSpeedCache = new WeakMap<Vehicle, { limited?: number; unlimited?: number }>();

export function simulateTopSpeedKmh(vehicle: Vehicle, roadSpeedLimitDisabled = false): number {
  const mode = roadSpeedLimitDisabled ? "unlimited" : "limited";
  const cached = topSpeedCache.get(vehicle);
  if (cached?.[mode] !== undefined) return cached[mode]!;

  let state = createSimulationState(vehicle);
  if (state.pitZone) {
    state = { ...state, pitZone: "track", powerOn: true, engineOn: true, enginePhase: "running", engineWarmth: 1, gear: 1 };
  }
  const input = {
    ...INITIAL_SIMULATION_INPUT,
    engineOn: true,
    shiftMode: "AT" as const,
    throttle: 1,
    roadSpeedLimitDisabled,
  };
  let peakKmh = 0;
  for (let tick = 0; tick < 75 * 120; tick += 1) {
    state = stepSimulation(state, input, vehicle);
    const kmh = state.vehicleSpeed * 3.6;
    if (kmh > peakKmh) peakKmh = kmh;
  }
  const finalKmh = Number(peakKmh.toFixed(1));
  topSpeedCache.set(vehicle, { ...cached, [mode]: finalKmh });
  return finalKmh;
}

export interface GearStepRow {
  readonly gear: number;
  readonly gearRatio: number;
  readonly overallRatio: number;
  readonly speedAtRedlineKmh: number;
  readonly speedAtCutoffKmh: number;
  readonly upshiftToGear: number | null;
  readonly upshiftLandingRpm: number | null;
  readonly upshiftDropRpm: number | null;
  readonly upshiftDropPct: number | null;
  readonly downshiftFromCornerRpm: number;
  readonly downshiftToGear: number | null;
  readonly downshiftRevMatchRpm: number | null;
  readonly safeDownshiftMaxKmh: number | null;
}

export interface VehicleVersionMeta {
  readonly yearBasis: string;
  readonly marketBasis: string;
  readonly limiterStatus: string;
}

export interface SpeedBenchmarkEntry {
  readonly vehicleId: string;
  readonly referenceTopKmh?: number;
  readonly referenceZeroTo100S?: number;
  readonly referenceQuarterMileS?: number;
  readonly evidenceType: string;
  readonly condition: string;
  readonly sourceUrl: string;
}

export interface BenchmarkAuditSummary {
  readonly meta: VehicleVersionMeta;
  readonly benchmark: SpeedBenchmarkEntry | null;
  readonly topSpeedErrorPct: number | null;
  readonly zeroTo100ErrorPct: number | null;
  readonly quarterMileErrorPct: number | null;
}

export const SPEED_BENCHMARKS: Readonly<Record<string, SpeedBenchmarkEntry>> = {
  "yamaha-r15": {
    vehicleId: "yamaha-r15",
    referenceTopKmh: 136,
    referenceZeroTo100S: 10.9,
    evidenceType: "跨市場道路實測",
    condition: "155cc VVA 原廠齒比平路測試（台灣標準版同齒比參考）",
    sourceUrl: "https://www.yamaha-motor.com.tw/news/news-202605-r15",
  },
  "yamaha-r3": {
    vehicleId: "yamaha-r3",
    referenceTopKmh: 181,
    referenceZeroTo100S: 5.5,
    referenceQuarterMileS: 14.0,
    evidenceType: "跨市場道路實測",
    condition: "MotoStatz 道路版實測（對照 2026 台規 41 PS 原廠齒比）",
    sourceUrl: "https://motostatz.com/yamaha-yzf-r3-acceleration/",
  },
  "yamaha-r6": {
    vehicleId: "yamaha-r6",
    referenceTopKmh: 260,
    referenceZeroTo100S: 3.2,
    referenceQuarterMileS: 10.9,
    evidenceType: "跨版本道路實測",
    condition: "MotoStatz 道路版 R6 參考（預設為歐規 RACE 賽道版）",
    sourceUrl: "https://motostatz.com/yamaha-yzf-r6-acceleration/",
  },
  "kawasaki-zx25r": {
    vehicleId: "kawasaki-zx25r",
    referenceTopKmh: 176,
    evidenceType: "跨年式 GPS 實測",
    condition: "Young Machine 2020 日規賽道 GPS 測速（對照 2025 年式）",
    sourceUrl: "https://young-machine.com/2020/10/23/135876/",
  },
  "kawasaki-zx10r": {
    vehicleId: "kawasaki-zx10r",
    referenceTopKmh: 298,
    referenceZeroTo100S: 3.0,
    referenceQuarterMileS: 10.2,
    evidenceType: "同市場 GPS 測試",
    condition: "2026 歐規全功率版電子限速區段測試",
    sourceUrl: "https://www.crazywheels.it/27680-kawasaki-zx10r-2026-top-speed-acceleration-braking-test/amp",
  },
  "kawasaki-h2": {
    vehicleId: "kawasaki-h2",
    referenceTopKmh: 299,
    referenceZeroTo100S: 2.8,
    referenceQuarterMileS: 9.9,
    evidenceType: "原廠限速慣例／媒體實測",
    condition: "2019 歐規 170 kW 道路電子限速 ~299 km/h（解限後齒比約 309 km/h）",
    sourceUrl: "https://www.kawasaki.eu/en/Motorcycles/Hypersport/Ninja_H2_2019.html",
  },
  "suzuki-hayabusa": {
    vehicleId: "suzuki-hayabusa",
    referenceTopKmh: 298,
    referenceZeroTo100S: 3.2,
    referenceQuarterMileS: 10.1,
    evidenceType: "原廠公布／德國媒體實測",
    condition: "第三代日規 299 km/h 紳士限速（Suzuki 公布 0-100 km/h 3.2 s）",
    sourceUrl: "https://www.motorradonline.de/tourer/vergleichstest-sport-gegen-speedbikes-die-schnellsten-motorraeder-im-test/",
  },
  "bmw-s1000rr": {
    vehicleId: "bmw-s1000rr",
    referenceTopKmh: 303,
    referenceZeroTo100S: 3.1,
    evidenceType: "原廠技術規格書",
    condition: "2025 歐規 BMW Group 官方技術規格表（303 km/h）",
    sourceUrl: "https://www.press.bmwgroup.com/switzerland/article/attachment/T0446040DE/624096",
  },
  "bmw-m1000rr": {
    vehicleId: "bmw-m1000rr",
    referenceTopKmh: 314,
    referenceZeroTo100S: 3.1,
    evidenceType: "原廠技術規格書",
    condition: "2025 歐規 BMW Group 官方技術規格表（314 km/h）",
    sourceUrl: "https://www.press.bmwgroup.com/switzerland/article/attachment/T0446040DE/624096",
  },
  "ducati-panigale-v4-r": {
    vehicleId: "ducati-panigale-v4-r",
    referenceTopKmh: 318.4,
    evidenceType: "原廠公布極速",
    condition: "Ducati 官方公布道路配置極速 318.4 km/h（第 6 檔 16,500 RPM 斷油）",
    sourceUrl: "https://www.ducati.com/gb/en/bikes/panigale/panigale-v4-r/insights",
  },
  "toyota-gr-supra": {
    vehicleId: "toyota-gr-supra",
    referenceTopKmh: 249,
    referenceZeroTo100S: 4.1,
    referenceQuarterMileS: 12.5,
    evidenceType: "原廠電子限速／北美儀器測試",
    condition: "2025 北美 3.0 6MT 原廠 155 mph（249 km/h）電子限速・原廠 0-60 mph 3.9 s 推算",
    sourceUrl: "https://www.toyota.com/content/dam/toyota/brochures/pdf/2025/grsupra_ebrochure.pdf",
  },
  "mazda-rx7-spirit-r": {
    vehicleId: "mazda-rx7-spirit-r",
    referenceTopKmh: 256,
    referenceZeroTo100S: 5.1,
    referenceQuarterMileS: 13.5,
    evidenceType: "跨市場同型 FD3S 測試",
    condition: "2002 日規 Type A 5MT（280 PS / 1,270 kg，無 180 限速狀態下五檔平路參考）",
    sourceUrl: "https://newsroom.mazda.com/en/publicity/release/2002/200203/0325e.html",
  },
  "ford-mustang-gt": {
    vehicleId: "ford-mustang-gt",
    referenceTopKmh: 249,
    referenceZeroTo100S: 4.4,
    referenceQuarterMileS: 12.6,
    evidenceType: "同世代儀器實測",
    condition: "Car and Driver 2024 美規 6MT 測試（155 mph 電子限速）",
    sourceUrl: "https://www.caranddriver.com/reviews/a44892132/2024-ford-mustang-gt-test/",
  },
  "porsche-911-gt3-992": {
    vehicleId: "porsche-911-gt3-992",
    referenceTopKmh: 313,
    referenceZeroTo100S: 3.9,
    evidenceType: "原廠規格書",
    condition: "Porsche 2025 992.2 GT3 6MT 官方公布 0-100 km/h 3.9 s・極速 313 km/h",
    sourceUrl: "https://pnr-prd2-pub2.newsroom.porsche.com/dam/jcr%3A46cb0e24-ad5a-489c-a404-52c678071d03/pag-911-gt3-mt-en.pdf",
  },
  "lexus-lfa": {
    vehicleId: "lexus-lfa",
    referenceTopKmh: 325,
    referenceZeroTo100S: 3.7,
    evidenceType: "原廠公布規格",
    condition: "Toyota 75 年史料庫 LFA 6ASG 公布 0-100 km/h 3.7 s・極速 325 km/h",
    sourceUrl: "https://www.toyota.co.jp/jpn/company/history/75years/vehicle_lineage/car/id60016301/",
  },
  "porsche-carrera-gt": {
    vehicleId: "porsche-carrera-gt",
    referenceTopKmh: 330,
    referenceZeroTo100S: 3.9,
    evidenceType: "原廠公布規格",
    condition: "Porsche 官方公布 Type 980 6MT 0-100 km/h 3.9 s・極速 330 km/h",
    sourceUrl: "https://newsroom.porsche.com/en/2020/history/porsche-carrera-gt-20-years-anniversary-paris-22455.html",
  },
  "bugatti-chiron": {
    vehicleId: "bugatti-chiron",
    referenceTopKmh: 420,
    referenceZeroTo100S: 2.4,
    referenceQuarterMileS: 9.4,
    evidenceType: "原廠 Top Speed Key 限速",
    condition: "Bugatti 2016 官方公布 Top Speed Key 電子限速 420 km/h",
    sourceUrl: "https://newsroom.bugatti.com/en/press-releases/geneva-international-motor-show-2016",
  },
  "red-bull-rb19": {
    vehicleId: "red-bull-rb19",
    referenceTopKmh: 354.3,
    evidenceType: "FIA F1 正賽 Speed Trap",
    condition: "2023 Monza 義大利站正賽 Sergio Perez 尾速紀錄 354.3 km/h",
    sourceUrl: "https://www.fia.com/events/fia-formula-one-world-championship/season-2023/italian-grand-prix/race-classification",
  },
  "cadillac-v-series-r": {
    vehicleId: "cadillac-v-series-r",
    referenceTopKmh: 343.4,
    evidenceType: "FIA WEC 賽事 Speed Trap",
    condition: "2025 Le Mans 24h 正賽 #12 號車官方尾速 PDF 343.4 km/h",
    sourceUrl: "https://fiawec.alkamelsystems.com/Results/14_2025/04_LE%20MANS/600_FIA%20WEC/202506141600_Race/24_Hour%2024/15_EventMaxiumSpeed_Race_Hour%2024.PDF",
  },
  "porsche-963": {
    vehicleId: "porsche-963",
    referenceTopKmh: 344.5,
    evidenceType: "FIA WEC 賽事 Speed Trap",
    condition: "2025 Le Mans 24h FP1 #5 號車官方尾速 344.5 km/h",
    sourceUrl: "https://fiawec.alkamelsystems.com/Results/14_2025/04_LE%20MANS/600_FIA%20WEC/202506141600_Race/24_Hour%2024/15_EventMaxiumSpeed_Race_Hour%2024.PDF",
  },
  "ferrari-499p": {
    vehicleId: "ferrari-499p",
    referenceTopKmh: 349.0,
    evidenceType: "FIA WEC 賽事 Speed Trap",
    condition: "2025 Le Mans 24h 正賽 #50 號車官方尾速 349.0 km/h",
    sourceUrl: "https://fiawec.alkamelsystems.com/Results/14_2025/04_LE%20MANS/600_FIA%20WEC/202506141600_Race/24_Hour%2024/15_EventMaxiumSpeed_Race_Hour%2024.PDF",
  },
  "suzuki-gsxr750-srad": {
    vehicleId: "suzuki-gsxr750-srad",
    referenceTopKmh: 268,
    referenceZeroTo100S: 3.1,
    referenceQuarterMileS: 10.6,
    evidenceType: "歐規全馬力媒體測試",
    condition: "1996 歐規 GR7DB SRAD 128 PS 道路實測參考",
    sourceUrl: "https://www.globalsuzuki.com/motorcycle/smgs/digital-archive/2_bike/ss_017.html",
  },
  "lotus-98t": {
    vehicleId: "lotus-98t",
    referenceTopKmh: 332,
    evidenceType: "1986 F1 賽季高速賽道紀錄",
    condition: "1986 賽季 Renault EF15B 正賽約 4.0 bar 增壓設定直線尾速近似",
    sourceUrl: "https://classicteamlotus.co.uk/en/cars/1986-type-98t/",
  },
  "porsche-919-hybrid": {
    vehicleId: "porsche-919-hybrid",
    referenceTopKmh: 333.9,
    evidenceType: "FIA WEC Le Mans 尾速紀錄",
    condition: "2016 Le Mans 24h LMP1-H 8 MJ 混合動力賽道尾速紀錄",
    sourceUrl: "https://newsroom.porsche.com/en/motorsports/porsche-motorsport-fia-wec-919-hybrid-technology-12611.html",
  },
};

export function parseVehicleVersionMeta(vehicle: Vehicle, roadSpeedLimitDisabled = false): VehicleVersionMeta {
  const yearMatch = vehicle.version.match(/\b(19\d{2}|20\d{2})\b/);
  const yearBasis = yearMatch ? `${yearMatch[1]} 年式` : "原廠基準年式";

  const v = vehicle.version;
  const marketBasis = v.includes("台灣") ? "台灣市場 (TW)"
    : v.includes("日規") ? "日本市場 (JDM)"
    : v.includes("歐規") ? "歐洲市場 (EU)"
    : v.includes("美規") || v.includes("北美") ? "北美市場 (US)"
    : v.includes("加規") ? "加拿大市場 (CA)"
    : v.includes("澳規") ? "澳洲市場 (AU)"
    : v.includes("印尼") ? "印尼市場 (ID)"
    : v.includes("印度") ? "印度市場 (IN)"
    : v.includes("Le Mans") || v.includes("IMSA") ? "FIA WEC / IMSA 賽規"
    : vehicle.kind === "formula1" ? "FIA F1 錦標賽規"
    : "全球／賽道規格";

  const limit = vehicle.physics.speedLimitKmh;
  const limiterStatus = limit !== undefined
    ? (roadSpeedLimitDisabled ? `電子限速 ${limit} km/h（目前已模擬解除）` : `原廠電子限速 ${limit} km/h 啟用中`)
    : "無電子道路限速（依齒比／斷油／風阻平衡）";

  return { yearBasis, marketBasis, limiterStatus };
}

export function computeGearRatioTable(vehicle: Vehicle): readonly GearStepRow[] {
  const { gearRatios, referenceRpm, fuelCutRpm, gearFuelCutRpm, rollingRadiusM } = vehicle.physics;
  const cornerEntryRpm = Math.round(referenceRpm * 0.68);
  const rows: GearStepRow[] = [];

  for (let gear = 1; gear <= gearRatios.length; gear += 1) {
    const gearRatio = gearRatios[gear - 1];
    const overallRatio = getOverallRatio(vehicle, gear);
    const cutoff = gearFuelCutRpm?.[gear] ?? fuelCutRpm;
    const speedAtRedlineKmh = overallRatio > 0
      ? ((referenceRpm * Math.PI) / 30) * (rollingRadiusM / overallRatio) * 3.6
      : 0;
    const speedAtCutoffKmh = overallRatio > 0
      ? ((cutoff * Math.PI) / 30) * (rollingRadiusM / overallRatio) * 3.6
      : 0;

    const hasNext = gear < gearRatios.length;
    const nextOverall = hasNext ? getOverallRatio(vehicle, gear + 1) : 0;
    const upshiftLandingRpm = hasNext && overallRatio > 0
      ? Math.round(referenceRpm * (nextOverall / overallRatio))
      : null;
    const upshiftDropRpm = upshiftLandingRpm !== null ? referenceRpm - upshiftLandingRpm : null;
    const upshiftDropPct = upshiftLandingRpm !== null
      ? Number(((1 - nextOverall / overallRatio) * 100).toFixed(1))
      : null;

    const hasPrev = gear > 1;
    const prevOverall = hasPrev ? getOverallRatio(vehicle, gear - 1) : 0;
    const prevCutoff = hasPrev ? (gearFuelCutRpm?.[gear - 1] ?? fuelCutRpm) : 0;
    const downshiftRevMatchRpm = hasPrev && overallRatio > 0
      ? Math.round(cornerEntryRpm * (prevOverall / overallRatio))
      : null;
    const safeDownshiftMaxKmh = hasPrev && prevOverall > 0
      ? ((prevCutoff * Math.PI) / 30) * (rollingRadiusM / prevOverall) * 3.6
      : null;

    rows.push({
      gear,
      gearRatio,
      overallRatio,
      speedAtRedlineKmh,
      speedAtCutoffKmh,
      upshiftToGear: hasNext ? gear + 1 : null,
      upshiftLandingRpm,
      upshiftDropRpm,
      upshiftDropPct,
      downshiftFromCornerRpm: cornerEntryRpm,
      downshiftToGear: hasPrev ? gear - 1 : null,
      downshiftRevMatchRpm,
      safeDownshiftMaxKmh,
    });
  }

  return rows;
}

function signedErrorPct(sim: number | null | undefined, ref: number | undefined): number | null {
  if (sim === null || sim === undefined || !Number.isFinite(sim) || ref === undefined || ref <= 0) {
    return null;
  }
  return Number((((sim - ref) / ref) * 100).toFixed(1));
}

export function computeBenchmarkAudit(
  vehicle: Vehicle,
  options: {
    roadSpeedLimitDisabled?: boolean;
    simulatedTopKmh?: number | null;
    simulatedZeroTo100S?: number | null;
    simulatedQuarterMileS?: number | null;
  } = {},
): BenchmarkAuditSummary {
  const meta = parseVehicleVersionMeta(vehicle, options.roadSpeedLimitDisabled);
  const benchmark = SPEED_BENCHMARKS[vehicle.id] ?? null;
  return {
    meta,
    benchmark,
    topSpeedErrorPct: signedErrorPct(options.simulatedTopKmh, benchmark?.referenceTopKmh),
    zeroTo100ErrorPct: signedErrorPct(options.simulatedZeroTo100S, benchmark?.referenceZeroTo100S),
    quarterMileErrorPct: signedErrorPct(options.simulatedQuarterMileS, benchmark?.referenceQuarterMileS),
  };
}
