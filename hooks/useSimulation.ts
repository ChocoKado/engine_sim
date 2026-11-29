import { useCallback, useEffect, useRef, useState } from "react";
import type { Vehicle } from "../data/vehicles";
import {
  advanceSimulation,
  createSimulationState,
  FIXED_STEP_SECONDS,
  INITIAL_SIMULATION_INPUT,
  PIT_SPEED_LIMIT_KMH,
  stepSimulation,
} from "../lib/simulation";
import type { SimulationInput, SimulationState } from "../lib/simulation";
import { stepReplayTick, TelemetryRecorder } from "../lib/telemetry-recorder";
import type { TelemetryRun } from "../lib/telemetry-recorder";
import { computeTrackPilotStep, INITIAL_TRACK_PILOT, TRACK_CIRCUITS } from "../lib/track-circuit";
import type { TrackCircuit, TrackPilotTelemetry } from "../lib/track-circuit";
import { enqueueShift } from "../lib/transmission";

const READOUT_INTERVAL_MS = 50;
const MAX_FRAME_SECONDS = 0.1;

export type ReplayStatus = "idle" | "recording" | "replaying";

export function useSimulation(
  vehicle: Vehicle,
  onFrame: (state: SimulationState, timestampMs: number) => void,
  rotaryLope = false,
  launchControl = false,
  advancedTraction = false,
  tcsEnabled = true,
  burnoutMode = false,
) {
  const [snapshot, setSnapshot] = useState(() => createSimulationState(vehicle));
  const state = useRef(snapshot);
  const input = useRef<SimulationInput>({
    ...INITIAL_SIMULATION_INPUT,
    shiftMode: snapshot.shiftMode,
    rotaryLope,
    launchControl,
    advancedTraction,
    tcsEnabled,
    burnoutMode,
  });
  const [pedalReset, setPedalReset] = useState(0);
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>("idle");
  const [recordedRuns, setRecordedRuns] = useState<Partial<Record<string, TelemetryRun>>>({});
  const [trackPilot, setTrackPilot] = useState<TrackPilotTelemetry>(INITIAL_TRACK_PILOT);
  const trackPilotRef = useRef<TrackPilotTelemetry & { shiftCooldown: number }>({
    ...INITIAL_TRACK_PILOT,
    shiftCooldown: 0,
  });
  const recorder = useRef(new TelemetryRecorder());
  const replayCursor = useRef<{ run: TelemetryRun; index: number } | null>(null);
  const readState = useCallback(() => state.current, []);

  const stopReplayOrRecording = useCallback(() => {
    if (recorder.current.isRecording) recorder.current.cancel();
    if (replayCursor.current) replayCursor.current = null;
    if (trackPilotRef.current.active) {
      trackPilotRef.current = { ...trackPilotRef.current, active: false };
      setTrackPilot((prev) => ({ ...prev, active: false }));
    }
    setReplayStatus("idle");
  }, []);

  useEffect(() => {
    input.current = { ...input.current, rotaryLope, launchControl, advancedTraction, tcsEnabled, burnoutMode };
  }, [rotaryLope, launchControl, advancedTraction, tcsEnabled, burnoutMode]);

  useEffect(() => {
    if (state.current.vehicleId !== vehicle.id) {
      stopReplayOrRecording();
      const initial = createSimulationState(vehicle);
      state.current = initial;
      input.current = {
        ...INITIAL_SIMULATION_INPUT,
        shiftMode: initial.shiftMode,
        rotaryLope: input.current.rotaryLope,
        launchControl: input.current.launchControl,
        advancedTraction: input.current.advancedTraction,
        tcsEnabled: input.current.tcsEnabled,
        burnoutMode: input.current.burnoutMode,
      };
      trackPilotRef.current = {
        ...INITIAL_TRACK_PILOT,
        circuitId: trackPilotRef.current.circuitId,
        shiftCooldown: 0,
      };
      setTrackPilot({ ...INITIAL_TRACK_PILOT, circuitId: trackPilotRef.current.circuitId });
      setSnapshot(initial);
      setPedalReset((version) => version + 1);
    }

    let frameId = 0;
    let previousFrame: number | undefined;
    let remainderSeconds = 0;
    let lastPublished = 0;

    function update(timestamp: number) {
      if (document.hidden) return;

      if (previousFrame !== undefined) {
        const elapsedSeconds = Math.max(0, Math.min(MAX_FRAME_SECONDS, (timestamp - previousFrame) / 1000));
        const previousState = state.current;
        const activeReplay = replayCursor.current;
        const recording = recorder.current.isRecording;
        const pilot = trackPilotRef.current;

        if (activeReplay) {
          const accumulated = remainderSeconds + elapsedSeconds;
          const steps = Math.floor((accumulated + 1e-12) / FIXED_STEP_SECONDS);
          remainderSeconds = Math.max(0, accumulated - steps * FIXED_STEP_SECONDS);
          let current = previousState;
          for (let step = 0; step < steps; step += 1) {
            const tick = activeReplay.run.ticks[activeReplay.index];
            if (!tick) {
              replayCursor.current = null;
              input.current = {
                ...input.current,
                engineOn: current.powerOn,
                shiftMode: current.shiftMode,
                throttle: 0,
                brake: 0,
                pitReturn: false,
              };
              setPedalReset((version) => version + 1);
              setReplayStatus("idle");
              break;
            }
            current = stepReplayTick(current, tick, vehicle);
            activeReplay.index += 1;
          }
          state.current = current;
        } else if (pilot.active) {
          const circuit = TRACK_CIRCUITS.find((c) => c.id === pilot.circuitId) ?? TRACK_CIRCUITS[0];
          const accumulated = remainderSeconds + elapsedSeconds;
          const steps = Math.floor((accumulated + 1e-12) / FIXED_STEP_SECONDS);
          remainderSeconds = Math.max(0, accumulated - steps * FIXED_STEP_SECONDS);
          let current = previousState;
          let lapDist = pilot.lapDistanceM;
          let lapTime = pilot.currentLapSeconds;
          let lapNum = pilot.lapNumber;
          let lastLap = pilot.lastLapSeconds;
          let bestLap = pilot.bestLapSeconds;
          let cooldown = pilot.shiftCooldown;
          let zoneName = pilot.zoneName;

          for (let step = 0; step < steps; step += 1) {
            if (current.pitZone === "box" || current.pitZone === "exit") {
              current = { ...current, pitZone: "track", pitDistanceM: 0 };
            }
            cooldown = Math.max(0, cooldown - FIXED_STEP_SECONDS);
            const cmd = computeTrackPilotStep(circuit, lapDist, vehicle, current, cooldown);
            zoneName = cmd.zoneName;
            if (cmd.shiftDirection !== 0) {
              current = enqueueShift({ ...current, shiftMode: "MT" }, cmd.shiftDirection);
              cooldown = cmd.shiftDirection < 0 ? 0.22 : 0.16;
            }
            const stepInput: SimulationInput = {
              ...input.current,
              engineOn: true,
              shiftMode: "MT",
              throttle: cmd.throttle,
              brake: cmd.brake,
              launchControl: false,
              burnoutMode: false,
            };
            const prevSpeed = current.vehicleSpeed;
            current = stepSimulation(current, stepInput, vehicle);
            const distAdvance = (prevSpeed + current.vehicleSpeed) * 0.5 * FIXED_STEP_SECONDS;
            const prevMod = lapDist % circuit.lengthM;
            lapDist += distAdvance;
            lapTime += FIXED_STEP_SECONDS;
            if (prevMod + distAdvance >= circuit.lengthM && lapTime > 12) {
              lastLap = lapTime;
              bestLap = bestLap === null ? lapTime : Math.min(bestLap, lapTime);
              lapTime = 0;
              lapNum += 1;
            }
            if (recording) {
              const stillRec = recorder.current.recordStep(stepInput, current);
              if (!stillRec) {
                const finished = recorder.current.stop(current);
                if (finished) setRecordedRuns((prev) => ({ ...prev, [vehicle.id]: finished }));
                setReplayStatus("idle");
              }
            }
          }
          trackPilotRef.current = {
            active: true,
            circuitId: pilot.circuitId,
            lapNumber: lapNum,
            lapDistanceM: lapDist,
            currentLapSeconds: lapTime,
            lastLapSeconds: lastLap,
            bestLapSeconds: bestLap,
            zoneName,
            shiftCooldown: cooldown,
          };
          state.current = current;
        } else if (recording) {
          const accumulated = remainderSeconds + elapsedSeconds;
          const steps = Math.floor((accumulated + 1e-12) / FIXED_STEP_SECONDS);
          remainderSeconds = Math.max(0, accumulated - steps * FIXED_STEP_SECONDS);
          let current = previousState;
          for (let step = 0; step < steps; step += 1) {
            const stepInput = input.current;
            current = stepSimulation(current, stepInput, vehicle);
            const stillRecording = recorder.current.recordStep(stepInput, current);
            if (!stillRecording) {
              const finished = recorder.current.stop(current);
              if (finished) setRecordedRuns((prev) => ({ ...prev, [vehicle.id]: finished }));
              setReplayStatus("idle");
              break;
            }
          }
          state.current = current;
        } else {
          const next = advanceSimulation(previousState, input.current, vehicle, elapsedSeconds, remainderSeconds);
          state.current = next.state;
          remainderSeconds = next.remainderSeconds;
        }

        const nextState = state.current;
        if (!replayCursor.current && nextState.pitZone !== previousState.pitZone) {
          if (nextState.pitZone === "box") {
            input.current = { ...input.current, engineOn: false, throttle: 0, brake: 0, pitReturn: false };
            setPedalReset((version) => version + 1);
          } else {
            input.current = { ...input.current, pitReturn: false };
          }
        }
        if (nextState !== previousState) onFrame(nextState, timestamp - remainderSeconds * 1000);

        const commandApplied = nextState.gear !== previousState.gear ||
          nextState.enginePhase !== previousState.enginePhase ||
          nextState.pitZone !== previousState.pitZone ||
          nextState.shiftMode !== previousState.shiftMode ||
          nextState.shift?.phase !== previousState.shift?.phase ||
          nextState.engineFailed !== previousState.engineFailed;
        if (nextState !== previousState && (commandApplied || timestamp - lastPublished >= READOUT_INTERVAL_MS)) {
          setSnapshot(nextState);
          if (trackPilotRef.current.active) {
            const { shiftCooldown: _sc, ...telemetry } = trackPilotRef.current;
            setTrackPilot(telemetry);
          }
          lastPublished = timestamp;
        }
      }

      previousFrame = timestamp;
      frameId = requestAnimationFrame(update);
    }

    function syncVisibility() {
      cancelAnimationFrame(frameId);
      previousFrame = undefined;
      remainderSeconds = 0;
      if (!document.hidden) frameId = requestAnimationFrame(update);
    }

    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      cancelAnimationFrame(frameId);
    };
  }, [vehicle, onFrame, stopReplayOrRecording]);

  const setPedal = useCallback((pedal: "brake" | "throttle", opening: number) => {
    const value = Number.isFinite(opening) ? Math.min(1, Math.max(0, opening)) : 0;
    if ((replayCursor.current || trackPilotRef.current.active) && value > 0) {
      replayCursor.current = null;
      if (trackPilotRef.current.active) {
        trackPilotRef.current = { ...trackPilotRef.current, active: false };
        setTrackPilot((prev) => ({ ...prev, active: false }));
      }
      setReplayStatus("idle");
    }
    if (input.current[pedal] !== value) input.current = { ...input.current, [pedal]: value };
  }, []);

  function selectTrackCircuit(circuitId: TrackCircuit["id"]) {
    const circuit = TRACK_CIRCUITS.find((c) => c.id === circuitId) ?? TRACK_CIRCUITS[0];
    const resetPilot = {
      ...INITIAL_TRACK_PILOT,
      active: trackPilotRef.current.active,
      circuitId: circuit.id,
      zoneName: circuit.zones[0].name,
      shiftCooldown: 0,
    };
    trackPilotRef.current = resetPilot;
    const { shiftCooldown: _sc, ...telemetry } = resetPilot;
    setTrackPilot(telemetry);
  }

  function toggleTrackPilot() {
    if (replayCursor.current) {
      replayCursor.current = null;
      setReplayStatus("idle");
    }
    const nextActive = !trackPilotRef.current.active;
    const circuit = TRACK_CIRCUITS.find((c) => c.id === trackPilotRef.current.circuitId) ?? TRACK_CIRCUITS[0];
    if (nextActive) {
      if (!state.current.engineOn) {
        state.current = {
          ...state.current,
          powerOn: true,
          enginePhase: "running",
          engineOn: true,
          engineWarmth: Math.max(0.85, state.current.engineWarmth),
          gear: Math.max(1, state.current.gear),
          pitZone: state.current.pitZone ? "track" : null,
        };
      }
      input.current = { ...input.current, engineOn: true };
    } else {
      input.current = { ...input.current, throttle: 0, brake: 0 };
      setPedalReset((version) => version + 1);
    }
    const updated = {
      ...trackPilotRef.current,
      active: nextActive,
      zoneName: nextActive ? trackPilotRef.current.zoneName : circuit.zones[0].name,
      shiftCooldown: 0,
    };
    trackPilotRef.current = updated;
    const { shiftCooldown: _sc, ...telemetry } = updated;
    setTrackPilot(telemetry);
  }

  function shift(direction: -1 | 1) {
    if (replayCursor.current) return;
    if (input.current.shiftMode === "MT") {
      const beforeLen = state.current.shiftQueue.length;
      state.current = enqueueShift(state.current, direction);
      if (state.current.shiftQueue.length > beforeLen) recorder.current.recordShift(direction);
    }
  }

  function setShiftMode(shiftMode: SimulationInput["shiftMode"]) {
    if (replayCursor.current) return;
    input.current = { ...input.current, shiftMode };
  }

  function setRoadSpeedLimitDisabled(roadSpeedLimitDisabled: boolean) {
    if (replayCursor.current) return;
    input.current = { ...input.current, roadSpeedLimitDisabled };
  }

  function toggleEngine() {
    if (replayCursor.current) {
      replayCursor.current = null;
      setReplayStatus("idle");
    }
    const current = input.current;
    input.current = { ...current, engineOn: !current.engineOn, throttle: 0, brake: 0 };
    setPedalReset((version) => version + 1);
  }

  function requestPitReturn() {
    if (replayCursor.current) return;
    if (state.current.pitZone !== "track" || state.current.vehicleSpeed * 3.6 > PIT_SPEED_LIMIT_KMH) return;
    input.current = { ...input.current, throttle: 0, pitReturn: true };
    setPedalReset((version) => version + 1);
  }

  function resetSimulation() {
    stopReplayOrRecording();
    const { roadSpeedLimitDisabled, rotaryLope: rl, launchControl: lc, advancedTraction: at, tcsEnabled: tcs } = input.current;
    const initial = { ...createSimulationState(vehicle), roadSpeedLimitDisabled };
    state.current = initial;
    input.current = {
      ...INITIAL_SIMULATION_INPUT,
      shiftMode: initial.shiftMode,
      roadSpeedLimitDisabled,
      rotaryLope: rl,
      launchControl: lc,
      advancedTraction: at,
      tcsEnabled: tcs,
      burnoutMode: false,
    };
    setSnapshot(initial);
    setPedalReset((version) => version + 1);
  }

  function toggleRunRecording() {
    if (replayCursor.current) {
      replayCursor.current = null;
      setReplayStatus("idle");
      return;
    }
    if (recorder.current.isRecording) {
      const finished = recorder.current.stop(state.current);
      if (finished) setRecordedRuns((prev) => ({ ...prev, [vehicle.id]: finished }));
      setReplayStatus("idle");
      return;
    }
    recorder.current.start(vehicle, state.current);
    setReplayStatus("recording");
  }

  function toggleRunReplay() {
    if (replayCursor.current) {
      replayCursor.current = null;
      input.current = { ...input.current, throttle: 0, brake: 0 };
      setPedalReset((version) => version + 1);
      setReplayStatus("idle");
      return;
    }
    const run = recordedRuns[vehicle.id];
    if (!run || run.ticks.length === 0) return;
    if (recorder.current.isRecording) recorder.current.cancel();
    state.current = run.initialState;
    setSnapshot(run.initialState);
    setPedalReset((version) => version + 1);
    replayCursor.current = { run, index: 0 };
    setReplayStatus("replaying");
  }

  const activeRecordedRun = recordedRuns[vehicle.id] ?? null;

  return {
    snapshot, readState, pedalReset, setPedal, shift, setShiftMode, setRoadSpeedLimitDisabled,
    toggleEngine, requestPitReturn, resetSimulation,
    replayStatus, activeRecordedRun, toggleRunRecording, toggleRunReplay,
    trackPilot, selectTrackCircuit, toggleTrackPilot,
  };
}
