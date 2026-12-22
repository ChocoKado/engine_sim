import {showRoute,routeSettings,paintGauge} from './route'
import {showEngineBay} from './engineBay'
import './engineBay.css'
import {showStudio} from './studio'
import {showBodyShop} from './bodyshop'
import {diagnosis,condition} from './components'
import {createIcons,Gamepad2,House,Maximize,Minimize,Activity,Trophy,ChevronDown,ChevronLeft,ChevronRight,Volume2,VolumeX,Settings2,Warehouse,Wrench,Layers,ChartNoAxesCombined,Power,Play,Square,X,Flag,Pin,DraftingCompass,Paintbrush,CloudSun} from 'lucide'
import {cars,type Mode,type ErsMode} from './sim'
import {parts,type Gearbox} from './data'
import {defaultGearbox,gearboxes,driverInputs,manualAdvice,shiftIntent,roadReadout} from './driver'
import {MotorAudio,type Track} from './audio'
import {makeGarageArt} from './bayArt'
import {makeBay} from './scene'
import {showGarage} from './garage'
import {showWorkshop} from './workshop'
import {Pedal} from './pedals'
import {profile,setProfile,profiles,current,catalogue,money,displacementCc,tuneName,newMotor,saveCondition,serviceCost,serviceCar,reward,recordSprint,chart,type Pull,type Sprint} from './game'

const $=<T extends HTMLElement=HTMLElement>(q:string)=>document.querySelector<T>(q)!
const all=(q:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(q))
function icons(){createIcons({icons:{Gamepad2,House,Maximize,Minimize,Activity,Trophy,ChevronDown,ChevronLeft,ChevronRight,Volume2,VolumeX,Settings2,Warehouse,Wrench,Layers,ChartNoAxesCombined,Power,Play,Square,X,Flag,Pin,DraftingCompass,Paintbrush,CloudSun}})}
function txt(q:string,value:string|number) {
  const el=$(q)
  if(el.textContent!==String(value))el.textContent=String(value)
}
const btn=(q:string,fn:()=>void)=>$(q).onclick=fn
const sheet=$<HTMLDialogElement>('#sheet')
const draw=makeBay($('#game'))
const drawGarage=makeGarageArt($('#bay'))
let home=true
const positions=$('#position')
const audio=new MotorAudio()
const trackLabel:Record<Track,string>={engine:'引擎主聲浪',bov:'渦輪洩壓',pops:'排氣回火',tires:'輪胎摩擦'}
const levels:Record<Track,number>={engine:100,bov:100,pops:100,tires:100}
for(const event of ['dblclick','selectstart','contextmenu']){
  document.addEventListener(event,e=>{
    if(e.target instanceof Element && e.target.closest('button, .pad, canvas'))e.preventDefault()
  },{capture:true})
}
const lights=Array.from({length:9},()=>$('#lights').appendChild(document.createElement('i')))
const cells=Array.from({length:36},()=>$('#bar').appendChild(document.createElement('i')))
let s=newMotor(),mode:Mode='road',active=false,auto=false,autoTime=0
let gearbox:Gearbox=defaultGearbox, ersMode:ErsMode='auto', telemetry=0, detailedSound=true, stalled=false
let volume=.42,muted=false,cut=false,exploded=false,split=0,last=0
let pull:Pull|null=null,roadDone=false,roadSaved:Sprint|undefined
let resultReady=false
let message='',error='',lastDraw=0,offAt=0
let physicsTime=0, timer:number|undefined
const gas=new Pedal($('#pedal'),takeControl)
const brake=new Pedal($('#brake'),takeControl)
const clutch=new Pedal($('#clutch'),takeControl,100)
const tachTop=(limit:number)=>{
  const n=Math.ceil((limit+350)/1000)
  return n>12&&n%2?n+1:n
}
const manual=()=>mode==='road'&&gearbox==='manual'
let notice='',noticeUntil=0
function feedback(note:string){
  notice=note;noticeUntil=performance.now()+1650
  lastDraw=0
}
const desc=()=>auto?'自動測試中，操作踏板或撥片即可接手':
  mode==='free'?'空檔時煞車不影響引擎轉速':
  manual()&&!active?'手排起步，油門給一點，離合器由上往下滑':
  gas.fixed?'開度已固定，再按「固定」可釋放兩個踏板':
  mode==='road'?'向上滑動踏板加大開度，放手歸零':'油門向上滑至全開，煞車可增加滾輪阻力'
