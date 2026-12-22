import {bodyPalette,defaultLook,drawCar} from './cars'
import {cars} from './data'
import {current,profile} from './game'
import './bodyshop.css'

const paints=[
  ['原色',''],['月白','#d5e4ed'],['石墨','#333746'],['朱紅','#e6292a'],
  ['琥珀','#ffae0d'],['薄荷','#12b4a8'],['湛藍','#3256da'],['桃紫','#b33dba']
]
const rims=['原廠','白八爪','銅六爪','黑五爪','雙五爪']
const kits=['原廠','街道下擾流','競技寬體']

type Modal=(title:string,html:string,actions:string)=>void
export function showBodyShop(modal:Modal,done:()=>void){
  const entry=current(), car=cars[profile.model]
  const draft={...entry.look}
  const factory=bodyPalette(car.paint,'')[3]
  const choices=(key:'wheel'|'aero',labels:string[])=>labels.map((label,index)=>
    `<button data-${key}="${index}">${label}</button>`
  ).join('')
  const colors=paints.map(([label,hex])=>
    `<button class="paint-chip" data-color="${hex}" style="--chip:${hex||factory}" aria-label="${label}" title="${label}">${hex?'':'原'}</button>`
  ).join('')
  modal('外觀工坊',`
    <section class="paint-bay">
      <div class="paint-stage">
        <div id="paint-name"></div>
        <canvas width="224" height="94" id="paint-preview" aria-label="外觀預覽"></canvas>
        <div class="paint-code"><span id="paint-hex"></span><span>外觀限定 · 免費</span></div>
      </div>
      <div class="paint-controls">
        <div class="paint-row"><b>烤漆</b>${colors}
          <label title="自訂顏色" class="paint-picker"><input aria-label="自訂顏色" type="color" id="paint-custom"></label>
        </div>
        <div class="paint-row"><b>輪圈</b>${choices('wheel',rims)}</div>
        <div class="paint-row"><b>空力</b>${choices('aero',kits)}</div>
        <label class="paint-row"><b>車高</b><input type="range" id="paint-ride" min="-60" max="20" step="20" aria-label="車高"><output id="paint-mm"></output></label>
      </div>
    </section>`, '<button id="paint-reset">恢復原廠</button><button id="paint-apply" class="primary">套用外觀</button>')
  const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  el('paint-name').textContent=car.name+' '+car.series
  const ctx=el<HTMLCanvasElement>('paint-preview').getContext('2d')!
  const custom=el<HTMLInputElement>('paint-custom'), ride=el<HTMLInputElement>('paint-ride')
  const choicesInBay=document.querySelectorAll<HTMLButtonElement>('.paint-bay button')
  function redraw(){
    for(const b of choicesInBay){
      const {color,wheel,aero}=b.dataset
      const picked=color!==undefined?draft.color===color:
        wheel!==undefined?draft.wheel===Number(wheel):draft.aero===Number(aero)
      b.setAttribute('aria-pressed',String(picked))
    }
    ride.value=String(draft.ride)
    el('paint-mm').textContent=(draft.ride>0?'+':'')+draft.ride+' mm'
    custom.value=draft.color||factory
    custom.parentElement!.classList.toggle('active',!paints.some(p=>p[1]===draft.color))
    el('paint-hex').textContent=custom.value.toUpperCase()
    // A fixed floor line makes the difference in ride height easy to see.
    ctx.clearRect(0,0,224,94)
    ctx.fillStyle='#202c43';ctx.fillRect(0,73,224,21)
    ctx.fillStyle='#6b839f';ctx.fillRect(0,73,224,1)
    for(let i=0;i<6;i++){
      ctx.fillStyle='#415371';ctx.fillRect(i*45-1,74,1,20)
      ctx.fillStyle='#ff9654';ctx.fillRect(i*45-12,90,26,2)
    }
    ctx.fillStyle='#131928';ctx.fillRect(9,79,206,5)
    ctx.fillStyle='#070c1a';ctx.fillRect(16,77,192,5)
    ctx.save()
    ctx.translate(14,16)
    drawCar(ctx,car.sprite,0,0,car.paint,0,draft)
    ctx.restore()
  }
  for(const b of choicesInBay){
    b.onclick=()=>{
      const {color,wheel,aero}=b.dataset
      if(color!==undefined)draft.color=color
      if(wheel!==undefined)draft.wheel=Number(wheel)
      if(aero!==undefined)draft.aero=Number(aero)
      redraw()
    }
  }
  custom.oninput=()=>{draft.color=custom.value;redraw()}
  ride.oninput=()=>{draft.ride=Number(ride.value);redraw()}
  el('paint-reset').onclick=()=>{Object.assign(draft,defaultLook());redraw()}
  el('paint-apply').onclick=()=>{entry.look={...draft};done()}
  redraw()
}
