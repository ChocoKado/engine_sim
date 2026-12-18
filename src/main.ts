import {createIcons,Gamepad2,ChevronDown,ChevronLeft,ChevronRight,Volume2,VolumeX,Settings2,Warehouse,Wrench,Layers,ChartNoAxesCombined,Power,Play,Square,X,Flag,CarFront,Check} from 'lucide'
import {cars,type Setup,type Induction,type Mode} from './sim'
import {MotorAudio} from './audio'
import {makeBay} from './scene'
import {drawCar} from './cars'
import {drawPart} from './parts'
import {profile,setProfile,profiles,current,parts,series,family,price,money,litres,tuneName,newMotor,quote,reward,chart,type Pull,type Sprint} from './game'

const $=<T extends HTMLElement=HTMLElement>(q:string)=>document.querySelector<T>(q)!
const all=(q:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(q))
function icons(){createIcons({icons:{Gamepad2,ChevronDown,ChevronLeft,ChevronRight,Volume2,VolumeX,Settings2,Warehouse,Wrench,Layers,ChartNoAxesCombined,Power,Play,Square,X,Flag,CarFront,Check}})}
function txt(q:string,value:string|number) {
  const el=$(q)
  if(el.textContent!==String(value))el.textContent=String(value)
}
const btn=(q:string,fn:()=>void)=>$(q).onclick=fn
const sheet=$<HTMLDialogElement>('#sheet')
const draw=makeBay($('#game'))
const audio=new MotorAudio()
const cells=Array.from({length:36},()=>$('#bar').appendChild(document.createElement('i')))
let s=newMotor(),mode:Mode='dyno',active=false,auto=false,pedal=0,autoTime=0
let volume=.42,muted=false,cut=false,exploded=false,split=0,last=0
let pull:Pull|null=null,roadDone=false,manualLock=false,roadSaved:Sprint|undefined
let message='',error='',lastDraw=0,offAt=0
let physicsTime=0, timer:number|undefined
const desc=()=>mode==='road'?'自動換檔，測試 0–100、0–200 km/h 和 400 m':mode==='free'?'空檔負載低，切到馬力機可以建立完整增壓':'按住全油門，向左滑動可減少開度'
function refresh(){
  const i=profile.model
  txt('#vehicle',cars[i].name+' '+series[i])
  txt('#spec',cars[i].code+'  ·  '+family[i]+'  ·  '+tuneName())
  txt('#profile span',profile.career?'生涯 '+money(profile.cash):'自由沙盒')
  txt('#scene',cut?'CUTAWAY':mode==='road'?'TEST RUN':mode==='dyno'?'DYNO 01':'GARAGE')
  $('#cut').setAttribute('aria-pressed',String(cut))
  txt('#cut span',cut?'車身':'剖面')
  $('#expand').hidden=!cut
  txt('#expand',exploded?'組合':'分解')
  txt('#label1',mode==='road'?'車速':'馬力')
  txt('#unit1',mode==='road'?'km/h':'hp')
  txt('#label2',mode==='road'?'檔位':'扭力')
  txt('#unit2',mode==='road'?'AT':'Nm')
  all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)))
  const n=Math.ceil((s.car.redline+350)/1000)
  $('#scale').innerHTML=Array.from({length:n+1},(_,i)=>'<span>'+i+'</span>').join('')
  cells.forEach((c,j)=>{const r=(j+1)*n*1000/cells.length;c.className=r>=s.car.redline?'red':r>s.car.redline*.75?'warm':''})
  $('#power').setAttribute('aria-label',active?'熄火':'點火')
  $('main').classList.toggle('on',active)
  $('#auto').innerHTML='<i data-lucide="'+(auto?'square':'play')+'"></i><span>'+(auto?'停止測試':mode==='road'?'自動加速':'自動拉轉')+'</span>'
  icons()
  lastDraw=0
}
function halt(){
  active=auto=false;pedal=0;manualLock=false;pull=null;offAt=0;autoTime=0
  window.clearInterval(timer)
  timer=undefined
  if(mode==='road'&&s.elapsed&&!roadDone){
    if(roadSaved&&!s.t100&&!s.t400)current().runs.shift()
    roadSaved=undefined
    s=newMotor()
  }
  audio.stop()
  $('#pedal').style.setProperty('--pedal','0')
  refresh()
}
function reset(){
  halt()
  s=newMotor();message='';roadDone=false;roadSaved=undefined
  refresh()
}
function ignite(){
  if(s.wear>=1){openGarage();return false}
  if(!active){
    if(s.elapsed>0||s.rpm>s.car.idle+200)reset()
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
function throttle(v:number){
  if(manualLock)return
  if(!pedal){
    if(auto||roadDone)reset()
    if(!ignite())return
    message='';offAt=0
  }
  pedal=v
}
function release(){pedal=0;manualLock=false}
function changeMode(m:Mode){
  if(mode===m)return
  mode=m;reset()
}
const gas=$('#pedal')
let touch:number|undefined,anchor=0
gas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  gas.setPointerCapture(e.pointerId)
  touch=e.pointerId;anchor=e.clientX
  throttle(1)
}
gas.onpointermove=e=>{
  if(e.pointerId===touch&&pedal>0)pedal=Math.min(1,Math.max(.03,1+(e.clientX-anchor)/125))
}
gas.onpointerup=gas.onpointercancel=gas.onlostpointercapture=e=>{
  if(e.pointerId===touch){touch=undefined;release()}
}
gas.oncontextmenu=e=>e.preventDefault()
gas.onclick=e=>{if(!e.detail&&!pedal)startAuto()}
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||sheet.open)return
  if(['KeyW','Space'].includes(e.code)){
    e.preventDefault()
    if(!e.repeat)throttle(1)
  } else if(!e.repeat){
    if(e.code==='KeyI')active?halt():ignite()
    if(e.code==='KeyD')startAuto()
    if(e.code==='Escape')reset()
  }
})
document.addEventListener('keyup',e=>{if(['KeyW','Space'].includes(e.code))release()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()})
window.addEventListener('pagehide',halt)
window.addEventListener('blur',release)
btn('#power',()=>active?halt():ignite())
btn('#auto',startAuto)
btn('#cut',()=>{cut=!cut;exploded=false;refresh()})
btn('#expand',()=>{exploded=!exploded;refresh()})
all('[data-mode]').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode as Mode))

