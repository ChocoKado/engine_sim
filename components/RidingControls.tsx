"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import type { TuningProfile } from "../data/tuning";
import type { AudioStatus } from "../hooks/useEngineAudio";
import { ACOUSTIC_ENVIRONMENTS } from "../lib/acoustic-ir";
import type { AcousticEnvironment } from "../lib/acoustic-ir";
import { LISTENING_MODES } from "../lib/acoustic-calibration";
import type { ListeningMode } from "../lib/acoustic-calibration";
import type { SimulationInput } from "../lib/simulation";

type Pedal = "brake" | "throttle";
type ShiftMode = SimulationInput["shiftMode"];

interface RidingControlsProps {
  title: string;
  powerOn: boolean;
  pitControls: boolean;
  engineFailed: boolean;
  shiftMode: ShiftMode;
  onToggleEngine: () => void;
  onReset: () => void;
  audioStatus: AudioStatus;
  volume: number;
  onVolumeChange: (value: number) => void;
  tuning: TuningProfile;
  onTuningChange: (tuning: TuningProfile) => void;
  availableTunings: readonly TuningProfile[];
  acousticEnvironment?: AcousticEnvironment;
  onAcousticEnvironmentChange?: (env: AcousticEnvironment) => void;
  listeningMode?: ListeningMode;
  onListeningModeChange?: (mode: ListeningMode) => void;
  canToggleRotaryPort?: boolean;
  rotaryPortEnabled?: boolean;
  onToggleRotaryPort?: () => void;
  canToggleTurboFlutter?: boolean;
  turboFlutterEnabled?: boolean;
  onToggleTurboFlutter?: () => void;
  launchControlEnabled?: boolean;
  launchRpm?: number;
  onToggleLaunchControl?: () => void;
  advancedTractionEnabled?: boolean;
  onToggleAdvancedTraction?: () => void;
  tcsEnabled?: boolean;
  onToggleTcs?: () => void;
  burnoutEnabled?: boolean;
  onToggleBurnout?: () => void;
  wetSurfaceEnabled?: boolean;
  onToggleWetSurface?: () => void;
  manualBlipEnabled?: boolean;
  onToggleManualBlip?: () => void;
  nosShotPs?: number;
  nosBottlePct?: number;
  nosActive?: boolean;
  onNosChange?: (active: boolean) => void;
  onToggleAudio: () => void;
  onShift: (direction: -1 | 1) => void;
  onPedalChange: (pedal: Pedal, opening: number) => void;
  resetKey: number;
  recordingComparison?: ReactNode;
  driveSettings?: ReactNode;
}

const SETTING_PAGES = [
  { id: "sound", label: "聲音" },
  { id: "scene", label: "場景" },
  { id: "drive", label: "駕駛" },
  { id: "record", label: "錄製" },
] as const;

function isInteractiveInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return true;
  return target.classList.contains("engine-canvas") || target.isContentEditable;
}

function isInsideButton({ clientX, clientY, currentTarget }: PointerEvent<HTMLButtonElement>) {
  const { left, top, right, bottom } = currentTarget.getBoundingClientRect();
  return clientX >= left && clientX < right && clientY >= top && clientY < bottom;
}

function PointerActionButton({ className, onActivate, disabled, pressed, children }: {
  className: string;
  onActivate: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  const pointers = useRef(new Set<number>());
  const lastPointerUp = useRef(-Infinity);

  function cancelPointer({ pointerId }: PointerEvent<HTMLButtonElement>) {
    pointers.current.delete(pointerId);
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      aria-pressed={pressed}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.current.add(event.pointerId);
      }}
      onPointerUp={(event) => {
        if (pointers.current.delete(event.pointerId) && isInsideButton(event)) {
          lastPointerUp.current = performance.now();
          onActivate();
        }
      }}
      onPointerCancel={cancelPointer}
      onLostPointerCapture={cancelPointer}
      onClick={() => {
        // Ignore synthetic clicks following pointer activation while preserving keyboard/assistive clicks.
        if (performance.now() - lastPointerUp.current < 350) return;
        onActivate();
      }}
    >
      {children}
    </button>
  );
}

function ShiftButton({ direction, onShift, disabled }: Pick<RidingControlsProps, "onShift"> & {
  direction: -1 | 1;
  disabled: boolean;
}) {
  const isDownshift = direction === -1;

  return (
    <PointerActionButton className="shift-button" disabled={disabled} onActivate={() => onShift(direction)}>
      <span className="shift-symbol" aria-hidden="true">{isDownshift ? "−" : "+"}</span>
      <span className="shift-label">{isDownshift ? "降檔" : "升檔"}</span>
    </PointerActionButton>
  );
}

