"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Vehicle } from "../data/vehicles";
import {
  applyTournamentRoundResult,
  buildCupBracketOpponents,
  TOURNAMENT_CUPS,
} from "../lib/career-mode";
import type { CareerState, TournamentCup, TournamentRound } from "../lib/career-mode";
import {
  OPPONENT_REACTION_SECONDS,
  opponentElapsedSeconds,
  sampleOpponentAtTime,
  simulateOpponentDragRun,
} from "../lib/drag-race";
import type { PerformanceTimer } from "../lib/simulation";
import { computePerformanceRating } from "../lib/vehicle-builds";
import type { NosTier } from "../lib/vehicle-builds";

type TreeStage = "idle" | "prestage" | "stage" | "amber1" | "amber2" | "amber3" | "green" | "foul";

const ROUND_LABELS: readonly [string, string, string] = ["八強賽 QF", "四強賽 SF", "總決賽 BOSS"];

export function TournamentLadderPanel({
  vehicle,
  perfTimer,
  currentSpeedKmh,
  wetSurface,
  nosTier,
  career,
  onChangeCareer,
  onPrepareRace,
  readLaunchTimestamp,
  onOpponentStartChange,
  onOpponentChange,
}: {
  vehicle: Vehicle;
  perfTimer: PerformanceTimer;
  currentSpeedKmh: number;
  wetSurface: boolean;
  nosTier: NosTier;
  career: CareerState;
  onChangeCareer: (next: CareerState) => void;
  onPrepareRace: () => Promise<boolean>;
  readLaunchTimestamp: () => number | null;
  onOpponentStartChange: (timestamp: number | null | undefined) => void;
  onOpponentChange?: (opponent: Vehicle) => void;
}) {
  const selfRating = useMemo(() => computePerformanceRating(vehicle, nosTier), [vehicle, nosTier]);
  const recommendedCup = useMemo(
    () => TOURNAMENT_CUPS.find((c) => selfRating.score <= c.maxPi) ?? TOURNAMENT_CUPS[TOURNAMENT_CUPS.length - 1],
    [selfRating.score],
  );

  const [selectedCupId, setSelectedCupId] = useState<string>(recommendedCup.id);
  const [round, setRound] = useState<TournamentRound>(0);
  const [treeStage, setTreeStage] = useState<TreeStage>("idle");
  const [reactionTimeS, setReactionTimeS] = useState<number | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const greenTimestampRef = useRef<number | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const startingRequest = useRef<object | null>(null);
  const roundSettled = useRef(false);
  const roundSettlementId = useRef<string | undefined>(undefined);

  const activeCup: TournamentCup = useMemo(
    () => TOURNAMENT_CUPS.find((c) => c.id === selectedCupId) ?? TOURNAMENT_CUPS[0],
    [selectedCupId],
  );

  const bracket = useMemo(
    () => buildCupBracketOpponents(activeCup, vehicle.id),
    [activeCup, vehicle.id],
  );
  const opponent = bracket[round];
  const oppRating = useMemo(() => computePerformanceRating(opponent), [opponent]);
  const opponentRun = useMemo(() => simulateOpponentDragRun(opponent, wetSurface), [opponent, wetSurface]);

  function clearTreeTimers() {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  }

  useEffect(() => {
    onOpponentChange?.(opponent);
  }, [onOpponentChange, opponent]);

  useEffect(() => {
    function cancelHiddenRace() {
      if (!document.hidden) return;
      startingRequest.current = null;
      clearTreeTimers();
      setTreeStage("idle");
      setReactionTimeS(null);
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
    if (treeStage === "idle" || treeStage === "foul" || reactionTimeS !== null || roundSettled.current) return;
    const launchAtMs = readLaunchTimestamp();
    if (launchAtMs === null) return;
    const greenAtMs = greenTimestampRef.current;
    if (greenAtMs === null || launchAtMs < greenAtMs) {
      roundSettled.current = true;
      clearTreeTimers();
      setTreeStage("foul");
      onOpponentStartChange(null);
      const outcome = applyTournamentRoundResult(career, activeCup, round, false, null, roundSettlementId.current);
      onChangeCareer(outcome.nextCareer);
      setRound(0);
      setStatusBanner(`🔴 紅燈搶跑淘汰！八強重來（獲參賽津貼 +$${outcome.cashEarned}）`);
      return;
    }
    const rt = (launchAtMs - greenAtMs) / 1000;
    setReactionTimeS(rt);
    setStatusBanner(rt <= 0.12 ? `⚡ 神級反應 RT ${rt.toFixed(3)}s (+$600 加成待結算)` : `🟢 起跑反應 RT ${rt.toFixed(3)}s`);
  }, [activeCup, career, currentSpeedKmh, onChangeCareer, onOpponentStartChange, perfTimer, readLaunchTimestamp, reactionTimeS, round, treeStage]);

  useEffect(() => {
    if (roundSettled.current || treeStage !== "green" || reactionTimeS === null
      || perfTimer.quarterMileSeconds === null || opponentRun.quarterMileSeconds === null) return;
    roundSettled.current = true;
    setTreeStage("idle");
    onOpponentStartChange(undefined);
    const userTotal = perfTimer.quarterMileSeconds + reactionTimeS;
    const oppTotal = opponentRun.quarterMileSeconds + OPPONENT_REACTION_SECONDS;
    const won = userTotal <= oppTotal;
    const outcome = applyTournamentRoundResult(career, activeCup, round, won, reactionTimeS, roundSettlementId.current);
    onChangeCareer(outcome.nextCareer);
    if (outcome.cupCompleted) {
      const crateNotice = outcome.crateEarned ? " 稀有箱已送到改裝廠的外觀分頁。" : "";
      setStatusBanner(`🏆 制霸「${activeCup.title}」總冠軍！抱走賞金 +$${outcome.cashEarned.toLocaleString("en-US")}！${crateNotice}`);
      setRound(0);
    } else if (won) {
      setStatusBanner(`✅ 晉級${ROUND_LABELS[outcome.nextRound]}！本輪贏得 +$${outcome.cashEarned.toLocaleString("en-US")}！煞停後點「下一輪起跑」`);
      setRound(outcome.nextRound);
    } else {
      setStatusBanner(`❌ 惜敗 ${(userTotal - oppTotal).toFixed(2)}s 止步本輪（安慰賞金 +$${outcome.cashEarned}），可回車庫升級再戰！`);
      setRound(0);
    }
  }, [activeCup, career, onChangeCareer, onOpponentStartChange, opponentRun.quarterMileSeconds, perfTimer.quarterMileSeconds, reactionTimeS, round, treeStage]);

  async function startRoundTree() {
    if (startingRequest.current) return;
    const req = {};
    startingRequest.current = req;
    const ready = await onPrepareRace();
    if (startingRequest.current !== req) return;
    startingRequest.current = null;
    if (!ready) {
      setStatusBanner("請先煞停並結束錄製／重播／AI 刷圈，再進入錦標賽起跑線。");
      return;
    }
    clearTreeTimers();
    setReactionTimeS(null);
    roundSettled.current = false;
    roundSettlementId.current = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    greenTimestampRef.current = null;
    onOpponentStartChange(null);
    setTreeStage("prestage");
    setStatusBanner(`⚪ ${ROUND_LABELS[round]} vs ${opponent.brand} ${opponent.name} — 準備看燈起跑！`);

    timersRef.current.push(
      setTimeout(() => setTreeStage("stage"), 450),
      setTimeout(() => setTreeStage("amber1"), 1050),
      setTimeout(() => setTreeStage("amber2"), 1450),
      setTimeout(() => setTreeStage("amber3"), 1850),
      setTimeout(() => {
        const now = performance.now();
        greenTimestampRef.current = now;
        onOpponentStartChange(now);
        setTreeStage("green");
        setStatusBanner("🟢 GO!! 全油門衝刺 400m 終點線！！");
      }, 2250),
    );
  }

  const greenAtMs = treeStage === "idle" ? undefined : treeStage === "green" ? greenTimestampRef.current : null;
  const effectiveOppElapsed = opponentElapsedSeconds(perfTimer, greenAtMs, typeof performance === "undefined" ? 0 : performance.now());
  const liveOpponent = sampleOpponentAtTime(opponentRun, effectiveOppElapsed);
  const userDistM = perfTimer.quarterMileSeconds !== null ? 400 : Math.min(400, perfTimer.distanceM);
  const oppDistM = liveOpponent.distanceM;

  return (
    <div className="drag-race-panel tournament-panel" role="region" aria-label="分級街頭錦標賽淘汰賽">
      <div className="tournament-cups-strip" role="tablist" aria-label="選擇錦標賽級別">
        {TOURNAMENT_CUPS.map((cup) => {
          const won = career.wonCupIds.includes(cup.id);
          return (
            <button
              key={cup.id}
              type="button"
              role="tab"
              aria-selected={cup.id === activeCup.id}
              className={`tournament-cup-pill ${won ? "cup-won" : ""}`}
              onClick={() => {
                startingRequest.current = null;
                clearTreeTimers();
                setSelectedCupId(cup.id);
                setRound(0);
                setTreeStage("idle");
                setStatusBanner(null);
                onOpponentStartChange(undefined);
              }}
            >
              <span className={`pi-badge pi-tier-${cup.tier.toLowerCase()}`}>{cup.tier}</span>
              <span>{cup.title.slice(0, 4)}</span>
              {won && <strong aria-label="已奪冠">🏆</strong>}
            </button>
          );
        })}
      </div>

      <div className="tournament-bracket-head">
        <div>
          <strong>🏆 {activeCup.title} · {ROUND_LABELS[round]}</strong>
          <span className="drag-race-sub">
            {activeCup.subtitle} · 奪冠總賞金 <strong>${(activeCup.roundBonusCash[0] + activeCup.roundBonusCash[1] + activeCup.roundBonusCash[2] + activeCup.championBonusCash).toLocaleString("en-US")}</strong>
          </span>
        </div>
        <button type="button" className="mode-button pcr-stage-btn" onClick={startRoundTree}>
          🚦 {round === 0 ? "八強排位起跑" : `${ROUND_LABELS[round]}起跑`}
        </button>
      </div>

      <div className="tournament-bracket-steps">
        {bracket.map((opp, idx) => (
          <div key={`${opp.id}-${idx}`} className={`bracket-node ${idx === round ? "active" : idx < round ? "cleared" : ""}`}>
            <small>{ROUND_LABELS[idx]}</small>
            <strong>{opp.name}</strong>
            <span>+${activeCup.roundBonusCash[idx].toLocaleString("en-US")}{idx === 2 ? ` +🏆$${activeCup.championBonusCash.toLocaleString("en-US")}` : ""}</span>
          </div>
        ))}
      </div>

      <div className="christmas-tree-bar" data-stage={treeStage} aria-live="polite">
        <div className="tree-bulbs" aria-label="錦標賽起跑聖誕樹燈號">
          <span className="tree-bulb tree-white" data-on={treeStage !== "idle" || undefined} title="PRE-STAGE">PRE</span>
          <span className="tree-bulb tree-white" data-on={["stage", "amber1", "amber2", "amber3", "green", "foul"].includes(treeStage) || undefined} title="STAGE">STG</span>
          <span className="tree-bulb tree-amber" data-on={["amber1", "amber2", "amber3"].includes(treeStage) || undefined}>1</span>
          <span className="tree-bulb tree-amber" data-on={["amber2", "amber3"].includes(treeStage) || undefined}>2</span>
          <span className="tree-bulb tree-amber" data-on={treeStage === "amber3" || undefined}>3</span>
          <span className="tree-bulb tree-green" data-on={treeStage === "green" || undefined}>GO</span>
          <span className="tree-bulb tree-red" data-on={treeStage === "foul" || undefined}>FOUL</span>
        </div>
        <span className="tree-callout" role="status">
          {statusBanner ?? `對手：${opponent.brand} ${opponent.name}（${oppRating.tier} ${oppRating.score} vs 你 ${selfRating.tier} ${selfRating.score}）`}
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
            <span>{userDistM.toFixed(0)} m · {Math.round(currentSpeedKmh)} km/h</span>
          </div>
          <div className="drag-track" style={{ "--progress": `${(userDistM / 400) * 100}%` } as CSSProperties}>
            <span className="drag-marker" />
          </div>
        </div>
        <div className="drag-lane" data-player="opponent">
          <div className="drag-lane-meta">
            <span>
              <em className={`pi-mini pi-tier-${oppRating.tier.toLowerCase()}`}>{oppRating.tier}{oppRating.score}</em>{" "}
              {round === 2 ? "BOSS · " : "對手 · "}<strong>{opponent.brand} {opponent.name}</strong>
            </span>
            <span>{oppDistM.toFixed(0)} m · {Math.round(liveOpponent.speedKmh)} km/h</span>
          </div>
          <div className="drag-track" style={{ "--progress": `${(oppDistM / 400) * 100}%` } as CSSProperties}>
            <span className="drag-marker" />
          </div>
        </div>
      </div>
    </div>
  );
}
