"use client";

const LED_COUNT = 12;

export function ShiftLightBar({
  rpm,
  referenceRpm,
  limiterCut,
  launchActive,
  engineOn,
}: {
  rpm: number;
  referenceRpm: number;
  limiterCut: boolean;
  launchActive: boolean;
  engineOn: boolean;
}) {
  const startRpm = referenceRpm * 0.70;
  const shiftNowRpm = referenceRpm * 0.975;
  const span = Math.max(400, shiftNowRpm - startRpm);
  const ratio = engineOn ? Math.min(1, Math.max(0, (rpm - startRpm) / span)) : 0;
  const activeLeds = engineOn ? Math.round(ratio * LED_COUNT) : 0;
  const shiftNow = engineOn && (rpm >= shiftNowRpm || limiterCut);

  return (
    <div
      className="shift-light-bar"
      data-shift-now={shiftNow || undefined}
      data-launch={launchActive || undefined}
      aria-label="超轉換檔序列指示燈"
    >
      <div className="shift-light-leds" aria-hidden="true">
        {Array.from({ length: LED_COUNT }, (_, index) => {
          const zone = index < 5 ? "green" : index < 9 ? "red" : "blue";
          const lit = shiftNow
            ? true
            : launchActive
              ? index < 4 || index >= LED_COUNT - 4
              : index < activeLeds;
          return (
            <span
              key={index}
              className="shift-led"
              data-zone={zone}
              data-lit={lit || undefined}
            />
          );
        })}
      </div>
      {(shiftNow || launchActive) && (
        <span className="shift-light-tag">
          {launchActive ? "LC 彈射待命" : limiterCut ? "LIMITER 斷油" : "SHIFT 換檔"}
        </span>
      )}
    </div>
  );
}
