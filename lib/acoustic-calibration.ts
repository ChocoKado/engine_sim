export type ListeningMode = "balanced" | "phoneSpeaker" | "headphones";

export interface ListeningModePreset {
  readonly id: ListeningMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly highpassHz: number;
  readonly lowMidFreqHz: number;
  readonly lowMidGainDb: number;
  readonly lowMidQ: number;
  readonly presenceFreqHz: number;
  readonly presenceGainDb: number;
  readonly presenceQ: number;
  readonly limiterThresholdDb: number;
  readonly limiterKneeDb: number;
  readonly limiterRatio: number;
  readonly makeupGain: number;
}

export const LISTENING_MODES: readonly ListeningModePreset[] = [
  {
    id: "balanced",
    label: "均衡預設",
    shortLabel: "🔊 均衡預設",
    description: "維持原始合成頻譜與 38 Hz 超低頻保護，適合一般桌機與車載音響。",
    highpassHz: 38,
    lowMidFreqHz: 180,
    lowMidGainDb: 0,
    lowMidQ: 0.85,
    presenceFreqHz: 3200,
    presenceGainDb: 0,
    presenceQ: 1.0,
    limiterThresholdDb: -2.2,
    limiterKneeDb: 6,
    limiterRatio: 8,
    makeupGain: 1.0,
  },
  {
    id: "phoneSpeaker",
    label: "手機外放防破音",
    shortLabel: "📱 手機外放",
    description: "濾除 < 135 Hz 避免微型喇叭振膜拍邊破音，補償 230 Hz 體感基頻並抑制 3.4 kHz 刺耳齒音。",
    highpassHz: 135,
    lowMidFreqHz: 230,
    lowMidGainDb: 3.4,
    lowMidQ: 0.95,
    presenceFreqHz: 3400,
    presenceGainDb: -2.4,
    presenceQ: 1.15,
    limiterThresholdDb: -4.5,
    limiterKneeDb: 8,
    limiterRatio: 12,
    makeupGain: 1.06,
  },
  {
    id: "headphones",
    label: "耳機全頻重低音",
    shortLabel: "🎧 耳機全頻",
    description: "延伸 26 Hz 排氣胸腔共鳴（+2.4 dB @ 78 Hz）並微開高頻空氣感，保留安全峰值保護。",
    highpassHz: 26,
    lowMidFreqHz: 78,
    lowMidGainDb: 2.4,
    lowMidQ: 0.78,
    presenceFreqHz: 4200,
    presenceGainDb: 1.2,
    presenceQ: 0.9,
    limiterThresholdDb: -2.0,
    limiterKneeDb: 5,
    limiterRatio: 10,
    makeupGain: 0.98,
  },
] as const;

export function getListeningModePreset(mode: ListeningMode): ListeningModePreset {
  return LISTENING_MODES.find((preset) => preset.id === mode) ?? LISTENING_MODES[0];
}

export interface AcousticFingerprintCard {
  readonly vehicleId: string;
  readonly title: string;
  readonly dominantOrders: string;
  readonly idleSignature: string;
  readonly loadAndLiftSignature: string;
  readonly mobileCheckHint: string;
}