function finish(note:string){
  const locked=pedal>0
  auto=false;pedal=0;manualLock=locked;message=note;pull=null
  offAt=mode==='road'?0.45:2.4
  refresh()
}
function advance(dt:number){
  if(!active)return
  if(offAt>0){offAt-=dt;if(offAt<=0){halt();return}}
  if(auto)autoTime+=dt
  const p=auto?(autoTime>.38?1:0):pedal
  if(mode==='dyno'&&p>.96&&!pull&&s.rpm<s.car.idle+550)
    pull={hp:0,nm:0,rpm:0,points:[],name:tuneName()}
  s.step(dt,p,mode)
  current().wear=s.wear;current().temp=s.temp
  if(!s.running){halt();message='引擎損壞，請進入車庫維修';return}
  if(pull){
    if(p<.96){pull=null;return}
    const pts=pull.points
    if(s.rpm>(pts[pts.length-1]?.[0]||0)+45)pts.push([s.rpm,s.hp,s.torque])
    if(s.hp>pull.hp){pull.hp=s.hp;pull.rpm=s.rpm}
    pull.nm=Math.max(pull.nm,s.torque)
    if(s.rpm>=s.car.redline-60){
      const log=current().pulls
      log.unshift(pull);log.length=Math.min(log.length,12)
      finish('峰值 '+Math.round(pull.hp)+' hp · '+Math.round(pull.nm)+' Nm　查看紀錄'+reward('dyno'))
    }
  }
  if(mode==='road'&&s.elapsed>0&&!roadDone){
    if(!roadSaved){
      roadSaved={t100:0,t200:0,t400:0,name:tuneName()}
      current().runs.unshift(roadSaved)
      current().runs.length=Math.min(current().runs.length,12)
    }
    Object.assign(roadSaved,{t100:s.t100,t200:s.t200,t400:s.t400})
    if((s.t400&&s.t200)||s.elapsed>36){
      roadDone=true
      finish('400 m　'+secs(s.t400)+'　0–200　'+secs(s.t200)+(s.t400?reward('road'):''))
    }
  }
  if(auto&&mode==='free'&&(s.rpm>=s.car.redline-80||autoTime>5))finish('收油完成')
  if(auto&&autoTime>14&&mode==='dyno')finish('未達紅線，請調整引擎設定後重試')
}
const secs=(t:number)=>t?t.toFixed(2)+' s':'—'
function paint(){
  const rpm=active?Math.round(s.rpm):0
  const max=Math.ceil((s.car.redline+350)/1000)*1000
  cells.forEach((c,i)=>c.classList.toggle('lit',i<Math.round(rpm/max*cells.length)))
  txt('#rpm',rpm)
  txt('#status',s.wear>=1?'損壞':!active?'待機':s.temp>112?'過熱':rpm>s.car.redline-260?'紅線':s.throttle>0?'加速':rpm>s.car.idle+100?'收油':'怠速')
  txt('#hp',mode==='road'?active?Math.round(s.speed):0:active?Math.round(s.hp):0)
  txt('#nm',mode==='road'?active?s.gear:'N':active?Math.round(s.torque):0)
  txt('#heat',Math.round(s.temp))
  txt('#boost',active?s.boost.toFixed(2):'0.00')
  txt('#pedal span',active&&s.throttle>0?'油門 '+Math.round(s.throttle*100)+'%':'按住油門')
  gas.style.setProperty('--pedal',String(active?s.throttle:0))
  $('#runData').hidden=cut||mode!=='road'
  if(mode==='road')txt('#runData',Math.round(s.distance)+' m · '+s.elapsed.toFixed(2)+' s')
  txt('#help',error||message||(cut?'藍色進氣　粉色壓縮　橘色做功　紫色排氣':s.setup.damage&&active?'引擎耐久 '+Math.round(100-s.wear*100)+'%　·　'+Math.round(s.temp)+' °C':desc()))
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
  if(updated&&active)audio.update({running:true,rpm:s.rpm,throttle:s.throttle,load:s.load,spool:s.spool,boost:s.boost,cylinders:s.car.cylinders,induction:s.setup.induction,exhaust:s.setup.exhaust})
}
function frame(now:number){
  const dt=Math.min(.16,(now-last)*.001)
  last=now
  runPhysics()
  const target=exploded?1:0
  split+=Math.sign(target-split)*Math.min(Math.abs(target-split),dt*3.4)
  if(active||!lastDraw||now-lastDraw>250||split!==target){
    draw(s,profile.model,mode,active,now,active?dt:0,cut,split)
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
    if(profile.cash<price[i])return
    profile.cash-=price[i];profile.garage[i].owned=true
  }
  profile.model=i;cut=exploded=false
  close();reset()
}
function cycle(d:number){
  const i=(profile.model+d+3)%3
  profile.garage[i].owned?choose(i):openGarage()
}
btn('#prev',()=>cycle(-1));btn('#next',()=>cycle(1))
btn('#choose',openGarage);btn('#garage',openGarage)
function openGarage(){
  const cost=profile.career&&s.wear>0?Math.min(500,profile.cash):0
  modal('車庫與車商',`
  ${profile.career?'<div class="between">生涯資金 <span class="num">'+money(profile.cash)+'</span></div>':''}
  ${cars.map((c,i)=>{
    const own=profile.garage[i].owned
    return `<button class="row car" aria-pressed="${i===profile.model}" ${!own&&price[i]>profile.cash?'disabled':''}><canvas width="196" height="64"></canvas><span>${c.name} ${series[i]}<small>${c.code} · ${family[i]} · ${c.redline} rpm</small>${own?(i===profile.model?'使用中':'切換車輛'):'購買 '+money(price[i])}</span></button>`
  }).join('')}
  <h3>${s.car.name} · 維修</h3>
  <p>耐久 ${Math.round(100-s.wear*100)}%　水溫 ${Math.round(s.temp)} °C</p>
  <p>${profile.career?'完成馬力測試獲得 $1,200，跑完加速測試可獲得 $3,200。':'沙盒已解鎖所有車輛與零件。'}</p>`,
  `<button id="repair">維修與冷卻${cost?' '+money(cost):''}</button><button id="goTune" class="primary">改裝零件</button>`)
  all('.car').forEach((b,i)=>{
    drawCar(b.querySelector('canvas')!.getContext('2d')!,i,0,0)
    b.onclick=()=>choose(i)
  })
  btn('#repair',()=>{profile.cash-=cost;current().wear=0;current().temp=85;close();reset();message='已完成維修與冷卻'})
  btn('#goTune',tune)
}
btn('#profile',()=>{
  modal('遊戲模式',`<button class="row" id="sand" aria-pressed="${!profile.career}"><i data-lucide="gamepad-2"></i><span>自由沙盒<small>所有車輛、改裝零件與調校免費。</small></span></button>
  <button class="row" id="career" aria-pressed="${profile.career}"><i data-lucide="flag"></i><span>生涯挑戰 · ${money(profiles[1].cash)}<small>從 S2000 起步，完成馬力及加速測試，賺錢購入零件和新車。</small></span></button>
  <p>兩種模式各有自己的車庫。測試版進度只保留在目前頁面，重新整理後會重置。</p>`)
  const change=(c:boolean)=>{setProfile(c);close();reset()}
  btn('#sand',()=>change(false));btn('#career',()=>change(true))
})
btn('#options',()=>{
  modal('設定與操作',`
  <label class="range"><span class="between">音量 <output id="vol"></output></span><input type="range" min="0" max="100" id="volume" value="${muted?0:Math.round(volume*100)}"></label>
  <label class="between check">引擎損壞<input id="damage" type="checkbox" ${s.setup.damage?'checked':''}></label>
  <p>高增壓、爆震與過熱會降低耐久。關閉後停止增加磨損，已損壞的引擎可在車庫維修。</p>
  <h3>操作</h3><p>按住油門由全開起步，向左滑可減小開度。電源鍵可單獨點火或熄火。切換場景或開啟選單會停止測試。</p>
  <p>鍵盤　空白鍵 / W 踩油門　I 點火　D 自動測試　Esc 重設</p>
  <h3>關於 REV ROOM</h3><p>本版以簡化逐缸熱力學模擬及混合聲音呈現三款車輛。車身為原創像素圖，聲音含共用的實車錄音與合成音。車型名稱僅用於辨識。</p>
  <p><a href="/audio/CREDITS.md" target="_blank" rel="noopener">錄音來源與授權 ↗</a>　<a href="https://github.com/ChocoKado/engine_sim" target="_blank" rel="noopener">GitHub ↗</a></p>`)
  const slider=$<HTMLInputElement>('#volume')
  txt('#vol',slider.value+'%')
  slider.oninput=()=>{volume=+slider.value/100;muted=!volume;txt('#vol',slider.value+'%');setAudio()}
  const damage=$<HTMLInputElement>('#damage')
  damage.onchange=()=>s.setup.damage=damage.checked
})

