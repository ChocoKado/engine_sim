"use client";

import { useState } from "react";
import { openBossCrate, TOURNAMENT_CUPS } from "../lib/career-mode";
import type { CareerState } from "../lib/career-mode";
import {
  BOSS_COLLECTIBLES,
  LOWER_PAINT_COLORS,
  normalizeVehicleLivery,
  STRIPE_COLORS,
  UNDERGLOW_COLORS,
} from "../lib/vehicle-livery";
import type { BossCollectibleId, VehicleLivery } from "../lib/vehicle-livery";
import styles from "./VehicleLiveryPanel.module.css";

function ColorChoices<T extends string>({
  label, options, selected, disabled, onChange,
}: {
  label: string;
  options: Readonly<Record<T, { label: string; hex: string }>>;
  selected?: T;
  disabled: boolean;
  onChange: (option: T | undefined) => void;
}) {
  return (
    <fieldset className={styles.group} disabled={disabled}>
      <legend>{label}</legend>
      <div className={styles.choices}>
        <button className={`mode-button ${styles.choice}`} type="button"
          aria-pressed={selected === undefined} onClick={() => onChange(undefined)}>關閉</button>
        {(Object.keys(options) as T[]).map((id) => (
          <button key={id} className={`mode-button ${styles.choice}`} type="button"
            aria-pressed={selected === id} onClick={() => onChange(id)}>
            <span className={styles.swatch} style={{ backgroundColor: options[id].hex }} aria-hidden="true" />
            {options[id].label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function VehicleLiveryPanel({
  livery, disabled, hasHeadlamps, career, onChange, onChangeCareer, onGoTournament,
}: {
  livery?: VehicleLivery;
  disabled: boolean;
  hasHeadlamps: boolean;
  career?: CareerState;
  onChange: (livery: VehicleLivery | undefined) => void;
  onChangeCareer?: (career: CareerState) => void;
  onGoTournament?: () => void;
}) {
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState("lower");
  const [cratePage, setCratePage] = useState(0);
  const owned = career?.bossCollectibles ?? [];
  const equipped = livery?.collectibles ?? [];
  const crates = career?.bossCrates ?? [];
  const crateIndex = Math.min(cratePage, Math.max(0, crates.length - 1));
  const crateId = crates[crateIndex];

  function update(patch: Partial<VehicleLivery>) {
    onChange(normalizeVehicleLivery({ ...livery, ...patch }));
  }

  function openCrate(cupId: string) {
    if (disabled || !career || !onChangeCareer) return;
    const result = openBossCrate(career, cupId);
    if (!result) return;
    onChangeCareer(result.nextCareer);
    setNotice(result.collectible ? `已取得 ${BOSS_COLLECTIBLES[result.collectible].label}。`
      : `收藏件已集齊，取得 $${result.bonusCash.toLocaleString("en-US")} 賞金。`);
  }

  return (
    <section className={`${styles.panel} ${styles.compact}`} aria-label="像素拉花與決賽收藏">
      <div className={styles.tabs} role="group" aria-label="拉花與收藏分類">
        {Object.entries({ lower: "下擺", stripe: "條紋", glow: "霓虹", number: "號碼燈", loot: "收藏" }).map(([id, label]) => (
          <button key={id} type="button" className="mode-button" aria-pressed={id === page} onClick={() => setPage(id)}>{label}</button>
        ))}
      </div>
      {page === "lower" && <ColorChoices label="雙色下擺" options={LOWER_PAINT_COLORS} selected={livery?.lowerPaint}
        disabled={disabled} onChange={(lowerPaint) => update({ lowerPaint })} />}
      {page === "stripe" && <ColorChoices label="賽車條紋" options={STRIPE_COLORS} selected={livery?.stripe}
        disabled={disabled} onChange={(stripe) => update({ stripe })} />}
      {page === "glow" && <ColorChoices label="底盤霓虹" options={UNDERGLOW_COLORS} selected={livery?.underglow}
        disabled={disabled} onChange={(underglow) => update({ underglow })} />}
      {page === "number" && (
        <fieldset className={styles.group} disabled={disabled}>
          <legend>號碼與頭燈</legend>
          <div className={styles.choices}>
            <input className={styles.number} type="number" inputMode="numeric" min={0} max={99} step={1}
              aria-label="車門號碼 0 至 99" placeholder="號碼 0–99" value={livery?.raceNumber ?? ""}
              onChange={(event) => {
                const input = event.currentTarget;
                if (input.value === "") update({ raceNumber: undefined });
                else if (input.validity.valid) update({ raceNumber: input.valueAsNumber });
              }} />
            <button className={`mode-button ${styles.choice}`} type="button" aria-pressed={livery?.yellowHeadlights === true}
              disabled={!hasHeadlamps} onClick={() => update({ yellowHeadlights: !livery?.yellowHeadlights })}>黃色頭燈膜</button>
          </div>
        </fieldset>
      )}
      {page === "loot" && (
        <>
          <div className={styles.collectibles}>
            {(Object.keys(BOSS_COLLECTIBLES) as BossCollectibleId[]).map((id) => {
              const isOwned = owned.includes(id);
              const item = BOSS_COLLECTIBLES[id];
              return (
                <button key={id} className={`mode-button ${styles.choice} ${styles.lootButton}`} type="button" title={item.description}
                  disabled={disabled || !isOwned} aria-pressed={isOwned && equipped.includes(id)}
                  onClick={() => update({ collectibles: equipped.includes(id) ? equipped.filter((current) => current !== id) : [...equipped, id] })}>
                  <strong>{item.label}</strong>
                  <small>{isOwned ? equipped.includes(id) ? "已裝備" : "可裝備" : "待收藏"}</small>
                </button>
              );
            })}
          </div>
          {crateId ? (
            <div className={styles.crate}>
              {crates.length > 1 && <button type="button" className="mode-button" aria-label="下一個稀有箱"
                onClick={() => setCratePage((crateIndex + 1) % crates.length)}>{crateIndex + 1}／{crates.length} ›</button>}
              <span>{TOURNAMENT_CUPS.find((cup) => cup.id === crateId)?.title}</span>
              <button className={`mode-button ${styles.choice}`} disabled={disabled || !onChangeCareer} type="button"
                onClick={() => openCrate(crateId)}>開啟稀有箱</button>
            </div>
          ) : onGoTournament && (
            <button className={`mode-button ${styles.choice}`} type="button" onClick={onGoTournament}>錦標賽決賽可獲稀有箱</button>
          )}
          {notice && <small role="status">{notice}</small>}
        </>
      )}
    </section>
  );
}
