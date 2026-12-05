import type { Vehicle } from "../data/vehicles.ts";
import {
  createSimulationState,
  FIXED_STEP_SECONDS,
  INITIAL_PERFORMANCE_TIMER,
  INITIAL_SIMULATION_INPUT,
  matchesPowertrain,
  PIT_SPEED_LIMIT_KMH,
  stepSimulation,
} from "./simulation.ts";
import type { SimulationInput, SimulationState } from "./simulation.ts";
import { stepReplayTick, TelemetryRecorder } from "./telemetry-recorder.ts";
import type { TelemetryRun } from "./telemetry-recorder.ts";
import { computeTrackPilotStep, INITIAL_TRACK_PILOT, TRACK_CIRCUITS } from "./track-circuit.ts";
import type { TrackCircuit, TrackPilotTelemetry } from "./track-circuit.ts";
import { enqueueShift } from "./transmission.ts";
import type { ShiftDirection } from "./transmission.ts";
import { DragCapture } from "./drag-recording.ts";
import type { CompletedDrag } from "./drag-recording.ts";

export type ReplayStatus = "idle" | "recording" | "replaying";
export type SimulationSettings = Pick<SimulationInput,
  "rotaryLope" | "launchControl" | "advancedTraction" | "tcsEnabled" | "burnoutMode" | "wetSurface" | "nosShotPs" | "manualBlipChallenge"
  | "dragThermals" | "durabilityStrength"
> & { readonly serviceWearSeed?: number };

export type SimulationCommand =
  | { type: "configure"; vehicle: Vehicle; configurationKey: string; settings: SimulationSettings }
  | { type: "visibility"; visible: boolean }
  | { type: "pedal"; pedal: "brake" | "throttle"; opening: number }
  | { type: "nos"; active: boolean }
  | { type: "shift"; direction: ShiftDirection }
  | { type: "shiftMode"; mode: SimulationInput["shiftMode"] }
  | { type: "speedLimit"; disabled: boolean }
  | { type: "ignition" }
  | { type: "pitReturn" }
  | { type: "reset" }
  | { type: "repair"; requestId: number }
  | { type: "record" }
  | { type: "replay" }
  | { type: "trackCircuit"; circuitId: TrackCircuit["id"] }
  | { type: "trackPilot" }
  | { type: "prepareDrag"; requestId: number };

export interface SimulationUpdate {
  readonly state: SimulationState;
  readonly timestampMs: number;
  readonly trackPilot: TrackPilotTelemetry;
  readonly replayStatus: ReplayStatus;
  readonly pedalReset: number;
  readonly nosActive: boolean;
  readonly dragLaunchTimestamp: number | null;
  readonly activeRecordedRun?: TelemetryRun | null;
  readonly prepared?: { requestId: number; ready: boolean };
  readonly completedDrag?: CompletedDrag | null;
}

const STEP_MS = FIXED_STEP_SECONDS * 1000;
const MAX_CATCH_UP_MS = 250;
const DRAG_ROLLING_SPEED_MPS = 0.08;

function findCircuit(id: TrackCircuit["id"]): TrackCircuit {
  return TRACK_CIRCUITS.find((circuit) => circuit.id === id) ?? TRACK_CIRCUITS[0];
}

export class SimulationSession {
  private vehicle: Vehicle;
  private configurationKey: string;
  private settings: SimulationSettings;
  private state: SimulationState;
  private input: SimulationInput;
  private visible = true;
  private integratedAtMs: number | undefined;
  private pedalReset = 0;
  private dragLaunchTimestamp: number | null = null;
  private prepared: SimulationUpdate["prepared"];
  private dragCapture: DragCapture | null = null;
  private completedDrag: SimulationUpdate["completedDrag"];
  private readonly serviceWearByVehicle = new Map<string, number>();
  private readonly seededVehicles = new Set<string>();
  private pilot: TrackPilotTelemetry = INITIAL_TRACK_PILOT;
  private pilotCircuit: TrackCircuit = findCircuit(this.pilot.circuitId);
  private pilotShiftCooldown = 0;
  private recorder = new TelemetryRecorder();
  private recordedRuns = new Map<string, { configurationKey: string; run: TelemetryRun }>();
  private lastSentRun: TelemetryRun | null | undefined;
  private replayCursor: {
    run: TelemetryRun;
    index: number;
    health: Pick<SimulationState, "engineServiceWear" | "damageExposure" | "engineFailed">;
  } | null = null;

