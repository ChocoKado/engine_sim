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
const liveries=['#ffffff','#161926','#ff4c32','#ffd43d','#49e7d8','#4a85ff']
const tabs=['烤漆與燈','輪組','空力','貼紙']

type Modal=(title:string,html:string,actions:string)=>void
export function showBodyShop(modal:Modal,done:()=>void){
  const entry=current(), car=cars[profile.model]
  const draft={...defaultLook(),...entry.look}
  let page=0,brake=false,signal=false
  const factory=bodyPalette(car.paint,'')[3]
  type Choice='wheel'|'aero'|'rimSize'|'tireWidth'|'stripe'|'hood'|'wing'|'lightMode'
  const choices=(key:Choice,labels:string[],values?:number[])=>labels.map((label,index)=>
    `<button data-part="${key}" data-value="${values?.[index]??index}">${label}</button>`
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
        <div class="paint-row paint-tabs">${tabs.map((label,i)=>`<button data-paint-page="${i}">${label}</button>`).join('')}</div>
        <div class="paint-panel">
          <div class="paint-row"><b>烤漆</b>${colors}
            <label title="自訂顏色" class="paint-picker"><input aria-label="自訂顏色" type="color" id="paint-custom"></label>
          </div>
          ${car.openWheel?'<small>方程式賽車搭載後方警示燈。</small>':
            '<div class="paint-row"><b>頭燈</b>'+choices('lightMode',['自動','常亮','關閉'])+'</div>'}
          <div class="paint-row"><b>試燈</b><button id="paint-brake">煞車燈</button>${car.openWheel?'':'<button id="paint-signal">方向燈</button>'}</div>
        </div>
        <div class="paint-panel" hidden>
          <div class="paint-row"><b>輪圈</b>${choices('wheel',rims)}</div>
          <div class="paint-row"><b>直徑</b>${choices('rimSize',['原廠','15″','17″','19″','21″'],[0,15,17,19,21])}</div>
          <div class="paint-row"><b>胎寬</b>${choices('tireWidth',['原廠','195','245','305'],[0,195,245,305])}</div>
        </div>
        <div class="paint-panel" hidden>
          <div class="paint-row"><b>套件</b>${choices('aero',kits)}</div>
          <div class="paint-row"><b>尾翼</b>${choices('wing',['預設','無','小鴨尾','GT 翼'])}</div>
          ${car.openWheel?'':'<div class="paint-row"><b>前蓋</b>'+choices('hood',['原廠','碳纖維','進氣孔'])+'</div>'}
          <label class="paint-row"><b>車高</b><input type="range" id="paint-ride" min="-60" max="20" step="20" aria-label="車高"><output id="paint-mm"></output></label>
        </div>
        <div class="paint-panel" hidden>
          <div class="paint-row"><b>側貼</b>${choices('stripe',['原廠','雙線','斜紋','方格','閃電'])}</div>
          <div class="paint-row"><b>配色</b>${liveries.map((hex,i)=>`<button class="paint-chip" data-ink="${hex}" style="--chip:${hex}" aria-label="貼紙${['白','黑','紅','金','綠','藍'][i]}色"></button>`).join('')}
            <label title="自訂貼紙色" class="paint-picker"><input aria-label="自訂貼紙色" type="color" id="ink-custom"></label>
          </div>
          <div class="paint-row"><b>車號</b><input id="paint-number" aria-label="車號" type="text" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="00 – 99"><button id="paint-clear">移除車號</button></div>
        </div>
      </div>
    </section>`, '<button id="paint-reset">恢復原廠</button><button id="paint-apply" class="primary">套用外觀</button>')
  const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  el('paint-name').textContent=car.name+' '+car.series
  const ctx=el<HTMLCanvasElement>('paint-preview').getContext('2d')!
  const custom=el<HTMLInputElement>('paint-custom'), ride=el<HTMLInputElement>('paint-ride')
  const number=el<HTMLInputElement>('paint-number'), ink=el<HTMLInputElement>('ink-custom')
  const choicesInBay=document.querySelectorAll<HTMLButtonElement>('.paint-bay button')
  const panels=document.querySelectorAll<HTMLElement>('.paint-panel')
  function redraw(){
    panels.forEach((panel,i)=>panel.hidden=page!==i)
    for(const b of choicesInBay){
      const {color,part,value,paintPage,ink}=b.dataset
      if(b.id==='paint-clear')continue
      const picked=color!==undefined?draft.color===color:
        paintPage!==undefined?page===Number(paintPage):
        ink!==undefined?draft.decalColor===ink:
        part!==undefined?draft[part as Choice]===Number(value):
        b.id==='paint-brake'?brake:signal
      b.setAttribute('aria-pressed',String(picked))
    }
    ride.value=String(draft.ride)
    el('paint-mm').textContent=(draft.ride>0?'+':'')+draft.ride+' mm'
    custom.value=draft.color||factory
    custom.parentElement!.classList.toggle('active',!paints.some(p=>p[1]===draft.color))
    ink.value=draft.decalColor
    ink.parentElement!.classList.toggle('active',!liveries.includes(draft.decalColor))
    number.value=draft.number
    el('paint-hex').textContent=page===1?(draft.rimSize?draft.rimSize+'″':'原廠')+' / '+(draft.tireWidth?draft.tireWidth+' mm':'原廠'):
      (page===3?draft.decalColor:custom.value).toUpperCase()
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
    drawCar(ctx,car.sprite,0,0,car.paint,0,draft,0,{brake:!page&&brake,signal:!page&&signal})
    ctx.restore()
  }
  for(const b of choicesInBay){
    b.onclick=()=>{
      const {color,part,value,paintPage,ink}=b.dataset
      if(color!==undefined)draft.color=color
      if(ink!==undefined)draft.decalColor=ink
      if(part!==undefined)draft[part as Choice]=Number(value)
      if(paintPage!==undefined)page=Number(paintPage)
      if(b.id==='paint-clear')draft.number=''
      if(b.id==='paint-brake')brake=!brake
      if(b.id==='paint-signal')signal=!signal
      redraw()
    }
  }
  custom.oninput=()=>{draft.color=custom.value;redraw()}
  ink.oninput=()=>{draft.decalColor=ink.value;redraw()}
  number.oninput=()=>{draft.number=number.value.replace(/\D/g,'').slice(0,2);redraw()}
  ride.oninput=()=>{draft.ride=Number(ride.value);redraw()}
  el('paint-reset').onclick=()=>{Object.assign(draft,defaultLook());brake=signal=false;redraw()}
  el('paint-apply').onclick=()=>{entry.look={...draft};done()}
  redraw()
}
