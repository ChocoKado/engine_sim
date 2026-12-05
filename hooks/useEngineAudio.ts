import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Vehicle } from "../data/vehicles";
import type { TuningProfile } from "../data/tuning";
import { generateEnvironmentIrSamples, getAcousticEnvironmentPreset } from "../lib/acoustic-ir";
import type { AcousticEnvironment } from "../lib/acoustic-ir";
import { getListeningModePreset } from "../lib/acoustic-calibration";
import type { ListeningMode } from "../lib/acoustic-calibration";
import { computeFlybyTelemetry } from "../lib/flyby";
import type { SimulationState } from "../lib/simulation";
import { rpmFromRadiansPerSecond } from "../lib/simulation";
import { VALVE_EVENTS } from "../lib/kinematics";
import { RecordedEngineMixer } from "../lib/recorded-engine";
import { offlineAssetUrl } from "../lib/offline-assets";
import type { RecordingKind } from "../lib/recorded-engine";
import { getOverallRatio, resolveTransmissionType } from "../lib/transmission";

export type AudioStatus = "muted" | "starting" | "enabled" | "paused" | "unavailable";

export interface SpatialAudioFrame {
  cameraFrontRear: number;
  stereoPan: number;
  flybyActive: boolean;
  flybyPositionM: number;
}

const DEFAULT_SPATIAL_FRAME: SpatialAudioFrame = {
  cameraFrontRear: 0,
  stereoPan: 0,
  flybyActive: false,
  flybyPositionM: -5.5,
};

const INITIAL_SILENT_AFTERFIRE = {
  charge: 0, wasOpen: false, wasPoweredCut: false, lastTimestampMs: 0,
  pendingCount: 0, nextPopInMs: 0, burstStrength: 0,
};

const DRY_CLUTCH_IDS = new Set([
  "ducati-916",
  "ducati-panigale-v4-r",
  "ducati-panigale-v4-lamborghini",
  "ducati-panigale-v4-marquez",
  "ducati-panigale-v2-sp",
  "honda-vfr750r-rc30",
]);

const TRACK_GEARBOX_CAR_IDS = new Set([
  "porsche-911-gt3",
  "porsche-911-gt3-rs",
  "porsche-carrera-gt",
  "lexus-lfa",
  "nissan-skyline-gt-r-r34",
  "nissan-gt-r",
]);

export function hasDryClutch(vehicle: Vehicle): boolean {
  return DRY_CLUTCH_IDS.has(vehicle.id);
}

export function gearWhineGainFor(vehicle: Vehicle): number {
  if (vehicle.kind === "formula1" || vehicle.kind === "endurance") return 0.125;
  if (vehicle.kind === "car") return TRACK_GEARBOX_CAR_IDS.has(vehicle.id) ? 0.042 : 0.011;
  return /race|gytr|rr-r|rc30|h2r/i.test(vehicle.id) ? 0.046 : 0.026;
}

const DEFAULT_VOLUME = 88;
const VOLUME_STORAGE_KEY = "engine_sim.audioVolume";
const LISTENING_MODE_STORAGE_KEY = "engine_sim.listeningMode";

interface AudioGraph {
  context: AudioContext;
  gain: GainNode;
  synthGain: GainNode;
  dryGain: GainNode;
  wetGain: GainNode;
  convolver: ConvolverNode;
  highpass?: BiquadFilterNode;
  lowMidEq?: BiquadFilterNode;
  presenceEq?: BiquadFilterNode;
  makeupGain?: GainNode;
  limiter?: DynamicsCompressorNode;
  irBuffers: Map<AcousticEnvironment, AudioBuffer>;
  activeEnvironment: AcousticEnvironment;
  moduleReady: Promise<void>;
  moduleLoaded: boolean;
  recordingsByVehicle: Map<string, RecordedEngineMixer>;
  activeVehicleId?: string;
  node?: AudioWorkletNode;
  clockOffsetSeconds?: number;
}