  constructor(
    vehicle: Vehicle,
    configurationKey: string,
    settings: SimulationSettings,
    initialState?: SimulationState,
  ) {
    this.vehicle = vehicle;
    this.configurationKey = configurationKey;
    this.settings = settings;
    this.state = initialState && matchesPowertrain(initialState, vehicle) ? initialState : createSimulationState(vehicle);
    this.restoreServiceWear();
    this.input = this.initialInput(this.state);
  }

  advance(timestampMs: number): void {
    if (!this.visible) return;
    if (this.integratedAtMs === undefined) {
      this.integratedAtMs = timestampMs;
      return;
    }
    // Cap catch-up after the scheduler itself is suspended. Smaller batches use every fixed step.
    const startMs = Math.max(this.integratedAtMs, timestampMs - MAX_CATCH_UP_MS);
    const steps = Math.floor((timestampMs - startMs + 1e-8) / STEP_MS);
    for (let step = 1; step <= steps; step += 1) {
      this.step(startMs + step * STEP_MS);
    }
    if (steps > 0) this.integratedAtMs = startMs + steps * STEP_MS;
  }

  dispatch(command: SimulationCommand, timestampMs: number): void {
    // Finish elapsed steps before applying the next input, including when the message falls between timer callbacks.
    this.advance(timestampMs);
    switch (command.type) {
      case "configure":
        this.configure(command.vehicle, command.configurationKey, command.settings);
        break;
      case "visibility":
        this.setVisibility(command.visible, timestampMs);
        break;
      case "pedal":
        this.setPedal(command.pedal, command.opening);
        break;
      case "nos":
        this.setNos(command.active);
        break;
      case "shift":
        this.shift(command.direction);
        break;
      case "shiftMode":
        if (!this.replayCursor) this.input = { ...this.input, shiftMode: command.mode };
        break;
      case "speedLimit":
        if (!this.replayCursor) this.input = { ...this.input, roadSpeedLimitDisabled: command.disabled };
        break;
      case "ignition":
        if (this.state.engineFailed && this.state.engineServiceWear >= 1) break;
        if (this.replayCursor) this.stopReplay();
        this.input = { ...this.input, engineOn: !this.input.engineOn, throttle: 0, brake: 0, nosActive: false };
        this.pedalReset += 1;
        break;
      case "pitReturn":
        if (!this.replayCursor && this.state.pitZone === "track" && this.state.vehicleSpeed * 3.6 <= PIT_SPEED_LIMIT_KMH) {
          this.input = { ...this.input, throttle: 0, nosActive: false, pitReturn: true };
          this.pedalReset += 1;
        }
        break;
      case "reset":
        this.reset();
        break;
      case "repair": {
        const ready = this.state.engineServiceWear > 0 && !this.state.powerOn && this.state.vehicleSpeed <= DRAG_ROLLING_SPEED_MPS
          && !this.replayCursor && !this.recorder.isRecording && !this.pilot.active;
        if (ready) {
          this.state = { ...this.state, engineServiceWear: 0, damageExposure: 0, engineFailed: false, engineFailureSmoke: 0 };
          this.serviceWearByVehicle.delete(this.vehicle.id);
          this.reset();
        }
        this.prepared = { requestId: command.requestId, ready };
        break;
      }
      case "record":
        this.toggleRecording();
        break;
      case "replay":
        this.toggleReplay();
        break;
      case "trackCircuit":
        this.selectCircuit(command.circuitId);
        break;
      case "trackPilot":
        this.togglePilot();
        break;
      case "prepareDrag":
        this.prepared = { requestId: command.requestId, ready: this.prepareDrag() };
        break;
    }
  }

