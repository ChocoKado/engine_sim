"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Vehicle } from "../data/vehicles";
import type { SimulationState } from "../lib/simulation";
import {
  advanceTrafficRun,
  advanceWheelieRun,
  changeTrafficLane,
  createTrafficRun,
  createWheelieRun,
  TRAFFIC_CRUISE_KMH,
  TRAFFIC_GOAL_M,
  trafficBounty,
  WHEELIE_MAX_DEG,
  WHEELIE_MIN_DEG,
} from "../lib/race-challenges";
import type { TrafficRun, WheelieRun } from "../lib/race-challenges";
import styles from "./RaceChallengePanel.module.css";

type ChallengeMode = "traffic" | "wheelie";
type Direction = -1 | 1;
type Phase = "ready" | "running" | "paused" | "result";
type Progress = { mode: "traffic"; run: TrafficRun } | { mode: "wheelie"; run: WheelieRun };

interface Props {
  mode: ChallengeMode;
  vehicle: Vehicle;
  readState: () => SimulationState;
  gamepadConnected?: boolean;
  onAwardCash?: (amount: number) => void;
  onVibrate?: (strength?: number) => void;
  laneControl?: RefObject<((direction: Direction) => void) | null>;
}

const WIDTH = 320;
const HEIGHT = 160;
const HORIZON = 43;
const TRAFFIC_PALETTE = ["#7f94a7", "#941f58", "#3e6b8a", "#a17c54", "#4e5890"] as const;

function initialProgress(mode: ChallengeMode): Progress {
  return mode === "traffic" ? { mode, run: createTrafficRun() } : { mode, run: createWheelieRun() };
}

function drawTraffic(ctx: CanvasRenderingContext2D, run: TrafficRun, motorcycle: boolean) {
  function box(color: string, x: number, y: number, width: number, height: number) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(width), Math.ceil(height));
  }

  function roadHalf(y: number) {
    return 23 + (y - HORIZON) * 0.99;
  }

  function laneX(lane: number, y: number) {
    return WIDTH / 2 + (lane - 1) * roadHalf(y) * 2 / 3;
  }

  box("#121628", 0, 0, WIDTH, HEIGHT);
  box("#241c3b", 0, 21, WIDTH, HORIZON - 16);
  box("#845272", 261, 7, 13, 13);
  for (let column = 0; column < 20; column += 1) {
    const roof = 23 + ((column * 29) % 17);
    box("#19172b", column * 17, roof, 15, HORIZON + 3 - roof);
    if (column % 3 !== 0) box("#b88266", column * 17 + 3, roof + 4, 2, 2);
    if (column % 2 !== 0) box("#595572", column * 17 + 8, roof + 7, 2, 2);
  }

  for (let y = HORIZON; y < HEIGHT; y += 1) {
    const half = roadHalf(y);
    const phase = Math.floor((940 / (y - HORIZON + 5) + run.distanceM) / 11) % 2;
    box(phase ? "#272d40" : "#2a3044", WIDTH / 2 - half, y, 2 * half, 1);
    const width = y > 105 ? 2 : 1;
    box(phase ? "#d56a93" : "#563a62", WIDTH / 2 - half, y, width, 1);
    box(phase ? "#d56a93" : "#563a62", WIDTH / 2 + half, y, width, 1);
    if (phase) {
      box("#828594", laneX(0.5, y), y, width, 1);
      box("#828594", laneX(1.5, y), y, width, 1);
    }
  }

  const cars = run.cars.filter((car) => car.gapM > -4 && car.gapM < 255).slice().sort((a, b) => b.gapM - a.gapM);
  for (const car of cars) {
    const scale = 1 / (1 + Math.max(0, car.gapM) * 0.032);
    const y = HORIZON + 102 * scale;
    const x = laneX(car.lane, y);
    const half = 21 * scale;
    const carHeight = 17 * scale;
    box("#171724", x - half, y - 2 * scale, half * 2, 4 * scale);
    box(TRAFFIC_PALETTE[car.index % TRAFFIC_PALETTE.length], x - half, y - carHeight * 0.64, half * 2, carHeight * 0.58);
    box("#111629", x - half * 0.69, y - carHeight, half * 1.38, carHeight * 0.47);
    box("#ff777a", x - half * 0.85, y - carHeight * 0.49, half * 0.33, 2 * scale);
    box("#ff777a", x + half * 0.52, y - carHeight * 0.49, half * 0.33, 2 * scale);
  }

  const x = laneX(run.lanePosition, 151);
  const half = motorcycle ? 10 : 22;
  box("#151724", x - half - 2, 147, half * 2 + 4, 5);
  box(motorcycle ? "#4d8ee7" : "#32b5b2", x - half, 136, half * 2, 12);
  box("#121b2a", x - half * 0.64, 129, half * 1.28, 7);
  box("#b3f0d6", x - half, 136, half * 2, 2);
  box("#ff715d", x - half + 2, 141, half * 0.5, 3);
  box("#ff715d", x + half * 0.5 - 2, 141, half * 0.5, 3);
}