function refresh(){
  const i=profile.model
  $('main').classList.toggle('at-home',home)
  $('main').classList.toggle('mt',manual())
  $('main').classList.toggle('cutaway',cut)
  if(home){
    const list=catalogue()
    const slot=list.findIndex(c=>c.id===i)
    const offset=Math.min(Math.max(0,slot-7),Math.max(0,list.length-15))
    positions.innerHTML=list.slice(offset,offset+15).map(c=>c.id===i?'<i class="selected"></i>':'<i></i>').join('')
    $('#routeBtn').title=routeSettings.name
  }
  txt('#vehicle',cars[i].name+' '+cars[i].series)
  const ccTag=displacementCc(s.setup,i).toLocaleString('en-US')+' cc'
  const ersTag=cars[i].ersKw?' · ERS '+cars[i].ersKw+'kW':''
  txt('#spec',cars[i].code+' · '+cars[i].family+' · '+ccTag+' · '+parts[s.setup.induction]+ersTag+' · '+s.setup.drive)
  txt('#profile span',profile.career?'生涯 '+money(profile.cash):'自由沙盒')
  txt('#scene',cut?'引擎剖面':mode==='dyno'?'馬力機':'空檔試音')
  $('#scene').hidden=!cut&&mode==='road'
  $('#gearMode').hidden=cut||mode!=='road'
  $('#runData').hidden=cut||mode!=='road'
  const box=auto?'automatic':gearbox
  const short={paddle:'撥片',automatic:'自排',manual:'手排'}[box]
  txt('#gearMode span',gearboxes[box].symbol+' '+short)
  $('#gearMode').setAttribute('aria-label','變速模式，'+gearboxes[box].name)
  $('#shifter').setAttribute('aria-label',box==='manual'?'手排換檔':'換檔撥片')
  $('#cut').setAttribute('aria-pressed',String(cut))
  txt('#cut span',cut?'車身':'剖面')
  $('#expand').hidden=!cut
  txt('#expand',exploded?'組合':'分解')
  txt('#label1',mode==='road'?'車速':'馬力')
  txt('#unit1',mode==='road'?'km/h':'hp')
  txt('#label2',mode==='road'?'檔位':'扭力')
  txt('#unit2',mode==='road'?gearboxes[box].symbol:'Nm')
  $('#shifter').hidden=mode!=='road'
  $('#clutch').hidden=!manual()
  clutch.enable(manual())
  brake.enable(mode!=='free')
  const n=tachTop(s.redline), step=n>12?2:1
  const ticks:number[]=[]
  for(let k=0;k<=n;k+=step)ticks.push(k)
  $('#scale').innerHTML=ticks.map(k=>'<span>'+k+'</span>').join('')
  $('#ersHud').hidden=!s.ersMax
  cells.forEach((c,j)=>{const r=(j+1)*n*1000/cells.length;c.className=r>=s.redline?'red':r>s.redline*.75?'warm':''})
  $('#power').setAttribute('aria-label',active?'熄火':stalled?'重新點火':'點火')
  $('#power').classList.toggle('restart',stalled)
  $('main').classList.toggle('on',active)
  const action=auto?'停止測試':mode==='road'?'自動加速':'自動拉轉'
  $('#auto').setAttribute('aria-label',action)
  $('#auto').innerHTML='<i data-lucide="'+(auto?'square':'play')+'"></i><span>'+action.slice(0,2)+'<span>'+action.slice(2)+'</span></span>'
  icons()
  lastDraw=0
}
function halt(engineStalled=false){
  active=auto=resultReady=false;pull=null;offAt=0;autoTime=0;noticeUntil=0
  release()
  window.clearInterval(timer)
  timer=undefined
  audio.stop(engineStalled)
  refresh()
}
function reset(keepRoad=!home&&mode==='road'){
  halt()
  s=newMotor(keepRoad?s:undefined);s.ersMode=ersMode;message='';roadDone=false;roadSaved=undefined;stalled=false
  refresh()
}
function ignite(){
  if(s.wear>=1){feedback('引擎損壞，請按「進廠修復」');return false}
  if(!active){
    if(stalled||!s.running||s.sprintTime>0||s.rpm>s.car.idle+200||s.gear!==1)reset()
    if(manual())clutch.clear(100)
    message=''
    active=true;error=''
    physicsTime=performance.now()
    timer=window.setInterval(runPhysics,1000/60)
    void audio.start().catch(()=>error='未能啟動音訊，請開啟聲音權限後重新點火')
    refresh()
  }
  return true
}
function startAuto(){
  if(auto){reset();return}
  reset()
  if(!ignite())return
  auto=true
  refresh()
}
function takeControl(){
  if(stalled){feedback('按電源重新點火');return false}
  if(!ignite())return false
  // Taking over an automatic run keeps speed, gear, timer and boost.
  if(auto){
    auto=false;autoTime=0
    if(manual())clutch.clear(s.speed<1?100:0)
    refresh()
    feedback('已接手手動控制')
  }
  message='';offAt=0;resultReady=false
  return true
}
function release(){
  gas.fixed=brake.fixed=false
  $('#hold').setAttribute('aria-pressed','false')
  gas.clear();brake.clear()
  clutch.clear(manual()?100:0)
}
function changeMode(m:Mode){
  if(!home&&mode===m)return
  reset(false);home=false;cut=false;exploded=false;mode=m
  clutch.clear(manual()?100:0)
  refresh()
  ignite()
}
function shift(direction:1|-1){
  if(mode!=='road'||!takeControl())return
  const intent=shiftIntent(gearbox,clutch.value)
  if(intent.requireClutch){feedback('換檔前請踩下至少 80% 離合器');return}
  const result=s.quickShift(direction,intent.force)
  if(result==='overrev')feedback('降檔會超轉，請先減速')
  else if(result==='limit')feedback(direction>0?'已在最高檔':'已在一檔')
  else if(result==='ok'){
    noticeUntil=0
    if(gearbox==='automatic'){gearbox='paddle';refresh();feedback('撥片接手，切換為 M 檔')}
    paint()
  }
}
// A non-primary finger may never generate a click. Act on pointerdown
// and reserve click for keyboard and assistive technology activation.
function multiButton(q:string,fn:()=>void){
  const el=$(q)
  el.onpointerdown=e=>{if(e.button===0){e.preventDefault();fn()}}
  el.onclick=e=>{if(e.detail===0)fn()}
  el.oncontextmenu=e=>e.preventDefault()
}
const ersModes:ErsMode[]=['auto','attack','charge']
const ersNames:Record<ErsMode,string>={auto:'ERS 自動',attack:'ERS 全輸出',charge:'ERS 強制充電'}
function cycleErs(){
  if(!s.ersMax)return
  ersMode=ersModes[(ersModes.indexOf(ersMode)+1)%ersModes.length]
  s.ersMode=ersMode
  feedback('電能模式：'+ersNames[ersMode])
  paint()
}
multiButton('#ersHud',cycleErs)
multiButton('#down',()=>shift(-1))
multiButton('#up',()=>shift(1))
multiButton('#hold',()=>{
  gas.fixed=brake.fixed=!gas.fixed
  if(!gas.fixed){gas.clear();brake.clear()}
  $('#hold').setAttribute('aria-pressed',String(gas.fixed))
  feedback(gas.fixed?'保留油門及煞車開度':'已解除固定，踏板歸零')
})
const keys:Record<string,Pedal>={KeyW:gas,Space:gas,KeyS:brake,KeyC:clutch}
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||sheet.open)return
  if(home){
    if(e.repeat)return
    if(e.code==='ArrowLeft')cycle(-1)
    else if(e.code==='ArrowRight')cycle(1)
    else if(e.code==='KeyI'){changeMode('free');return}
    else if(e.code==='KeyW'||e.code==='KeyD')changeMode('road')
    else return
  }
  if(keys[e.code]){
    e.preventDefault()
    if(!e.repeat)keys[e.code].key(e.code,true)
  } else if(!e.repeat){
    if(e.code==='KeyQ')shift(-1)
    if(e.code==='KeyE')shift(1)
    if(e.code==='KeyR')cycleErs()
    if(e.code==='KeyI')active?halt():ignite()
    if(e.code==='KeyD')startAuto()
    if(e.code==='Escape')backToGarage()
  }
})
document.addEventListener('keyup',e=>{
  keys[e.code]?.key(e.code,false)
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()})
window.addEventListener('pagehide',()=>halt())
window.addEventListener('blur',()=>manual()?halt():release())
function backToGarage(){
  reset(false);home=true;cut=false;exploded=false
  refresh()
}
btn('#home',backToGarage)
const screenButton=$('#screen')
if(document.fullscreenEnabled){
  screenButton.hidden=false
  screenButton.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{screenButton.hidden=true}
  }
  document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement
    screenButton.setAttribute('aria-label',full?'離開全螢幕':'全螢幕')
    screenButton.innerHTML='<i data-lucide="'+(full?'minimize':'maximize')+'"></i>'
    icons()
  })
}
btn('#power',()=>active?halt():ignite())
btn('#auto',startAuto)
btn('#cut',()=>{cut=!cut;exploded=false;refresh()})
btn('#expand',()=>{exploded=!exploded;refresh()})
all('[data-mode]').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode as Mode))

