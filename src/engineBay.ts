import {cars,hasTurbo,parts,type Setup} from './data.ts'
import {current,profile,money,displacementCc} from './game.ts'
import {partKeys,partSpec,type Part} from './components.ts'
import {bodyPalette} from './cars.ts'
import {drawPart} from './parts.ts'

type Slot=Part|'intake'
type Bounds=[number,number,number,number]
const hiddenParts:Part[]=['piston','rod','crank','valves','camshaft']
const hidden=(k:Slot)=>k!=='intake'&&hiddenParts.includes(k)
const muted='#46526a', black='#0a0e1b', dark='#202739', steel='#748ba5'
const alloy='#aabee0', light='#e7f7ff', yellow='#ffcf54', orange='#fc813b', cyan='#67f5dc'

// Overhead body tub and component locations. The inspector replaces the
// head cover with a cross section when an internal part is selected.
export function drawBay(canvas:HTMLCanvasElement,draft:Setup,selected:Slot){
  const ctx=canvas.getContext('2d')!,car=cars[profile.model],motor=draft.induction
  const [deep,shadow,low,base,paint,shine]=bodyPalette(car.paint,current().look.color)
  const upgraded=(k:Part)=>!!draft.hardware?.[k]
  const metal=(k:Part)=>upgraded(k)?yellow:alloy
  const spots=new Map<Slot,Bounds>()
  ctx.imageSmoothingEnabled=false
  function box(c:string,x:number,y:number,w:number,h=1){
    ctx.fillStyle=c
    ctx.fillRect(Math.round(x),Math.round(y),w,h)
  }
  function dot(c:string,x:number,y:number,r:number){
    for(let j=-r;j<=r;j++){
      const d=Math.floor(Math.sqrt((r+.3)**2-j*j))
      box(c,x-d,y+j,d*2+1)
    }
  }
  function stroke(c:string,w:number,...pts:number[]){
    for(let i=2;i<pts.length;i+=2){
      const x=pts[i-2],y=pts[i-1],dx=pts[i]-x,dy=pts[i+1]-y
      const steps=Math.max(1,Math.abs(dx),Math.abs(dy))
      for(let j=0;j<=steps;j++)box(c,x+dx*j/steps,y+dy*j/steps,w,w)
    }
  }
  function hose(...pts:number[]){
    stroke(black,9,...pts)
    stroke(muted,7,...pts.map(n=>n+1))
    stroke(alloy,4,...pts.map(n=>n+2))
    stroke(light,1,...pts.map(n=>n+3))
  }
  function bolt(x:number,y:number){
    box(black,x-1,y-1,4,4);box(steel,x-1,y-1,3,3)
    box(light,x-1,y-1,2);box(dark,x,y,1)
  }
  function casting(x:number,y:number,w:number,h:number,c:string){
    box(black,x-2,y-2,w+4,h+5);box(muted,x,y,w,h)
    box(c,x,y,w-1,h-2);box(light,x+1,y,w-3)
    box('#10121b40',x,y+h-5,w-1,3)
  }
  // Firewall, scuttle, chassis rails, mounting points and strut towers.
  box(black,0,0,244,154)
  box(dark,7,14,230,122)
  for(let y=16;y<135;y+=9)box('#161c2c',9,y,225,3)
  box(muted,0,3,244,9);box(black,0,4,244,6)
  for(let x=4;x<244;x+=5)box(dark,x,4,2,6)
  for(const right of [false,true]){
    ctx.save()
    if(right){ctx.translate(244,0);ctx.scale(-1,1)}
    box(shadow,0,4,13,135);box(base,0,13,8,123)
    box(paint,0,15,4,87);box(shine,4,24,1,69)
    box(low,11,32,11,79);box(deep,13,34,8,62)
    box(black,8,54,8,29);box(muted,10,56,2,24)
    box(base,9,11,48,38);box(low,10,38,40,13)
    for(let x=14;x<56;x+=8)box(paint,x,12,6,3)
    dot(deep,30,31,16);dot(shine,30,30,14);dot(base,30,31,13)
    dot(shadow,30,31,10);dot(black,30,31,8);dot(steel,30,31,6)
    dot(black,30,31,4);dot(orange,30,31,2)
    for(const [x,y] of [[29,19],[40,36],[20,36]])bolt(x,y)
    box(base,3,126,46,23);box(shine,5,127,41)
    box(black,5,131,39,14);box(steel,7,133,35,9)
    for(const x of [13,25,36]){
      dot(dark,x,137,5);dot(x===13?orange:alloy,x,137,4);dot(light,x-1,136,2)
    }
    for(const y of [16,48,91,120])bolt(8,y)
    ctx.restore()
  }
  // Braided supply lines and coolant bypass.
  for(let i=0;i<4;i++){
    stroke(black,4,30+i*3,89,34+i*3,57,66+i*3,28,131+i*3,27)
    stroke(i%2?muted:'#883531',2,31+i*3,89,35+i*3,58,67+i*3,29,132+i*3,28)
  }
  hose(56,113,56,106,34,83,34,50,58,26,87,26)
  hose(185,118,185,101,208,79,208,51,180,27,152,27)
  for(const x of [64,72,170,178]){box(black,x,14,6,14);box(steel,x+1,15,3,9)}
  casting(17,96,34,24,dark)
  box(muted,20,103,27,12);box(black,21,105,25,9)
  for(let x=23;x<45;x+=4)box(steel,x,107,2,5)
  box('#f44833',18,95,9,7);bolt(22,98);bolt(46,98)
  casting(196,93,29,28,alloy)
  box('#4a91b6',198,110,25,8);dot(black,210,99,8);dot(yellow,210,99,6)
  box('#826340',206,98,9,2)
  if(car.ersKw){
    // High-voltage hybrid energy store and orange MGU-K bus cables.
    casting(17,95,35,25,'#193848')
    box(cyan,20,99,28,5);box('#122436',20,106,28,9)
    for(let x=22;x<46;x+=5)box(cyan,x,108,3,5)
    stroke(orange,3,48,104,78,104,98,94)
  }
  // Intake runners, exhaust manifold and pulley drive beneath the covers.
  const n=car.rotor?car.cylinders/2:car.cylinders
  const banks=/^[VH]/.test(car.family)
  const rows=banks?n/2:n
  for(let i=0;i<rows;i++){
    const y=35+Math.round((i+.5)*60/rows)
    hose(102,y,81,y,71,65)
    hose(137,y,161,y,173,y-6)
  }
  casting(96,28,51,75,muted)
  for(const [x,y,r] of [[95,99,9],[121,103,12],[146,101,9]]){
    dot(black,x,y,r);dot(steel,x,y,r-2);dot(dark,x,y,r-3);bolt(x,y)
  }
  const head=car.rotor?'#47849a':draft.ecu===2?'#f65339':draft.ecu===1?'#3e7eb5':'#535d78'
  for(const x of banks?[96,128]:[101]){
    const w=banks?19:41
    casting(x,28,w,69,head)
    for(let i=0;i<rows;i++){
      const y=29+Math.round((i+.5)*62/rows)
      box(black,x+w/2-4,y-3,9,7);box(muted,x+w/2-3,y-2,7,4)
      box(upgraded('camshaft')?yellow:alloy,x+w/2-2,y-2,5)
      stroke(black,2,x+w/2+3,y,x+w-1,y,x+w,y+3)
    }
    for(const side of [x+2,x+w-4]){
      box(black,side,30,2,63);box(metal('valves'),side,30,1,63)
      bolt(side,31);bolt(side,92)
    }
  }
  if(!banks){
    box(dark,107,31,7,60)
    for(let j=0;j<3;j++)box(steel,108+j*2,35,1,52)
  }else{
    for(let y=32;y<95;y+=6)box(steel,117,y,9,3)
  }
  dot(black,134,83,6);dot(yellow,134,83,4);box(dark,131,82,7,2)
  // Strut brace, injector rail, boost electronics and fuel delivery.
  stroke(black,8,30,27,67,14,168,14,206,27)
  stroke(steel,5,31,28,68,15,169,15,207,28)
  stroke(light,1,32,29,69,16,170,16,208,29)
  box('#d24332',94,15,52,6);box('#ff8e55',94,15,52)
  for(const x of [98,140])bolt(x,17)
  casting(152,31,7,63,metal('injectors'))
  for(let i=0;i<rows;i++){
    const y=31+Math.round((i+.5)*59/rows)
    box(black,148,y-3,13,7);box(upgraded('injectors')?orange:steel,149,y-2,10,4)
    box(light,149,y-2,5)
  }
  spots.set('injectors',[148,30,14,65])
  casting(21,54,24,18,dark)
  if(hasTurbo(motor)){
    box(upgraded('controller')?cyan:steel,23,56,19,8)
    for(let x=24;x<42;x+=4)box(black,x,59,2,5)
    for(let x=24;x<42;x+=5)box(upgraded('controller')?orange:muted,x,67,3,2)
  }
  spots.set('controller',[19,52,27,23])
  casting(202,57,13,26,metal('pump'))
  for(const y of [54,78]){box(black,200,y,17,5);box(steel,201,y,15,2)}
  box(black,204,65,8,9);box(upgraded('pump')?orange:steel,205,66,6,5)
  spots.set('pump',[198,53,21,33])
  // Reuse the workshop's induction units, scaled to the selected housing.
  const unit=document.createElement('canvas')
  drawPart(unit,motor)
  const size=motor==='na'?42:38+Math.round(16*draft.size)
  const h=Math.round(size*.75),x=70-Math.round(size/2),y=66-Math.round(h/2)
  if(hasTurbo(motor)&&upgraded('turbo')){
    casting(x+4,y+1,size-8,h-2,'#a65b24')
    for(let j=x+6;j<x+size-5;j+=4)box(yellow,j,y+2,2,h-7)
  }
  ctx.drawImage(unit,x,y,size,h)
  spots.set('intake',[x-1,y-1,size+2,h+2])
  if(hasTurbo(motor))spots.set('turbo',[x-1,y-1,size+2,h+2])
  hose(171,46,176,52,176,81,166,92,166,118)
  for(const yy of [54,71]){box('#2d5197',175,yy,11,6);box('#8eb4f3',176,yy,6,2)}
  hose(69,80,69,95,81,107,81,122)
  for(const yy of [87,92])box('#d64734',68,yy,11,3)
  // Separate radiator and charge cooler, with wider cores when upgraded.
  for(const k of ['radiator','intercooler'] as const){
    const lower=k==='intercooler', y=lower?135:117
    const w=upgraded(k)?141:109, x=122-Math.floor(w/2)
    if(!lower||motor!=='na'){
      casting(x,y,w,14,metal(k))
      for(let j=9;j<w-8;j+=2)box(upgraded(k)?steel:muted,x+j,y+1,1,10)
      for(let j=2;j<11;j+=3)box(lower?'#78badb':alloy,x+8,y+j,w-16)
      for(const z of [x+3,x+w-5]){bolt(z,y+2);bolt(z,y+10)}
    }
    spots.set(k,[x-3,y-2,w+6,18])
  }
  box(base,0,151,244,3);box(shine,8,151,228)
  if(hidden(selected))section()
  const area=spots.get(selected)
  if(area){
    const [x,y,w,h]=area
    for(const i of [0,1])for(const j of [0,1]){
      box(black,x+i*(w-9),y+j*(h-2)-1,10,4);box(black,x+i*(w-2)-1,y+j*(h-9),4,10)
      box(cyan,x+i*(w-9),y+j*(h-2),10,2);box(cyan,x+i*(w-2),y+j*(h-9),2,10)
    }
  }
  return spots

  function section(){
    // Magnified inspection window on one cylinder or rotor chamber.
    casting(79,22,87,100,black)
    for(let j=27;j<=116;j+=7)box(dark,81,j,82)
    if(car.rotor){
      dot(steel,122,72,39);dot(muted,122,72,37);dot(black,122,72,33)
      for(let y=0;y<=50;y++){
        const w=Math.round(y*.53+Math.sin(y/50*Math.PI)*6)
        box(metal('rod'),122-w,40+y,2*w+1)
        if(y>9&&y<47)box(steel,126-w,40+y,2*w-7)
      }
      for(const [x,y] of [[122,40],[96,89],[148,89]]){
        dot(black,x,y,4);dot(metal('piston'),x,y,3)
      }
      dot(black,122,73,18);dot(metal('valves'),122,73,16)
      dot(black,122,73,13);dot(metal('crank'),122,76,10)
      dot(dark,124,78,6);bolt(125,78)
      box(metal('camshaft'),85,51,14,12);box(black,87,53,10,8)
      spots.set('camshaft',[83,49,18,16]);spots.set('piston',[114,32,16,16])
      spots.set('rod',[95,38,55,57]);spots.set('valves',[105,56,34,34])
      spots.set('crank',[112,66,21,21])
    }else{
      for(const x of [97,140]){
        casting(x,48,7,44,steel)
        box(light,x+1,49,2,42)
      }
      for(const x of [109,133]){
        dot(metal('camshaft'),x,33,8);dot(dark,x,32,5);bolt(x,32)
        box(steel,x-2,40,5,16)
        for(let y=41;y<53;y+=3)stroke(metal('valves'),2,x-5,y+1,x+4,y)
        box(metal('valves'),x-6,55,13,3)
      }
      dot(steel,122,104,12);dot(black,122,104,9)
      stroke(metal('crank'),9,118,100,128,93);bolt(122,104)
      stroke(metal('rod'),8,118,71,129,92);stroke(muted,3,120,71,131,92)
      dot(metal('rod'),133,96,7);dot(dark,133,96,5);bolt(133,96)
      casting(106,61,32,16,metal('piston'))
      for(const y of [63,66])box(muted,106,y,32)
      dot(black,122,72,4);dot(steel,122,72,3);bolt(122,72)
      spots.set('camshaft',[97,24,49,16]);spots.set('valves',[98,40,48,19])
      spots.set('piston',[103,59,38,21]);spots.set('rod',[115,78,28,23])
      spots.set('crank',[109,95,30,22])
    }
  }
}

