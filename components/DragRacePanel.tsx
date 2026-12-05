"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Vehicle } from "../data/vehicles";
import {
  ALL_TERRESTRIAL_OPPONENTS,
  OPPONENT_REACTION_SECONDS,
  opponentElapsedSeconds,
  pickDefaultOpponent,
  sampleOpponentAtTime,
  simulateOpponentDragRun,
} from "../lib/drag-race";
import type { CatalogOpponent } from "../lib/drag-race";
import type { OpponentDragRun } from "../lib/drag-race";
import { calculateQuickDragReward } from "../lib/career-mode";
import type { CompletedDrag } from "../lib/drag-recording";
import type { DecodedGhost } from "../lib/ghost-code";
import type { PerformanceTimer } from "../lib/simulation";
import { computePerformanceRating } from "../lib/vehicle-builds";
import type { TuningBuild } from "../lib/vehicle-builds";
import { GhostExchange } from "./GhostExchange";
import { GameDialog } from "./GameDialog";

const CATEGORY_OPTIONS: readonly { value: CatalogOpponent["category"]; label: string }[] = [
  { value: "motorcycle", label: "機車" },
  { value: "car", label: "汽車" },
  { value: "formula1", label: "F1" },
  { value: "endurance", label: "耐力賽" },
];

type TreeStage = "idle" | "prestage" | "stage" | "amber1" | "amber2" | "amber3" | "green" | "foul";