function pedalPercent({ clientY, currentTarget }: PointerEvent<HTMLButtonElement>) {
  const { top, height } = currentTarget.getBoundingClientRect();
  // Leave room at the top to reach 100% comfortably with a thumb and eliminate the bottom dead zone inside the pad.
  const position = (clientY - top) / Math.max(1, height);
  const opening = Math.min(1, Math.max(0, (1.0 - position) / 0.90));
  return Math.round(opening * 100);
}

function PedalButton({ pedal, label, onPedalChange }: Pick<RidingControlsProps, "onPedalChange"> & {
  pedal: Pedal;
  label: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, number>());
  const keys = useRef(new Set<string>());
  const [opening, setOpening] = useState(0);

  function updateOpening() {
    const percent = keys.current.size > 0 ? 100 : Math.max(0, ...pointers.current.values());
    setOpening(percent);
    onPedalChange(pedal, percent / 100);
  }

  useEffect(() => {
    const button = buttonRef.current;
    const activePointers = pointers.current;
    const activeKeys = keys.current;
    const orientation = window.matchMedia("(orientation: portrait)");

    function releaseInputs() {
      for (const pointerId of activePointers.keys()) {
        activePointers.delete(pointerId);
        if (button?.hasPointerCapture(pointerId)) {
          button.releasePointerCapture(pointerId);
        }
      }
      activeKeys.clear();
    }

    function reset() {
      releaseInputs();
      setOpening(0);
      onPedalChange(pedal, 0);
    }

    function resetWhenHidden() {
      if (document.hidden) reset();
    }

    function matchesGlobalPedalKey(key: string): boolean {
      const lower = key.toLowerCase();
      return pedal === "throttle" ? (lower === "w" || key === "ArrowUp") : (lower === "s" || key === "ArrowDown");
    }

    function onWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isInteractiveInputTarget(event.target)) return;
      if (!matchesGlobalPedalKey(event.key)) return;
      event.preventDefault();
      if (event.repeat) return;
      activeKeys.add(`global:${event.key.toLowerCase()}`);
      const percent = 100;
      setOpening(percent);
      onPedalChange(pedal, 1);
    }

    function onWindowKeyUp(event: globalThis.KeyboardEvent) {
      if (!matchesGlobalPedalKey(event.key)) return;
      if (!activeKeys.delete(`global:${event.key.toLowerCase()}`)) return;
      const percent = activeKeys.size > 0 ? 100 : Math.max(0, ...activePointers.values());
      setOpening(percent);
      onPedalChange(pedal, percent / 100);
    }

    window.addEventListener("blur", reset);
    window.addEventListener("orientationchange", reset);
    orientation.addEventListener("change", reset);
    document.addEventListener("visibilitychange", resetWhenHidden);
    window.addEventListener("keydown", onWindowKeyDown);
    window.addEventListener("keyup", onWindowKeyUp);

    return () => {
      window.removeEventListener("blur", reset);
      window.removeEventListener("orientationchange", reset);
      orientation.removeEventListener("change", reset);
      document.removeEventListener("visibilitychange", resetWhenHidden);
      window.removeEventListener("keydown", onWindowKeyDown);
      window.removeEventListener("keyup", onWindowKeyUp);
      releaseInputs();
      onPedalChange(pedal, 0);
    };
  }, [onPedalChange, pedal]);

  function pressPointer(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;

    if (event.pointerType === "touch") event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, pedalPercent(event));
    updateOpening();
  }

  function releasePointer(event: PointerEvent<HTMLButtonElement>) {
    const { currentTarget, pointerId } = event;
    if (!pointers.current.delete(pointerId)) return;

    if (currentTarget.hasPointerCapture(pointerId)) {
      currentTarget.releasePointerCapture(pointerId);
    }
    updateOpening();
  }

  function dragPointer(event: PointerEvent<HTMLButtonElement>) {
    const { pointerId } = event;
    const previous = pointers.current.get(pointerId);
    if (previous === undefined) return;
    const next = pedalPercent(event);
    if (next === previous) return;
    pointers.current.set(pointerId, next);
    updateOpening();
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== " " && event.key !== "Enter") return;

    event.preventDefault();
    if (event.type === "keyup") {
      keys.current.delete(event.key);
    } else if (!event.repeat) {
      keys.current.add(event.key);
    }
    updateOpening();
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`pedal-button ${pedal}-button`}
      style={{ "--pedal-opening": `${opening}%` } as CSSProperties}
      aria-pressed={opening > 0}
      aria-label={label}
      aria-describedby={`pedal-instruction ${pedal}-opening`}
      onPointerDown={pressPointer}
      onPointerMove={dragPointer}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onKeyDown={handleKey}
      onKeyUp={handleKey}
      onBlur={() => {
        keys.current.clear();
        updateOpening();
      }}
    >
      <span className="pedal-label">{label}</span>
      <span className="pedal-status" id={`${pedal}-opening`}>{opening}%</span>
    </button>
  );
}