  readUpdate(timestampMs: number): SimulationUpdate {
    const run = this.activeRecordedRun();
    const prepared = this.prepared;
    const completedDrag = this.completedDrag;
    const runChanged = run !== this.lastSentRun;
    this.prepared = undefined;
    this.completedDrag = undefined;
    this.lastSentRun = run;
    return {
      state: this.state,
      timestampMs: this.integratedAtMs ?? timestampMs,
      trackPilot: this.pilot,
      replayStatus: this.replayCursor ? "replaying" : this.recorder.isRecording ? "recording" : "idle",
      pedalReset: this.pedalReset,
      nosActive: Boolean(this.input.nosActive),
      dragLaunchTimestamp: this.dragLaunchTimestamp,
      ...(runChanged ? { activeRecordedRun: run } : {}),
      ...(prepared ? { prepared } : {}),
      ...(completedDrag !== undefined ? { completedDrag } : {}),
    };
  }

  private initialInput(state: SimulationState): SimulationInput {
    const { serviceWearSeed: _seed, ...settings } = this.settings;
    return {
      ...INITIAL_SIMULATION_INPUT,
      ...settings,
      engineOn: state.powerOn,
      shiftMode: state.shiftMode,
      roadSpeedLimitDisabled: state.roadSpeedLimitDisabled,
    };
  }

  private configure(vehicle: Vehicle, configurationKey: string, settings: SimulationSettings): void {
    const changedVehicle = !matchesPowertrain(this.state, vehicle);
    if (changedVehicle || this.configurationKey !== configurationKey) {
      this.recorder.cancel();
      if (this.replayCursor) this.stopReplay();
      this.clearDragCapture();
    }
    if (changedVehicle) this.storeServiceWear();
    this.vehicle = vehicle;
    this.configurationKey = configurationKey;
    this.settings = settings;
    if (changedVehicle) {
      this.state = createSimulationState(vehicle);
      this.restoreServiceWear();
      this.input = this.initialInput(this.state);
      this.dragLaunchTimestamp = null;
      this.pilot = { ...INITIAL_TRACK_PILOT, circuitId: this.pilotCircuit.id };
      this.pilotShiftCooldown = 0;
      this.pedalReset += 1;
      return;
    }
    this.restoreServiceWear();
    const { serviceWearSeed: _seed, ...controls } = settings;
    const { engineOn, shiftMode, roadSpeedLimitDisabled, throttle, brake, pitReturn, nosActive } = this.input;
    this.input = { ...controls, engineOn: !this.state.engineFailed && engineOn, shiftMode, roadSpeedLimitDisabled, throttle, brake, pitReturn, nosActive };
    if (!(settings.nosShotPs && settings.nosShotPs > 0)) this.setNos(false);
  }

