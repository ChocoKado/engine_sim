import {channels,type Channel,type Sample,gates,atTime} from './telemetry'
import {current,profile,type Pull,type Sprint} from './game'
import {events} from './race'
import {previewPull} from './dyno'
import {cars} from './data'
import type {Modal} from './events'

const el=<T extends HTMLElement=HTMLElement>(key:string)=>document.getElementById(key)! as T
const pick=(items:typeof channels,k:Channel,x:number)=>x.toFixed(items[k][2])+' '+items[k][1]
export function plotLive(canvas:HTMLCanvasElement,p:Pull,limit:number){
  const c=canvas.getContext('2d')!
  const max=Math.max(p.nm,p.hp,100)
  c.clearRect(0,0,420,162)
  c.font='bold 25px monospace'
  for(const [i,color,title,val] of [[1,'#ff955d','hp',p.hp],[2,'#75e4c6','Nm',p.nm]] as const){
    c.fillStyle=c.strokeStyle=color;c.lineWidth=5;c.beginPath()
    c.fillText(Math.round(val)+' '+title,i===1?15:220,32)
    for(const row of p.points)c.lineTo(14+390*row[0]/limit,151-105*row[i]/max)
    c.stroke()
  }
}

export function showLogs(modal:Modal){
  const {pulls,runs,races}=current()
  const log=(type:string,i:number,a:string,b:string)=>`<button class="log-link" data-log="${type}" data-id="${i}"><span>${a}</span><b>${b}　›</b></button>`
  modal('測試紀錄 · '+cars[profile.model].name,`<div class="history"><h3>賽事</h3>
    ${races.map(r=>`<div class="record between"><b>${events[r.event][0]} · ${r.win?'勝':'未達標'}</b><span>${r.value}　${r.against}</span></div>`).join('')||'<p>到賽事中心完成第一場挑戰。</p>'}
    <h3>道路回放</h3>
    ${runs.map((r,i)=>log('road',i,r.name,r.t400?r.t400.toFixed(2)+' s / 400 m':Math.round(r.topSpeed??0)+' km/h')).join('')||'<p>起步後達到 60 km/h 或跑完 400 m 即可回放。</p>'}
    <h3>馬力機實測</h3>
    ${pulls.map((r,i)=>log('dyno',i,r.name,Math.round(r.hp)+' hp · '+Math.round(r.nm)+' Nm')).join('')||'<p>從怠速全油門拉轉至紅線，或按「自動拉轉」。</p>'}</div>`,'')
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-log]')){
    b.onclick=()=>analyse(modal,(b.dataset.log==='road'?runs:pulls)[Number(b.dataset.id)],()=>showLogs(modal))
  }
}

function clock(seconds:number){
  const ms=Math.round(seconds*100)
  const whole=Math.floor(ms/100)
  const h=Math.floor(whole/3600),m=Math.floor(whole/60)%60
  const pair=(n:number)=>String(n).padStart(2,'0')
  return (h?h+':'+pair(m):m)+':'+pair(whole%60)+'.'+pair(ms%100)
}

