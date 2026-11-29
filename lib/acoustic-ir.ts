export type AcousticEnvironment = "open" | "tunnel" | "dyno";

export interface EnvironmentPreset {
  id: AcousticEnvironment;
  label: string;
  description: string;
  durationSeconds: number;
  wetGain: number;
  dryGain: number;
}

export const ACOUSTIC_ENVIRONMENTS: readonly EnvironmentPreset[] = [
  {
    id: "open",
    label: "開放道路",
    description: "柏油路面早期反射與開闊戶外空氣感",
    durationSeconds: 0.24,
    wetGain: 0.16,
    dryGain: 0.96,
  },
  {
    id: "tunnel",
    label: "隧道炸街",
    description: "混凝土拱壁多重回音、管狀低頻轟鳴與高轉殘響",
    durationSeconds: 1.35,
    wetGain: 0.56,
    dryGain: 0.86,
  },
  {
    id: "dyno",
    label: "馬力機房",
    description: "室內金屬隔音艙近場反射與抽風排氣道低頻共鳴",
    durationSeconds: 0.46,
    wetGain: 0.36,
    dryGain: 0.90,
  },
] as const;

export function getAcousticEnvironmentPreset(id: AcousticEnvironment): EnvironmentPreset {
  return ACOUSTIC_ENVIRONMENTS.find((preset) => preset.id === id) ?? ACOUSTIC_ENVIRONMENTS[0];
}

/**
 * Generates a deterministic stereo physical impulse response `[left, right]`
 * modeling early boundary reflections, modal cavity resonances, and diffuse decay.
 */
export function generateEnvironmentIrSamples(
  environment: AcousticEnvironment,
  sampleRate: number,
): [Float32Array, Float32Array] {
  const preset = getAcousticEnvironmentPreset(environment);
  const length = Math.max(64, Math.round(preset.durationSeconds * sampleRate));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  let seedL = environment === "tunnel" ? 0x6d2b79f5 : environment === "dyno" ? 0x9e3779b9 : 0x27d4eb2f;
  let seedR = seedL ^ 0x5bf03635;
  const nextNoiseL = () => {
    seedL = (Math.imul(seedL, 1664525) + 1013904223) >>> 0;
    return seedL / 2147483648 - 1;
  };
  const nextNoiseR = () => {
    seedR = (Math.imul(seedR, 22695477) + 1) >>> 0;
    return seedR / 2147483648 - 1;
  };

  const addTap = (channel: Float32Array, delayMs: number, amplitude: number) => {
    const index = Math.round((delayMs / 1000) * sampleRate);
    if (index >= 0 && index < length) channel[index] += amplitude;
  };

  if (environment === "open") {
    // Asphalt bounce + roadside guardrail/berm micro-reflections.
    addTap(left, 3.8, 0.42);
    addTap(right, 4.1, 0.40);
    addTap(left, 11.5, -0.18);
    addTap(right, 13.2, -0.16);
    addTap(left, 24.0, 0.09);
    addTap(right, 27.5, 0.085);

    let lpL = 0;
    let lpR = 0;
    const damp = 1 - Math.exp((-2 * Math.PI * 3400) / sampleRate);
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const env = t < 0.004 ? t / 0.004 : Math.exp(-t / 0.048);
      lpL += damp * (nextNoiseL() - lpL);
      lpR += damp * (nextNoiseR() - lpR);
      left[i] += lpL * env * 0.085;
      right[i] += lpR * env * 0.085;
    }
  } else if (environment === "tunnel") {
    // Concrete highway/mountain bore: strong stereo lateral slapbacks + cylindrical bore modes + long bright tail.
    const taps: readonly [number, number, number][] = [
      [8.5, 0.52, 0.34],
      [12.4, 0.31, 0.54],
      [19.8, -0.38, -0.26],
      [26.5, -0.24, -0.39],
      [35.2, 0.30, 0.22],
      [44.6, 0.20, 0.31],
      [58.0, -0.21, -0.17],
      [74.5, 0.16, -0.19],
      [96.0, -0.13, 0.14],
    ];
    for (const [ms, gainL, gainR] of taps) {
      addTap(left, ms, gainL);
      addTap(right, ms, gainR);
    }

    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const preDelay = Math.min(1, t / 0.009);
      // High frequencies decay faster in air than concrete low-mid bore boom.
      const hfCutoff = 5400 * Math.exp(-t * 1.45) + 900;
      const damp = 1 - Math.exp((-2 * Math.PI * hfCutoff) / sampleRate);
      lpL += damp * (nextNoiseL() - lpL);
      lpR += damp * (nextNoiseR() - lpR);
      const tailDecay = Math.exp(-t / 0.44);
      // Cylindrical tunnel standing-wave modes (~138 Hz & ~276 Hz) give massive exhaust roar.
      const boreMode = Math.exp(-t / 0.28) * (
        0.13 * Math.sin(2 * Math.PI * 138 * t)
        + 0.08 * Math.sin(2 * Math.PI * 276 * t + 0.5)
      );
      left[i] += preDelay * (lpL * tailDecay * 0.34 + boreMode);
      right[i] += preDelay * (lpR * tailDecay * 0.34 + boreMode * 0.94);
    }
  } else {
    // Dyno cell: close concrete/steel walls + extraction fan duct resonance (~96 Hz & ~215 Hz).
    const taps: readonly [number, number, number][] = [
      [4.6, 0.48, 0.41],
      [7.3, 0.36, 0.47],
      [12.8, -0.31, -0.25],
      [17.4, -0.22, -0.32],
      [24.5, 0.19, 0.16],
      [33.0, -0.13, 0.15],
    ];
    for (const [ms, gainL, gainR] of taps) {
      addTap(left, ms, gainL);
      addTap(right, ms, gainR);
    }

    let lpL = 0;
    let lpR = 0;
    const damp = 1 - Math.exp((-2 * Math.PI * 3800) / sampleRate);
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const preDelay = Math.min(1, t / 0.005);
      const roomDecay = Math.exp(-t / 0.105);
      const ductMode = Math.exp(-t / 0.095) * (
        0.13 * Math.sin(2 * Math.PI * 96 * t)
        + 0.07 * Math.sin(2 * Math.PI * 215 * t)
      );
      lpL += damp * (nextNoiseL() - lpL);
      lpR += damp * (nextNoiseR() - lpR);
      left[i] += preDelay * (lpL * roomDecay * 0.22 + ductMode);
      right[i] += preDelay * (lpR * roomDecay * 0.22 - ductMode * 0.65);
    }
  }

  // Energy-normalize IR so convolution gain stays predictable across sample rates (44.1 kHz / 48 kHz).
  let sumSq = 0;
  for (let i = 0; i < length; i += 1) {
    sumSq += left[i] * left[i] + right[i] * right[i];
  }
  const norm = sumSq > 1e-9 ? 0.58 / Math.sqrt(sumSq / 2) : 1;
  for (let i = 0; i < length; i += 1) {
    left[i] *= norm;
    right[i] *= norm;
  }

  return [left, right];
}
