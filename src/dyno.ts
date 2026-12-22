import {cars, mods, parts, type Setup} from './data.ts'
import {Simulation} from './sim.ts'
import type {Pull} from './game.ts'

// One stock reference per car. Never cache the unbounded slider combinations.
const stockCurves = new Map<number, Pull>()

export function previewPull(model: number, setup: Setup): Pull {
  const stock = cars[model].stock
  const original = setup.dynamics===stock.dynamics && setup.engineering===stock.engineering &&
    setup.hardware===stock.hardware && (Object.keys(stock) as (keyof Setup)[]).every(key =>
    key === 'damage' || stock[key] === setup[key])
  const saved = original && stockCurves.get(model)
  if (saved) return {...saved, points: saved.points.map(point => point.slice())}

  const s = new Simulation(model, {...setup, damage:false})
  const name = original ? '原廠設定' : parts[setup.induction]+' · '+mods.pipe[setup.pipe].name
  const pull: Pull = {name, hp:0, nm:0, rpm:0, points:[]}
  let last = 0
  // Same step, sweep limit, sampling interval and timeout as a live dyno run.
  // Measure peaks on every tick, including those between plotted points.
  for (let i=0; i<14*60 && s.rpm<s.redline-60; i++) {
    s.step(1/60,1,'dyno')
    if (s.rpm > last+45) {
      pull.points.push([s.rpm,s.hp,s.torque])
      last = s.rpm
    }
    if (s.hp > pull.hp) {
      pull.hp = s.hp
      pull.rpm = s.rpm
    }
    pull.nm = Math.max(pull.nm,s.torque)
  }
  if (original)
    stockCurves.set(model,{...pull, points:pull.points.map(point => point.slice())})
  return pull
}
