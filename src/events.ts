import {cars,mods,modKeys,factoryCount,type Setup} from './data'
import {current,profile,money,type Pull} from './game'
import {previewPull} from './dyno'
import {drawCar} from './cars'
import {events,duels,type EventId,type RaceResult} from './race'
import './race.css'

export type Modal=(title:string,body:string,actions:string)=>void
export type Ticket={event:EventId,ai:number,target?:number,setup?:Setup}
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T
const eventIds=Object.keys(events) as EventId[]
const badges=['01','02','03','04','05','06','07']
const symbols=['flag','gauge','ghost','wind','timer','wrench','chart-no-axes-combined']
function sprite(id:number,model:number){
  const car=cars[model]
  drawCar(el<HTMLCanvasElement>('lane'+id).getContext('2d')!,car.sprite,0,0,car.paint,0,id===1?current().look:undefined)
}
const lane=(id:number,label:string)=>`<div class="duelist"><span>${label}</span><canvas id="lane${id}" width="196" height="64"></canvas><b id="driver${id}"></b></div>`

export function showEvents(modal:Modal,start:(ticket:Ticket)=>void,toStudio:()=>void,free:()=>void){
  const car=cars[profile.model],entry=current()
  const hub=()=>{
    modal('賽事中心 · '+car.name,`<div class="event-grid">
      ${eventIds.map((e,i)=>`<button data-event="${e}"><small>${badges[i]} / ${events[e][1]}</small>
      <i data-lucide="${symbols[i]}"></i><b>${events[e][0]}</b></button>`).join('')}
      <button id="freeRide"><small>FREE RUN</small><i data-lucide="route"></i><b>自由試駕</b></button></div>`,'')
    document.querySelectorAll<HTMLButtonElement>('[data-event]').forEach(b=>b.onclick=()=>detail(b.dataset.event as EventId))
    el('freeRide').onclick=free
  }
  function detail(event:EventId){
    const cpu=duels.includes(event),ghost=event==='ghost',kit=event==='builder'&&!car.project
    if(event==='dyno')return dyno(modal,hub,start)
    let ai=event==='ghost'?car.id:car.openWheel?14:car.id===0?11:0
    const best=entry.ghost
    const extra=ghost?(best?'紀錄 '+best.time.toFixed(2)+' s':'先跑完一次 400 m，建立自己的幽靈。'):
      kit?'先在造車工房完成你的第一輛車。':'起跑後自行踩油門，或按「自動」交給車手。'
    modal(events[event][0],`<section class="event-prep">
      <div class="duel">${lane(1,'01　PLAYER')}
      ${cpu||ghost?lane(2,ghost?'02　GHOST':'02　CPU'):''}</div>
      <div><b>${events[event][2]}</b><p>${extra}</p>
      ${cpu?'<div class="rival-pick"><button id="cpuPrev" aria-label="上一位對手">◀</button><b id="opSpec"></b><button id="cpuNext" aria-label="下一位對手">▶</button></div>':''}
      <p>${profile.career?'獲勝加碼 '+money(event==='endurance'?3600:1600):'沙盒練習 · 紀錄保留至重整頁面'}</p></div></section>`,
      `<button id="backEvents">賽事列表</button><button id="goEvent" class="primary">${kit?'開啟造車工房':ghost&&!best?'建立 400 m 紀錄':'進入起跑線'}</button>`)
    sprite(1,car.id);el('driver1').textContent=car.name+' '+car.series
    function rival(d:number){
      ai=(ai+d+factoryCount)%factoryCount
      const c=cars[ai]
      el('driver2').textContent=c.name+' '+c.series
      if(cpu)el('opSpec').textContent=c.referenceHp+' hp · '+c.mass+' kg'
      sprite(2,ai)
    }
    if(cpu||ghost){
      if(ghost){el('driver2').textContent=best?best.time.toFixed(2)+' s':'尚無紀錄';sprite(2,car.id)}
      else {rival(0);el('cpuPrev').onclick=()=>rival(-1);el('cpuNext').onclick=()=>rival(1)}
    }
    el('backEvents').onclick=hub
    el('goEvent').onclick=kit?toStudio:ghost&&!best?free:()=>start({event,ai})
  }
  hub()
}

function dyno(modal:Modal,back:()=>void,start:(ticket:Ticket)=>void){
  const car=cars[profile.model],setup=structuredClone(car.stock)
  const target=Math.ceil(previewPull(car.id,setup).hp*1.065)
  const names=['排氣管','電腦','飛輪','離合器']
  modal('馬力對決 · 試裝預算 $3,000',`<div class="budget"><div><b>目標 ${target} hp</b>　<span id="spend"></span>
  <p>使用原廠基礎與借用零件，挑戰一次實測。完成後還原設定，保留車況變化。</p></div>
  ${modKeys.map((key,i)=>`<div><b>${names[i]}</b>${mods[key].map((part,j)=>`<button data-kit="${key}" data-level="${j}">${part.name} · ${money(part.price)}</button>`).join('')}</div>`).join('')}</div>`,
  '<button id="backEvents">賽事列表</button><button class="primary" id="rollDyno">開始拉轉</button>')
  const begin=el<HTMLButtonElement>('rollDyno')
  const buttons=[...document.querySelectorAll<HTMLButtonElement>('[data-kit]')]
  function update(){
    const cost=modKeys.reduce((n,k)=>n+mods[k][setup[k]]!.price,0)
    begin.disabled=cost>3000
    el('spend').textContent=(begin.disabled?'超出預算 ':'試裝成本 ')+money(cost)
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.level)===setup[b.dataset.kit as typeof modKeys[number]])))
  }
  for(const b of buttons)b.onclick=()=>{Object.assign(setup,{[b.dataset.kit!]:+b.dataset.level!});update()}
  update()
  el('backEvents').onclick=back
  begin.onclick=()=>start({event:'dyno',ai:0,target,setup})
}

export function resultPanel(modal:Modal,r:RaceResult,again:()=>void,hub:()=>void,continueRun:()=>void,analyse:(p:Pull)=>void){
  const p=r.event==='dyno'&&r.value!=='未完成'&&current().pulls[0]
  modal('賽事結算 · '+events[r.event][0],`<div class="podium">
    <span>${events[r.event][1]}</span><strong>${r.win?'挑戰成功':'未達目標'}</strong>
    <b>${r.value}</b><div>${r.against}${r.bonus&&profile.career?'　獲勝 +'+money(r.bonus):''}</div></div>`,
    `<button id="otherEvents">賽事列表</button><button id="againEvent">重賽</button><button class="primary" id="carryOn">${p?'查看曲線':r.event==='dyno'?'回車庫':'繼續行駛'}</button>`)
  el('otherEvents').onclick=hub
  el('againEvent').onclick=again
  el('carryOn').onclick=()=>p?analyse(p):continueRun()
}