export function ShiftModeControls({ mode, onModeChange }: {
  mode: ShiftMode;
  onModeChange: (mode: ShiftMode) => void;
}) {
  return (
    <div className="shift-mode" role="group" aria-label="換檔模式">
      <PointerActionButton className="mode-button" pressed={mode === "MT"} onActivate={() => onModeChange("MT")}>
        MT 手動
      </PointerActionButton>
      <PointerActionButton className="mode-button" pressed={mode === "AT"} onActivate={() => onModeChange("AT")}>
        AT 虛擬
      </PointerActionButton>
    </div>
  );
}

const audioLabels: Record<AudioStatus, string> = {
  muted: "啟用聲音",
  starting: "啟動聲音中",
  enabled: "靜音",
  paused: "恢復聲音",
  unavailable: "重試聲音",
};

function NosButton({ shotPs, bottlePct, active, onChange }: {
  shotPs: number;
  bottlePct: number;
  active: boolean;
  onChange: (pressed: boolean) => void;
}) {
  const pointers = useRef(new Set<number>());
  const keys = useRef(new Set<string>());
  const disabled = bottlePct <= 0;

  useEffect(() => {
    function clear() {
      pointers.current.clear();
      keys.current.clear();
      onChange(false);
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (disabled || event.key.toLowerCase() !== "n" || isInteractiveInputTarget(event.target)
        || event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      if (event.repeat) return;
      keys.current.add("n");
      onChange(true);
    }
    function onKeyUp(event: globalThis.KeyboardEvent) {
      if (keys.current.delete(event.key.toLowerCase())) onChange(pointers.current.size + keys.current.size > 0);
    }
    function onVisibility() {
      if (document.hidden) clear();
    }
    if (disabled) clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clear);
    window.addEventListener("orientationchange", clear);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clear);
      window.removeEventListener("orientationchange", clear);
      document.removeEventListener("visibilitychange", onVisibility);
      clear();
    };
  }, [disabled, onChange]);

  function releasePointer({ pointerId }: PointerEvent<HTMLButtonElement>) {
    if (pointers.current.delete(pointerId)) onChange(pointers.current.size + keys.current.size > 0);
  }

  return (
    <button
      type="button"
      className="nos-spray-button"
      aria-pressed={active}
      disabled={disabled}
      style={{ "--nos-fill": `${Math.round(bottlePct)}%` } as CSSProperties}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        if (event.pointerType === "touch") event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.current.add(event.pointerId);
        onChange(true);
      }}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        keys.current.add(event.key.toLowerCase());
        onChange(true);
      }}
    >
      <span className="nos-title">⚡ NOS 氮氣全開 (+{shotPs} PS)</span>
      <span className="nos-meta">按住噴射（鍵盤 N）・瓶壓 {Math.round(bottlePct)}%</span>
    </button>
  );
}

export function CockpitHeaderActions({
  powerOn,
  pitControls,
  engineFailed,
  audioStatus,
  onToggleAudio,
  onToggleEngine,
  onReset,
}: {
  powerOn: boolean;
  pitControls: boolean;
  engineFailed: boolean;
  audioStatus: AudioStatus;
  onToggleAudio: () => void;
  onToggleEngine: () => void;
  onReset: () => void;
}) {
  return (
    <div className="control-actions">
      <button
        type="button"
        className="audio-toggle"
        disabled={audioStatus === "starting"}
        onClick={onToggleAudio}
      >
        {audioLabels[audioStatus]}
      </button>
      <PointerActionButton
        className={`engine-toggle${powerOn || engineFailed ? " engine-running" : ""}`}
        onActivate={engineFailed ? onReset : onToggleEngine}
      >
        {engineFailed ? "重設" : powerOn ? (pitControls ? "關閉動力" : "熄火") : pitControls ? "出站待命" : "啟動"}
      </PointerActionButton>
    </div>
  );
}