function ChallengeBoard({ mode, vehicle, readState, onAwardCash, gamepadConnected, onVibrate, laneControl }: Props) {
  const [progress, setProgress] = useState<Progress>(() => initialProgress(mode));
  const [phase, setPhase] = useState<Phase>("ready");
  const [bestWheelieM, setBestWheelieM] = useState(0);
  const progressRef = useRef(progress);
  const canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ onAwardCash, onVibrate });
  const wheelieBest = useRef(0);
  const isMotorcycle = !vehicle.kind;
  const storageKey = `engine_sim.wheelie.${vehicle.id}`;

  useEffect(() => {
    callbacks.current = { onAwardCash, onVibrate };
  }, [onAwardCash, onVibrate]);

  useEffect(() => {
    if (mode !== "wheelie") return;
    try {
      const saved = Number(localStorage.getItem(storageKey));
      if (Number.isFinite(saved) && saved > 0) wheelieBest.current = saved;
    } catch {
      // A blocked storage policy keeps best results available for the current page.
    }
    setBestWheelieM(wheelieBest.current);
  }, [mode, storageKey]);

  const moveLane = useCallback((direction: Direction) => {
    const current = progressRef.current;
    if (phase !== "running" || current.mode !== "traffic") return;
    const run = changeTrafficLane(current.run, direction);
    if (run === current.run) return;
    progressRef.current = { mode: "traffic", run };
    setProgress(progressRef.current);
  }, [phase]);

  useEffect(() => {
    if (mode !== "traffic") return;
    if (laneControl) laneControl.current = moveLane;
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || phase !== "running") return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]")) return;
      const key = event.key.toLowerCase();
      if (key !== "arrowleft" && key !== "arrowright" && key !== "a" && key !== "d") return;
      event.preventDefault();
      moveLane(key === "arrowleft" || key === "a" ? -1 : 1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (laneControl?.current === moveLane) laneControl.current = null;
    };
  }, [laneControl, mode, moveLane, phase]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    const initial = progressRef.current;
    if (ctx && initial.mode === "traffic") drawTraffic(ctx, initial.run, isMotorcycle);
    if (phase !== "running") return;

    let frameId = 0;
    let lastTimestamp = 0;
    let lastUiTime = 0;

    function update(timestamp: number) {
      if (document.hidden) return;
      const dt = lastTimestamp ? (timestamp - lastTimestamp) / 1000 : 0;
      lastTimestamp = timestamp;
      const state = readState();
      const current = progressRef.current;
      let finished: boolean;

      if (current.mode === "traffic") {
        const run = advanceTrafficRun(current.run, state.vehicleSpeed, dt);
        progressRef.current = { mode: "traffic", run };
        if (ctx) drawTraffic(ctx, run, isMotorcycle);
        if (run.nearMisses > current.run.nearMisses) callbacks.current.onVibrate?.(0.28);
        finished = run.status !== "running";
        if (run.status === "collision") callbacks.current.onVibrate?.(0.9);
        if (run.status === "clear") {
          callbacks.current.onAwardCash?.(trafficBounty(run));
          callbacks.current.onVibrate?.(0.55);
        }
      } else {
        const run = advanceWheelieRun(current.run, state.wheelieAngleRad, state.vehicleSpeed, dt);
        progressRef.current = { mode: "wheelie", run };
        finished = run.status !== "waiting" && run.status !== "balancing";
        if (run.status === "overlift") callbacks.current.onVibrate?.(0.7);
        if (run.status === "landed" && run.distanceM > wheelieBest.current) {
          wheelieBest.current = run.distanceM;
          setBestWheelieM(run.distanceM);
          callbacks.current.onVibrate?.(0.5);
          try {
            localStorage.setItem(storageKey, String(run.distanceM));
          } catch {
            // The current page still retains the result.
          }
        }
      }

      if (finished || timestamp - lastUiTime >= 95) {
        setProgress(progressRef.current);
        lastUiTime = timestamp;
      }
      if (finished) setPhase("result");
      else frameId = requestAnimationFrame(update);
    }

    function pause() {
      setProgress(progressRef.current);
      setPhase("paused");
    }

    function pauseWhenHidden() {
      if (document.hidden) pause();
    }

    document.addEventListener("visibilitychange", pauseWhenHidden);
    window.addEventListener("blur", pause);
    frameId = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      window.removeEventListener("blur", pause);
    };
  }, [isMotorcycle, phase, readState, storageKey]);

  function start() {
    progressRef.current = initialProgress(mode);
    setProgress(progressRef.current);
    setPhase("running");
  }

  if (mode === "wheelie" && !isMotorcycle) {
    return <section className={styles.panel} aria-label="孤輪平衡挑戰"><p>車庫選擇機車後可參加孤輪平衡挑戰。</p></section>;
  }

  const traffic = progress.mode === "traffic" ? progress.run : null;
  const wheelie = progress.mode === "wheelie" ? progress.run : null;
  const status = phase === "paused" ? "挑戰暫停" : traffic?.status === "collision" ? "擦撞車流，挑戰結束"
    : traffic?.status === "clear" ? `通過終點，賞金 ＄${trafficBounty(traffic).toLocaleString("en-US")}`
    : traffic?.status === "timeout" || wheelie?.status === "timeout" ? "挑戰時間到"
    : wheelie?.status === "landed" ? `已落地，孤輪距離 ${wheelie.distanceM.toFixed(1)} m`
    : wheelie?.status === "overlift" ? `車頭角度超過平衡區，已記錄本趟 ${wheelie.distanceM.toFixed(1)} m`
    : null;

  return (
    <section className={styles.panel} data-mode={mode} aria-label={mode === "traffic" ? "灣岸車流閃避" : "孤輪平衡挑戰"}>
      <div className={styles.heading}>
        <div>
          <h2>{mode === "traffic" ? "灣岸車流閃避" : "孤輪平衡挑戰"}</h2>
          <p>{mode === "traffic" ? `近距離變道超車疊加連擊，時速 ${TRAFFIC_CRUISE_KMH} km/h 以上計入巡航賞金。`
            : `控制油門維持 ${WHEELIE_MIN_DEG}°–${WHEELIE_MAX_DEG}°，由實際車速計算單趟孤輪距離。`}</p>
        </div>
        <div className={styles.actions}>
          {phase === "running" ? (
            <button className="mode-button" type="button" onClick={() => { setProgress(progressRef.current); setPhase("paused"); }}>暫停</button>
          ) : (
            <>
              {phase === "paused" && <button className="mode-button" type="button" onClick={() => setPhase("running")}>繼續</button>}
              <button className="mode-button" type="button" onClick={start}>{phase === "ready" ? "開始挑戰" : "重新挑戰"}</button>
            </>
          )}
        </div>
      </div>

      {traffic && <>
        <canvas className={styles.trafficCanvas} ref={canvas} width={WIDTH} height={HEIGHT} aria-label="三線道夜色車流示意" />
        <div className={styles.stats}>
          <div><span>進度</span><strong>{Math.floor(traffic.distanceM)}／{TRAFFIC_GOAL_M} m</strong></div>
          <div><span>貼身超車</span><strong>{traffic.nearMisses}</strong></div>
          <div><span>連擊／最高</span><strong>{traffic.combo}× ／ {traffic.bestCombo}×</strong></div>
          <div><span>高速巡航</span><strong>{Math.floor(traffic.cruiseM)} m</strong></div>
        </div>
        <div className={styles.laneActions}>
          <button type="button" className="mode-button" disabled={phase !== "running" || traffic.lane <= 0} onClick={() => moveLane(-1)}>← 向左變道</button>
          <span>車道 {traffic.lane + 1}／3</span>
          <button type="button" className="mode-button" disabled={phase !== "running" || traffic.lane >= 2} onClick={() => moveLane(1)}>向右變道 →</button>
        </div>
      </>}

      {wheelie && <>
        <div className={styles.stats}>
          <div><span>車頭角度</span><strong>{wheelie.angleDeg.toFixed(1)}°</strong></div>
          <div><span>本趟距離</span><strong>{wheelie.distanceM.toFixed(1)} m</strong></div>
          <div><span>本車紀錄</span><strong>{bestWheelieM.toFixed(1)} m</strong></div>
        </div>
        <meter className={styles.angleMeter} min={0} max={20} low={WHEELIE_MIN_DEG} high={WHEELIE_MAX_DEG} optimum={12}
          value={Math.min(20, wheelie.angleDeg)} aria-label="前輪抬升角度" />
      </>}

      {status && <p className={styles.result} role="status">{status}</p>}
      <p className={styles.controls}>
        {gamepadConnected ? "手把已連線・右扳機油門、左扳機煞車、肩鍵換檔" : "支援瀏覽器辨識為標準配置的 PS／Xbox 手把"}
        {traffic && (gamepadConnected ? "、方向鍵或左搖桿變道" : "。鍵盤 A／D 或 ←／→ 可變道。")}
      </p>
    </section>
  );
}

export function RaceChallengePanel(props: Props) {
  return <ChallengeBoard key={`${props.mode}/${props.vehicle.id}`} {...props} />;
}