export const ACOUSTIC_FINGERPRINT_CARDS: Readonly<Record<string, AcousticFingerprintCard>> = {
  "yamaha-r3": {
    vehicleId: "yamaha-r3",
    title: "YZF-R3 · 180° 並列雙缸階次指紋",
    dominantOrders: "0.5× / 1.0× / 1.5× 曲軸階次（180°–540° 不等間隔點火）",
    idleSignature: "1,500 RPM 怠速呈現長短拍掃除落差與雙缸半階抖動感（12.5 Hz / 25 Hz 拍頻）。",
    loadAndLiftSignature: "7,500–11,500 RPM 帶負載拉轉保留 0.5× 半階顆粒，區隔均勻 360° 雙缸與四缸。",
    mobileCheckHint: "建議切「📱 手機外放」連點油門與 2→3→4 升檔，確認 225 Hz 雙缸鼓動清晰且不破音。",
  },
  "kawasaki-h2": {
    vehicleId: "kawasaki-h2",
    title: "Ninja H2 · 9.18× 離心機械增壓指紋",
    dominantOrders: "2.0× 直四排氣主階 + 9.18× 行星齒輪葉輪軸頻與 2×/3× 諧波",
    idleSignature: "1,150 RPM 怠速下葉輪已達 10,557 RPM（176 Hz 輕微齒輪金屬底音）。",
    loadAndLiftSignature: "8,000+ RPM 全油門展現高頻離心嘯叫；急收油蝴蝶閥關閉觸發 19→12 Hz 蝸殼「啾啾」喘振。",
    mobileCheckHint: "戴耳機於 9,500 RPM 全油門瞬放油門，核對 3.4 kHz 旁通啾聲不被排氣掩蓋。",
  },
  "toyota-gr-supra": {
    vehicleId: "toyota-gr-supra",
    title: "GR Supra · B58 雙渦流直六與顫振指紋",
    dominantOrders: "3.0× / 6.0× 直列六缸諧波 + 渦輪葉輪吸氣哨音與收油顫振包絡",
    idleSignature: "735 RPM 暖車怠速平順厚實（36.8 Hz 基頻），冷車提速回落連續。",
    loadAndLiftSignature: "4,200–6,500 RPM 增壓拉轉銜接急收油，開啟渦輪顫振呈現遞減式 Stu-tu-tu 逆流脈衝與回火。",
    mobileCheckHint: "馬力機房可同響度對照內建 CC0 測功機錄音片段，檢視直六中頻飽滿度。",
  },
  "mazda-rx7-spirit-r": {
    vehicleId: "mazda-rx7-spirit-r",
    title: "RX-7 Spirit R · 13B-REW 雙轉子指紋",
    dominantOrders: "2.0× 偏心軸排氣主階（每轉兩次周邊／側排脈衝）+ 怠速掃氣節奏",
    idleSignature: "原廠 850 RPM 具雙轉子微幅掃氣脈動；開啟「橋式汽口」切為 3–4 拍斷續金屬 Brap-Brap 節奏。",
    loadAndLiftSignature: "4,500–8,000 RPM 序列雙渦輪銜接無氣門機構雜音之高頻管樂式轉子嘶吼與收油藍焰。",
    mobileCheckHint: "空檔切換「橋式汽口」A/B 比較怠速斷奏，再拉上 7,500 RPM 檢查連點油門回彈同步。",
  },
};

function createHighpassCoeffs(sampleRate: number, cutoffHz: number, q = 0.7071) {
  const w0 = (2 * Math.PI * Math.max(15, Math.min(cutoffHz, sampleRate * 0.42))) / sampleRate;
  const cosw0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = (1 + cosw0) / 2;
  const b1 = -(1 + cosw0);
  const b2 = (1 + cosw0) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw0;
  const a2 = 1 - alpha;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

function createPeakingCoeffs(sampleRate: number, freqHz: number, gainDb: number, q: number) {
  if (Math.abs(gainDb) < 0.01) return { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
  const A = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * Math.max(20, Math.min(freqHz, sampleRate * 0.44))) / sampleRate;
  const cosw0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.max(0.25, q));
  const b0 = 1 + alpha * A;
  const b1 = -2 * cosw0;
  const b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A;
  const a1 = -2 * cosw0;
  const a2 = 1 - alpha / A;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

function runBiquad(input: Float32Array, coeffs: { b0: number; b1: number; b2: number; a1: number; a2: number }): Float32Array {
  const out = new Float32Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i += 1) {
    const x0 = input[i];
    const y0 = coeffs.b0 * x0 + coeffs.b1 * x1 + coeffs.b2 * x2 - coeffs.a1 * y1 - coeffs.a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    out[i] = y0;
  }
  return out;
}