  private setVisibility(visible: boolean, timestampMs: number): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.integratedAtMs = timestampMs;
    if (!visible) {
      this.input = { ...this.input, throttle: 0, brake: 0, nosActive: false };
      this.pedalReset += 1;
    }
  }

  private setPedal(pedal: "brake" | "throttle", opening: number): void {
    const value = this.visible && Number.isFinite(opening) ? Math.min(1, Math.max(0, opening)) : 0;
    if (value > 0) {
      if (this.replayCursor) this.stopReplay();
      if (this.pilot.active) {
        this.syncLiveInput();
        this.pilot = { ...this.pilot, active: false };
      }
    }
    if (this.input[pedal] !== value) this.input = { ...this.input, [pedal]: value };
  }

  private setNos(active: boolean): void {
    const pressed = active && this.visible && !this.replayCursor && !this.pilot.active && (this.input.nosShotPs ?? 0) > 0;
    if (this.input.nosActive !== pressed) this.input = { ...this.input, nosActive: pressed };
  }

  private syncLiveInput(): void {
    this.input = {
      ...this.input,
      engineOn: this.state.powerOn,
      shiftMode: this.state.shiftMode,
      roadSpeedLimitDisabled: this.state.roadSpeedLimitDisabled,
      throttle: 0,
      brake: 0,
      pitReturn: false,
      nosActive: false,
    };
  }

  private shift(direction: ShiftDirection): void {
    if (this.replayCursor || this.input.shiftMode !== "MT") return;
    const next = enqueueShift(this.state, direction);
    if (next.shiftQueue.length > this.state.shiftQueue.length) this.recorder.recordShift(direction);
    this.state = next;
  }

  private reset(): void {
    this.recorder.cancel();
    if (this.replayCursor) this.stopReplay();
    if (this.pilot.active) this.pilot = { ...this.pilot, active: false };
    this.storeServiceWear();
    this.state = { ...createSimulationState(this.vehicle), roadSpeedLimitDisabled: this.input.roadSpeedLimitDisabled };
    this.restoreServiceWear();
    this.input = { ...this.initialInput(this.state), burnoutMode: false };
    this.dragLaunchTimestamp = null;
    this.clearDragCapture();
    this.pedalReset += 1;
  }

  private toggleRecording(): void {
    if (this.replayCursor || this.pilot.active) return;
    if (this.recorder.isRecording) this.saveRecording();
    else this.recorder.start(this.vehicle, this.state);
  }

  private saveRecording(): void {
    const run = this.recorder.stop(this.state);
    if (run) this.recordedRuns.set(this.vehicle.id, { configurationKey: this.configurationKey, run });
  }

  private activeRecordedRun(): TelemetryRun | null {
    const saved = this.recordedRuns.get(this.vehicle.id);
    return saved?.configurationKey === this.configurationKey ? saved.run : null;
  }

  private toggleReplay(): void {
    if (this.replayCursor) {
      this.stopReplay();
      this.pedalReset += 1;
      return;
    }
    if (this.recorder.isRecording || this.pilot.active) return;
    const run = this.activeRecordedRun();
    if (!run || run.ticks.length === 0) return;
    this.setNos(false);
    const { engineServiceWear, damageExposure, engineFailed } = this.state;
    this.replayCursor = { run, index: 0, health: { engineServiceWear, damageExposure, engineFailed } };
    this.state = run.initialState;
    this.pedalReset += 1;
  }

  private stopReplay(): void {
    if (this.replayCursor) {
      const { health } = this.replayCursor;
      this.state = { ...this.state, ...health, engineFailureSmoke: 0 };
      if (health.engineFailed) this.state = { ...this.state, powerOn: false, engineOn: false, enginePhase: "off" };
    }
    this.replayCursor = null;
    this.syncLiveInput();
  }

  private selectCircuit(circuitId: TrackCircuit["id"]): void {
    this.pilotCircuit = findCircuit(circuitId);
    this.pilot = {
      ...INITIAL_TRACK_PILOT,
      active: this.pilot.active,
      circuitId: this.pilotCircuit.id,
      zoneName: this.pilotCircuit.zones[0].name,
    };
    this.pilotShiftCooldown = 0;
  }

  private togglePilot(): void {
    if (this.recorder.isRecording) return;
    if (this.replayCursor) this.stopReplay();
    const active = !this.pilot.active;
    if (active) {
      this.setNos(false);
      if (!this.state.engineOn) {
        this.state = {
          ...this.state,
          powerOn: true,
          enginePhase: "running",
          engineOn: true,
          engineWarmth: Math.max(0.85, this.state.engineWarmth),
          gear: Math.max(1, this.state.gear),
          pitZone: this.state.pitZone ? "track" : null,
        };
      }
      this.input = { ...this.input, engineOn: true };
    } else {
      this.syncLiveInput();
      this.pedalReset += 1;
    }
    this.pilot = { ...this.pilot, active, zoneName: active ? this.pilot.zoneName : this.pilotCircuit.zones[0].name };
    this.pilotShiftCooldown = 0;
  }

  private prepareDrag(): boolean {
    if (this.replayCursor || this.recorder.isRecording || this.pilot.active || this.input.burnoutMode
      || this.state.engineFailed || this.state.vehicleSpeed > DRAG_ROLLING_SPEED_MPS) {
      return false;
    }
    this.dragLaunchTimestamp = null;
    this.state = { ...this.state, perfTimer: INITIAL_PERFORMANCE_TIMER };
    this.dragCapture = new DragCapture();
    this.completedDrag = null;
    return true;
  }

  private clearDragCapture(): void {
    this.dragCapture = null;
    this.completedDrag = null;
  }

  private storeServiceWear(): void {
    if (!this.replayCursor && this.state.engineServiceWear > 0) {
      this.serviceWearByVehicle.set(this.vehicle.id, this.state.engineServiceWear);
    }
  }

  private restoreServiceWear(): void {
    const seed = this.settings.serviceWearSeed;
    if (typeof seed === "number" && Number.isFinite(seed) && !this.seededVehicles.has(this.vehicle.id)) {
      this.seededVehicles.add(this.vehicle.id);
      const existing = this.serviceWearByVehicle.get(this.vehicle.id) ?? 0;
      this.serviceWearByVehicle.set(this.vehicle.id, Math.max(existing, Math.min(1, seed)));
    }
    const wear = this.serviceWearByVehicle.get(this.vehicle.id) ?? 0;
    if (wear > this.state.engineServiceWear) {
      this.state = wear >= 1
        ? { ...this.state, engineServiceWear: wear, engineFailed: true, engineOn: false, powerOn: false, enginePhase: "off" }
        : { ...this.state, engineServiceWear: wear };
    }
  }

  private step(timestampMs: number): void {
    if (this.replayCursor) {
      const cursor = this.replayCursor;
      this.state = stepReplayTick(this.state, cursor.run.ticks[cursor.index], this.vehicle);
      cursor.index += 1;
      if (cursor.index === cursor.run.ticks.length) {
        this.stopReplay();
        this.pedalReset += 1;
      }
      return;
    }

    const previous = this.state;
    if (this.pilot.active) {
      this.stepPilot();
    } else {
      const input = this.input;
      this.state = stepSimulation(previous, input, this.vehicle);
      const trace = this.dragCapture?.step(previous, this.state);
      if (trace) {
        this.completedDrag = { ...trace, vehicleId: this.vehicle.id, configurationKey: this.configurationKey };
        this.dragCapture = null;
      }
      if (this.recorder.isRecording && !this.recorder.recordStep(input, this.state)) this.saveRecording();
      if (previous.vehicleSpeed <= DRAG_ROLLING_SPEED_MPS && this.state.vehicleSpeed > DRAG_ROLLING_SPEED_MPS) {
        this.dragLaunchTimestamp ??= timestampMs;
      }
    }

    if (this.state.pitZone === previous.pitZone) return;
    if (this.state.pitZone === "box") {
      this.input = { ...this.input, engineOn: false, throttle: 0, brake: 0, nosActive: false, pitReturn: false };
      this.pedalReset += 1;
    } else {
      this.input = { ...this.input, pitReturn: false };
    }
  }

  private stepPilot(): void {
    let current = this.state;
    if (current.pitZone === "box" || current.pitZone === "exit") {
      current = { ...current, pitZone: "track", pitDistanceM: 0 };
    }
    const circuit = this.pilotCircuit;
    const pilot = this.pilot;
    this.pilotShiftCooldown = Math.max(0, this.pilotShiftCooldown - FIXED_STEP_SECONDS);
    const command = computeTrackPilotStep(circuit, pilot.lapDistanceM, this.vehicle, current, this.pilotShiftCooldown);
    if (command.shiftDirection !== 0) {
      current = enqueueShift({ ...current, shiftMode: "MT" }, command.shiftDirection);
      this.pilotShiftCooldown = command.shiftDirection < 0 ? 0.22 : 0.16;
    }
    const next = stepSimulation(current, {
      ...this.input,
      engineOn: true,
      shiftMode: "MT",
      throttle: command.throttle,
      brake: command.brake,
      launchControl: false,
      burnoutMode: false,
      nosActive: false,
    }, this.vehicle);
    const distanceM = (current.vehicleSpeed + next.vehicleSpeed) * 0.5 * FIXED_STEP_SECONDS;
    const lapSeconds = pilot.currentLapSeconds + FIXED_STEP_SECONDS;
    const lapFinished = pilot.lapDistanceM % circuit.lengthM + distanceM >= circuit.lengthM && lapSeconds > 12;
    this.pilot = {
      ...pilot,
      lapNumber: pilot.lapNumber + Number(lapFinished),
      lapDistanceM: pilot.lapDistanceM + distanceM,
      currentLapSeconds: lapFinished ? 0 : lapSeconds,
      lastLapSeconds: lapFinished ? lapSeconds : pilot.lastLapSeconds,
      bestLapSeconds: lapFinished ? Math.min(pilot.bestLapSeconds ?? Infinity, lapSeconds) : pilot.bestLapSeconds,
      zoneName: command.zoneName,
    };
    this.state = next;
  }
}