/**
 * Unified Sim-Rig / Pixel Car Racer Cockpit Deck:
 * Frames the Center Instrument Cluster (`children`) directly between
 * Left Hand (`− 降檔` + `煞車 BRAKE`) and Right Hand (`+ 升檔` + `⚡ NOS` + `油門 THROTTLE`).
 */
export function CockpitDrivingDeck({
  shiftMode,
  nosShotPs = 0,
  nosBottlePct = 100,
  nosActive = false,
  onNosChange,
  onShift,
  onPedalChange,
  resetKey,
  children,
}: {
  shiftMode: ShiftMode;
  nosShotPs?: number;
  nosBottlePct?: number;
  nosActive?: boolean;
  onNosChange?: (active: boolean) => void;
  onShift: (direction: -1 | 1) => void;
  onPedalChange: (pedal: Pedal, opening: number) => void;
  resetKey: number;
  children: ReactNode;
}) {
  useEffect(() => {
    function onWindowShiftKey(event: globalThis.KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isInteractiveInputTarget(event.target)) return;
      const lower = event.key.toLowerCase();
      if (event.repeat || shiftMode === "AT") return;
      if (lower === "e" || event.key === "]") {
        event.preventDefault();
        onShift(1);
      } else if (lower === "q" || event.key === "[") {
        event.preventDefault();
        onShift(-1);
      }
    }
    window.addEventListener("keydown", onWindowShiftKey);
    return () => {
      window.removeEventListener("keydown", onWindowShiftKey);
    };
  }, [onShift, shiftMode]);

  return (
    <div className="cockpit-driving-deck">
      <p id="pedal-instruction" className="sr-only">
        踏板上滑加大、放手歸零；鍵盤支援 W/↑ 油門、S/↓ 煞車、Q/E 換檔{nosShotPs > 0 ? "、N 氮氣噴射" : ""}。
      </p>
      <div key={`left-${resetKey}`} className="deck-wing deck-wing-left">
        <ShiftButton direction={-1} onShift={onShift} disabled={shiftMode === "AT"} />
        <PedalButton pedal="brake" label="煞車 BRAKE" onPedalChange={onPedalChange} />
      </div>

      <div className="deck-gauges-center">
        {children}
      </div>

      <div key={`right-${resetKey}`} className="deck-wing deck-wing-right">
        <ShiftButton direction={1} onShift={onShift} disabled={shiftMode === "AT"} />
        {nosShotPs > 0 && onNosChange && (
          <NosButton shotPs={nosShotPs} bottlePct={nosBottlePct} active={nosActive} onChange={onNosChange} />
        )}
        <PedalButton pedal="throttle" label="油門 THROTTLE" onPedalChange={onPedalChange} />
      </div>
    </div>
  );
}

