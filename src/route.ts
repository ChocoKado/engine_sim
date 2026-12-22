import {lights,makeRoadArt,originalRoad,routes,routeSettings,routeState,skies,type Road} from './roadArt'
import {current,profile} from './game'
import {cars} from './data'
import {drawCar} from './cars'
import './route.css'

export {routeSettings,routeState}
let analogue=false
let canvas:HTMLCanvasElement|undefined

// The background only changes when the redline does. Repaint just the needle
// at HUD cadence, with the same rpm/redline as the digital display.
function dial(c:CanvasRenderingContext2D){
  const backdrop=document.createElement('canvas')
  backdrop.width=480
  backdrop.height=240
  const b=backdrop.getContext('2d')!
  const pi=Math.PI
  let previous=0,top=1
  function angle(r:number){return pi+pi*Math.max(0,Math.min(1,r/top))}
  function arc(color:string,r:number,w:number,from:number,to:number){
    b.strokeStyle=color;b.lineWidth=w
    b.beginPath();b.arc(240,214,r,angle(from),angle(to));b.stroke()
  }
  function face(limit:number){
    previous=limit
    const raw=Math.ceil((limit+350)/1000)
    top=(raw>=11&&raw%2?raw+1:raw)*1000
    b.clearRect(0,0,480,240)
    b.fillStyle='#0a1020';b.beginPath();b.arc(240,214,211,pi,pi*2);b.fill()
    arc('#65748a',210,4,0,top)
    arc('#3d4d64',197,15,0,limit*.75)
    arc('#ffb254',197,15,limit*.75,limit)
    arc('#ed4357',197,15,limit,top)
    arc('#36465a',109,2,0,top)
    b.textAlign='center';b.textBaseline='middle'
    b.font='bold 33px monospace'
    for(let rpm=0;rpm<=top;rpm+=200){
      const a=angle(rpm),x=Math.cos(a),y=Math.sin(a)
      const thousand=rpm%1000===0,r=thousand?167:182
      b.lineWidth=thousand?6:3
      b.strokeStyle='#f6f8ff'
      b.beginPath();b.moveTo(240+r*x,214+r*y);b.lineTo(240+197*x,214+197*y);b.stroke()
      if(thousand&&(top<11000||rpm%2000===0)){
        b.fillStyle=rpm>=limit?'#ff7886':'#f5eed8'
        b.fillText(String(rpm/1000),240+138*x,214+138*y)
      }
    }
  }
  return (rpm:number,limit:number)=>{
    if(limit!==previous)face(limit)
    c.clearRect(0,0,480,240)
    c.drawImage(backdrop,0,0)
    c.save();c.translate(240,214);c.rotate(angle(rpm))
    c.fillStyle='#ff6a46'
    c.beginPath();c.moveTo(196,-3);c.lineTo(196,3);c.lineTo(-15,10);c.lineTo(-15,-10);c.fill()
    c.fillStyle='#ffe5b4';c.fillRect(0,-1,192,2)
    c.beginPath();c.arc(0,0,20,0,2*pi);c.fill()
    c.fillStyle='#475063'
    c.beginPath();c.arc(0,0,12,0,2*pi);c.fill()
    c.restore()
  }
}

let drawDial:ReturnType<typeof dial>|undefined
export function paintGauge(rpm:number,redline:number){
  if(!analogue)return
  if(!canvas){
    canvas=document.createElement('canvas')
    canvas.id='tachNeedle'
    canvas.width=480;canvas.height=240
    canvas.setAttribute('aria-hidden','true')
    document.querySelector('.gauge')!.prepend(canvas)
    drawDial=dial(canvas.getContext('2d')!)
  }
  drawDial!(rpm,redline)
}

type Modal=(title:string,html:string,actions:string)=>void
export function showRoute(modal:Modal,done:()=>void){
  const {road,light,sky,tour,dynamic,traffic}=routeSettings
  const draft:Road={road,light,sky,tour,dynamic,traffic}
  let needle=analogue
  function group(id:string,title:string,options:Record<string,string|{name:string}>){
    return `<div class="rt-options" role="group" aria-label="${title}" data-group="${id}">
      <b>${title}</b>
      ${Object.entries(options).map(([key,value])=>
        `<button data-choice="${key}">${typeof value==='string'?value:value.name}</button>`).join('')}
    </div>`
  }
  modal('試車設定',`<div class="route-panel">
    <div class="rt-overview">
      <figure>
        <canvas id="rt-view" width="960" height="432" role="img" aria-label="試車場景預覽"></canvas>
        <figcaption><span>抓地力 <b id="rt-grip"></b></span><span>風阻 <b id="rt-air"></b></span></figcaption>
      </figure>
      <div class="rt-options" data-group="extras">
        <button data-choice="tour">連續環線</button><button data-choice="dynamic">動態氣候</button><button data-choice="traffic">車流</button>
      </div>
      <div id="rt-info"></div>
    </div>
    <div class="rt-rows">
      ${group('road','路線',routes)}
      ${group('light','時段',lights)}
      ${group('sky','天氣',skies)}
      ${group('dial','儀表',{digital:'數位轉速條',needle:'指針轉速錶'})}
    </div>
  </div>`,'<button id="rt-reset">恢復預設</button><button id="rt-apply" class="primary">套用設定</button>')
  const el=(id:string)=>document.getElementById('rt-'+id)!
  const preview=(el('view') as HTMLCanvasElement).getContext('2d')!
  preview.imageSmoothingEnabled=false
  preview.scale(2,2)
  const car=cars[profile.model]
  const draw=makeRoadArt(draft)
  const buttons=document.querySelectorAll<HTMLButtonElement>('.rt-options button')
  function refresh(){
    const {grip,air,tunnel,next}=routeState(0,0,draft)
    el('info').textContent=[draft.tour?'600 m 後進入'+routes[next].name:'固定路段',
      draft.dynamic?'日夜與天氣輪替':tunnel?'隧道內乾燥':'時段、天氣固定'].join(' · ')
    el('grip').textContent=Math.round(grip*100)+'%'
    el('air').textContent=Math.round(air*100)+'%'
    draw(preview,0,873)
    preview.save()
    preview.fillStyle='#12101e';preview.fillRect(138,120,202,6)
    preview.translate(142,59)
    drawCar(preview,car.sprite,0,0,car.paint,0,current().look)
    preview.restore()
    for(const button of buttons){
      const key=button.parentElement!.dataset.group as keyof Road|'dial'|'extras'
      const value=key==='extras'?draft[button.dataset.choice as keyof Road]:
        (key==='dial'?(needle?'needle':'digital'):draft[key])===button.dataset.choice
      button.setAttribute('aria-pressed',String(Boolean(value)))
    }
  }
  for(const button of buttons){
    button.onclick=()=>{
      const key=button.parentElement!.dataset.group!
      if(key==='dial')needle=button.dataset.choice==='needle'
      else if(key==='extras'){
        const option=button.dataset.choice as 'tour'|'dynamic'|'traffic'
        draft[option]=!draft[option]
      }
      else Object.assign(draft,{[key]:button.dataset.choice})
      refresh()
    }
  }
  el('reset').onclick=()=>{Object.assign(draft,originalRoad);needle=false;refresh()}
  el('apply').onclick=()=>{
    Object.assign(routeSettings,draft)
    analogue=needle
    document.querySelector('.instruments')!.classList.toggle('rt-analogue',analogue)
    done()
  }
  refresh()
}
