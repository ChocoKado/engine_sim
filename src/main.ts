import {layoutPanel,bindLayout} from './controlLayout'
import {Street,isStreet} from './street'
import {routes,type Road} from './roadArt'
import {showEvents,resultPanel,type Ticket} from './events'
import {Race,captureGhost,events,type RaceResult} from './race'
import {analyse,showLogs,plotLive} from './analysis'
import {sample,TopSpeedRun,goalDone,gateChanged,goals,testControls,type Sample,type Goal} from './telemetry'
import {showDynamics,readSystems} from './dynamicsPanel'
import {defaultDynamics,supportsDrs} from './dynamics'
import {paintFormula} from './formulaHud'
import {RenderClock,renderSize} from './renderClock'
import {showRoute,routeSettings,routeState,paintGauge} from './route'
import {showEngineBay} from './engineBay'
import './engineBay.css'
import {showStudio} from './studio'
import {showBodyShop} from './bodyshop'
import {diagnosis,condition} from './components'
import {createIcons,Pause,Route,Timer,Gauge,Ghost,Wind,Gamepad2,House,Maximize,Minimize,Activity,Trophy,ChevronDown,ChevronLeft,ChevronRight,Volume2,VolumeX,Settings2,Warehouse,Wrench,Layers,ChartNoAxesCombined,Power,Play,Square,X,Flag,Pin,DraftingCompass,Paintbrush,CloudSun} from 'lucide'
import {cars,type Mode,type ErsMode} from './sim'
import {parts,type Gearbox} from './data'
import {defaultGearbox,gearboxes,driverInputs,manualAdvice,shiftIntent,roadReadout} from './driver'
import {MotorAudio,type Track} from './audio'
import {makeGarageArt} from './bayArt'
import {makeBay} from './scene'
import {showGarage} from './garage'
import {showWorkshop} from './workshop'
import {Pedal,feel} from './pedals'
import {profile,setProfile,profiles,current,catalogue,money,displacementCc,tuneName,newMotor,saveCondition,serviceCost,serviceCar,needsRaceService,reward,recordSprint,chart,type Pull,type Sprint} from './game'