export function RidingControls({
  title, shiftMode,
  volume, onVolumeChange, tuning, onTuningChange, availableTunings,
  acousticEnvironment = "open", onAcousticEnvironmentChange,
  listeningMode = "balanced", onListeningModeChange,
  canToggleRotaryPort = false, rotaryPortEnabled = false, onToggleRotaryPort,
  canToggleTurboFlutter = false, turboFlutterEnabled = false, onToggleTurboFlutter,
  launchControlEnabled = false, launchRpm, onToggleLaunchControl,
  advancedTractionEnabled = false, onToggleAdvancedTraction,
  tcsEnabled = true, onToggleTcs,
  burnoutEnabled = false, onToggleBurnout,
  wetSurfaceEnabled = false, onToggleWetSurface,
  manualBlipEnabled = false, onToggleManualBlip,
  nosShotPs = 0,
  recordingComparison, driveSettings,
}: Omit<
  RidingControlsProps,
  "powerOn" | "pitControls" | "engineFailed" | "onToggleEngine" | "onReset" | "audioStatus" | "onToggleAudio"
  | "onShift" | "onPedalChange" | "resetKey" | "nosBottlePct" | "nosActive" | "onNosChange"
>) {
  const [page, setPage] = useState<(typeof SETTING_PAGES)[number]["id"]>("sound");
  return (
    <section className="game-settings" aria-label={title}>
      <div className="game-view-tabs" role="group" aria-label="電控音訊頁面">
        {SETTING_PAGES.map(({ id, label }) => (
          <button key={id} type="button" className="mode-button" aria-pressed={page === id}
            onClick={() => setPage(id)}>{label}</button>
        ))}
      </div>
      {page === "sound" && <>
      <div className="secondary-settings-grid">
        <div className="volume-controls">
          <label className="volume-label" htmlFor="engine-volume">音量</label>
          <input
            className="volume-slider"
            id="engine-volume"
            type="range"
            min={0}
            max={100}
            value={volume}
            aria-valuetext={`${volume}%`}
            onChange={(event) => onVolumeChange(event.currentTarget.valueAsNumber)}
          />
          <span className="volume-value" aria-hidden="true">{volume}%</span>
        </div>
        <div className="tuning-controls">
          <label htmlFor="engine-voicing">合成音色</label>
          <div className="tuning-select-wrap">
            <select
              className="tuning-select"
              id="engine-voicing"
              value={tuning.id}
              onChange={(event) => {
                const next = availableTunings.find((profile) => profile.id === event.currentTarget.value);
                if (next) onTuningChange(next);
              }}
            >
              {availableTunings.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.label} · {profile.version}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
      {onListeningModeChange && (
        <div className="acoustic-env-controls" role="group" aria-label="外放與耳機聽感校準">
          <span className="acoustic-env-label">聽感／保護</span>
          {LISTENING_MODES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="mode-button"
              title={preset.description}
              aria-pressed={listeningMode === preset.id}
              onClick={() => onListeningModeChange(preset.id)}
            >
              {preset.shortLabel}
            </button>
          ))}
        </div>
      )}
      </>}
      {page === "scene" && onAcousticEnvironmentChange && (
        <div className="acoustic-env-controls" role="group" aria-label="聲學空間與像素場景">
          <span className="acoustic-env-label">場景／聲學</span>
          {ACOUSTIC_ENVIRONMENTS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="mode-button"
              title={preset.description}
              aria-pressed={acousticEnvironment === preset.id}
              onClick={() => onAcousticEnvironmentChange(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
      {page === "drive" && <>
      <div className="mod-effect-toggles" role="group" aria-label="電控與改裝聲浪特效（可複選）">
        <span className="mod-effect-label">電控／路況</span>
        {onToggleLaunchControl && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={launchControlEnabled}
            onClick={onToggleLaunchControl}
          >
            🚀 彈射 LC{launchRpm ? ` (${launchRpm})` : ""}
          </button>
        )}
        {onToggleAdvancedTraction && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={advancedTractionEnabled}
            onClick={onToggleAdvancedTraction}
          >
            🛞 進階抓地／孤輪
          </button>
        )}
        {(advancedTractionEnabled || wetSurfaceEnabled) && onToggleTcs && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={tcsEnabled}
            onClick={onToggleTcs}
          >
            🛡️ TCS 防滑
          </button>
        )}
        {onToggleWetSurface && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={wetSurfaceEnabled}
            onClick={onToggleWetSurface}
          >
            🌧️ 暴雨濕地
          </button>
        )}
        {onToggleBurnout && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={burnoutEnabled}
            onClick={onToggleBurnout}
          >
            🔥 原地燒胎
          </button>
        )}
        {shiftMode === "MT" && onToggleManualBlip && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={manualBlipEnabled}
            onClick={onToggleManualBlip}
          >
            🎯 手動補油挑戰
          </button>
        )}
        {canToggleRotaryPort && onToggleRotaryPort && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={rotaryPortEnabled}
            onClick={onToggleRotaryPort}
          >
            轉子・橋式汽口 (Brap)
          </button>
        )}
        {canToggleTurboFlutter && onToggleTurboFlutter && (
          <button
            type="button"
            className="mode-button"
            aria-pressed={turboFlutterEnabled}
            onClick={onToggleTurboFlutter}
          >
            進氣・渦輪顫振 (Stu-tu-tu)
          </button>
        )}
        {driveSettings}
      </div>
      <p className="controls-shortcut-hint">
        踏板上滑 0–100%，放手歸零。<code>W/↑</code> 油門、<code>S/↓</code> 煞車、<code>Q/E</code> 換檔{nosShotPs > 0 ? <>、<code>N</code> 氮氣</> : ""}。
      </p>
      </>}
      {page === "record" && recordingComparison}
    </section>
  );
}
