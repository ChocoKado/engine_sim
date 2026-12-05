import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Vehicle } from "../data/vehicles";
import { createSimulationState, FIXED_STEP_SECONDS, matchesPowertrain } from "../lib/simulation";
import type { SimulationInput, SimulationState } from "../lib/simulation";
import { SimulationSession } from "../lib/simulation-session";
import type { ReplayStatus, SimulationCommand, SimulationUpdate } from "../lib/simulation-session";
import type { SimulationWorkerRequest } from "../lib/simulation-worker-protocol";
import type { TelemetryRun } from "../lib/telemetry-recorder";
import { INITIAL_TRACK_PILOT } from "../lib/track-circuit";
import type { TrackCircuit } from "../lib/track-circuit";
import { loadEngineServiceWear, saveEngineServiceWear } from "../lib/drag-conditions";
import type { CompletedDrag } from "../lib/drag-recording";

export type { ReplayStatus } from "../lib/simulation-session";

const READOUT_INTERVAL_MS = 50;
const WORKER_START_TIMEOUT_MS = 5000;

export function useSimulation(
  vehicle: Vehicle,
  onFrame: (state: SimulationState, timestampMs: number) => void,
  rotaryLope = false,
  launchControl = false,
  advancedTraction = false,
  tcsEnabled = true,
  burnoutMode = false,
  wetSurface = false,
  nosShotPs = 0,
  manualBlipChallenge = false,
  configurationKey = "stock",
  dragThermals = false,
  durabilityStrength = 0,
) {
  const [serviceSeed, setServiceSeed] = useState<{ id: string; wear: number }>();
  const wearSeed = serviceSeed?.id === vehicle.id ? serviceSeed.wear : undefined;
  const configuration = useMemo(() => ({
    vehicle,
    configurationKey,
    settings: {
      rotaryLope, launchControl, advancedTraction, tcsEnabled, burnoutMode, wetSurface, nosShotPs, manualBlipChallenge,
      dragThermals, durabilityStrength, serviceWearSeed: wearSeed,
    },
  }), [vehicle, configurationKey, rotaryLope, launchControl, advancedTraction, tcsEnabled, burnoutMode, wetSurface, nosShotPs, manualBlipChallenge,
    dragThermals, durabilityStrength, wearSeed]);
  const latestConfiguration = useRef(configuration);
  const [snapshot, setSnapshot] = useState(() => createSimulationState(vehicle));
  const state = useRef(snapshot);
  const [pedalReset, setPedalReset] = useState(0);
  const [nosActive, setNosActiveSnapshot] = useState(false);
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>("idle");
  const [activeRecordedRun, setActiveRecordedRun] = useState<TelemetryRun | null>(null);
  const [completedDrag, setCompletedDrag] = useState<CompletedDrag | null>(null);
  const lastStoredWear = useRef(new Map<string, number>());
  const [trackPilot, setTrackPilot] = useState(INITIAL_TRACK_PILOT);
  const dispatchRef = useRef<((command: SimulationCommand) => void) | null>(null);
  const pendingDrag = useRef(new Map<number, (ready: boolean) => void>());
  const nextRequestId = useRef(0);
  const dragLaunchTimestamp = useRef<number | null>(null);
  const onFrameRef = useRef(onFrame);
  const readState = useCallback(() => state.current, []);
  const readDragLaunchTimestamp = useCallback(() => dragLaunchTimestamp.current, []);
  const dispatch = useCallback((command: SimulationCommand) => dispatchRef.current?.(command), []);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  useEffect(() => {
    const wear = loadEngineServiceWear(vehicle.id);
    lastStoredWear.current.set(vehicle.id, wear);
    setServiceSeed({ id: vehicle.id, wear });
  }, [vehicle.id]);

  useEffect(() => {
    const initialConfiguration = latestConfiguration.current;
    const queued: SimulationCommand[] = [];
    let worker: Worker | undefined;
    let fallback: SimulationSession | undefined;
    let startupTimer: ReturnType<typeof setTimeout> | undefined;
    let fallbackTimer: ReturnType<typeof setInterval> | undefined;
    let workerReady = false;
    let lastTimestamp: number | undefined;
    let lastPublished = -Infinity;
    let lastCircuit = INITIAL_TRACK_PILOT.circuitId;
    let lastPilotActive = false;

    function discardPendingDrag() {
      for (const resolve of pendingDrag.current.values()) resolve(false);
      pendingDrag.current.clear();
    }

    function receive(update: SimulationUpdate) {
      if (update.prepared) {
        const { requestId, ready } = update.prepared;
        pendingDrag.current.get(requestId)?.(ready && matchesPowertrain(update.state, latestConfiguration.current.vehicle));
        pendingDrag.current.delete(requestId);
      }
      const next = update.state;
      if (!matchesPowertrain(next, latestConfiguration.current.vehicle)) return;

      const previous = state.current;
      state.current = next;
      dragLaunchTimestamp.current = update.dragLaunchTimestamp;
      setPedalReset(update.pedalReset);
      setNosActiveSnapshot(update.nosActive);
      setReplayStatus(update.replayStatus);
      if (update.activeRecordedRun !== undefined) setActiveRecordedRun(update.activeRecordedRun);
      if (update.completedDrag !== undefined) setCompletedDrag(update.completedDrag);
      if (update.replayStatus !== "replaying") {
        const wear = Math.floor(next.engineServiceWear * 100) / 100;
        if (wear > (lastStoredWear.current.get(next.vehicleId) ?? 0)) {
          lastStoredWear.current.set(next.vehicleId, wear);
          saveEngineServiceWear(next.vehicleId, wear);
        }
      }

      const stateChanged = next.vehicleId !== previous.vehicleId
        || next.engineSourceId !== previous.engineSourceId
        || next.gear !== previous.gear
        || next.enginePhase !== previous.enginePhase
        || next.pitZone !== previous.pitZone
        || next.shiftMode !== previous.shiftMode
        || next.shift?.phase !== previous.shift?.phase
        || next.engineFailed !== previous.engineFailed;
      if (lastTimestamp !== update.timestampMs || stateChanged) {
        onFrameRef.current(next, update.timestampMs);
        lastTimestamp = update.timestampMs;
      }

      const pilotChanged = lastPilotActive !== update.trackPilot.active || lastCircuit !== update.trackPilot.circuitId;
      const now = performance.now();
      if (stateChanged || pilotChanged || update.prepared || now - lastPublished >= READOUT_INTERVAL_MS) {
        setSnapshot(next);
        if (pilotChanged || update.trackPilot.active) setTrackPilot(update.trackPilot);
        lastPublished = now;
        lastPilotActive = update.trackPilot.active;
        lastCircuit = update.trackPilot.circuitId;
      }
    }

    function tickFallback() {
      if (!fallback) return;
      const timestamp = performance.now();
      fallback.advance(timestamp);
      receive(fallback.readUpdate(timestamp));
    }

    function setFallbackClock(visible: boolean) {
      clearInterval(fallbackTimer);
      if (visible) fallbackTimer = setInterval(tickFallback, 2 * FIXED_STEP_SECONDS * 1000);
    }

    function dispatchFallback(command: SimulationCommand) {
      if (!fallback) return;
      const timestamp = performance.now();
      fallback.dispatch(command, timestamp);
      if (command.type === "visibility") setFallbackClock(command.visible);
      if (command.type !== "pedal") receive(fallback.readUpdate(timestamp));
    }

    function startFallback() {
      clearTimeout(startupTimer);
      worker?.terminate();
      worker = undefined;
      if (workerReady) discardPendingDrag();
      const start = workerReady ? latestConfiguration.current : initialConfiguration;
      const previous = matchesPowertrain(state.current, start.vehicle) ? state.current : undefined;
      fallback = new SimulationSession(start.vehicle, start.configurationKey, start.settings, previous);
      dispatchFallback({ type: "visibility", visible: !document.hidden });
      for (const command of queued.splice(0)) dispatchFallback(command);
    }

    dispatchRef.current = (command) => {
      if (worker?.onmessage && workerReady) {
        worker.postMessage({ type: "command", command } satisfies SimulationWorkerRequest);
      } else if (worker) {
        queued.push(command);
      } else {
        dispatchFallback(command);
      }
    };

    try {
      const physicsWorker = new Worker(new URL("../workers/simulation.worker.ts", import.meta.url), {
        type: "module",
        name: "engine-sim-physics",
      });
      worker = physicsWorker;
      physicsWorker.onmessage = ({ data }: MessageEvent<SimulationUpdate>) => {
        if (worker !== physicsWorker) return;
        if (!workerReady) {
          workerReady = true;
          clearTimeout(startupTimer);
          for (const command of queued.splice(0)) dispatchRef.current?.(command);
        }
        receive(data);
      };
      physicsWorker.onerror = (event) => {
        event.preventDefault();
        if (worker === physicsWorker) startFallback();
      };
      physicsWorker.onmessageerror = () => {
        if (worker === physicsWorker) startFallback();
      };
      startupTimer = setTimeout(startFallback, WORKER_START_TIMEOUT_MS);
      physicsWorker.postMessage({
        type: "start",
        ...initialConfiguration,
        pageTimeOrigin: performance.timeOrigin,
        visible: !document.hidden,
      } satisfies SimulationWorkerRequest);
    } catch {
      startFallback();
    }

    function syncVisibility() {
      dispatch({ type: "visibility", visible: !document.hidden });
    }
    document.addEventListener("visibilitychange", syncVisibility);

    return () => {
      dispatchRef.current = null;
      document.removeEventListener("visibilitychange", syncVisibility);
      clearTimeout(startupTimer);
      clearInterval(fallbackTimer);
      worker?.terminate();
      worker = undefined;
      discardPendingDrag();
    };
  }, [dispatch]);

  useEffect(() => {
    if (latestConfiguration.current === configuration) return;
    latestConfiguration.current = configuration;
    if (!matchesPowertrain(state.current, vehicle)) {
      state.current = createSimulationState(vehicle);
      dragLaunchTimestamp.current = null;
      setSnapshot(state.current);
      setReplayStatus("idle");
      setActiveRecordedRun(null);
      setCompletedDrag(null);
      setNosActiveSnapshot(false);
    }
    dispatch({ type: "configure", ...configuration });
  }, [configuration, dispatch, vehicle]);

  const setPedal = useCallback((pedal: "brake" | "throttle", opening: number) => {
    dispatch({ type: "pedal", pedal, opening });
  }, [dispatch]);
  const setNosActive = useCallback((active: boolean) => dispatch({ type: "nos", active }), [dispatch]);
  const toggleEngine = useCallback(() => dispatch({ type: "ignition" }), [dispatch]);
  const shift = useCallback((direction: -1 | 1) => dispatch({ type: "shift", direction }), [dispatch]);

  function requestAction(type: "prepareDrag" | "repair"): Promise<boolean> {
    if (!dispatchRef.current) return Promise.resolve(false);
    return new Promise((resolve) => {
      const requestId = ++nextRequestId.current;
      pendingDrag.current.set(requestId, resolve);
      dispatch({ type, requestId });
    });
  }

  async function repairEngine() {
    const id = vehicle.id;
    const repaired = await requestAction("repair");
    if (repaired) {
      lastStoredWear.current.delete(id);
      saveEngineServiceWear(id, 0);
      setServiceSeed({ id, wear: 0 });
    }
    return repaired;
  }

  return {
    snapshot, readState, pedalReset, setPedal, shift, nosActive, setNosActive, toggleEngine,
    setShiftMode: (mode: SimulationInput["shiftMode"]) => dispatch({ type: "shiftMode", mode }),
    setRoadSpeedLimitDisabled: (disabled: boolean) => dispatch({ type: "speedLimit", disabled }),
    requestPitReturn: () => dispatch({ type: "pitReturn" }),
    resetSimulation: () => dispatch({ type: "reset" }),
    replayStatus, activeRecordedRun,
    toggleRunRecording: () => dispatch({ type: "record" }),
    toggleRunReplay: () => dispatch({ type: "replay" }),
    trackPilot,
    selectTrackCircuit: (circuitId: TrackCircuit["id"]) => dispatch({ type: "trackCircuit", circuitId }),
    toggleTrackPilot: () => dispatch({ type: "trackPilot" }),
    prepareDragRace: () => requestAction("prepareDrag"), readDragLaunchTimestamp, completedDrag, repairEngine,
  };
}