function finish(note:string,completed=false){
  resultReady=completed
  auto=false;release();message=note;pull=null
  offAt=mode==='road'?0.45:2.4
  refresh()
}
function advance(dt:number){
  if(!active)return
  if(offAt>0){
    offAt-=dt
    if(offAt<=0){
      const show=resultReady
      halt()
      if(show)showPull()
      return
    }
  }
  if(auto)autoTime+=dt
  const input=driverInputs(gearbox,mode,auto,autoTime,gas.value,brake.value,clutch.value)
  const {gas:p,brake:b}=input
  if(mode==='dyno'&&p>.96&&!b&&!pull&&s.rpm<s.car.idle+550)
    pull={hp:0,nm:0,rpm:0,points:[],name:tuneName()}
  const locked=s.lockup, lastSprint=s.sprint
  if(mode==='road'){
    s.gripScale=routeSettings.grip
    s.airScale=routeSettings.air
  }
  s.step(dt,p,mode,b,input.selectGears,input.clutch,input.fullManual)
  if(!locked&&s.lockup)feedback(s.wear>current().wear?'強制退檔超轉，驅動輪鎖死，引擎受損':'轉速差過大，驅動輪短暫鎖死')
  saveCondition(s)
  if(!s.running){
    stalled=s.stalled
    halt(stalled)
    message=stalled?'起步熄火，按電源重新點火':'引擎損壞，請按「進廠修復」'
    return
  }
  if(pull){
    if(p<.96||b>0){pull=null;return}
    const pts=pull.points
    if(s.rpm>(pts[pts.length-1]?.[0]||0)+45)pts.push([s.rpm,s.hp,s.torque])
    if(s.hp>pull.hp){pull.hp=s.hp;pull.rpm=s.rpm}
    pull.nm=Math.max(pull.nm,s.torque)
    if(s.rpm>=s.redline-60){
      const log=current().pulls
      log.unshift(pull);log.length=Math.min(log.length,12)
      finish('峰值 '+Math.round(pull.hp)+' hp · '+Math.round(pull.nm)+' Nm'+reward('dyno'),true)
    }
  }
  if(s.sprint!==lastSprint){
    roadSaved=undefined
    roadDone=false
    message=''
  }
  if(mode==='road'&&s.sprintTime>0&&!roadDone){
    if((s.t100||s.t400)&&(!roadSaved||s.t100!==roadSaved.t100||s.t200!==roadSaved.t200||s.t400!==roadSaved.t400))
      roadSaved=recordSprint(s,s.setup.drive,roadSaved,routeSettings.name)
    if((s.t400&&s.t200)||(auto&&s.sprintTime>36)){
      roadDone=true
      const result='400 m　'+secs(s.t400)+'　0–200　'+secs(s.t200)+(s.t400?reward('road'):'')
      if(auto)finish(result)
      else{message=result;refresh()}
    }
  }
  if(auto&&mode==='free'&&(s.rpm>=s.redline-80||autoTime>5))finish('收油完成')
  if(auto&&autoTime>14&&mode==='dyno')finish('未達紅線，請調整引擎設定後重試')
}
const secs=(t:number)=>t?t.toFixed(2)+' s':'—'
function paint(){
  const rpm=active?Math.round(s.rpm):0
  const max=tachTop(s.redline)*1000
  cells.forEach((c,i)=>c.classList.toggle('lit',i<Math.round(rpm/max*cells.length)))
  txt('#rpm',rpm)
  paintGauge(rpm,s.redline)
  lights.forEach((light,i)=>light.classList.toggle('lit',rpm>=s.redline*(.7+i*.032)))
  $('#lights').classList.toggle('flash',rpm>=s.redline*.97)
  $('#fault').hidden=!s.fault
  const service=s.fault||s.tireWear>.8||s.clutchWear>.8
  $('#service').hidden=!service
  if(service)txt('#service','進廠修復'+(serviceCost()?' '+money(serviceCost()):''))
  txt('#status',s.wear>=1?'損壞':stalled?'熄火':!active?'待機':s.lockup?'鎖死':s.temp>112?'過熱':
    s.valveFloat?'汽門浮動':s.fuelDelivery<.99?'供油不足':s.knock>.12?'爆震':s.twoStep?'2-STEP':s.launch?'彈射待命':s.antiLag?'ALS':manual()&&clutch.value>=.8?'已分離':
    s.shifting?'換檔':s.brake>0?'煞車':s.limiting?'斷油':s.slip>.12?'打滑':s.clutchSlip>.12?'離合打滑':
    s.throttle>0?'加速':s.temp<65?'暖機':rpm>s.car.idle+100?'收油':'怠速')
  $('#status').classList.toggle('warn',stalled||s.fault||s.valveFloat||s.fuelDelivery<.99||s.knock>.12||s.temp>112)
  txt('#hp',mode==='road'?active?Math.round(s.speed):0:active?Math.round(s.hp):0)
  txt('#nm',mode==='road'?active?s.gear:1:active?Math.round(s.torque):0)
  txt('#heat',Math.round(s.temp))
  txt('#boost',active?s.boost.toFixed(2):'0.00')
  $('#boostFill').style.width=active?Math.min(100,s.boost*50)+'%':'0%'
  if(s.ersMax){
    const soc=Math.round(s.battery*100)
    const state=!active||Math.abs(s.ersPower)<1?'idle':s.ersPower>0?'deploy':'charge'
    $('#ersHud').dataset.state=state
    const action=state==='deploy'?' · ⚡ +'+Math.round(s.ersPower*1.341)+' hp':
      state==='charge'?' · 充電 +'+Math.round(-s.ersPower)+' kW':''
    txt('#ersLabel',ersNames[s.ersMode]+action)
    txt('#ersSoc',soc+'%')
    $('#ersFill').style.width=soc+'%'
  }
  gas.display(auto?s.throttle:gas.value)
  brake.display()
  if(manual()){
    clutch.display(auto?s.clutch:clutch.value)
    $('#clutch').classList.toggle('biting',s.clutch>.34&&s.clutch<.65)
  }
  $('#up').classList.toggle('shift-now',active&&!auto&&rpm>=s.redline*.9&&s.gear<s.car.gears.length)
  if(mode==='road'){
    const temp=telemetry===1?s.tireTemp:s.clutchTemp
    const life=Math.round(100*(1-(telemetry===1?s.tireWear:s.clutchWear)))
    const values=telemetry===0?s.setup.drive+' · '+roadReadout(s.distance,s.elapsed):
      telemetry===3?'本段 · '+roadReadout(s.sprintDistance,s.sprintTime):
      (telemetry===1?'輪胎 ':'離合器 ')+Math.round(temp)+'°C · '+life+'%'
    txt('#runData span',values)
    $('#runData').classList.toggle('warn',(telemetry===1||telemetry===2) && (life<30||temp>(telemetry===1?105:200)))
  }
  const tip=manual()&&active&&!auto?manualAdvice(s.speed,s.targetRpm,rpm,s.redline,clutch.value):''
  const launch=s.launch?(manual()?'放開離合器起步':brake.fixed?'煞車向下滑至 0% 起步':'放開煞車起步'):''
  const health='耐久 '+Math.round(Math.min(1-s.wear,condition(s.health))*100)+'% · 胎溫 '+Math.round(s.tireTemp)+' °C'
  txt('#help',error||(performance.now()<noticeUntil?notice:'')||launch||diagnosis(s.health,s.car.rotor)||tip||message||
    (cut?'藍色進氣　粉色壓縮　橘色做功　紫色排氣':active&&mode==='road'?health:desc()))
}
// Use elapsed time even when the compositor drops frames. Never simulate a
// whole time gap at once: a shift or throttle lift can occur between frames.
function runPhysics(){
  if(!active)return
  const now=performance.now()
  if(now-physicsTime>2500){halt();message='頁面暫停過久，已熄火';return}
  const tick=1000/60
  let updated=false
  while(active&&now-physicsTime>=tick){
    physicsTime+=tick
    advance(1/60)
    updated=true
  }
  if(updated&&active)audio.update({
    running:true,rpm:s.rpm,throttle:s.throttle,load:s.load,spool:s.spool,boost:s.boost,
    cylinders:s.car.cylinders,induction:s.setup.induction,exhaust:s.setup.exhaust,
    slip:s.slip,lockup:s.lockup,pipe:s.setup.pipe,pops:s.pops,launch:s.launch,
    model:s.car.voice??s.car.id,layout:s.car.family,order:s.car.project?s.car.order:undefined,temp:s.temp,knock:s.knock,wear:s.wear,twoStep:s.twoStep,antiLag:s.antiLag,
    bov:s.setup.bov,boostTarget:s.setup.boost,limiting:s.limiting,gear:s.gear,size:s.setup.size,ers:s.ersPower,detail:detailedSound
  })
}
function frame(now:number){
  const dt=Math.min(.16,(now-last)*.001)
  last=now
  if(home){
    if(!lastDraw||now-lastDraw>1000/24){
      drawGarage(cars[profile.model],now,current().look)
      lastDraw=now
    }
    requestAnimationFrame(frame)
    return
  }
  runPhysics()
  const target=exploded?1:0
  split+=Math.sign(target-split)*Math.min(Math.abs(target-split),dt*3.4)
  if(active||!lastDraw||now-lastDraw>250||split!==target){
    draw(s,s.car.sprite,mode,active,now,active?dt:0,cut,split,current().look)
    if(!lastDraw||now-lastDraw>40||!active){paint();lastDraw=now}
  }
  requestAnimationFrame(frame)
}
function setAudio(){
  audio.setVolume(muted?0:volume)
  $('#mute').setAttribute('aria-label',muted?'開啟音量':'靜音')
  $('#mute').innerHTML='<i data-lucide="'+(muted?'volume-x':'volume-2')+'"></i>'
  icons()
}
btn('#mute',()=>{muted=!muted;if(!volume)volume=.42;setAudio()})
function modal(title:string,html:string,actions=''){
  if(active)halt()
  txt('h2',title);$('#content').innerHTML=html;$('#actions').innerHTML=actions
  $('#content').scrollTop=0
  if(!sheet.open)sheet.showModal()
  icons()
}
function close(){sheet.close();refresh()}
btn('#close',close)
sheet.addEventListener('click',e=>{
  const r=sheet.getBoundingClientRect()
  if(e.target===sheet&&(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom))close()
})
function choose(i:number){
  if(!profile.garage[i].owned){
    if(profile.cash<cars[i].price)return
    profile.cash-=cars[i].price;profile.garage[i].owned=true
  }
  if(active)halt()
  profile.model=i;cut=exploded=false
  close();reset()
}
function cycle(d:number){
  const list=catalogue().filter(c=>profile.garage[c.id].owned)
  if(list.length<2){openGarage();return}
  const i=list.findIndex(c=>c.id===profile.model)
  choose(list[(i+d+list.length)%list.length].id)
}
btn('#prev',()=>cycle(-1));btn('#next',()=>cycle(1))
btn('#choose',openGarage);btn('#garage',openGarage)
function repair(){
  serviceCar()
  if(sheet.open)sheet.close()
  reset()
  message='維修完成，耐久已恢復到 100%'
}
btn('#service',repair)
function openGarage(){
  showGarage(modal,choose,repair,tune,serviceCost())
}
btn('#profile',()=>{
  modal('遊戲模式',`<button class="row" id="sand" aria-pressed="${!profile.career}"><i data-lucide="gamepad-2"></i><span>自由沙盒<small>所有車輛、改裝零件與調校免費。</small></span></button>
  <button class="row" id="career" aria-pressed="${profile.career}"><i data-lucide="flag"></i><span>生涯挑戰 · ${money(profiles[1].cash)}<small>從 S2000 起步，完成馬力及加速測試，賺錢購入零件和新車。</small></span></button>
  <p>兩種模式各有自己的車庫。測試版進度只保留在目前頁面，重新整理後會重置。</p>`)
  const change=(c:boolean)=>{setProfile(c);close();reset()}
  btn('#sand',()=>change(false));btn('#career',()=>change(true))
})
const gearboxChoices=()=>`<div class="shift-choices">${(Object.keys(gearboxes) as Gearbox[]).map(key=>{
  const g=gearboxes[key]
  return `<button class="row" data-box="${key}" aria-pressed="${key===gearbox}"><b class="symbol">${g.symbol}</b><span>${g.name}<small>${g.info}</small></span></button>`
}).join('')}</div>`
function bindGearboxes(){
  all('[data-box]').forEach(b=>b.onclick=()=>{
    gearbox=b.dataset.box as Gearbox
    close();reset()
    feedback('已選擇 '+gearboxes[gearbox].name)
  })
}
btn('#gearMode',()=>{
  modal('變速模式',gearboxChoices()+
    '<h3>手排怎麼起步？</h3><p>點火後離合器預先踩到 100%。稍微給油，左手從離合器頂端慢慢往下滑，經過藍色半離合區再放開。停車前要把離合器重新踩到底。若熄火，按電源重新點火。</p>'+
    '<p>更換模式會結束本次測試。想查看胎溫或離合器狀態，點道路畫面上方的數字。</p>')
  bindGearboxes()
})
multiButton('#runData',()=>{
  telemetry=(telemetry+1)%4
  $('#runData').dataset.page=String(telemetry)
  paint()
})
btn('#options',()=>{
  modal('設定與操作',`
  <label class="range"><span class="between">音量 <output id="vol"></output></span><input type="range" min="0" max="100" id="volume" value="${muted?0:Math.round(volume*100)}"></label>
  <label class="between check">細節音效<input id="detail" type="checkbox" ${detailedSound?'checked':''}></label>
  <p>加入各車的進排氣層次、冷啟動、洩壓、機械與故障聲。關閉即可比較 v0.3 原始聲浪。</p>
  <button class="secondary" id="coldStart" ${s.wear>=1?'disabled':''}>冷車試聽 · 25 °C</button>
  <p>回到空檔，以冷車溫度重新點火。保留目前改裝和磨損。</p>
  <h3>變速模式</h3>${gearboxChoices()}
  <h3>分軌混音</h3>
  ${(Object.keys(levels) as Track[]).map(t=>`<label class="range"><span class="between">${trackLabel[t]}<output>${levels[t]}%</output></span><input type="range" data-track="${t}" min="0" max="100" value="${levels[t]}"></label>`).join('')}
  <label class="between check">引擎損壞<input id="damage" type="checkbox" ${s.setup.damage?'checked':''}></label>
  <p>退檔超轉、高增壓、爆震與過熱會降低耐久。關閉後停止增加磨損，已損壞的引擎可在車庫維修。</p>
  <h3>雙踏板</h3><p>按住左側煞車或右側油門，向上滑增加開度，向下滑減少。兩側可同時操作。開啟「固定」可在放手後保留開度，再按一次可將兩側歸零。</p>
  <h3>道路操作</h3><p>按畫面左上角選擇撥片、自排或手排。撥片模式不用踩離合器，按 ＋ 升檔、− 降檔。自排模式會自動換檔，你仍可控制踏板。按「自動」則由系統接管整趟測試。</p>
  <p>手排點火後，最左側的離合器先踩到底。稍微給油，從頂端慢慢下滑接合。換檔前踩下至少 80%，退檔時依接合目標補油。轉速差過大會鎖死驅動輪，接合時轉速超過紅線 10% 可能傷車。</p>
  <h3>彈射、回火與防遲滯</h3><p>先安裝競技電腦。在一檔靜止狀態，撥片和自排踩到底煞車，手排踩到底離合器，接著全油門。轉速穩定後放開煞車或離合器。改裝排氣管後，高轉收油時可聽到回火聲。</p>
  <p>雙段限轉（Two-Step）在彈射時連續斷火。防遲滯（Anti-Lag）可在收油時維持渦輪轉速，也會增加熱負荷。</p>
  <p>道路上方顯示這趟的里程和行駛時間。停車時暫停累計，再起步會從原地繼續。點數字可輪流查看輪胎、離合器與本段加速數據。本段從每次靜止起步開始，回車庫才結束整趟試駕。</p>
  <p>方程式賽車和自製油電車可點電量條切換電能模式。儀表顯示電池的淨輸出或回充功率。重新點火會保留電量，進廠保養可以充滿。</p>
  <p>鍵盤　W / 空白鍵 油門　S 煞車　C 離合器　Q 降檔　E 升檔　R 切換 ERS 電能模式　I 點火　D 自動測試　Esc 回車庫。選取踏板後可用方向鍵微調 1%，Home 歸零。</p>
  <h3>關於 REV ROOM · v0.8.1 測試版</h3><p>本版以簡化逐缸熱力學模擬及混合聲音呈現十六款車（含四個時期方程式賽車與 KERS / ERS 電能回充）及自製車。轉子使用等效排氣量與點火頻率計算。車身為原創像素圖，聲音含共用的實車錄音與合成音。車型名稱僅用於辨識。</p>
  <p><a href="/audio/CREDITS.md" target="_blank" rel="noopener">錄音來源與授權 ↗</a>　<a href="https://github.com/ChocoKado/engine_sim" target="_blank" rel="noopener">GitHub ↗</a></p>`)
  bindGearboxes()
  const detail=$<HTMLInputElement>('#detail')
  detail.onchange=()=>detailedSound=detail.checked
  btn('#coldStart',()=>{
    if(s.wear>=1)return
    current().temp=25
    home=false;mode='free';cut=false;exploded=false
    close();reset();ignite()
  })
  const slider=$<HTMLInputElement>('#volume')
  txt('#vol',slider.value+'%')
  slider.oninput=()=>{volume=+slider.value/100;muted=!volume;txt('#vol',slider.value+'%');setAudio()}
  for(const fader of document.querySelectorAll<HTMLInputElement>('[data-track]')){
    const t=fader.dataset.track as Track
    fader.oninput=()=>{
      levels[t]=+fader.value
      fader.parentElement!.querySelector('output')!.value=fader.value+'%'
      audio.setTrack(t,levels[t]/100)
    }
  }
  const damage=$<HTMLInputElement>('#damage')
  damage.onchange=()=>s.setup.damage=damage.checked
})

