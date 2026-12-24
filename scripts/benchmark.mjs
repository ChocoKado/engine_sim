// Run from the repository root with Node 24. Optional arguments select specific model IDs.
import {cars,Simulation} from '../src/sim.ts'
import {TopSpeedRun} from '../src/telemetry.ts'
import {readFileSync,writeFileSync} from 'node:fs'
const refs=['jp','euus'].flatMap(k=>{
  const file='docs/bench-'+k+'.json'
  return JSON.parse(readFileSync(file,'utf8'))
})
const report=process.argv.includes('--report')
const ids=process.argv.slice(2).filter(x=>x!=='--report').map(Number)
if(report&&ids.length)throw new Error('Use --report without model IDs')
if(new Set(refs.map(r=>r[0])).size!==refs.length)throw new Error('Duplicate benchmark ID')
const rows=[],failures=[]
const round=x=>Number(x.toFixed(2))
for(const car of cars.filter(c=>!ids.length||ids.includes(c.id))){
  const s=new Simulation(car.id,structuredClone(car.stock))
  s.temp=s.systems.oilTemp=85
  s.weather='clear'
  const run=new TopSpeedRun()
  let maxSlip=0,peakClutch=0,seconds=0,v60=0
  for(;seconds<180&&s.running;){
    for(let i=0;i<60;i++){
      s.step(1/60,1,'road')
      maxSlip=Math.max(maxSlip,s.slip);peakClutch=Math.max(peakClutch,s.clutchSlip)
    }
    ++seconds
    if(seconds===60)v60=s.topSpeed
    if(run.done(seconds,s.topSpeed))break
  }
  const [,rt,rv,url,note]=refs.find(([id])=>id===car.id)??[]
  const t=round(s.t100),v=round(s.topSpeed)
  if(!s.running||!t||!v||!(s.t400>t)||v<round(v60)||(!rt&&!car.openWheel&&!car.electricStartKmh)
    ||rt&&(Math.abs(t-rt)>.5||Math.abs(v/rv-1)>.05))failures.push(car.name)
  rows.push({car,t,v,t400:round(s.t400),v60:round(v60),seconds,rt,rv,url,note})
  console.log([car.id,car.name+' '+car.series,round(s.t100),round(s.t400),round(v60),round(s.topSpeed),s.gear+'/'+car.gears.length,Math.round(s.rpm),seconds,Math.round(maxSlip*100),Math.round(peakClutch*100),s.running?'ok':'STOP',rt??'-',rv??'-'].join('\t'))
}

if(report){
  const measured=rows.filter(r=>r.rt)
  const diff=x=>(x>0?'+':'')+x.toFixed(2)
  const maxT=Math.max(...measured.map(r=>Math.abs(r.t-r.rt)))
  const maxV=Math.max(...measured.map(r=>Math.abs(r.v/r.rv-1)))
  const lines=[
    '# REV ROOM v0.9.5 全車性能測試',
    '',
    '以遊戲實際道路物理逐車跑原廠配備。平路、乾地、無風、車況全新、水溫和油溫 85°C、初始胎溫 25°C、D 檔全油門、每秒 60 次更新。400 m 為靜止起跑。測速至少 60 秒，最高速連續 5 秒增幅不足 0.25 km/h 即結束，上限 180 秒。表中的極速是測試期間最高車速，非紅線齒比理論值。',
    '',
    '基準來自原廠、媒體與第三方估算，包含不同市場、年式及起步條件。限速欄為遊戲預設電子限速，空白以破折號表示，部分日系車採解除限速資料。差值為遊戲減參考，負數代表時間較短或車速較低。每台車的重量、配重、抓地、傳動、渦輪反應與阻力參數參與實際模擬，測試參考值不參與運算。',
    '',
    measured.length+' 台有對照數值，最大加速時間差 '+maxT.toFixed(2)+' 秒，最大極速相對差 '+(100*maxV).toFixed(2)+'%。容許差距採 0.50 秒和 5%。這是遊戲調校目標，無法代表所有實車狀態。',
    '',
    '| 車型 | 0–100 秒 | 參考秒 | 差秒 | 400 m 秒 | 60 秒內最高 km/h | 極速 km/h | 參考 km/h | 差 km/h | 限速 km/h | 測試秒數 | 資料與條件 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|',
    ...rows.map(({car,t,t400,v60,v,rt,rv,seconds,url,note})=>'| '+[
      car.name+' '+car.series,t.toFixed(2),rt??'—',rt?diff(t-rt):'—',t400.toFixed(2),v60.toFixed(2),v.toFixed(2),rv??'—',
      rv?diff(v-rv):'—',car.chassis?.governor??'—',seconds,
      url?'[來源]('+url+') '+note:car.openWheel?'虛構世代車，僅列模擬。':'[Cadillac](https://www.cadillac.com/racing/wec) [電動起步參考](https://www.motor1.com/news/723261/cadillac-le-mans-ferrari-drag-race/) 預設模擬維修區電動起步，60 km/h 接合 V8（整備切換 V8 直接起步為 0–100 2.46 秒、400 m 9.69 秒），無同條件實測基準。'
    ].join(' | ')+' |'),
    '',
    '執行 `npm run benchmark` 重新產生本表。單一車型可用 `node --experimental-strip-types scripts/benchmark.mjs 29`。',
    ''
  ]
  writeFileSync('docs/performance.md',lines.join('\n'))
  console.log(lines[6])
}
if(failures.length){
  console.error('Check calibration:',failures.join(', '))
  process.exitCode=1
}
