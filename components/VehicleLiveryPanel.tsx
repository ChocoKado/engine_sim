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
  const owned = career?.bossCollectibles ?? [];
  const equipped = livery?.collectibles ?? [];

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
    <section className={styles.panel} aria-label="像素拉花與決賽收藏">
      <h3 className={styles.heading}>拉花與照明</h3>
      <div className={styles.groups}>
        <ColorChoices label="雙色下擺" options={LOWER_PAINT_COLORS} selected={livery?.lowerPaint}
          disabled={disabled} onChange={(lowerPaint) => update({ lowerPaint })} />
        <ColorChoices label="賽車條紋" options={STRIPE_COLORS} selected={livery?.stripe}
          disabled={disabled} onChange={(stripe) => update({ stripe })} />
        <ColorChoices label="底盤霓虹" options={UNDERGLOW_COLORS} selected={livery?.underglow}
          disabled={disabled} onChange={(underglow) => update({ underglow })} />
        <fieldset className={styles.group} disabled={disabled}>
          <legend>車門號碼</legend>
          <input className={styles.number} type="number" inputMode="numeric" min={0} max={99} step={1}
            aria-label="車門號碼 0 至 99" placeholder="0–99" value={livery?.raceNumber ?? ""}
            onChange={(event) => {
              const input = event.currentTarget;
              if (input.value === "") update({ raceNumber: undefined });
              else if (input.validity.valid) update({ raceNumber: input.valueAsNumber });
            }} />
          <button className={`mode-button ${styles.choice}`} type="button" aria-pressed={livery?.yellowHeadlights === true}
            disabled={!hasHeadlamps} onClick={() => update({ yellowHeadlights: !livery?.yellowHeadlights })}>
            黃色頭燈膜
          </button>
        </fieldset>
      </div>

      <h3 className={styles.heading}>決賽稀有箱與限定收藏</h3>
      <p className="drag-race-sub">賞金生涯每座盃賽擊敗決賽 Boss 可取得一箱。開箱優先獲得未收藏的外觀零件。</p>
      {!!career?.bossCrates?.length && (
        <div className={styles.panel}>
          {career.bossCrates.map((id) => (
            <div className={styles.crate} key={id}>
              <strong>{TOURNAMENT_CUPS.find((cup) => cup.id === id)?.title}</strong>
              <button className={`mode-button ${styles.choice}`} disabled={disabled || !onChangeCareer} type="button"
                onClick={() => openCrate(id)}>開啟稀有箱</button>
            </div>
          ))}
        </div>
      )}
      {notice && <p className="shop-wallet-notice" role="status">{notice}</p>}
      <div className={styles.collectibles}>
        {(Object.keys(BOSS_COLLECTIBLES) as BossCollectibleId[]).map((id) => {
          const isOwned = owned.includes(id);
          return (
            <button key={id} className={`mode-button ${styles.choice} ${styles.lootButton}`} type="button"
              disabled={disabled || !isOwned} aria-pressed={isOwned && equipped.includes(id)}
              onClick={() => update({ collectibles: equipped.includes(id) ? equipped.filter((item) => item !== id) : [...equipped, id] })}>
              <strong>{BOSS_COLLECTIBLES[id].label}</strong>
              <small>{isOwned ? BOSS_COLLECTIBLES[id].description : "待收藏"}</small>
            </button>
          );
        })}
      </div>
      {onGoTournament && !career?.bossCrates?.length && (
        <button className={`mode-button ${styles.choice}`} type="button" onClick={onGoTournament}>前往錦標賽</button>
      )}
    </section>
  );
}