type Metric=Exclude<keyof Setup,'induction'|'damage'>
const controls:[Metric,string,number,number,number,string][][]=[
  [['boost','目標增壓',.2,2,.05,' bar'],['size','增壓器尺寸',0,1,.05,'%']],
  [['bore','缸徑',75,105,.5,' mm'],['stroke','行程',65,110,.1,' mm'],['compression','壓縮比',7,14,.1,' : 1'],['cam','高轉凸輪',0,1,.05,'%']],
  [['exhaust','排氣通暢度',0,1,.05,'%'],['fuel','供油量',.8,1.2,.01,'%'],['timing','點火提前修正',-8,8,1,'°']]
]
function tune(){
  let draft={...current().setup},tab=0
  modal('改裝與零件商',`
    <div class="between"><strong>${s.car.code}</strong><output id="volumeL"></output></div>
    <div class="switch">${['進氣系統','引擎本體','排氣與 ECU'].map((label,i)=>'<button data-tab="'+i+'">'+label+'</button>').join('')}</div>
    <div id="editor"></div><p id="cost"></p>`,
    '<button id="restore">恢復原廠</button><button id="apply" class="primary">安裝</button>')
  const cost=()=>{
    const value=quote(draft)
    txt('#volumeL',litres(draft,profile.model)+' L')
    txt('#cost',profile.career?'餘額 '+money(profile.cash)+'　改裝費 '+money(value):'')
    txt('#apply',value>profile.cash?'餘額不足':value?'購買並安裝':'套用改裝')
    $<HTMLButtonElement>('#apply').disabled=value>profile.cash
  }
  function edit(){
    all('[data-tab]').forEach((b,i)=>{b.setAttribute('aria-pressed',String(tab===i));b.onclick=()=>{tab=i;edit()}})
    const list=controls[tab].filter(()=>tab!==0||draft.induction!=='na')
    const hint=tab===1?'加大缸徑或行程會增加排氣量。提高壓縮比會改變效率與爆震風險。':tab===2?'供油量與點火會影響出力和熱負荷。排氣通暢度同時改變排氣聲。':draft.induction==='na'?'自然進氣以大氣壓進氣，沒有增壓器。':'切換不同增壓系統，試聽起壓及收油時的差異。'
    $('#editor').innerHTML=(tab===0?`<div class="interactive" style="margin-top:12px">${Object.entries(parts).map(([key,label])=>`<button data-part="${key}" aria-pressed="${key===draft.induction}"><canvas></canvas>${label}</button>`).join('')}</div>`:'')+
      list.map(([key,label,min,max,step])=>`<label class="range"><span class="between">${label}<output id="out-${key}"></output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${draft[key]}" id="in-${key}"></label>`).join('')+'<p>'+hint+'</p>'
    all('[data-part]').forEach(b=>{
      const key=b.dataset.part as Induction
      drawPart(b.querySelector('canvas')!,key)
      b.onclick=()=>{draft.induction=key;edit()}
    })
    for(const [key,,min,max,step,unit] of list){
      const slider=$<HTMLInputElement>('#in-'+key)
      const display=()=>txt('#out-'+key,(unit==='%'?Math.round(draft[key]*100):draft[key].toFixed(step===1?0:step<.1?2:1))+unit)
      slider.oninput=()=>{draft[key]=Math.min(max,Math.max(min,+slider.value));display();cost()}
      display()
    }
    cost()
  }
  edit()
  btn('#restore',()=>{draft={...s.car.stock,damage:s.setup.damage};edit()})
  btn('#apply',()=>{
    const total=quote(draft)
    if(total>profile.cash)return
    profile.cash-=total
    current().parts.add(draft.induction);current().setup=draft
    close();reset();message='已安裝 '+tuneName()
  })
}
btn('#tune',tune)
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
    ${runs.length?runs.map(r=>`<div class="record"><b>${r.name}</b><div class="between">0–100 km/h<span class="num">${secs(r.t100)}</span></div><div class="between">0–200 km/h<span class="num">${secs(r.t200)}</span></div><div class="between">400 m<span class="num">${secs(r.t400)}</span></div></div>`).join(''):'<p>切換「加速測試」，按自動加速測量秒數。</p>'}`)
  if(r)chart($('#chart'),r,pulls[1])
})
setAudio();refresh();requestAnimationFrame(frame)