/**
 * Deterministic offline replica of the Web Audio listening-profile EQ + soft-knee safety limiter,
 * used by automated tests to verify sub-bass speaker protection and anti-clipping headroom.
 */
export function applyListeningProfileOffline(
  samples: ArrayLike<number>,
  sampleRate: number,
  mode: ListeningMode,
): Float32Array {
  const preset = getListeningModePreset(mode);
  const raw = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) raw[i] = samples[i];

  const hp = runBiquad(raw, createHighpassCoeffs(sampleRate, preset.highpassHz));
  const lowMid = runBiquad(hp, createPeakingCoeffs(sampleRate, preset.lowMidFreqHz, preset.lowMidGainDb, preset.lowMidQ));
  const shaped = runBiquad(lowMid, createPeakingCoeffs(sampleRate, preset.presenceFreqHz, preset.presenceGainDb, preset.presenceQ));

  const thresholdLin = 10 ** (preset.limiterThresholdDb / 20) * 0.38;
  const ceiling = 0.378;
  const attack = 1 - Math.exp(-1 / (sampleRate * 0.0018));
  const release = 1 - Math.exp(-1 / (sampleRate * 0.045));
  let env = 0;
  const out = new Float32Array(shaped.length);

  for (let i = 0; i < shaped.length; i += 1) {
    const x = shaped[i] * preset.makeupGain;
    const absX = Math.abs(x);
    env += (absX > env ? attack : release) * (absX - env);
    let gain = 1;
    if (env > thresholdLin) {
      const excessDb = 20 * Math.log10(env / thresholdLin);
      const compressedDb = excessDb / preset.limiterRatio;
      const reductionDb = compressedDb - excessDb;
      gain = 10 ** (reductionDb / 20);
    }
    const y = x * gain;
    out[i] = Math.max(-ceiling, Math.min(ceiling, y));
  }
  return out;
}

export function signalRms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Equalizes two signals to the exact same RMS loudness for fair A/B spectral comparison
 * while clamping peak amplitude below safety ceiling.
 */
export function equalizeRmsLoudness(
  signalA: ArrayLike<number>,
  signalB: ArrayLike<number>,
  targetRms = 0.065,
  peakCeiling = 0.375,
): { a: Float32Array; b: Float32Array; rmsA: number; rmsB: number } {
  const normalize = (src: ArrayLike<number>) => {
    const current = signalRms(src);
    const scale = current > 1e-7 ? targetRms / current : 0;
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 1) {
      out[i] = Math.max(-peakCeiling, Math.min(peakCeiling, src[i] * scale));
    }
    return out;
  };
  const a = normalize(signalA);
  const b = normalize(signalB);
  return { a, b, rmsA: signalRms(a), rmsB: signalRms(b) };
}

/**
 * Hann-windowed STFT / Order-Tracking amplitude extractor at exact multiples of engine shaft frequency (f_rot = RPM / 60).
 */
export function computeOrderSpectrum(
  samples: ArrayLike<number>,
  sampleRate: number,
  rpm: number,
  orders: readonly number[],
): Record<number, number> {
  const n = samples.length;
  const shaftHz = rpm / 60;
  const result: Record<number, number> = {};
  if (n === 0 || shaftHz <= 0) {
    for (const order of orders) result[order] = 0;
    return result;
  }

  for (const order of orders) {
    const targetHz = shaftHz * order;
    if (targetHz >= sampleRate * 0.48) {
      result[order] = 0;
      continue;
    }
    let re = 0;
    let im = 0;
    let windowSum = 0;
    const omega = (2 * Math.PI * targetHz) / sampleRate;
    for (let i = 0; i < n; i += 1) {
      const hann = 0.5 * (1 - Math.cos((2 * Math.PI * i) / Math.max(1, n - 1)));
      const s = samples[i] * hann;
      re += s * Math.cos(omega * i);
      im -= s * Math.sin(omega * i);
      windowSum += hann;
    }
    result[order] = windowSum > 0 ? (2 * Math.hypot(re, im)) / windowSum : 0;
  }
  return result;
}