const slots:Slot[]=['intake',...partKeys]
type Modal=(title:string,html:string,actions:string)=>void

export function showEngineBay(modal:Modal,draft:Setup,back:()=>void){
  const car=cars[profile.model],vehicle=current(),h=vehicle.health
  const worn=partKeys.reduce((a,b)=>h[b]<h[a]?b:a,partKeys[0])
  let selected:Slot=h[worn]<=.7?worn:'intake'
  let spots=new Map<Slot,Bounds>()
  modal('引擎室檢視 · '+car.code+(car.donor?' ('+car.donor+')':''),`
    <section class="bay-panel">
      <figure class="bay-stage">
        <canvas id="bayCanvas" width="244" height="154" role="img" aria-label="引擎室與內部零件配置"></canvas>
        <figcaption><span id="bayMeta"></span><b id="bayViewMode"></b></figcaption>
      </figure>
      <div class="bay-side">
        <div class="bay-slots" id="baySlots" role="group" aria-label="引擎室零件"></div>
        <div class="bay-detail" id="bayDetail"></div>
      </div>
    </section>`,
    '<button id="bayCut"></button><button id="bayBack" class="primary">返回改裝工房</button>')
  const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const canvas=el<HTMLCanvasElement>('bayCanvas')
  const slotBox=el('baySlots'),detail=el('bayDetail'),cutBtn=el<HTMLButtonElement>('bayCut')

  function labelOf(k:Slot){
    return k==='intake'?'進氣':partSpec(k,car.rotor).name
  }
  function activePart(k:Part){
    if(k==='turbo'||k==='controller')return hasTurbo(draft.induction)
    if(k==='intercooler')return draft.induction!=='na'
    return true
  }
  function refresh(){
    spots=drawBay(canvas,draft,selected)
    const sectionOpen=hidden(selected)
    el('bayMeta').textContent=car.family+' · '+displacementCc(draft,profile.model).toLocaleString('en-US')+' cc · '+parts[draft.induction]+(car.ersKw?' · ERS '+car.ersKw+'kW':'')
    el('bayViewMode').textContent=sectionOpen?'內部剖面':'俯視配置'
    cutBtn.textContent=sectionOpen?'蓋上汽缸蓋':'開啟內部剖面'
    slotBox.innerHTML=slots.map(k=>{
      const up=k==='intake'?draft.induction!=='na':!!draft.hardware?.[k]
      const low=k!=='intake'&&h[k]<=.7
      const off=k!=='intake'&&!activePart(k)&&!up
      return `<button data-slot="${k}" aria-pressed="${k===selected}" class="${low?'warn':up?'upgraded':''}${off?' muted':''}">${up?'✓ ':''}${labelOf(k)}</button>`
    }).join('')
    for(const b of slotBox.querySelectorAll<HTMLButtonElement>('[data-slot]')){
      b.onclick=()=>{selected=b.dataset.slot as Slot;refresh()}
    }
    if(selected==='intake'){
      const forced=draft.induction!=='na'
      detail.innerHTML=`
        <div class="between"><strong>進氣系統 · ${parts[draft.induction]}</strong>
          <output>${forced?draft.boost.toFixed(2)+' bar':'NA'}</output></div>
        <p>${forced?'目標增壓 '+draft.boost.toFixed(2)+' bar · 增壓器尺寸 '+Math.round(draft.size*100)+'%':'自然進氣反應直接，無增壓管路與中冷器負載。'}<br>
        點選左側畫布或上方按鈕可檢視各部位狀態；進氣種類與增壓值請於「進氣」分頁調整。</p>`
      return
    }
    const k=selected,spec=partSpec(k,car.rotor),up=!!draft.hardware?.[k]
    const pct=Math.round(h[k]*100),enabled=activePart(k)
    const owned=vehicle.installed.has(k)
    const costTag=profile.career?(owned?'已擁有':money(spec.price)):''
    const lockMsg=!enabled?'目前進氣未使用此零件（需先安裝'+((k==='turbo'||k==='controller')?'渦輪':'增壓器')+'）。':spec.tip
    detail.innerHTML=`
      <div class="between"><strong>${spec.name} · ${up?spec.upgrade:'原廠規格'}</strong>
        <output class="${pct<=70?'critical':''}">耐久 ${pct}%</output></div>
      <div class="bay-bar"><i style="width:${pct}%"></i></div>
      <p>${lockMsg}</p>
      <button id="bayToggle" class="${up?'secondary':'primary'}" ${!enabled&&!up?'disabled':''}>
        ${up?'改回原廠'+spec.name:'選用'+spec.upgrade+(costTag?' · '+costTag:'')}
      </button>`
    const toggle=document.getElementById('bayToggle') as HTMLButtonElement|null
    if(toggle)toggle.onclick=()=>{
      draft.hardware={...draft.hardware,[k]:up?0:1}
      refresh()
    }
  }

  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    const px=(e.clientX-rect.left)*canvas.width/rect.width
    const py=(e.clientY-rect.top)*canvas.height/rect.height
    const hits:[Slot,number][]=[...spots.entries()]
      .filter(([,[x,y,w,hh]])=>px>=x&&px<=x+w&&py>=y&&py<=y+hh)
      .map(([k,[,,w,hh]])=>[k,w*hh])
    if(hits.length){
      hits.sort((a,b)=>a[1]-b[1])
      const best=hits[0][1]
      const tied=hits.filter(([,area])=>area===best).map(([k])=>k)
      const idx=tied.indexOf(selected)
      selected=tied[(idx+1)%tied.length]
      refresh()
    }else if(!hidden(selected)&&px>=94&&px<=150&&py>=26&&py<=105){
      selected='piston'
      refresh()
    }
  }
  cutBtn.onclick=()=>{
    selected=hidden(selected)?'intake':'piston'
    refresh()
  }
  el('bayBack').onclick=back
  refresh()
}