function applyListeningChain(audio: AudioGraph, mode: ListeningMode) {
  if (!audio.highpass || !audio.lowMidEq || !audio.presenceEq || !audio.makeupGain || !audio.limiter) return;
  const preset = getListeningModePreset(mode);
  const now = audio.context.currentTime;
  audio.highpass.frequency.setTargetAtTime(preset.highpassHz, now, 0.025);
  audio.lowMidEq.frequency.setTargetAtTime(preset.lowMidFreqHz, now, 0.025);
  audio.lowMidEq.Q.setTargetAtTime(preset.lowMidQ, now, 0.025);
  audio.lowMidEq.gain.setTargetAtTime(preset.lowMidGainDb, now, 0.025);
  audio.presenceEq.frequency.setTargetAtTime(preset.presenceFreqHz, now, 0.025);
  audio.presenceEq.Q.setTargetAtTime(preset.presenceQ, now, 0.025);
  audio.presenceEq.gain.setTargetAtTime(preset.presenceGainDb, now, 0.025);
  audio.makeupGain.gain.setTargetAtTime(preset.makeupGain, now, 0.025);
  audio.limiter.threshold.setTargetAtTime(preset.limiterThresholdDb, now, 0.025);
  audio.limiter.knee.setTargetAtTime(preset.limiterKneeDb, now, 0.025);
  audio.limiter.ratio.setTargetAtTime(preset.limiterRatio, now, 0.025);
}

function fade({ context, gain }: AudioGraph, target: number) {
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(target, now, 0.035);
}

function applyEnvironmentBus(audio: AudioGraph, environment: AcousticEnvironment) {
  const preset = getAcousticEnvironmentPreset(environment);
  let buffer = audio.irBuffers.get(environment);
  if (!buffer) {
    const [left, right] = generateEnvironmentIrSamples(environment, audio.context.sampleRate);
    buffer = audio.context.createBuffer(2, left.length, audio.context.sampleRate);
    buffer.getChannelData(0).set(left);
    buffer.getChannelData(1).set(right);
    audio.irBuffers.set(environment, buffer);
  }
  if (audio.activeEnvironment !== environment || audio.convolver.buffer !== buffer) {
    audio.convolver.buffer = buffer;
    audio.activeEnvironment = environment;
  }
  const now = audio.context.currentTime;
  audio.dryGain.gain.cancelScheduledValues(now);
  audio.wetGain.gain.cancelScheduledValues(now);
  audio.dryGain.gain.setTargetAtTime(preset.dryGain, now, 0.03);
  audio.wetGain.gain.setTargetAtTime(preset.wetGain, now, 0.03);
}

function buildProcessorOptions(vehicle: Vehicle) {
  return {
    ...vehicle.audio,
    exhaustOpeningRad: vehicle.audio.exhaustOpeningRad
      ?? (vehicle.geometry.rotary ? 130 : VALVE_EVENTS.exhaust.opensDegrees) * Math.PI / 180,
    supercharger: vehicle.supercharger,
    turbocharger: vehicle.turbocharger,
    twoStroke: vehicle.twoStroke,
    transmissionType: resolveTransmissionType(vehicle),
    rotaryIdleRpm: vehicle.geometry.rotary ? vehicle.physics.idleRpm : undefined,
    electricStarter: Boolean(vehicle.physics.electricDrive),
    gearWhineGain: gearWhineGainFor(vehicle),
    dryClutch: hasDryClutch(vehicle),
  };
}

function audioVehicleKey(vehicle: Vehicle): string {
  return vehicle.engineSourceId ? `${vehicle.id}/${vehicle.engineSourceId}` : vehicle.id;
}

