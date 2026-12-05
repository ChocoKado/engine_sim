import { useCallback, useEffect, useRef, useState } from "react";
import {
  combinePedalOpening,
  gamepadInputIsNeutral,
  NEUTRAL_GAMEPAD_INPUT,
  readStandardGamepad,
} from "../lib/gamepad-controls";
import type { GamepadInput } from "../lib/gamepad-controls";

type Pedal = "throttle" | "brake";
type Direction = -1 | 1;

export function useGamepadControls({ enabled, onPedalChange, onShift, resetKey, onLaneChange }: {
  enabled: boolean;
  onPedalChange: (pedal: Pedal, opening: number) => void;
  onShift: (direction: Direction) => void;
  resetKey: number;
  onLaneChange?: (direction: Direction) => void;
}) {
  const manual = useRef<Record<Pedal, number>>({ throttle: 0, brake: 0 });
  const applied = useRef<Record<Pedal, number>>({ throttle: 0, brake: 0 });
  const controller = useRef<GamepadInput>(NEUTRAL_GAMEPAD_INPUT);
  const currentPad = useRef<Gamepad | null>(null);
  const latestActions = useRef({ onShift, onLaneChange });
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    latestActions.current = { onShift, onLaneChange };
  }, [onShift, onLaneChange]);

  const publishPedal = useCallback((pedal: Pedal) => {
    const opening = combinePedalOpening(manual.current[pedal], controller.current[pedal]);
    if (opening === applied.current[pedal]) return;
    applied.current[pedal] = opening;
    onPedalChange(pedal, opening);
  }, [onPedalChange]);

  const setPedal = useCallback((pedal: Pedal, opening: number) => {
    manual.current[pedal] = opening;
    publishPedal(pedal);
  }, [publishPedal]);

  useEffect(() => {
    if (!enabled || typeof navigator.getGamepads !== "function") return;
    let frame = 0;
    let retry = 0;
    let needsNeutral = true;
    let focused = document.hasFocus();

    function cancelPolling() {
      cancelAnimationFrame(frame);
      window.clearTimeout(retry);
    }

    function releaseController() {
      const actuator = currentPad.current?.vibrationActuator;
      if (actuator?.reset) void actuator.reset().catch(() => undefined);
      currentPad.current = null;
      controller.current = NEUTRAL_GAMEPAD_INPUT;
      needsNeutral = true;
      publishPedal("throttle");
      publishPedal("brake");
      setConnected(false);
    }

    function poll() {
      cancelPolling();
      if (document.hidden || !focused) return;

      let gamepad: Gamepad | undefined;
      try {
        const pads = navigator.getGamepads();
        const currentIndex = currentPad.current?.index;
        const samePad = currentIndex === undefined ? null : pads[currentIndex];
        gamepad = samePad?.connected && samePad.mapping === "standard" ? samePad
          : Array.from(pads).find((pad): pad is Gamepad => Boolean(pad?.connected && pad.mapping === "standard"));
      } catch {
        releaseController();
        return;
      }

      if (!gamepad) {
        if (currentPad.current) releaseController();
        retry = window.setTimeout(poll, 250);
        return;
      }

      if (currentPad.current?.index !== gamepad.index || currentPad.current?.id !== gamepad.id) {
        releaseController();
        setConnected(true);
      }
      currentPad.current = gamepad;

      const previous = controller.current;
      const input = readStandardGamepad(gamepad, previous.lane);
      if (needsNeutral) {
        needsNeutral = !gamepadInputIsNeutral(input);
      } else {
        controller.current = input;
        publishPedal("throttle");
        publishPedal("brake");
        const actions = latestActions.current;
        if (input.downshift && !previous.downshift) actions.onShift(-1);
        if (input.upshift && !previous.upshift) actions.onShift(1);
        if (input.lane && input.lane !== previous.lane) actions.onLaneChange?.(input.lane);
      }
      frame = requestAnimationFrame(poll);
    }

    function releaseAll() {
      cancelPolling();
      manual.current = { throttle: 0, brake: 0 };
      releaseController();
    }

    function onVisibilityChange() {
      if (document.hidden) releaseAll();
      else poll();
    }

    function onBlur() {
      focused = false;
      releaseAll();
    }

    function onFocus() {
      focused = true;
      poll();
    }

    function onDisconnect(event: GamepadEvent) {
      if (currentPad.current?.index === event.gamepad.index) releaseController();
      poll();
    }

    poll();
    window.addEventListener("gamepadconnected", poll);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("gamepadconnected", poll);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      releaseAll();
    };
  }, [enabled, publishPedal, resetKey]);

  const vibrate = useCallback((strength = 0.45) => {
    const actuator = currentPad.current?.vibrationActuator;
    if (!actuator?.playEffect || document.hidden || !Number.isFinite(strength)) return;
    const magnitude = Math.max(0, Math.min(1, strength));
    void actuator.playEffect("dual-rumble", {
      duration: 120,
      startDelay: 0,
      strongMagnitude: magnitude,
      weakMagnitude: magnitude * 0.55,
    }).catch(() => undefined);
  }, []);

  return { setPedal, connected, vibrate };
}
