import { TIRE_MAX_GRIP_C, TIRE_MIN_GRIP_C, tireGripForTemperature } from "../lib/drag-conditions";

export function DragPreparation({ enabled, temperatureC, burnout, canBurnout, onToggleThermals, onToggleBurnout }: {
  enabled: boolean;
  temperatureC: number;
  burnout: boolean;
  canBurnout: boolean;
  onToggleThermals: () => void;
  onToggleBurnout: () => void;
}) {
  const condition = temperatureC < TIRE_MIN_GRIP_C ? "胎冷" : temperatureC > TIRE_MAX_GRIP_C ? "過熱" : "甜蜜區";
  return (
    <section className="drag-preparation" aria-label="零四胎溫準備">
      <div className="mini-gauge" data-danger={temperatureC > TIRE_MAX_GRIP_C || undefined}>
        <div className="mini-gauge-head"><span>後輪胎溫</span><strong data-tire-zone={condition}>{Math.round(temperatureC)}°C · {condition}</strong></div>
        <meter min={28} max={155} low={TIRE_MIN_GRIP_C} high={TIRE_MAX_GRIP_C} optimum={95} value={temperatureC}>後輪胎溫</meter>
        <span className="drag-race-sub">85–105°C 遊戲抓地區 · {enabled ? `${Math.round(100 * tireGripForTemperature(temperatureC))}% 胎溫抓地` : "一般抓地"}</span>
      </div>
      <div className="replay-controls">
        <button type="button" className="mode-button" aria-pressed={enabled} onClick={onToggleThermals}>胎溫挑戰</button>
        <button type="button" className="mode-button" aria-pressed={burnout} disabled={!burnout && !canBurnout} onClick={onToggleBurnout}>
          {burnout ? "結束燒胎" : "原地暖胎"}
        </button>
      </div>
      {enabled && <small>排位前發動並入一檔，開啟暖胎後加油，達到綠區便結束燒胎。</small>}
    </section>
  );
}