export function DragRacePanel({
  vehicle,
  baseVehicle,
  build,
  completedDrag,
  onApplyRecipe,
  perfTimer,
  currentSpeedKmh,
  wetSurface,
  nosTier,
  onPrepareRace,
  readLaunchTimestamp,
  onOpponentStartChange,
  onOpponentChange,
  onEarnCash,
}: {
  vehicle: Vehicle;
  baseVehicle: Vehicle;
  build: TuningBuild;
  completedDrag: CompletedDrag | null;
  onApplyRecipe?: (build: TuningBuild) => boolean;
  perfTimer: PerformanceTimer;
  currentSpeedKmh: number;
  wetSurface: boolean;
  nosTier: Parameters<typeof computePerformanceRating>[1];
  onPrepareRace: () => Promise<boolean>;
  readLaunchTimestamp: () => number | null;
  onOpponentStartChange: (timestamp: number | null | undefined) => void;
  onOpponentChange?: (opponent: Vehicle, run?: OpponentDragRun, build?: TuningBuild) => void;
  onEarnCash?: (cashEarned: number, won: boolean) => void;
}) {
  const defaultOpponent = useMemo(() => pickDefaultOpponent(vehicle), [vehicle]);
  const [opponentId, setOpponentId] = useState<string>(defaultOpponent.id);
  const [customLocked, setCustomLocked] = useState(false);
  const [ghost, setGhost] = useState<DecodedGhost | null>(null);
  const ranAgainstGhost = useRef(false);

  const [treeStage, setTreeStage] = useState<TreeStage>("idle");
  const [reactionTimeS, setReactionTimeS] = useState<number | null>(null);
  const [treeMessage, setTreeMessage] = useState<string | null>(null);
  const [lastRewardCash, setLastRewardCash] = useState<number | null>(null);
  const settledRunRef = useRef<string | null>(null);
  const greenTimestampRef = useRef<number | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const startingRequest = useRef<object | null>(null);

  function clearTreeTimers() {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  }

  useEffect(() => {
    function cancelHiddenRace() {
      if (!document.hidden) return;
      startingRequest.current = null;
      clearTreeTimers();
      greenTimestampRef.current = null;
      setTreeStage("idle");
      setReactionTimeS(null);
      setTreeMessage(null);
      onOpponentStartChange(undefined);
    }
    document.addEventListener("visibilitychange", cancelHiddenRace);
    return () => {
      document.removeEventListener("visibilitychange", cancelHiddenRace);
      startingRequest.current = null;
      clearTreeTimers();
      onOpponentStartChange(undefined);
    };
  }, [onOpponentStartChange]);

  useEffect(() => {
    if (!customLocked) {
      setOpponentId(defaultOpponent.id);
    }
  }, [customLocked, defaultOpponent.id]);

  const opponentEntry = useMemo(
    () => ALL_TERRESTRIAL_OPPONENTS.find((entry) => entry.vehicle.id === opponentId)
      ?? ALL_TERRESTRIAL_OPPONENTS.find((entry) => entry.vehicle.id === defaultOpponent.id)
      ?? ALL_TERRESTRIAL_OPPONENTS[0],
    [defaultOpponent.id, opponentId],
  );
  const [categoryFilter, setCategoryFilter] = useState<CatalogOpponent["category"]>(opponentEntry.category);

  useEffect(() => {
    setCategoryFilter(opponentEntry.category);
  }, [opponentEntry.category]);

  useEffect(() => {
    onOpponentChange?.(ghost?.vehicle ?? opponentEntry.vehicle, ghost?.run ?? undefined, ghost?.build);
  }, [ghost, onOpponentChange, opponentEntry.vehicle]);

  useEffect(() => {
    if (treeStage === "idle" || treeStage === "foul" || reactionTimeS !== null) return;
    const launchAtMs = readLaunchTimestamp();
    if (launchAtMs === null) return;
    const greenAtMs = greenTimestampRef.current;
    if (greenAtMs === null || launchAtMs < greenAtMs) {
      clearTreeTimers();
      setTreeStage("foul");
      onOpponentStartChange(null);
      setTreeMessage("搶跑犯規，煞停後可重新排位。");
      return;
    }
    const rt = (launchAtMs - greenAtMs) / 1000;
    setReactionTimeS(rt);
    setTreeMessage(rt < 0.18 ? `完美起跑 RT ${rt.toFixed(3)} s` : `起跑反應 RT ${rt.toFixed(3)} s`);
  }, [currentSpeedKmh, perfTimer, onOpponentStartChange, reactionTimeS, readLaunchTimestamp, treeStage]);

  async function startChristmasTree() {
    if (startingRequest.current) return;
    const request = {};
    startingRequest.current = request;
    const ready = await onPrepareRace();
    if (startingRequest.current !== request) return;
    startingRequest.current = null;
    if (!ready) {
      setTreeMessage("煞停並結束燒胎、錄製、重播或 AI 刷圈後，可重新排位。");
      return;
    }
    clearTreeTimers();
    ranAgainstGhost.current = Boolean(ghost);
    setReactionTimeS(null);
    setLastRewardCash(null);
    greenTimestampRef.current = null;
    onOpponentStartChange(null);
    setTreeStage("prestage");
    setTreeMessage("⚪ PRE-STAGE 進入起跑線… 可按住「彈射起步 LC＋煞車＋油門」預建增壓！");

    timersRef.current.push(
      setTimeout(() => {
        setTreeStage("stage");
        setTreeMessage("⚪⚪ STAGE 就位完畢 — 準備看黃燈倒數！");
      }, 450),
      setTimeout(() => setTreeStage("amber1"), 1050),
      setTimeout(() => setTreeStage("amber2"), 1450),
      setTimeout(() => setTreeStage("amber3"), 1850),
      setTimeout(() => {
        const now = performance.now();
        greenTimestampRef.current = now;
        onOpponentStartChange(now);
        setTreeStage("green");
        setTreeMessage("🟢 GREEN LIGHT!! 放開煞車全油門彈射！！");
      }, 2250),
    );
  }

  const categoryVehicles = useMemo(
    () => ALL_TERRESTRIAL_OPPONENTS.filter((entry) => entry.category === categoryFilter && entry.vehicle.id !== vehicle.id),
    [categoryFilter, vehicle.id],
  );

  const opponentRun = useMemo(
    () => ghost?.run ?? simulateOpponentDragRun(opponentEntry.vehicle, wetSurface),
    [ghost, opponentEntry.vehicle, wetSurface],
  );
  const opponent = ghost?.vehicle ?? opponentEntry.vehicle;
  const selfRating = computePerformanceRating(vehicle, nosTier);
  const oppRating = computePerformanceRating(opponent, ghost?.build.nosTier);

  const userFinished = perfTimer.quarterMileSeconds !== null;
  const greenAtMs = treeStage === "idle" ? undefined : treeStage === "green" ? greenTimestampRef.current : null;
  const opponentReaction = opponentRun.reactionTimeSeconds ?? OPPONENT_REACTION_SECONDS;
  const opponentLocked = treeStage !== "idle" && treeStage !== "foul" && !userFinished;
  const effectiveOppElapsed = opponentElapsedSeconds(perfTimer, greenAtMs, typeof performance === "undefined" ? 0 : performance.now(), opponentReaction);
  const liveOpponent = sampleOpponentAtTime(opponentRun, effectiveOppElapsed);
  const userDistM = userFinished ? 400 : Math.min(400, perfTimer.distanceM);
  const oppDistM = liveOpponent.distanceM;
  const gapM = userDistM - oppDistM;

  const bothHaveQuarter = perfTimer.quarterMileSeconds !== null && opponentRun.quarterMileSeconds !== null;
  const totalUserQuarter = bothHaveQuarter ? perfTimer.quarterMileSeconds! + (reactionTimeS ?? 0) : null;
  const totalOppQuarter = bothHaveQuarter ? opponentRun.quarterMileSeconds! + (reactionTimeS !== null ? opponentReaction : 0) : null;
  const timeDelta = totalUserQuarter !== null && totalOppQuarter !== null ? totalUserQuarter - totalOppQuarter : null;

  useEffect(() => {
    if (ghost || ranAgainstGhost.current || treeStage !== "green" || reactionTimeS === null || timeDelta === null || !onEarnCash) return;
    const key = `${greenTimestampRef.current}`;
    if (settledRunRef.current === key) return;
    settledRunRef.current = key;
    const won = timeDelta <= 0;
    const { cashEarned } = calculateQuickDragReward(won, oppRating.score, reactionTimeS);
    setLastRewardCash(cashEarned);
    onEarnCash(cashEarned, won);
  }, [ghost, onEarnCash, oppRating.score, reactionTimeS, timeDelta, treeStage]);

  const [showOpponents, setShowOpponents] = useState(false);
  return (
    <div className="drag-race-panel" role="region" aria-label="0–400 公尺直線加速聖誕樹 PK">
      <div className="drag-race-header">
        <div className="race-event-actions">
          <button
            type="button"
            className="mode-button pcr-stage-btn"
            onClick={startChristmasTree}
          >
            🚦 聖誕樹起跑
          </button>
          <button type="button" className="mode-button" onClick={() => setShowOpponents(true)}>對手</button>
          <GhostExchange base={baseVehicle} build={build} trace={treeStage === "green" ? completedDrag : null}
            reactionTime={reactionTimeS} opponentLocked={opponentLocked} ghost={ghost} onGhostChange={setGhost}
            onApplyRecipe={onApplyRecipe} />
        </div>
        {showOpponents && <GameDialog title="直線 PK 對手" onClose={() => setShowOpponents(false)}>
          <div className="drag-opponent-Pickers">
          <select
            aria-label="對手分類"
            disabled={opponentLocked || Boolean(ghost)}
            value={categoryFilter}
            onChange={(event) => {
              const nextCat = event.currentTarget.value as CatalogOpponent["category"];
              setCategoryFilter(nextCat);
              const firstInCat = ALL_TERRESTRIAL_OPPONENTS.find(
                (entry) => entry.category === nextCat && entry.vehicle.id !== vehicle.id,
              );
              if (firstInCat) {
                setCustomLocked(true);
                setOpponentId(firstInCat.vehicle.id);
              }
            }}
          >
            {CATEGORY_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select
            aria-label="選擇 PK 對手車款"
            disabled={opponentLocked || Boolean(ghost)}
            value={opponentEntry.vehicle.id}
            onChange={(event) => {
              setCustomLocked(true);
              setOpponentId(event.currentTarget.value);
            }}
          >
            {categoryVehicles.map(({ vehicle: candidate }) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.brand} {candidate.name}
              </option>
            ))}
          </select>
          {customLocked && !ghost && (
            <button
              type="button"
              className="mode-button"
              disabled={opponentLocked}
              onClick={() => {
                setCustomLocked(false);
                setOpponentId(defaultOpponent.id);
              }}
            >
              同級推薦
            </button>
          )}
          </div>
        </GameDialog>}
      </div>

      {/* Pixel Car Racer Classic Drag Strip Christmas Tree */}
      <div className="christmas-tree-bar" data-stage={treeStage}>
        <div className="tree-bulbs" aria-label="起跑聖誕樹燈號">
          <span className="tree-bulb tree-white" data-on={treeStage !== "idle" || undefined} title="PRE-STAGE">PRE</span>
          <span className="tree-bulb tree-white" data-on={["stage", "amber1", "amber2", "amber3", "green", "foul"].includes(treeStage) || undefined} title="STAGE">STG</span>
          <span className="tree-bulb tree-amber" data-on={["amber1", "amber2", "amber3"].includes(treeStage) || undefined}>1</span>
          <span className="tree-bulb tree-amber" data-on={["amber2", "amber3"].includes(treeStage) || undefined}>2</span>
          <span className="tree-bulb tree-amber" data-on={treeStage === "amber3" || undefined}>3</span>
          <span className="tree-bulb tree-green" data-on={treeStage === "green" || undefined}>GO</span>
          <span className="tree-bulb tree-red" data-on={treeStage === "foul" || undefined}>FOUL</span>
        </div>
        <span className="tree-callout" role="status">
          {treeMessage ?? "按起跑排位，綠燈亮起再給油。"}
        </span>
      </div>

      <div className="drag-lanes">
        <div className="drag-lane" data-player="self">
          <div className="drag-lane-meta">
            <span>
              <em className={`pi-mini pi-tier-${selfRating.tier.toLowerCase()}`}>{selfRating.tier}{selfRating.score}</em>{" "}
              你 · <strong>{vehicle.name}</strong>
              {reactionTimeS !== null ? ` (RT ${reactionTimeS.toFixed(3)}s)` : ""}
            </span>
            <span>
              {userFinished
                ? `ET ${perfTimer.quarterMileSeconds!.toFixed(2)} s @ ${Math.round(perfTimer.quarterMileSpeedKmh ?? currentSpeedKmh)} km/h`
                : `${userDistM.toFixed(0)} m · ${Math.round(currentSpeedKmh)} km/h`}
            </span>
          </div>
          <div className="drag-track" style={{ "--progress": `${(userDistM / 400) * 100}%` } as CSSProperties}>
            <span className="drag-marker" />
          </div>
        </div>

        <div className="drag-lane" data-player="opponent">
          <div className="drag-lane-meta">
            <span>
              <em className={`pi-mini pi-tier-${oppRating.tier.toLowerCase()}`}>{oppRating.tier}{oppRating.score}</em>{" "}
              {ghost ? "幽靈 · " : "對手 · "}<strong>{opponent.name}</strong>
            </span>
            <span>
              {opponentRun.quarterMileSeconds !== null && (liveOpponent.finished || userFinished)
                ? `ET ${opponentRun.quarterMileSeconds.toFixed(2)} s @ ${Math.round(opponentRun.quarterMileSpeedKmh ?? 0)} km/h`
                : `${oppDistM.toFixed(0)} m · ${Math.round(liveOpponent.speedKmh)} km/h`}
            </span>
          </div>
          <div className="drag-track" style={{ "--progress": `${(oppDistM / 400) * 100}%` } as CSSProperties}>
            <span className="drag-marker" />
          </div>
        </div>
      </div>

      <div className="drag-status-bar">
        {treeStage === "foul" ? (
          <strong className="drag-verdict" data-win="false">
            🔴 搶跑犯規失格 (JUMP START FOUL)！請煞停重按聖誕樹起跑。
          </strong>
        ) : timeDelta !== null ? (
          <strong className="drag-verdict" data-win={timeDelta <= 0 ? "true" : "false"}>
            {timeDelta < -0.005
              ? `🏆 WINNER 衝線勝出！領先 ${Math.abs(timeDelta).toFixed(3)} s${lastRewardCash ? ` · 💰 +$${lastRewardCash.toLocaleString("en-US")}` : ""}`
              : timeDelta > 0.005
                ? `惜敗 +${timeDelta.toFixed(3)} s${lastRewardCash ? ` (+$${lastRewardCash} 津貼)` : ""} — 去「🔧 改裝工坊」調密齒比／大渦輪／NOS 再戰！`
                : `⚡ PHOTO FINISH 平手！${lastRewardCash ? ` · 💰 +$${lastRewardCash.toLocaleString("en-US")}` : ""}`}
          </strong>
        ) : perfTimer.running || userDistM > 0.5 ? (
          <strong className="drag-verdict" data-win={gapM >= 0 ? "true" : "false"}>
            {gapM >= 0 ? `🔥 領先 +${gapM.toFixed(1)} m` : `追趕中 ${gapM.toFixed(1)} m`}
          </strong>
        ) : (
          <span className="drag-hint">
            對手實力 — 0–100：{opponentRun.zeroTo100Seconds?.toFixed(2) ?? "—"} s ／ 0–400m：{opponentRun.quarterMileSeconds?.toFixed(2) ?? "—"} s
          </span>
        )}
      </div>
    </div>
  );
}