export function analyse(modal:Modal,item:Pull|Sprint,back:()=>void){
  const bench='points' in item
  const entries:(Pull|Sprint)[]=bench?current().pulls:current().runs
  const trace=item.trace??[]
  const options=(Object.keys(channels) as Channel[]).filter(k=>bench?!['speed','gear','slip','brake'].includes(k):true)
  const stats=bench?[['最高馬力',Math.round(item.hp)+' hp'],['峰值轉速',Math.round(item.rpm)+' rpm'],['最大扭力',Math.round(item.nm)+' Nm']]:gates(item)
  const end=trace.at(-1)?.time??0
  const duration=Math.ceil(end*1000)
  modal(bench?'馬力機分析':'加速回放',`<div class="analysis">
    <div class="trace-pick"><select id="channel" aria-label="曲線項目">${options.map(k=>`<option value="${k}">${channels[k][0]} ${channels[k][1]}</option>`).join('')}</select>
    <select id="comparison" aria-label="疊圖紀錄"><option value="-1">單次紀錄</option>
    ${entries.map((r,i)=>r===item||!r.trace?.length?'':`<option value="${i}">#${entries.length-i} · ${r.name}</option>`).join('')}</select></div>
    <div class="trace-chart">
      <div class="trace-plot">
        <canvas id="trace" width="960" height="418" aria-label="${bench?'轉速':'時間'}曲線"></canvas>
        <div id="traceY" aria-hidden="true"></div><div id="traceX" aria-hidden="true"></div>
        <i id="traceCursor" aria-hidden="true"></i>
      </div>
      <div class="trace-key"><span>本次</span><span id="traceStock">原廠預估</span><span id="traceOther">選取紀錄</span></div>
    </div>
    <div class="trace-values">
      <strong id="sampleVal"></strong><div id="sampleInfo"></div>
      <div class="trace-stats ${bench?'bench':'road'}">${stats.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
    </div></div>`,
    `<button id="returnLogs">返回</button><div class="trace-seek">
      <span><b id="sampleTime">0:00.00</b>${clock(end)}</span>
      <input type="range" id="scrub" aria-label="回放時間軸" min="0" max="${duration}" value="0" step="1">
    </div><button id="tracePlay" class="primary">播放回放</button>`)
  const select=el<HTMLSelectElement>('channel'),compare=el<HTMLSelectElement>('comparison')
  const scrub=el<HTMLInputElement>('scrub'),plot=el<HTMLCanvasElement>('trace'),play=el<HTMLButtonElement>('tracePlay')
  const sampleVal=el('sampleVal'),sampleInfo=el('sampleInfo'),sampleTime=el('sampleTime'),marker=el('traceCursor')
  const c=plot.getContext('2d')!
  const reference=bench?previewPull(profile.model,cars[profile.model].stock):null
  if(compare.options.length>1)compare.selectedIndex=1
  else compare.disabled=true
  if(bench)select.value='hp'
  if(!trace.length)play.disabled=scrub.disabled=true
  let start=0,raf=0,previous=0
  let min=0,max=1,right=1
  const row={} as Sample
  const dimensions=(v:Sample)=>bench?v.rpm:v.time
  const x=(v:number)=>v/right
  const y=(v:number)=>(max-v)/(max-min)

  // Draw the data only on selection changes. Playback moves a separate
  // cursor, so a long drive never needs to redraw both traces on each tick.
  function drawChart(){
    const key=select.value as Channel
    const other=entries[Number(compare.value)]?.trace??[]
    const curves=[trace,other]
    const ref=reference&&(key==='hp'||key==='torque')?reference.points:[]
    const column=key==='hp'?1:2
    min=0;max=1;right=1
    for(const series of curves)for(const point of series){
      min=Math.min(min,point[key]);max=Math.max(max,point[key]);right=Math.max(right,dimensions(point))
    }
    for(const pt of ref){max=Math.max(max,pt[column]);right=Math.max(right,pt[0])}
    el('traceStock').hidden=!ref.length
    el('traceOther').hidden=!other.length
    const ticks=[0,.25,.5,.75,1]
    el('traceY').innerHTML=ticks.map(w=>`<span>${(min+(max-min)*w).toFixed(max-min<5?2:0)}</span>`).join('')
    el('traceX').innerHTML=ticks.map(w=>`<span>${(right*w).toFixed(bench||right>=100?0:1)}${bench?(w===1?' rpm':''):'s'}</span>`).join('')
    const {width,height}=plot
    c.clearRect(0,0,width,height)
    function line(color:string,draw:()=>void,dash=false){
      c.strokeStyle=color;c.lineWidth=5;c.setLineDash(dash?[12,8]:[]);c.beginPath();draw();c.stroke();c.setLineDash([])
    }
    line('#72dcb7',()=>{for(const a of ref)c.lineTo(width*x(a[0]),height*y(a[column]))},true)
    for(const j of [1,0])line(j?'#c1a9ff':'#ff8a58',()=>{
      let last:Sample|undefined
      for(const a of curves[j]){
        const cx=width*x(dimensions(a))
        if(key==='gear'&&last)c.lineTo(cx,height*y(last.gear))
        c.lineTo(cx,height*y(a[key]));last=a
      }
    },!!j)
    paint(+scrub.value)
  }

  function paint(ms:number){
    if(!atTime(trace,ms/1000,row))return
    const key=select.value as Channel
    marker.style.left=100*x(dimensions(row))+'%'
    marker.style.setProperty('--value',100*y(row[key])+'%')
    sampleVal.textContent=channels[key][0]+' '+pick(channels,key,row[key])
    sampleInfo.textContent=Math.round(row.rpm)+' rpm'+(bench?' · '+row.torque.toFixed(1)+' Nm':
      ' · '+row.gear+' 檔 · '+row.speed.toFixed(1)+' km/h · '+row.distance.toFixed(1)+' m')
    sampleTime.textContent=clock(ms/1000)
    scrub.setAttribute('aria-valuetext',sampleTime.textContent)
  }
  function stop(){
    cancelAnimationFrame(raf);raf=0
    document.removeEventListener('visibilitychange',stop)
    play.textContent='播放回放'
  }
  function frame(now:number){
    if(!plot.isConnected||!plot.closest('dialog[open]'))return stop()
    const ms=Math.max(0,Math.min(duration,Math.round(now-start)))
    if(ms===duration||now-previous>=1000/30-1){
      previous=now
      scrub.value=String(ms);paint(ms)
    }
    if(ms===duration)return stop()
    raf=requestAnimationFrame(frame)
  }
  play.onclick=()=>{
    if(raf)return stop()
    if(+scrub.value>=duration)scrub.value='0'
    start=performance.now()-Number(scrub.value);previous=0
    play.textContent='暫停'
    document.addEventListener('visibilitychange',stop)
    raf=requestAnimationFrame(frame)
  }
  scrub.oninput=()=>{stop();paint(+scrub.value)}
  select.onchange=compare.onchange=drawChart
  el('returnLogs').onclick=()=>{stop();back()}
  drawChart()
}