const $=<T extends HTMLElement=HTMLElement>(q:string)=>document.querySelector<T>(q)!
const all=(q:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(q))
function icons(){createIcons({icons:{Pause,Route,Timer,Gauge,Ghost,Wind,Gamepad2,House,Maximize,Minimize,Activity,Trophy,ChevronDown,ChevronLeft,ChevronRight,Volume2,VolumeX,Settings2,Warehouse,Wrench,Layers,ChartNoAxesCombined,Power,Play,Square,X,Flag,Pin,DraftingCompass,Paintbrush,CloudSun}})}
function txt(q:string,value:string|number) {
  const el=$(q)
  if(el.textContent!==String(value))el.textContent=String(value)
}
const btn=(q:string,fn:()=>void)=>$(q).onclick=fn
const sheet=$<HTMLDialogElement>('#sheet')
const gameCanvas=$<HTMLCanvasElement>('#game'),bayCanvas=$<HTMLCanvasElement>('#bay')
const draw=makeBay(gameCanvas)
const drawGarage=makeGarageArt(bayCanvas)
const renderer=new RenderClock()
let economy=false,framePending=false
let home=true
const positions=$('#position')
const audio=new MotorAudio()
const trackLabel:Record<Track,string>={engine:'引擎主聲浪',bov:'渦輪洩壓',pops:'排氣回火',tires:'輪胎摩擦',transmission:'傳動與齒輪',ambiance:'風切與環境',motorsport:'進排氣細節'}
const levels:Record<Track,number>={engine:100,bov:100,pops:100,tires:100,transmission:100,ambiance:100,motorsport:100}
for(const event of ['dblclick','selectstart','contextmenu']){
  document.addEventListener(event,e=>{
    if(e.target instanceof Element && e.target.closest('button, .pad, canvas'))e.preventDefault()
  },{capture:true})
}
const lights=Array.from({length:9},()=>$('#lights').appendChild(document.createElement('i')))
const cells=Array.from({length:36},()=>$('#bar').appendChild(document.createElement('i')))
let vmaxRun=new TopSpeedRun()
let s=newMotor(),mode:Mode='road',active=false,auto=false,autoTime=0
let gearbox:Gearbox=defaultGearbox, ersMode:ErsMode='auto', telemetry=0, detailedSound=true, stalled=false
let volume=.42,muted=false,cut=false,exploded=false,split=0
let pull:Pull|null=null,roadDone=false,roadSaved:Sprint|undefined
let resultReady=false,paused=false,countdown=0,worldClock=0
let goal:Goal='sprint',roadTrace:Sample[]=[],dynoClock=0
let race:Race|undefined, ticket:Ticket|undefined,oldRoute:typeof routeSettings.road|undefined
let oldTour=false,oldDynamic=false
let route=routeState(0,0),street=new Street(),cockpit=false
let roadLabel='',roadGraph=0
const overlay=$('#overlay')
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
  $('main').classList.toggle('formula',!!s.car.openWheel)
  $('#pause').hidden=home
  $('#gearMode').toggleAttribute('disabled',!!race)
  $('#power').toggleAttribute('disabled',!!race)
  $('#options').toggleAttribute('disabled',!!race)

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
  $('#auto').hidden=!!race&&mode==='dyno'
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
  renderer.reset()
  wake()
}
function holdTime(){
  if(!active)return
  paused=true;countdown=0
  release()
  window.clearInterval(timer);timer=undefined
  void audio.pause().catch(()=>{})
  overlay.hidden=false
  overlay.classList.remove('counting')
  txt('#overlay b','暫停中')
  txt('#overlay span',mode==='road'?roadReadout(s.distance,s.elapsed)+' · '+Math.round(s.speed)+' km/h':Math.round(s.rpm)+' rpm')
}
function countIn(){
  if(!paused||!active||document.hidden)return
  countdown=performance.now()+3000
  overlay.classList.add('counting')
  txt('#overlay b',3)
  audio.setVolume(0)
  void audio.resume().catch(()=>{})
  wake()
}
function continueDrive(){
  paused=false;countdown=0;overlay.hidden=true
  physicsTime=performance.now()
  timer=window.setInterval(runPhysics,1000/60)
  audio.setVolume(muted?0:volume)
  refresh()
}
function halt(engineStalled=false){
  street.setCruise(0)
  paused=false;countdown=0;overlay.hidden=true
  active=auto=resultReady=false;pull=null;offAt=0;autoTime=0;noticeUntil=0
  release()
  window.clearInterval(timer)
  timer=undefined
  audio.stop(engineStalled)
  audio.setVolume(muted?0:volume)
  refresh()
}
function reset(keepRoad=!home&&mode==='road'){
  halt()
  roadTrace=[];roadLabel=''
  if(!keepRoad){worldClock=0;street=new Street()}
  else street.setCruise(0)
  s=newMotor(keepRoad?s:undefined);s.ersMode=ersMode;message='';roadDone=false;roadSaved=undefined;stalled=false
  route=street.state(s.distance,worldClock)
  refresh()
}
function ignite(){
  if(!s.systems.fuelLitres){feedback('燃油耗盡，請加油');return false}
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
  street.setCruise(0)
  if(race){
    if(mode==='road'){auto=!auto;release();autoTime=1;refresh()}
    return
  }
  if(auto){auto=false;release();refresh();return}
  reset()
  if(!ignite())return
  vmaxRun=new TopSpeedRun()
  auto=true
  refresh()
}
function takeControl(){
  if(paused||sheet.open)return false
  if(stalled){feedback('按電源重新點火');return false}
  if(!ignite())return false
  if(street.cruise){street.setCruise(0);feedback('已解除巡航')}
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
  if(!home&&!e.repeat&&e.code==='KeyP'){if(paused)countIn();else pitMenu();return}
  if(paused)return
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
    if(e.code==='KeyL')switchLane()
    if(e.code==='KeyV')switchCamera()
    if(e.code==='KeyQ')shift(-1)
    if(e.code==='KeyE')shift(1)
    if(e.code==='KeyR')cycleErs()
    if(e.code==='KeyI'&&!race)active?halt():ignite()
    if(e.code==='KeyD')startAuto()
    if(e.code==='KeyF')toggleDrs()
    if(e.code==='Escape')backToGarage()
  }
})
document.addEventListener('keyup',e=>{
  keys[e.code]?.key(e.code,false)
})
function interrupt(){if(active)holdTime();else release()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();else wake()})
window.addEventListener('pageshow',wake)
window.addEventListener('pagehide',interrupt)
window.addEventListener('blur',interrupt)
function clearEvent(){
  race=undefined;ticket=undefined
  if(oldRoute){Object.assign(routeSettings,{road:oldRoute,tour:oldTour,dynamic:oldDynamic});oldRoute=undefined}
}
function backToGarage(){
  clearEvent()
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
  if(!active||paused)return
  gas.tick(dt);brake.tick(dt);clutch.tick(dt)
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
  if(mode==='road'&&auto&&!race&&autoTime>.38)Object.assign(input,testControls(goal,s))
  const before=s.distance
  if(street.cruise&&mode==='road'&&!race&&!auto){
    if(manual()||input.brake>.01||input.gas>.01)street.setCruise(0)
    else Object.assign(input,street.assist(s.speed,s.distance,route,dt))
  }
  const {gas:p,brake:b}=input
  if(mode==='dyno'&&p>.96&&!b&&!pull&&s.rpm<s.car.idle+550)
    {pull={hp:0,nm:0,rpm:0,points:[],trace:[],name:race?'馬力對決 · 試裝':tuneName()};dynoClock=0}
  const locked=s.lockup, lastSprint=s.sprint
  if(mode==='road'){
    s.weather=route.sky
    s.gripScale=route.grip;s.airScale=route.air;s.grade=route.grade
  }
  s.step(dt,p,mode,b,input.selectGears,input.clutch,input.fullManual)
  // Reuse this snapshot for the HUD, scene, audio and the next physics step.
  if(mode==='road'){
    worldClock+=dt
    route=race?routeState(s.distance,worldClock):street.tick(dt,before,s.distance,s.speed,worldClock,auto)
    if(!race&&street.notice)feedback(street.notice)
  }
  if(!locked&&s.lockup)feedback(s.brakeLock?'煞車鎖死，請減少煞車開度或開啟 ABS':s.wear>current().wear?'強制退檔超轉，驅動輪鎖死，引擎受損':'轉速差過大，驅動輪短暫鎖死')
  if(s.startBurst>.53)feedback('V8 點火 · 油電合流')
  saveCondition(s)
  if(!s.running){
    stalled=s.stalled
    if(race){endEvent(race.fail(stalled?'起步熄火':!s.systems.fuelLitres?'燃油耗盡':'引擎故障'));return}
    halt(stalled)
    message=!s.systems.fuelLitres?'燃油耗盡，請加油':stalled?'起步熄火，按電源重新點火':'引擎損壞，請按「進廠修復」'
    return
  }
  if(pull){
    if(s.temp>=122||s.wear>=1||s.fault&&condition(s.health)<.25){
      if(race)endEvent(race.fail('車況異常，測試中止'))
      else finish('過熱或零件重傷，已停止測試')
      return
    }
    if(p<.96||b>0){pull=null;if(race)endEvent(race.fail('拉轉中斷'));return}
    dynoClock+=dt
    sample(pull.trace!,s,dynoClock,s.rpm>=s.redline-60)
    const pts=pull.points
    if(s.rpm>(pts[pts.length-1]?.[0]||0)+45)pts.push([s.rpm,s.hp,s.torque])
    if(s.hp>pull.hp){pull.hp=s.hp;pull.rpm=s.rpm}
    pull.nm=Math.max(pull.nm,s.torque)
    if(s.rpm>=s.redline-60){
      const log=current().pulls
      log.unshift(pull);log.length=Math.min(log.length,12)
      if(race){endEvent(race.finishDyno(pull.hp));return}
      finish('峰值 '+Math.round(pull.hp)+' hp · '+Math.round(pull.nm)+' Nm'+reward('dyno'),true)
    }
  }
  if(mode==='road'){
    if(s.sprint!==lastSprint){
      roadSaved=undefined;roadDone=false;message='';roadTrace=[]
      roadLabel=route.name
    }
    if(s.sprintTime>0){
      const gate=gateChanged(s,roadSaved)
      sample(roadTrace,s,s.sprintTime,gate)
      if(gate){
        roadSaved=recordSprint(s,s.setup.drive,roadSaved,roadLabel||route.name)
        if(roadSaved)roadSaved.trace=roadTrace
        if(s.stop100)feedback('100–0 煞停 '+s.stop100.toFixed(1)+' m')
        else if(s.t1000)feedback('1,000 m '+secs(s.t1000)+' · '+Math.round(s.trap1000)+' km/h')
        else if(s.t200)feedback('0–200 '+secs(s.t200))
        else if(s.t100)feedback('0–100 '+secs(s.t100))
        else if(s.t60)feedback('0–60 '+secs(s.t60))
      }
      if(roadSaved)roadSaved.topSpeed=s.topSpeed
      if(!roadDone&&s.t400){
        roadDone=true
        const best=current().ghost
        if(!best||s.t400<best.time)current().ghost=captureGhost(roadTrace,s.t400,s.trap400)
        feedback('400 m '+secs(s.t400)+' · '+Math.round(s.trap400)+' km/h'+reward('road'))
      }
    }
    if(race){
      const outcome=race.step(s,dt)
      if(outcome)endEvent(outcome)
    }else if(auto&&goalDone(goal,s,autoTime,vmaxRun)){
      auto=false;release();refresh()
      const value=goal==='braking'?s.stop100?s.stop100.toFixed(1)+' m':'—':goal==='vmax'?s.topSpeed.toFixed(1)+' km/h':
        secs(goal==='sprint'?s.t400:goal==='kilometre'?s.t1000:s.t200)
      message=goals[goal]+'　'+(value==='—'?'逾時':value)+' · 已交還控制'
    }
  }
  if(auto&&mode==='free'&&(s.rpm>=s.redline-80||autoTime>5))finish('收油完成')
  if(auto&&autoTime>14&&mode==='dyno'){
    if(race)endEvent(race.fail('未達紅線'))
    else finish('未達紅線，請調整引擎設定後重試')
  }
}
const secs=(t:number)=>t?t.toFixed(2)+' s':'—'
function paint(){
  paintFormula(s,active)
  const rpm=active?Math.round(s.rpm):0
  const max=tachTop(s.redline)*1000
  cells.forEach((c,i)=>c.classList.toggle('lit',i<Math.round(rpm/max*cells.length)))
  txt('#rpm',rpm)
  paintGauge(rpm,s.redline)
  lights.forEach((light,i)=>light.classList.toggle('lit',rpm>=s.redline*(.7+i*.032)))
  $('#lights').classList.toggle('flash',rpm>=s.redline*.97)
  $('#fault').hidden=!s.fault
  const empty=s.systems.fuelLitres<=0
  const service=!race&&(s.fault||s.tireWear>.8||s.clutchWear>.8)
  $('#service').hidden=!service
  if(service)txt('#service','進廠修復'+(serviceCost()?' '+money(serviceCost()):''))
  $('#refuel').hidden=!!race||!empty&&!(mode==='road'&&route.station&&s.speed<1&&s.systems.fuelLitres<s.systems.fuelCapacity-.01)
  txt('#refuel',empty?'燃油耗盡 · 補給':'加滿油')
  txt('#status',empty?'缺油':s.wear>=1?'損壞':stalled?'熄火':!active?'待機':s.electricOnly?'EV 純電':s.startBurst>0?'V8 點火':s.lockup?'鎖死':s.abs?'ABS':s.tcs?'TCS':s.drs?'DRS':s.pit?'PIT 80':s.temp>112?'過熱':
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
  gas.display(auto||street.cruise?s.throttle:gas.value)
  brake.display(auto||street.cruise?s.brake:brake.value)
  if(manual()){
    clutch.display(auto?s.clutch:clutch.value)
    $('#clutch').classList.toggle('biting',s.clutch>.34&&s.clutch<.65)
  }
  $('#up').classList.toggle('shift-now',active&&!auto&&rpm>=s.redline*.9&&s.gear<s.car.gears.length)
  if(mode==='road'){
    const temp=telemetry===1?s.tireTemp:s.clutchTemp
    const life=Math.round(100*(1-(telemetry===1?s.tireWear:s.clutchWear)))
    const values=telemetry===0?s.setup.drive+' · '+roadReadout(s.distance,s.elapsed):
      telemetry>=4?readSystems(s,telemetry-4):telemetry===3?'本段 · '+roadReadout(s.sprintDistance,s.sprintTime):
      (telemetry===1?'輪胎 ':'離合器 ')+Math.round(temp)+'°C · '+life+'%'
    txt('#runData span',values)
    $('#runData').classList.toggle('warn',(telemetry===1||telemetry===2) && (life<30||temp>(telemetry===1?105:200)))
  }
  $('#routeHud').hidden=mode!=='road'||!!race||cut
  const roadVisible=mode==='road'&&!race&&!cut
  $('#streetControls').hidden=!roadVisible
  if(roadVisible){
    $('#lane').hidden=auto||!isStreet(route.road)||!!street.challenge
    txt('#lane',street.lane?'↘ 外道':'↗ 內道')
    $('#rivalCall').hidden=auto||street.offer===undefined
    txt('#camera',cockpit?'車外':'車內')
  }
  if(mode==='road'&&!race&&!cut){
    txt('#routeHud b',street.challenge?'街頭對決 · 400 m':route.name+(Math.abs(route.grade)>.25?' '+(route.grade>0?'+':'')+route.grade.toFixed(1)+'%':''))
    txt('#routeHud small',street.challenge?'差距 '+(s.distance-street.challenge.start-street.challenge.meters).toFixed(1)+' m':
      street.nextExit?'↗ '+routes[street.nextExit].name+' '+street.exitIn(s.distance)+'m':
      street.cruise?'巡航 '+street.cruise+' km/h':route.signalIn<175?({green:'綠燈',amber:'黃燈',red:'紅燈'}[route.signal])+' '+Math.round(route.signalIn)+' m':
      route.station?'服務區 · 停車加油':route.serviceIn<180?'加油站 '+Math.round(route.serviceIn)+' m':
      '油量 '+s.systems.fuelLitres.toFixed(1)+' L')
  }
  $('#duelHud').hidden=!race||mode!=='road'||cut
  if(race&&mode==='road'){
    txt('#duelHud span',race.status)
    $('#duelHud i').style.width=(race.progress*100)+'%'
  }
  $('#lapGraph').hidden=!pull||cut
  if(pull&&!cut&&roadGraph!==pull.points.length){
    plotLive($('#lapGraph'),pull,s.redline);roadGraph=pull.points.length
  }
  const tip=manual()&&active&&!auto?manualAdvice(s.speed,s.targetRpm,rpm,s.redline,clutch.value):''
  const launch=s.launch?(manual()?'放開離合器起步':brake.fixed?'煞車向下滑至 0% 起步':'放開煞車起步'):''
  const health=s.electricOnly?'EV 純電起步 · '+s.car.electricStartKmh+' km/h 啟動 V8':'耐久 '+Math.round(Math.min(1-s.wear,condition(s.health))*100)+'% · 胎溫 '+Math.round(s.tireTemp)+' °C'
  txt('#help',error||(performance.now()<noticeUntil?notice:'')||launch||diagnosis(s.health,s.car.rotor)||tip||message||
    (cut?'藍色進氣　粉色壓縮　橘色做功　紫色排氣':active&&mode==='road'?health:desc()))
}
// Use elapsed time even when the compositor drops frames. Never simulate a
// whole time gap at once: a shift or throttle lift can occur between frames.
function runPhysics(){
  if(!active||paused)return
  const now=performance.now()
  if(now-physicsTime>2500){holdTime();return}
  const tick=1000/60
  let updated=false
  while(active&&!paused&&now-physicsTime>=tick){
    physicsTime+=tick
    advance(1/60)
    updated=true
  }
  if(updated&&active&&!paused)audio.update({
    cabin:cockpit&&mode==='road'&&!race&&!cut,speed:s.speed,distance:s.distance,tunnel:mode==='road'&&route.tunnel,road:mode==='road',
    garage:mode!=='road',faultLevel:1-condition(s.health),cam:s.setup.cam,engineering:s.setup.engineering,
    openWheel:s.car.openWheel,wet:mode==='road'&&route.sky!=='clear',turboRpm:s.systems.turboRpm,
    electricOnly:s.car.electricStartKmh&&mode==='road'?s.electricOnly:undefined,startBurst:s.startBurst,
    running:true,rpm:s.rpm,throttle:s.throttle,load:s.load,spool:s.spool,boost:s.boost,
    cylinders:s.car.cylinders,induction:s.setup.induction,exhaust:s.setup.exhaust,
    slip:s.slip,lockup:s.lockup,pipe:s.setup.pipe,pops:s.pops,launch:s.launch,
    model:s.car.voice??s.car.id,layout:s.car.family,order:s.car.project||s.car.id>=16?s.car.order:undefined,temp:s.temp,knock:s.knock,wear:s.wear,twoStep:s.twoStep,antiLag:s.antiLag,
    bov:s.setup.bov,boostTarget:s.setup.boost,limiting:s.limiting,gear:s.gear,size:s.setup.size,ers:s.ersPower,detail:detailedSound
  })
}
// Leave the GPU idle behind a dialog or while the program is suspended.
// A native dialog can also close via Esc or Android's back gesture.
function wake(){
  if(framePending||document.hidden||sheet.open)return
  framePending=true
  requestAnimationFrame(frame)
}
sheet.addEventListener('close',wake)
function frame(now:number){
  framePending=false
  if(document.hidden||sheet.open)return
  if(home){
    if(renderer.tick(now,economy?12:24)!==null){
      drawGarage(cars[profile.model],now,current().look)
      lastDraw=now
    }
    wake()
    return
  }
  if(paused){
    if(countdown){
      if(now>=countdown)continueDrive()
      else txt('#overlay b',Math.ceil((countdown-now)/1000))
    }
    if(paused&&lastDraw){if(countdown)wake();return}
  }
  runPhysics()
  if(sheet.open)return
  wake()
  const idling=mode==='road'&&!race&&!cut&&!s.speed&&!s.throttle
  const fps=!active&&split===Number(exploded)?4:economy||idling?30:60
  const dt=renderer.tick(now,fps)
  if(dt===null)return
  const target=exploded?1:0
  split+=Math.sign(target-split)*Math.min(Math.abs(target-split),dt*3.4)
  const duel=street.challenge
  const marker=duel?{racing:true,rival:{id:duel.id,speed:duel.speed,delta:duel.start+duel.meters-s.distance},finish:duel.start+400-s.distance}:race?.marker
  draw(s,s.car.sprite,mode,active,now,active&&!paused?dt:0,cut,split,current().look,{
    ...marker,clock:worldClock,state:route,cockpit:cockpit&&!race,street:race?undefined:street})
  if(!lastDraw||now-lastDraw>=39||!active){paint();lastDraw=now}
}
function setAudio(){
  audio.setVolume(muted?0:volume)
  $('#mute').setAttribute('aria-label',muted?'開啟音量':'靜音')
  $('#mute').innerHTML='<i data-lucide="'+(muted?'volume-x':'volume-2')+'"></i>'
  icons()
}
btn('#mute',()=>{muted=!muted;if(!volume)volume=.42;setAudio()})
function modal(title:string,html:string,actions=''){
  if(active&&(!paused||countdown))holdTime()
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
    gearbox=b.dataset.box as Gearbox;street.setCruise(0)
    close()
    if(active)clutch.clear(manual()&&s.speed<1?100:0)
    else reset()
    feedback('已選擇 '+gearboxes[gearbox].name)
  })
}
btn('#gearMode',()=>{
  modal('變速模式',gearboxChoices()+
    '<h3>手排怎麼起步？</h3><p>點火後離合器預先踩到 100%。稍微給油，左手從離合器頂端慢慢往下滑，經過藍色半離合區再放開。停車前要把離合器重新踩到底。若熄火，按電源重新點火。</p>'+
    '<p>關閉後按繼續，倒數三秒恢復行駛。想查看胎溫或離合器狀態，點道路畫面上方的數字。</p>')
  bindGearboxes()
})
multiButton('#runData',()=>{
  telemetry=(telemetry+1)%10
  $('#runData').dataset.page=String(telemetry)
  paint()
})
btn('#options',()=>{
  modal('設定與操作',`
  <label class="between check">省電顯示 · 30 FPS<input id="economy" type="checkbox" ${economy?'checked':''}></label>
  <p>減少繪圖次數並將畫布調為 960 × 432。物理、計時與引擎聲維持原有更新頻率。</p>
  ${layoutPanel()}
  <label class="range"><span class="between">音量 <output id="vol"></output></span><input type="range" min="0" max="100" id="volume" value="${muted?0:Math.round(volume*100)}"></label>
  <label class="between check">細節音效<input id="detail" type="checkbox" ${detailedSound?'checked':''}></label>
  <p>加入各車的進排氣層次、冷啟動、洩壓、機械與故障聲。關閉即可比較 v0.3 原始聲浪。</p>
  <button class="secondary" id="coldStart" ${s.wear>=1?'disabled':''}>冷車試聽 · 25 °C</button>
  <p>回到空檔，以冷車溫度重新點火。保留目前改裝和磨損。</p>
  ${audio.perspectiveSettings()}
  <h3>踏板手感</h3>${pedalSettings()}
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
  <p>道路上方顯示這趟的里程和行駛時間。停車時暫停累計，再起步會從原地繼續。點數字可輪流查看輪胎、離合器、本段加速與機油進排氣數據。本段從每次靜止起步開始，回車庫才結束整趟試駕。</p>
  <p>方程式賽車和自製油電車可點電量條切換電能模式。儀表顯示電池的淨輸出或回充功率。重新點火會保留電量，進廠保養可以充滿。</p>
  <p>鍵盤　W / 空白鍵 油門　S 煞車　C 離合器　Q 降檔　E 升檔　L 換道　V 車內視角　R 切換 ERS　F 切換 DRS　P 暫停　I 點火　D 自動測試　Esc 回車庫。選取踏板後可用方向鍵微調 1%，Home 歸零。</p>
  <h3>關於 REV ROOM · v0.9.5 測試版</h3><p>本版以簡化逐缸熱力學模擬及混合聲音呈現四十七款車（含四個時期方程式賽車與 KERS / ERS 電能回充）及自製車。轉子使用等效排氣量與點火頻率計算。車身為原創像素圖，聲音含共用的實車錄音與合成音。車型名稱僅用於辨識。</p>
  <p><a href="/audio/CREDITS.md" target="_blank" rel="noopener">錄音來源與授權 ↗</a>　<a href="https://github.com/ChocoKado/engine_sim" target="_blank" rel="noopener">GitHub ↗</a></p>`)
  bindGearboxes()
  audio.bindPerspective();bindPedals();bindLayout()
  const energy=$<HTMLInputElement>('#economy')
  energy.onchange=()=>{
    economy=energy.checked
    for(const canvas of [gameCanvas,bayCanvas])Object.assign(canvas,renderSize(economy))
    renderer.reset();lastDraw=0
  }
  const detail=$<HTMLInputElement>('#detail')
  detail.onchange=()=>detailedSound=detail.checked
  btn('#coldStart',()=>{
    if(s.wear>=1)return
    current().temp=25;current().systems.oilTemp=25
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
  showWorkshop(modal,()=>{close();reset();message='已安裝 '+tuneName()},(draft,back)=>showEngineBay(modal,draft,back),undefined,chassis)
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
    '<button id="leaveBench">回車庫</button><button id="review">分析回放</button><button class="primary" id="again">再測一次</button>')
  chart($('#chart'),p,last)
  btn('#review',()=>analyse(modal,p,showPull))
  btn('#leaveBench',()=>{close();backToGarage()})
  btn('#again',()=>{close();startAuto()})
}
btn('#records',()=>showLogs(modal))
function chassis(){
  showDynamics(modal,s.car,current().setup,current().systems,()=>{
    close();reset()
    feedback('已套用底盤與油料設定')
  },current())
}
function switchCamera(){
  if(home||mode!=='road'||race||cut||paused)return
  cockpit=!cockpit
  feedback(cockpit?'駕駛座 · 車內收音':'車外側視')
  refresh()
}
function switchLane(){
  if(home||mode!=='road'||race||auto||cut||paused||street.challenge||!isStreet(route.road))return
  feedback(street.changeLane(s.distance)?(street.lane?'切換至內側車道':'切換至外側車道'):'側方有車或正在換道')
}
multiButton('#camera',switchCamera)
multiButton('#lane',switchLane)
multiButton('#rivalCall',()=>{
  if(!auto&&!race&&active&&!paused&&street.accept(s.distance,s.speed))feedback('街頭挑戰 · 先跑完 400 m')
})
btn('#routeHud',navigatorPanel)
function navigatorPanel(){
  if(home||race||mode!=='road')return
  const target=street.nextExit
  const canPark=route.station&&s.speed<1
  modal('道路導航 · 超車 '+street.passes+' 次 · 街頭 '+street.wins+' 勝',`
    <h3>${target?'已選 '+routes[target].name+' · '+street.exitIn(s.distance)+' m 後轉入':'選擇下個交流道 · '+Math.ceil(600-route.local)+' m'}</h3>
    <div class="street-grid">${(Object.keys(routes) as Road['road'][]).map(k=>
      '<button data-exit="'+k+'" class="'+(k===route.road?'here':'')+'" aria-pressed="'+(target===k)+'">'+routes[k].name+'</button>').join('')}</div>
    <h3>定速巡航 · ${manual()?'請先切到 M 或 D 檔':'自動跟車，踩踏板解除，M 檔請自行換檔'}</h3>
    <div class="street-grid">${[0,60,90,120].map(v=>'<button data-cruise="'+v+'" aria-pressed="'+(v===street.cruise)+'" '+(v&&(manual()||!!street.challenge||!active)?'disabled':'')+'>'+(v?v+' km/h':'關閉')+'</button>').join('')}
      ${canPark?'<button class="wide" id="park">停車休息 · 降溫</button><button class="wide" id="pitRepair">維修與加油 '+(serviceCost()?money(serviceCost()):'免費')+'</button>':''}
    </div>
    <p>${canPark?'服務區 · 維修可補滿油電並保留里程。':'沿途服務區可停車、加油、降溫及整備。'} 點「應戰」與路過的車比 400 m。</p>`,
    '<button id="navBack">試駕控制</button><button id="navGo" class="primary">'+(active?'繼續行駛':'關閉')+'</button>')
  for(const b of all('[data-exit]'))b.onclick=()=>{
    street.routeTo(b.dataset.exit as Road['road'],s.distance);navigatorPanel()
  }
  for(const b of all('[data-cruise]'))b.onclick=()=>{
    street.setCruise(Number(b.dataset.cruise));auto=false;navigatorPanel()
  }
  if(canPark){
    btn('#park',()=>{
      s.temp=Math.min(80,s.temp);s.clutchTemp=Math.min(45,s.clutchTemp)
      s.systems.brakeTemp=Math.min(45,s.systems.brakeTemp);s.systems.heatSoak=0
      saveCondition(s);close();feedback('休息完成 · 已降溫')
      if(active)countIn()
    })
    btn('#pitRepair',()=>{repair();ignite();feedback('整備完成 · 油電全滿')})
  }
  btn('#navBack',pitMenu);btn('#navGo',()=>{close();if(active)countIn()})
}
function toggleDrs(){
  if(!supportsDrs(s.car))return
  s.drsRequested=!s.drsRequested
  feedback(s.drsRequested?'DRS 待命 · 乾地高速全油門開啟':'DRS 已關閉')
}
function openEvents(){
  if(!home)backToGarage()
  showEvents(modal,beginEvent,()=>showStudio(modal,()=>{close();reset()}),()=>{close();changeMode('road')})
}
function beginEvent(next:Ticket){
  if(needsRaceService()){
    modal('需要整備','<p>車況不足以出賽。請先維修並補充燃油。</p>',
      '<button id="repairStart" class="primary">整備 '+(serviceCost()?money(serviceCost()):'免費')+'</button>')
    btn('#repairStart',()=>{
      if(needsRaceService())serviceCar()
      beginEvent(next)
    })
    return
  }
  if(sheet.open)sheet.close()
  if(!home)backToGarage()
  oldRoute=routeSettings.road;oldTour=!!routeSettings.tour;oldDynamic=!!routeSettings.dynamic
  Object.assign(routeSettings,{road:next.event==='endurance'?'circuit':next.event==='top'?'runway':'drag',tour:false,dynamic:false})
  route=routeState(0,0)
  changeMode(next.event==='dyno'?'dyno':'road')
  if(!active){backToGarage();return}
  ticket=next
  if(next.setup){s=newMotor(undefined,next.setup);auto=true}
  race=new Race(next.event,s,next.ai,current().ghost,next.target)
  if(next.event!=='dyno'&&next.event!=='roll')s.step(1/60,0,'road')
  holdTime()
  if(next.event==='roll'&&manual())clutch.clear(0)
  refresh();countIn()
}
function endEvent(result:RaceResult){
  const replay=ticket!
  race=undefined;ticket=undefined
  const log=current().races
  log.unshift(result);if(log.length>12)log.pop()
  if(profile.career&&result.win)profile.cash+=result.bonus
  if(result.event==='dyno'){backToGarage()}
  else{
    auto=false;release()
    if(!s.running)halt(s.stalled)
    else holdTime()
    refresh()
  }
  resultPanel(modal,result,()=>beginEvent(replay),openEvents,()=>{
    close()
    if(paused)countIn()
  },p=>analyse(modal,p,()=>showLogs(modal)))
}
function pitMenu(){
  if(home)return
  const road=mode==='road'
  const info=[s.systems.odometer.toFixed(2)+' km',readSystems(s,3),readSystems(s,0),readSystems(s,1),readSystems(s,4),readSystems(s,5)]
  modal(race?events[race.event][0]+' · 暫停':'試駕控制',`<div class="pit-menu">
    <div class="pit-info">${info.map(x=>'<b>'+x+'</b>').join('')}</div>
    ${road&&!race?`<button class="primary" id="launchTest">自動測試 · ${goals[goal]}</button>
    <button id="pickGoal">更換測試項目</button>
    <button id="instant">查看本段數據</button>
    <button id="join">賽事中心</button><button id="navigate">導航與巡航</button>`:''}
    ${road&&s.car.openWheel?`<button id="pitLimit">PIT 80 · ${s.pit?'開':'關'}</button>
    <button id="openDrs" ${supportsDrs(s.car)?'':'disabled'}>DRS · ${!supportsDrs(s.car)?'未搭載':s.drsRequested?'待命':'關'}</button>`:''}
    ${road&&!race&&s.car.electricStartKmh?`<button id="startMode">起步 · ${s.dynamics.engineStart?'V8 直接':'電推 '+s.car.electricStartKmh}</button>`:''}
    ${!race?'<button id="pitSetup">整備與調校</button>':''}
    ${race?'<button id="restartRace">重新起跑</button>':''}
    <button id="exitRoad">回車庫</button>
    <button id="returnDrive" class="primary">${active?'繼續 · 3 秒倒數':'點火'}</button></div>`,'')
  btn('#exitRoad',()=>{close();backToGarage()})
  btn('#returnDrive',()=>{close();if(active)countIn();else ignite()})
  if(!race)btn('#pitSetup',chassis)
  if(race)btn('#restartRace',()=>beginEvent(ticket!))
  if(road&&!race){
    btn('#launchTest',()=>{close();auto=false;startAuto()})
    btn('#pickGoal',goalMenu)
    btn('#join',openEvents);btn('#navigate',navigatorPanel)
    $<HTMLButtonElement>('#instant').disabled=!roadSaved
    btn('#instant',()=>{if(roadSaved)analyse(modal,roadSaved,pitMenu)})
  }
  if(road&&s.car.openWheel){
    btn('#pitLimit',()=>{s.pit=!s.pit;pitMenu()})
    btn('#openDrs',()=>{toggleDrs();pitMenu()})
  }
  if(road&&!race&&s.car.electricStartKmh){
    btn('#startMode',()=>{
      const engineStart=!s.dynamics.engineStart
      s.dynamics.engineStart=engineStart
      current().setup.dynamics={...defaultDynamics(s.car),...current().setup.dynamics,engineStart}
      if(!s.speed&&active)s.step(1/60,0,'road')
      pitMenu()
    })
  }
}
function goalMenu(){
  modal('自動測試項目',`<p>從目前位置靜止起跑，完成後交還控制。極速至少測 60 秒，連續 5 秒最高車速增加不到 0.25 km/h 即結束。</p><div class="pit-menu">
    ${(Object.keys(goals) as Goal[]).map(k=>`<button data-goal="${k}" aria-pressed="${goal===k}">${goals[k]}</button>`).join('')}
  </div>`,'<button id="backPit">返回</button>')
  for(const b of all('[data-goal]'))b.onclick=()=>{goal=b.dataset.goal as Goal;pitMenu()}
  btn('#backPit',pitMenu)
}
btn('#resume',countIn);btn('#pit',pitMenu);btn('#pause',pitMenu)
btn('#leaveDrive',backToGarage)
btn('#eventsBtn',openEvents)
btn('#refuel',()=>{
  if(race||s.speed>=1&&s.running)return
  s.systems.fuelLitres=s.systems.fuelCapacity
  saveCondition(s)
  if(!s.running)reset()
  feedback('已加滿燃油')
})
const pedalFields=[['sensitivity','靈敏度',50,180,'%'],['dead','踏板死區',0,15,'%'],['press','踩到底時間',0,450,' ms'],['returnMs','回彈時間',0,450,' ms']] as const
function pedalSettings(){
  return `<div class="switch" id="feel">${Object.entries({direct:'直接定位',relative:'相對滑動',gradual:'漸進踏板',custom:'自訂'}).map(([k,n])=>`<button data-feel="${k}" aria-pressed="${feel.mode===k}">${n}</button>`).join('')}</div>
    <p>相對滑動從觸碰位置起算，上下拖動約六成行程即可踩到底。漸進與自訂會模擬踏板回彈。</p>
    <div id="calibrate" ${feel.mode==='custom'?'':'hidden'}>${pedalFields.map(([k,n,min,max,u])=>`<label class="range"><span class="between">${n}<output>${feel[k]}${u}</output></span>
    <input type="range" data-sense="${k}" min="${min}" max="${max}" value="${feel[k]}"></label>`).join('')}</div>`
}
function bindPedals(){
  const choices=all('[data-feel]')
  for(const b of choices)b.onclick=()=>{
    feel.mode=b.dataset.feel as typeof feel.mode
    for(const v of choices)v.setAttribute('aria-pressed',String(b===v))
    $('#calibrate').hidden=feel.mode!=='custom'
    release()
  }
  for(const [k,,,,u] of pedalFields){
    const f=$<HTMLInputElement>('[data-sense="'+k+'"]')
    f.oninput=()=>{feel[k]=Number(f.value);f.parentElement!.querySelector('output')!.value=f.value+u}
  }
}
setAudio();refresh()
