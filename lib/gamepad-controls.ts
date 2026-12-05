type Pedal = "throttle" | "brake";

export interface GamepadInput extends Record<Pedal, number> {
  readonly downshift: boolean;
  readonly upshift: boolean;
  readonly lane: -1 | 0 | 1;
}

export const NEUTRAL_GAMEPAD_INPUT: GamepadInput = {
  throttle: 0,
  brake: 0,
  downshift: false,
  upshift: false,
  lane: 0,
};

const TRIGGER_DEAD_ZONE = 0.035;

export function readStandardGamepad(
  gamepad: Pick<Gamepad, "buttons" | "axes" | "mapping" | "connected">,
  previousLane: GamepadInput["lane"],
): GamepadInput {
  if (!gamepad.connected || gamepad.mapping !== "standard") return NEUTRAL_GAMEPAD_INPUT;

  function buttonValue(index: number): number {
    const value = gamepad.buttons[index]?.value;
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  }

  function trigger(index: number): number {
    const value = Math.max(0, (buttonValue(index) - TRIGGER_DEAD_ZONE) / (1 - TRIGGER_DEAD_ZONE));
    return Math.round(value * 100) / 100;
  }

  const stickX = gamepad.axes[0] ?? 0;
  const left = buttonValue(14) >= 0.5 || stickX < (previousLane === -1 ? -0.3 : -0.65);
  const right = buttonValue(15) >= 0.5 || stickX > (previousLane === 1 ? 0.3 : 0.65);
  return {
    brake: trigger(6),
    throttle: trigger(7),
    downshift: buttonValue(4) >= 0.5,
    upshift: buttonValue(5) >= 0.5,
    lane: left === right ? 0 : left ? -1 : 1,
  };
}

export function gamepadInputIsNeutral(input: GamepadInput): boolean {
  return !input.throttle && !input.brake && !input.downshift && !input.upshift && !input.lane;
}

export function combinePedalOpening(manual: number, controller: number): number {
  const validManual = Number.isFinite(manual) ? Math.min(1, Math.max(0, manual)) : 0;
  return Math.max(validManual, controller);
}