function tune(){
  showWorkshop(modal,()=>{close();reset();message='已安裝 '+tuneName()},(draft,back)=>showEngineBay(modal,draft,back))
}
btn('#tune',tune)
btn('#looksBtn',()=>showBodyShop(modal,close))
btn('#routeBtn',()=>showRoute(modal,close))
btn('#studioBtn',()=>showStudio(modal,()=>{close();reset()}))
function showPull(){
  const [p,last]=current().pulls
  if(!p)return
  const change=last?Math.round(p.hp)-Math.round(last.hp):0
  modal('馬力機成績 · '+s.car.name,`<section class="result">
    <canvas id="chart" width="770" height="350" aria-label="本次馬力與扭力曲線"></canvas>
    <div><strong>${Math.round(p.hp)} hp</strong>
      <div>@ ${Math.round(p.rpm)} rpm</div>
      <strong>${Math.round(p.nm)} Nm</strong>
      <p>${last?'虛線為上次成績<br>馬力變化 '+(change>0?'+':'')+change+' hp':'橘線為馬力，綠線為扭力<br>橫軸為轉速（rpm）'}</p>
      ${profile.career?'<b>獎金 +$1,200</b>':''}
    </div></section>`,
    '<button id="leaveBench">回車庫</button><button class="primary" id="again">再測一次</button>')
  chart($('#chart'),p,last)
  btn('#leaveBench',()=>{close();backToGarage()})
  btn('#again',()=>{close();startAuto()})
}
btn('#records',()=>{
  const {pulls,runs}=current()
  const r=pulls[0]
  modal('測試紀錄 · '+s.car.name,`
    <h3>馬力機</h3>
    ${!r?'<p>選擇「馬力機」，按自動拉轉，或從怠速全油門拉到紅線，即可產生曲線。</p>':`
    <div class="between"><b style="color:var(--hot)">${Math.round(r.hp)} hp @ ${Math.round(r.rpm)} rpm</b><b class="num">${Math.round(r.nm)} Nm</b></div>
    <canvas id="chart" width="770" height="350"></canvas>
    <p>橘線為馬力，綠線為扭力。橫軸為引擎轉速。${pulls[1]?'虛線為上一次測試。':''}</p>
    ${pulls.map(p=>`<div class="record between"><span>${p.name}</span><b>${Math.round(p.hp)} hp · ${Math.round(p.nm)} Nm</b></div>`).join('')}`}
    <h3>道路加速</h3>
    ${runs.length?runs.map(r=>`<div class="record"><b>${r.name}</b><div class="between">0–100 km/h<span class="num">${secs(r.t100)}</span></div><div class="between">0–200 km/h<span class="num">${secs(r.t200)}</span></div><div class="between">400 m<span class="num">${secs(r.t400)}</span></div></div>`).join(''):'<p>選擇「道路試駕」，自己加速或按自動加速測量秒數。</p>'}`)
  if(r)chart($('#chart'),r,pulls[1])
})
setAudio();refresh();requestAnimationFrame(frame)
