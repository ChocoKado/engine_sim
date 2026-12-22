import {channels,type Channel,type Sample,gates} from './telemetry'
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

export function analyse(modal:Modal,item:Pull|Sprint,back:()=>void){
  const bench='points' in item
  const entries:(Pull|Sprint)[]=bench?current().pulls:current().runs
  const trace=item.trace??[]
  const options=(Object.keys(channels) as Channel[]).filter(k=>bench?!['speed','gear','slip','brake'].includes(k):true)
  const stats=bench?[['最高馬力',Math.round(item.hp)+' hp'],['峰值轉速',Math.round(item.rpm)+' rpm'],['最大扭力',Math.round(item.nm)+' Nm']]:gates(item)
  modal(bench?'馬力機分析':'加速回放',`<div class="analysis"><div>
    <div class="trace-pick"><select id="channel" aria-label="曲線項目">${options.map(k=>`<option value="${k}">${channels[k][0]}</option>`).join('')}</select>
    <select id="comparison" aria-label="疊圖紀錄"><option value="-1">單次</option>
    ${entries.map((r,i)=>r===item||!r.trace?.length?'':`<option value="${i}">#${entries.length-i} · ${r.name}</option>`).join('')}</select></div>
    <canvas id="trace" width="780" height="310"></canvas>
    <input type="range" id="scrub" aria-label="回放時間軸" min="0" max="${Math.max(0,trace.length-1)}" value="0" step="1">
    <div class="trace-key">橘線 本次　<span>${bench?'綠虛線 原廠預估　':''}</span>紫虛線 選取紀錄</div>
    </div><div class="trace-values"><strong id="sampleVal"></strong><div id="sampleInfo"></div>
    ${stats.map(([a,b])=>`<div class="between"><span>${a}</span><b>${b}</b></div>`).join('')}</div></div>`,
    '<button id="returnLogs">返回</button><button id="tracePlay" class="primary">播放回放</button>')
  const select=el<HTMLSelectElement>('channel'),compare=el<HTMLSelectElement>('comparison')
  const scrub=el<HTMLInputElement>('scrub'),plot=el<HTMLCanvasElement>('trace'),play=el('tracePlay')
  const c=plot.getContext('2d')!
  const reference=bench?previewPull(profile.model,cars[profile.model].stock):null
  if(compare.options.length>1)compare.selectedIndex=1
  if(bench)select.value='hp'
  let playing=false,start=0,raf=0
  function paint(){
    const key=select.value as Channel
    const other=entries[Number(compare.value)]?.trace??[]
    const row=trace[+scrub.value]
    if(!row)return
    const curves=[trace,other],dimensions=(v:Sample)=>bench?v.rpm:v.time
    let min=0,max=1,right=1
    const ref=reference&&(key==='hp'||key==='torque')?reference.points:[]
    for(const series of curves)for(const x of series){
      min=Math.min(min,x[key]);max=Math.max(max,x[key]);right=Math.max(right,dimensions(x))
    }
    const column=key==='hp'?1:2
    for(const pt of ref){max=Math.max(max,pt[column]);right=Math.max(right,pt[0])}
    const x=(a:number)=>94+a*657/right, y=(b:number)=>261-232*(b-min)/(max-min)
    c.fillStyle='#101522';c.fillRect(0,0,780,310)
    c.font='22px monospace';c.fillStyle='#bac7e4';c.textAlign='right'
    for(let j=0;j<=4;j++){
      const v=min+(max-min)*j/4
      c.strokeStyle='#36405b';c.lineWidth=1;c.beginPath();c.moveTo(94,y(v));c.lineTo(752,y(v));c.stroke()
      c.fillText(v.toFixed(max-min<5?2:0),85,y(v)+6)
      c.fillText((right*j/4).toFixed(bench?0:1)+(bench?'':'s'),x(right*j/4)+12,293)
    }
    function line(color:string,draw:()=>void,dash=false){
      c.strokeStyle=color;c.lineWidth=4;c.setLineDash(dash?[9,6]:[]);c.beginPath();draw();c.stroke();c.setLineDash([])
    }
    line('#72dcb7',()=>{for(const a of ref)c.lineTo(x(a[0]),y(a[column]))},true)
    for(const j of [1,0])line(j?'#c1a9ff':'#ff8a58',()=>{for(const a of curves[j])c.lineTo(x(dimensions(a)),y(a[key]))},!!j)
    const cx=x(dimensions(row))
    c.fillStyle='#fff';c.fillRect(cx,15,2,249);c.beginPath();c.arc(cx,y(row[key]),7,0,2*Math.PI);c.fill()
    el('sampleVal').textContent=channels[key][0]+' '+pick(channels,key,row[key])
    el('sampleInfo').textContent=row.time.toFixed(2)+' s · '+Math.round(row.rpm)+' rpm · '+(bench?'轉速軸':row.gear+' 檔 · '+row.speed.toFixed(1)+' km/h · '+row.distance.toFixed(1)+' m')
    document.querySelector<HTMLElement>('.trace-key span')!.hidden=!ref.length
  }
  function stop(){playing=false;cancelAnimationFrame(raf);play.textContent='播放回放'}
  function frame(){
    if(!playing||!plot.isConnected||!plot.closest('dialog[open]'))return stop()
    const t=(performance.now()-start)/1000
    let i=+scrub.value
    while(trace[i+1]?.time<=t)i++
    if(i!==+scrub.value){scrub.value=String(i);paint()}
    if(i===trace.length-1)return stop()
    raf=requestAnimationFrame(frame)
  }
  play.onclick=()=>{
    if(playing)return stop()
    if(+scrub.value>=trace.length-1)scrub.value='0'
    if(!trace.length)return
    start=performance.now()-1000*trace[+scrub.value].time;playing=true;play.textContent='暫停'
    paint();frame()
  }
  scrub.oninput=()=>{stop();paint()}
  select.onchange=compare.onchange=paint
  el('returnLogs').onclick=()=>{stop();back()}
  paint()
}
