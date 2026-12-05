"use client";

import { useState } from "react";
import type { Vehicle } from "../data/vehicles";
import { MAX_GHOST_CODE_LENGTH, decodeGhostCode, encodeGhostCode } from "../lib/ghost-code";
import type { DecodedGhost } from "../lib/ghost-code";
import type { CompletedDrag } from "../lib/drag-recording";
import type { TuningBuild } from "../lib/vehicle-builds";
import { GameDialog } from "./GameDialog";

export function GhostExchange({ base, build, trace, reactionTime, opponentLocked, ghost, onGhostChange, onApplyRecipe }: {
  base: Vehicle;
  build: TuningBuild;
  trace: CompletedDrag | null;
  reactionTime: number | null;
  opponentLocked: boolean;
  ghost: DecodedGhost | null;
  onGhostChange: (ghost: DecodedGhost | null) => void;
  onApplyRecipe?: (build: TuningBuild) => boolean;
}) {
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<DecodedGhost | null>(null);
  const [open, setOpen] = useState(false);

  function create(includeTrace: boolean) {
    try {
      const generated = encodeGhostCode(base, build, includeTrace ? trace ?? undefined : undefined, reactionTime ?? 0);
      setCode(generated);
      setNotice(includeTrace ? "本趟 400 公尺幽靈碼已產生。" : "改裝配方碼已產生。");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "無法產生代碼。");
    }
  }

  function load() {
    try {
      const decoded = decodeGhostCode(code);
      setPreview(decoded);
      onGhostChange(decoded.run ? decoded : null);
      setNotice(decoded.run ? `${decoded.vehicle.name} 幽靈車已載入。` : "已載入改裝配方。");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "無法載入代碼。");
    }
  }

  return (
    <>
      <button type="button" className="mode-button" aria-label="改裝配方與幽靈車" onClick={() => setOpen(true)}>👻 分享</button>
      {open && <GameDialog title="改裝配方與幽靈車" onClose={() => setOpen(false)}>
      <div className="ghost-exchange">
      <div className="replay-controls">
        <button type="button" className="mode-button" onClick={() => create(false)}>產生配方碼</button>
        <button type="button" className="mode-button" onClick={() => create(true)} disabled={!trace || reactionTime === null}>產生本趟幽靈碼</button>
      </div>
      <textarea aria-label="改裝或幽靈車代碼" rows={2} spellCheck={false} autoCapitalize="off" autoCorrect="off"
        maxLength={MAX_GHOST_CODE_LENGTH} value={code} onChange={(event) => setCode(event.target.value)} placeholder="貼上 ES1. 代碼" />
      <div className="replay-controls">
        <button type="button" className="mode-button" onClick={load} disabled={opponentLocked || !code.trim()}>載入代碼</button>
        <button type="button" className="mode-button" disabled={!code} onClick={() => {
          if (!navigator.clipboard) { setNotice("可在代碼欄長按複製。"); return; }
          void navigator.clipboard.writeText(code).then(() => setNotice("已複製代碼。"), () => setNotice("可在代碼欄長按複製。"));
        }}>複製</button>
        {ghost && <button type="button" className="mode-button" disabled={opponentLocked} onClick={() => onGhostChange(null)}>移除幽靈</button>}
        {preview && preview.base.id === base.id && onApplyRecipe && (
          <button type="button" className="mode-button" disabled={opponentLocked} onClick={() => {
            if (!onApplyRecipe(preview.build)) setNotice("停妥熄火並結束錄製或重播後可套用。");
          }}>沙盒試裝配方</button>
        )}
      </div>
      {preview && <p>{preview.vehicle.brand} {preview.vehicle.name} · {preview.vehicle.engine} · {preview.vehicle.gears} 速
        {preview.run?.quarterMileSeconds != null && ` · ${preview.run.quarterMileSeconds.toFixed(3)} s`}</p>}
      <p role="status">{notice || "綠燈後完成 400 公尺即可分享實跑軌跡。幽靈車對決不計賞金。"}</p>
      </div>
      </GameDialog>}
    </>
  );
}