export function useEngineAudio(
  vehicle: Vehicle,
  tuning: TuningProfile,
  showExhaust: boolean,
  acousticEnvironment: AcousticEnvironment = "open",
) {
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("muted");
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [listeningMode, setListeningMode] = useState<ListeningMode>("balanced");
  const [recordedKind, setRecordedKind] = useState<RecordingKind | null>(null);
  const activeRecording = useRef<RecordingKind | null>(null);
  const preferRecording = useRef(false);
  const graph = useRef<AudioGraph | null>(null);
  const activation = useRef<Promise<void> | null>(null);
  const requested = useRef(false);
  const userMuted = useRef(false);
  const volumeRef = useRef(DEFAULT_VOLUME);
  const listeningModeRef = useRef<ListeningMode>("balanced");
  const latestVehicle = useRef(vehicle);
  const latestState = useRef<{ state: SimulationState; timestampMs: number } | null>(null);
  const lastFlame = useRef({ strength: 0, elapsedMs: 0, durationMs: 150, lastReadMs: 0 });
  const silentAfterfire = useRef({ ...INITIAL_SILENT_AFTERFIRE });
  const showExhaustRef = useRef(showExhaust);
  const latestVoicing = useRef(tuning.voicing);
  const acousticEnvRef = useRef<AcousticEnvironment>(acousticEnvironment);
  const spatialFrame = useRef<SpatialAudioFrame>({ ...DEFAULT_SPATIAL_FRAME });

  const updateSpatialAudio = useCallback((frame: SpatialAudioFrame) => {
    spatialFrame.current = frame;
  }, []);

  const triggerFlame = useCallback((strength: number, rawDurationMs?: number) => {
    if (!showExhaustRef.current || document.hidden) return;
    const durationMs = Number.isFinite(rawDurationMs) ? Math.min(280, Math.max(155, 3.8 * (rawDurationMs as number))) : 210;
    lastFlame.current = {
      strength: Math.max(0, strength),
      elapsedMs: 0,
      durationMs,
      lastReadMs: performance.now(),
    };
  }, []);

  const readExhaustFlame = useCallback((advanceMs?: number) => {
    if (!latestState.current?.state.engineOn) {
      lastFlame.current.strength = 0;
      return 0;
    }
    const current = lastFlame.current;
    if (current.strength <= 0) return 0;
    const now = performance.now();
    const deltaMs = advanceMs !== undefined ? Math.max(0, advanceMs) : Math.max(0, now - current.lastReadMs);
    current.lastReadMs = now;
    current.elapsedMs += deltaMs;
    if (current.elapsedMs >= current.durationMs) {
      current.strength = 0;
      return 0;
    }
    const peak = Math.min(1, 0.30 + current.strength * 0.92);
    return peak * (1 - current.elapsedMs / current.durationMs) ** 1.22;
  }, []);

  const reportRecording = useCallback((kind: RecordingKind | null) => {
    if (activeRecording.current === kind) return;
    activeRecording.current = kind;
    setRecordedKind(kind);
  }, []);

  const attachVehicleNode = useCallback((audio: AudioGraph, nextVehicle: Vehicle) => {
    const key = audioVehicleKey(nextVehicle);
    if (audio.node) {
      audio.node.port.onmessage = null;
      audio.node.onprocessorerror = null;
      audio.node.disconnect();
      audio.node = undefined;
    }
    if (audio.activeVehicleId && audio.activeVehicleId !== key) {
      audio.recordingsByVehicle.get(audio.activeVehicleId)?.stop();
    }
    audio.activeVehicleId = key;
    audio.clockOffsetSeconds = undefined;

    const node = new AudioWorkletNode(audio.context, "engine-sound", {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: buildProcessorOptions(nextVehicle),
    });
    node.connect(audio.synthGain);
    node.port.onmessage = ({ data }) => {
      if (data?.type === "afterfire" && Number.isFinite(data.strength)) {
        triggerFlame(data.strength, data.durationMs);
      }
    };
    node.port.postMessage({ type: "tuning", voicing: latestVoicing.current });
    node.onprocessorerror = () => {
      if (graph.current !== audio) return;
      requested.current = false;
      graph.current = null;
      for (const mixer of audio.recordingsByVehicle.values()) mixer.stop();
      reportRecording(null);
      void audio.context.close().catch(() => {});
      setAudioStatus("unavailable");
    };
    audio.node = node;
  }, [reportRecording, triggerFlame]);

  useEffect(() => {
    latestVehicle.current = vehicle;
  }, [vehicle]);

  const powertrainKey = audioVehicleKey(vehicle);
  const processorKey = useMemo(() => JSON.stringify(buildProcessorOptions(vehicle)), [vehicle]);
  useEffect(() => {
    const current = latestVehicle.current;
    lastFlame.current = { strength: 0, elapsedMs: 0, durationMs: 150, lastReadMs: 0 };
    silentAfterfire.current = { ...INITIAL_SILENT_AFTERFIRE };
    latestState.current = null;
    reportRecording(null);
    const audio = graph.current;
    if (audio?.moduleLoaded && (audio.context.state as string) !== "closed") {
      attachVehicleNode(audio, current);
    }
  }, [attachVehicleNode, reportRecording, powertrainKey, processorKey]);

  useEffect(() => {
    latestVoicing.current = tuning.voicing;
    graph.current?.node?.port.postMessage({ type: "tuning", voicing: tuning.voicing });
  }, [tuning]);

  useEffect(() => {
    showExhaustRef.current = showExhaust;
    if (!showExhaust) {
      lastFlame.current.strength = 0;
      silentAfterfire.current = { ...INITIAL_SILENT_AFTERFIRE };
      spatialFrame.current = { ...DEFAULT_SPATIAL_FRAME };
    }
  }, [showExhaust]);

  useEffect(() => {
    acousticEnvRef.current = acousticEnvironment;
    const audio = graph.current;
    if (audio && (audio.context.state as string) !== "closed") {
      applyEnvironmentBus(audio, acousticEnvironment);
    }
  }, [acousticEnvironment]);

  const applyVolume = useCallback((nextVolume: number) => {
    if (!Number.isFinite(nextVolume)) return;
    const level = Math.min(100, Math.max(0, Math.round(nextVolume)));
    volumeRef.current = level;
    setVolume(level);
    const audio = graph.current;
    if (requested.current && audio?.node && audio.context.state === "running") fade(audio, level / 100);
  }, []);

  useEffect(() => {
    try {
      const savedVolume = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (savedVolume !== null) applyVolume(Number(savedVolume));
      const savedMode = localStorage.getItem(LISTENING_MODE_STORAGE_KEY);
      if (savedMode === "balanced" || savedMode === "phoneSpeaker" || savedMode === "headphones") {
        listeningModeRef.current = savedMode;
        setListeningMode(savedMode);
      }
    } catch {
      // The control still works in a browser that disallows storage.
    }
  }, [applyVolume]);

  function changeVolume(nextVolume: number) {
    applyVolume(nextVolume);
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(volumeRef.current));
    } catch {
      // Keep the current session's gain even when it cannot be saved.
    }
  }

  function changeListeningMode(nextMode: ListeningMode) {
    listeningModeRef.current = nextMode;
    setListeningMode(nextMode);
    const audio = graph.current;
    if (audio && (audio.context.state as string) !== "closed") {
      applyListeningChain(audio, nextMode);
    }
    try {
      localStorage.setItem(LISTENING_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage restrictions.
    }
  }

  const updateSilentExhaustFlame = useCallback((state: SimulationState, timestampMs: number) => {
    const tracker = silentAfterfire.current;
    if (!state.engineOn) {
      tracker.charge = 0;
      tracker.wasOpen = false;
      tracker.wasPoweredCut = false;
      tracker.pendingCount = 0;
      tracker.lastTimestampMs = timestampMs;
      return;
    }
    const seconds = tracker.lastTimestampMs > 0 ? Math.min(0.1, Math.max(0, (timestampMs - tracker.lastTimestampMs) / 1000)) : 1 / 120;
    tracker.lastTimestampMs = timestampMs;
    const rpm = rpmFromRadiansPerSecond(state.engineAngularVelocity);
    const open = state.throttle > 0.08;
    const upshifting = state.shift !== null && state.shift.fromGear > 0 && state.shift.targetGear > state.shift.fromGear;
    const poweredCut = upshifting && state.throttle >= 0.60 && state.shiftCut >= 0.50 && rpm >= 5000;
    const revMatching = state.revMatchThrottle > 0.04;
    const voicing = 0.66 + 0.38 * Math.min(1.5, Math.max(0.5, latestVoicing.current.harmonics));
    const { peakTorqueNm } = latestVehicle.current.physics;
    const ratio = getOverallRatio(latestVehicle.current, state.gear);
    const combustion = Math.min(1, Math.max(0, state.combustionTorqueNm / peakTorqueNm));
    const load = ratio ? Math.min(1, Math.abs(state.drivetrainTorqueNm) / (ratio * peakTorqueNm)) : 0;

    if (revMatching) {
      tracker.pendingCount = 0;
      tracker.charge *= Math.exp(-seconds / 0.055);
    } else if (open) {
      tracker.pendingCount = 0;
      if (poweredCut && !tracker.wasPoweredCut) {
        const strength = tracker.charge * voicing;
        if (strength > 0.20 && Math.random() < Math.min(0.86, 0.18 + 0.66 * strength)) {
          const impulse = Math.min(0.96, (0.42 + strength * 0.50) * (0.72 + Math.random() * 0.28));
          triggerFlame(impulse, Math.round(31 + 22 * impulse));
        }
      } else if ((state.launchActive && latestVehicle.current.turbocharger && Math.random() < 0.22)
        || (state.limiterCut && latestVoicing.current.harmonics > 1.2 && Math.random() < 0.12)) {
        triggerFlame(0.82 + Math.random() * 0.14, 54);
      }
      const heat = Math.min(1, Math.max(0, (rpm - 2600) / 5000)) * Math.min(1, Math.max(0, (state.throttle - 0.12) / 0.5));
      const target = heat * (0.64 + 0.23 * Math.sqrt(combustion) + 0.13 * load);
      const chargeTau = target >= tracker.charge ? 0.11 : 0.42;
      tracker.charge += (1 - Math.exp(-seconds / chargeTau)) * (target - tracker.charge);
    } else if (tracker.wasOpen) {
      const strength = tracker.charge * voicing;
      if (rpm > 3400 && strength > 0.14 && state.shiftCut < 0.15 && Math.random() < Math.min(0.89, 0.2 + 0.87 * strength)) {
        tracker.pendingCount = 1 + Number(Math.random() < strength * 0.55) + Number(Math.random() < strength * 0.19);
        tracker.nextPopInMs = 30 + Math.random() * 75;
        tracker.burstStrength = strength;
      }
      tracker.charge = 0;
    }

    if (rpm < 2500) tracker.pendingCount = 0;
    if (tracker.pendingCount > 0) {
      tracker.nextPopInMs -= seconds * 1000;
      if (tracker.nextPopInMs <= 0) {
        tracker.pendingCount -= 1;
        tracker.nextPopInMs = 75 + Math.random() * 125;
        const impulse = Math.min(0.96, (0.42 + tracker.burstStrength * 0.52) * (0.72 + Math.random() * 0.28));
        tracker.burstStrength *= 0.74;
        triggerFlame(impulse, Math.round(46 + 22 * impulse));
      }
    }
    tracker.wasOpen = open && !revMatching;
    tracker.wasPoweredCut = poweredCut;
  }, [triggerFlame]);

  const sendAudioState = useCallback((state: SimulationState, timestampMs = performance.now()) => {
    latestState.current = { state, timestampMs };
    const audio = graph.current;
    const audibleRunning = requested.current && Boolean(audio?.node) && audio?.context.state === "running";
    if (!audibleRunning) {
      if (showExhaustRef.current) updateSilentExhaustFlame(state, timestampMs);
      return;
    }
    if (!audio?.node) return;

    const observedOffset = audio.context.currentTime - performance.now() / 1000;
    const previousOffset = audio.clockOffsetSeconds ?? observedOffset;
    // The audio clock is quantized to render blocks. Keep that jitter out of the physics timestamps.
    const clockError = observedOffset - previousOffset;
    if (Math.abs(clockError) > 0.075) {
      audio.clockOffsetSeconds = observedOffset;
      audio.node.port.postMessage({ type: "reset-clock" });
    } else {
      audio.clockOffsetSeconds = previousOffset + Math.min(0.004, Math.max(-0.004, clockError)) * 0.015;
    }
    const currentVehicle = latestVehicle.current;
    const ratio = getOverallRatio(currentVehicle, state.gear);
    const { peakTorqueNm } = currentVehicle.physics;
    const mixer = audio.recordingsByVehicle.get(audioVehicleKey(currentVehicle));
    if (mixer) reportRecording(mixer.update(state, requested.current && preferRecording.current));
    else reportRecording(null);

    const spatial = showExhaustRef.current ? spatialFrame.current : DEFAULT_SPATIAL_FRAME;
    const flyby = spatial.flybyActive ? computeFlybyTelemetry(spatial.flybyPositionM, state.vehicleSpeed) : null;

    audio.node.port.postMessage({
      type: "state",
      angleRad: state.crankAngleRad,
      angularVelocity: state.engineAngularVelocity,
      superchargerAngularVelocity: state.superchargerAngularVelocity,
      turboBoostBar: state.turboBoostBar,
      turboRelease: state.turboRelease,
      revMatchThrottle: state.revMatchThrottle,
      vtecEngagement: Math.max(state.vtecEngagement, state.vvaEngagement * 0.72),
      limiterCut: state.limiterCut,
      launchActive: state.launchActive,
      tcsCut: state.tcsCut,
      nosInjecting: state.nosInjecting,
      rearLockChirp: state.rearLockChirp,
      starter: state.starter,
      motorAngularVelocity: state.motorAngularVelocity,
      motorLoad: state.motorLoad,
      throttle: state.throttle,
      combustion: Math.min(1, state.combustionTorqueNm / peakTorqueNm),
      shiftCut: state.shiftCut,
      upshifting: state.shift !== null && state.shift.fromGear > 0 && state.shift.targetGear > state.shift.fromGear,
      load: ratio ? Math.min(1, Math.abs(state.drivetrainTorqueNm) / (ratio * peakTorqueNm)) : 0,
      vehicleSpeed: state.vehicleSpeed,
      gear: state.gear,
      cameraFrontRear: flyby ? flyby.frontRearAspect : spatial.cameraFrontRear,
      stereoPan: flyby ? flyby.stereoPan : spatial.stereoPan,
      flybyActive: Boolean(flyby),
      flybyDelaySeconds: flyby?.propagationDelaySeconds ?? 0.015,
      flybyGain: flyby?.distanceGain ?? 1,
      flybyAirBrightness: flyby?.airBrightness ?? 1,
      passWhoosh: flyby?.passWhoosh ?? 0,
      engineOn: state.engineOn,
      contextTime: timestampMs / 1000 + audio.clockOffsetSeconds,
    });
  }, [reportRecording, updateSilentExhaustFlame]);

  useEffect(() => {
    function handleVisibility() {
      if (!document.hidden) return;
      lastFlame.current.strength = 0;
      silentAfterfire.current = { ...INITIAL_SILENT_AFTERFIRE };
      const audio = graph.current;
      if (!audio || !requested.current) return;
      requested.current = false;
      for (const mixer of audio.recordingsByVehicle.values()) mixer.stop();
      reportRecording(null);
      fade(audio, 0);
      setAudioStatus("paused");
    }

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      requested.current = false;
      const audio = graph.current;
      graph.current = null;
      if (audio) {
        for (const mixer of audio.recordingsByVehicle.values()) mixer.stop();
        audio.context.onstatechange = null;
        void audio.context.close().catch(() => {});
      }
    };
  }, [reportRecording]);

  function toggleAudio() {
    const audio = graph.current;
    if (requested.current) {
      userMuted.current = true;
      requested.current = false;
      if (audio) {
        for (const mixer of audio.recordingsByVehicle.values()) mixer.stop();
        fade(audio, 0);
      }
      reportRecording(null);
      setAudioStatus("muted");
      return;
    }
    userMuted.current = false;
    void requestAudibleAudio();
  }

  function requestAudibleAudio() {
    requested.current = true;
    setAudioStatus("starting");
    return requestActivation();
  }

  function startIgnitionAudio() {
    if (activation.current && requested.current) return activation.current;
    if (!requested.current && !userMuted.current) return requestAudibleAudio();
    if (requested.current && graph.current && (graph.current.context.state as string) !== "running") {
      return requestActivation();
    }
  }

  function requestActivation() {
    activation.current ??= activateAudio().finally(() => { activation.current = null; });
    return activation.current;
  }

  function createAudioGraph() {
    const AudioContextClass = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) throw new Error("這個瀏覽器目前無法播放引擎音訊。");
    const context = new AudioContextClass({ latencyHint: "interactive" });
    if (!context.audioWorklet) {
      void context.close().catch(() => {});
      throw new Error("這個瀏覽器目前無法混合實錄與引擎音訊。");
    }
    const gain = context.createGain();
    gain.gain.value = 0;
    let highpass: BiquadFilterNode | undefined;
    let lowMidEq: BiquadFilterNode | undefined;
    let presenceEq: BiquadFilterNode | undefined;
    let makeupGain: GainNode | undefined;
    let limiter: DynamicsCompressorNode | undefined;
    if (typeof context.createBiquadFilter === "function" && typeof context.createDynamicsCompressor === "function") {
      highpass = context.createBiquadFilter();
      highpass.type = "highpass";
      lowMidEq = context.createBiquadFilter();
      lowMidEq.type = "peaking";
      presenceEq = context.createBiquadFilter();
      presenceEq.type = "peaking";
      makeupGain = context.createGain();
      limiter = context.createDynamicsCompressor();
      limiter.attack.value = 0.002;
      limiter.release.value = 0.055;
      gain.connect(highpass);
      highpass.connect(lowMidEq);
      lowMidEq.connect(presenceEq);
      presenceEq.connect(makeupGain);
      makeupGain.connect(limiter);
      limiter.connect(context.destination);
    } else {
      gain.connect(context.destination);
    }
    const synthGain = context.createGain();
    const dryGain = context.createGain();
    const wetGain = context.createGain();
    const convolver = context.createConvolver();
    convolver.normalize = false;
    synthGain.connect(dryGain);
    dryGain.connect(gain);
    synthGain.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(gain);
    const created: AudioGraph = {
      context,
      gain,
      synthGain,
      dryGain,
      wetGain,
      convolver,
      highpass,
      lowMidEq,
      presenceEq,
      makeupGain,
      limiter,
      irBuffers: new Map(),
      activeEnvironment: acousticEnvRef.current,
      moduleLoaded: false,
      recordingsByVehicle: new Map(),
      moduleReady: context.audioWorklet.addModule(offlineAssetUrl("/engine-sound-processor.js")).then(() => {
        created.moduleLoaded = true;
      }),
    };
    applyEnvironmentBus(created, acousticEnvRef.current);
    applyListeningChain(created, listeningModeRef.current);
    // Import can initialize a suspended context before the user enables playback.
    void created.moduleReady.catch(() => {});
    graph.current = created;
    context.onstatechange = () => {
      if (graph.current !== created || !created.node || !requested.current) return;
      if ((context.state as string) === "running") return;
      requested.current = false;
      for (const mixer of created.recordingsByVehicle.values()) mixer.stop();
      reportRecording(null);
      fade(created, 0);
      setAudioStatus("paused");
    };
    return created;
  }

  async function loadRecording(kind: RecordingKind, file: File, referenceRpm?: number) {
    const audio = graph.current ?? createAudioGraph();
    const id = audioVehicleKey(latestVehicle.current);
    let mixer = audio.recordingsByVehicle.get(id);
    if (!mixer) {
      mixer = new RecordedEngineMixer(audio.context, audio.synthGain, audio.gain);
      audio.recordingsByVehicle.set(id, mixer);
    }
    await mixer.load(kind, file, referenceRpm);
  }

  function removeRecording(kind: RecordingKind) {
    graph.current?.recordingsByVehicle.get(audioVehicleKey(latestVehicle.current))?.remove(kind);
  }

  function selectRecording(preferred: boolean) {
    preferRecording.current = preferred;
    if (!preferred) {
      const audio = graph.current;
      if (audio) for (const mixer of audio.recordingsByVehicle.values()) mixer.stop();
      reportRecording(null);
    }
  }

  async function activateAudio() {
    let audio = graph.current;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      audio ??= createAudioGraph();

      // Call resume on the same user activation, before awaiting the module or any other work.
      const wasSuspended = (audio.context.state as string) !== "running";
      const ready = Promise.all([audio.moduleReady, audio.context.resume()]);
      const timeoutReached = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Audio activation timed out")), 2500);
      });
      await Promise.race([ready, timeoutReached]);
      if (graph.current !== audio) return;

      if (!audio.node || audio.activeVehicleId !== audioVehicleKey(latestVehicle.current)) {
        attachVehicleNode(audio, latestVehicle.current);
      } else if (wasSuspended) {
        audio.clockOffsetSeconds = undefined;
        audio.node.port.postMessage({ type: "reset-clock" });
      }
      const latest = latestState.current;
      if (latest && performance.now() - latest.timestampMs < 80) sendAudioState(latest.state, latest.timestampMs);
      fade(audio, requested.current ? volumeRef.current / 100 : 0);
      if (requested.current) setAudioStatus("enabled");
    } catch {
      if (graph.current !== audio || (audio?.node && (audio.context.state as string) === "running")) return;
      requested.current = false;
      graph.current = null;
      if (audio) {
        for (const mixer of audio.recordingsByVehicle.values()) mixer.stop();
        void audio.context.close().catch(() => {});
      }
      reportRecording(null);
      setAudioStatus("unavailable");
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    audioStatus, volume, changeVolume, listeningMode, changeListeningMode,
    sendAudioState, updateSpatialAudio, toggleAudio, startIgnitionAudio,
    readExhaustFlame, recordedKind, selectRecording, loadRecording, removeRecording,
  };
}
