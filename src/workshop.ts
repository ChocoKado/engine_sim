import {ratingPanel} from './ratingPanel'
import {partKeys,partSpec,condition,diagnosis,maps,mapKeys,type Part,type MapKey} from './components'
import {cars, controls, mods, parts, inductionPrice, hasTurbo, driveCost, ratioBounds, launchControl,
  type Setup, type ModKey, type Induction, type Drive, type BlowOff} from './data'
import {current, profile, money, litres, displacementCc, quote, install, chart} from './game'
import {previewPull} from './dyno'
import {drawPart} from './parts'
import {knobs,wireKnobs,showGrid} from './engineeringPanel'
import './tuning.css'

const labels={pipe:'排氣管',ecu:'ECU 電腦',flywheel:'飛輪',clutch:'離合器'}
const driveName:Record<Drive,string>={FWD:'前驅',RWD:'後驅',AWD:'四驅'}
const driveTip:Record<Drive,string>={
  FWD:'前輪傳動損耗小。起步時重心後移，前輪抓地力下降，試著逐漸加大油門。',
  RWD:'加速時後輪承重增加，起步抓地力較好。大扭力仍會讓後輪打滑。',
  AWD:'四輪分攤動力，起步抓地力較強。額外增加 65 kg，傳動損失也較大。'
}
const valves:Record<BlowOff,[string,string]>={
  open:['外洩式','收油時排出壓縮空氣，聲音明亮、清楚。'],
  recirc:['內循環','將壓縮空氣導回進氣端，洩壓聲較低沉、柔和。'],
  flutter:['Flutter','收油後出現連續短促的顫音，隨著增壓下降逐漸變慢。']
}
const pipes=[
  '原廠消音保留引擎本身的聲線。',
  '低頻更飽滿，搭配競技電腦，高轉收油偶爾回火。',
  '高轉更有力、聲音更銳利，低轉扭力略降。搭配競技電腦，高轉收油回火更頻繁。'
]
const delta=(a:number,b:number)=>{
  const d=Math.round(a)-Math.round(b)
  return (d>0?'+':'')+d
}
const pct=(x:number)=>Math.round(x*1000)/10+'%'
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T

// The coloured axle pair identifies the driven wheels. The nose points up.
function drivetrain(drive:Drive){
  const wheels=(y:number,active:boolean)=>`
    <g transform="translate(0 ${y})" fill="${active?'currentColor':'#505970'}">
      <path d="M1 0H7V4H23V0H29V10H23V6H7V10H1Z"/>
      <rect x="12" y="2" width="6" height="6" rx="1"/>
    </g>`
  return `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true">
    <path fill="#566079" d="M14 10H16V32H14ZM11 4L15 0L19 4Z"/>
    ${wheels(6,drive!=='RWD')}${wheels(28,drive!=='FWD')}
  </svg>`
}

export function showWorkshop(
  modal:(title:string,html:string,actions:string)=>void, installed:()=>void,
  onBay?:(draft:Setup,back:()=>void)=>void, resume?:{draft:Setup;tab:number;curve:MapKey;top:number},chassis?:()=>void
){
  const model=profile.model, car=cars[model], vehicle=current()
  let draft=resume?.draft??structuredClone(vehicle.setup),tab=resume?.tab??0,curve:MapKey=resume?.curve??'fuelMap'
  const redline=()=>car.redline+mods.ecu[draft.ecu].rpm
  modal('改裝工房 · '+car.code,`
    <div class="switch tabs" id="tuneNav" role="group" aria-label="改裝分類">
      ${['進氣','排氣','ECU','傳動','本體','齒比','零件','曲線'].map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')}
      ${onBay?'<button id="previewBay">引擎室</button>':''}
      ${chassis?'<button id="toChassis">底盤與油料</button>':''}
    </div>
    <div id="workarea">
      <div id="bench">
        <button id="curveSwitch" aria-controls="curves" aria-expanded="true">
          <span>馬力機預估</span><output id="previewSpec"></output><i aria-hidden="true"></i>
        </button>
        <div class="between gains"><b id="previewHP"></b><b id="previewNm"></b></div>
        <div id="curves">
          <canvas id="previewChart" width="770" height="350" aria-label="原廠與改裝馬力扭力曲線"></canvas>
          <div class="legend"><span>原廠</span><span>改裝</span><span>轉速 rpm</span></div>
        </div>
      </div>
      <div id="editor"></div>
    </div>`,
    `<button id="restore">恢復原廠</button>
    <button id="apply" class="primary"><span id="installTotal"></span>${profile.career?'<small id="balance"></small>':''}</button>`)
  const editor=el('editor'),canvas=el<HTMLCanvasElement>('previewChart'),apply=el<HTMLButtonElement>('apply')
  const points=ratingPanel(car,vehicle.setup)
  const stock=previewPull(model,car.stock)
  let timer:number|undefined
  if(chassis)el('toChassis').onclick=()=>{
    window.clearTimeout(timer)
    if(el('toChassis').textContent==='底盤與油料'&&JSON.stringify(draft)!==JSON.stringify(vehicle.setup)){
      el('toChassis').textContent='放棄草案？'
      return
    }
    chassis()
  }
  if(onBay)el('previewBay').onclick=()=>{
    window.clearTimeout(timer)
    const top=el('content').scrollTop
    onBay(draft,()=>showWorkshop(modal,installed,onBay,{draft,tab,curve,top},chassis))
  }
  function showCurves(open:boolean){
    el('curves').hidden=!open
    el('curveSwitch').setAttribute('aria-expanded',String(open))
  }
  showCurves(window.innerHeight>=650||window.innerWidth>=720)
  el('curveSwitch').onclick=()=>showCurves(el('curves').hidden)
  function plot(){
    if(!canvas.isConnected)return
    const run=previewPull(model,draft)
    points(draft,run)
    chart(canvas,run,stock)
    el('previewHP').textContent=Math.round(run.hp)+' hp ('+delta(run.hp,stock.hp)+')'
    el('previewNm').textContent=Math.round(run.nm)+' Nm ('+delta(run.nm,stock.nm)+')'
  }
  function showCost(){
    const cost=quote(draft)
    apply.disabled=cost>profile.cash
    el('installTotal').textContent=!Number.isFinite(cost)?'請檢查設定':cost?'安裝 '+money(cost):'套用改裝'
    if(profile.career)el('balance').textContent=Number.isFinite(cost)&&apply.disabled
      ? '還差 '+money(cost-profile.cash) : '餘額 '+money(profile.cash)
  }
  function update(drag=false){
    if(chassis&&el('toChassis').textContent!=='底盤與油料')el('toChassis').textContent='底盤與油料'
    el('previewSpec').textContent=displacementCc(draft,model).toLocaleString('en-US')+' cc ('+litres(draft,model)+' L)  ·  '+redline()+' rpm'
    showCost()
    window.clearTimeout(timer)
    if(drag)timer=window.setTimeout(plot,100)
    else plot()
  }
  function tag(owned:boolean, price:number){
    return profile.career?'<small>'+(owned?'已擁有':money(price))+'</small>':''
  }
  function choices(key:ModKey){
    const buttons=car.allowed[key].map(i=>{
      const item=mods[key][i]
      return `<button data-mod="${key}" data-item="${i}" aria-pressed="${draft[key]===i}">${item.name}${tag(vehicle.installed.has(key+'-'+i),item.price)}</button>`
    })
    return '<h3>'+labels[key]+'</h3><div class="interactive hardware">'+buttons.join('')+'</div>'
  }
  function induction(){
    const buttons=car.allowed.induction.map(key=>
      `<button data-part="${key}" aria-pressed="${key===draft.induction}"><canvas></canvas>${parts[key]}${tag(vehicle.parts.has(key),inductionPrice[key])}</button>`)
    const turbo=hasTurbo(draft.induction)
    const vent=turbo||draft.induction==='centrifugal'
    const tip=draft.induction==='na'?'自然進氣反應直接，增壓錶維持零。':
      draft.induction==='twincharge'?'低轉由機械增壓帶動，渦輪起壓後，機增齒輪聲逐漸淡出。':
      turbo?'大渦輪起壓較慢。接近目標增壓時，可聽見廢氣旁通閥的聲音。高增壓會增加爆震與過熱風險。':
      '曲軸帶動增壓器，會消耗部分動力。增壓器尺寸越大，齒輪嘯聲越低沉。'
    const bov=(Object.keys(valves) as BlowOff[]).map(key=>
      `<button data-bov="${key}" aria-pressed="${vent&&key===draft.bov}" ${vent?'':'disabled'}>${valves[key][0]}</button>`)
    return `<div class="interactive induction">${buttons.join('')}</div><p>${tip}</p>
      <h3>洩壓閥 · BOV</h3>
      <div class="interactive hardware">${bov.join('')}</div>
      <p>${vent?valves[draft.bov][1]:'安裝渦輪或離心式機增後，可選擇收油時的洩壓聲。'}</p>`
  }
  function feature(key:'twoStep'|'antiLag',name:string,tip:string){
    const missing=[]
    if(!mods.ecu[draft.ecu].launch)missing.push('競技電腦')
    if(key==='antiLag'&&!hasTurbo(draft.induction))missing.push('渦輪增壓')
    const lock=missing.length?'需要'+missing.join('與'):''
    return `<label class="tune-feature">
      <span>${name}<small>${lock||tip}</small></span>
      <input type="checkbox" role="switch" id="${key}" aria-label="${name}" ${lock?'disabled':draft[key]?'checked':''}>
    </label>`
  }
  function section(){
    const pipe=mods.pipe[draft.pipe],ecu=mods.ecu[draft.ecu]
    switch(tab){
      case 0:return induction()
      case 1:return choices('pipe')+`<p>低轉流量 ${pct(pipe.low)}　高轉流量 ${pct(pipe.high)}<br>${pipes[draft.pipe]}</p>`
      case 2:return choices('ecu')+`<p>進氣效率 ${pct(ecu.gain)}　紅線 +${ecu.rpm} rpm<br>${ecu.launch?
        '靜止一檔，煞車踩至九成以上再全油門，放開煞車彈射。手排請改踩離合器。':
        '競技電腦可解鎖彈射起步與高轉收油回火。'} 供油過稀或點火過早會加重爆震。</p>`+
        feature('twoStep','Two-Step · 起步限轉','斷續點火並回火。關閉後仍可平順彈射。')+
        feature('antiLag','Anti-Lag · 偏時點火','高轉收油時短暫維持渦輪轉速，再加速反應更快，發熱也更多。')
      case 3:return `<h3>驅動方式</h3><div class="interactive hardware drive-layout">
        ${(Object.keys(driveName) as Drive[]).map(key=>`
          <button data-drive="${key}" aria-pressed="${draft.drive===key}">
            ${drivetrain(key)}<span>${driveName[key]} ${key}</span>${tag(vehicle.drives.has(key),driveCost[key])}
          </button>`).join('')}
        </div><p>${driveTip[draft.drive]}</p>`+
        choices('flywheel')+`<p>飛輪慣性 ${pct(mods.flywheel[draft.flywheel].inertia)}　輕量飛輪拉轉與掉轉更快，手動補油後要更快接合。</p>`+
        choices('clutch')+`<p>可承受 ${Math.round(car.clutchNm*mods.clutch[draft.clutch].capacity)} Nm　超出負荷會打滑。強化後能傳遞更多扭力，起步時更容易讓輪胎打滑。</p>`
      default:return car.rotor?'<p>轉子模型以等效燃燒室計算。調整等效尺寸可改變排氣量與慣性。</p>':'<p>增加缸徑或行程可提高排氣量與轉動慣性。高壓縮比提升效率，也會增加高增壓下的爆震風險。</p>'
    }
  }
  function gears(){
    // A draft must never mutate the ratios on the current or stock car.
    const ratios=[...(draft.ratios??car.gears)]
    editor.innerHTML=`
      <div class="between gear-heading">
        <div><strong>各檔紅線車速</strong><span>${redline()} rpm</span></div>
        <button id="restoreRatios" class="secondary">還原齒比</button>
      </div>
      <label for="finalDrive" class="final-ratio">終傳比
        <input type="range" aria-label="終傳比" id="finalDrive" min="2" max="6" step=".01" value="${draft.finalDrive??car.final}">
        <output id="out-finalDrive"></output>
      </label>
      <div class="gear-sliders">
        ${ratios.map((_,i)=>`
          <label class="gear-slider" for="ratio-${i+1}">
            <b>${i+1} 檔</b>
            <output id="out-ratio-${i}"></output>
            <span id="speed-${i}" class="gear-speed"></span>
            <span id="shift-${i}" class="gear-shift"></span>
            <input type="range" id="ratio-${i+1}" aria-label="${i+1} 檔齒比" step=".01">
          </label>`).join('')}
      </div>
      <p>右側顯示紅線時的理論車速與升檔後轉速。實際極速受動力和阻力限制。加大齒比提高輪上扭力，同轉速的車速會降低。</p>
      <p>各檔齒比至少相差 0.05。滑桿到達極限時，可先調整相鄰檔位。${profile.career?'變更齒比與終傳合計 $300，還原原廠齒比免費。':''}</p>`
    const final=el<HTMLInputElement>('finalDrive')
    const sliders=ratios.map((_,i)=>el<HTMLInputElement>('ratio-'+(i+1)))
    function display(){
      const diff=draft.finalDrive??car.final
      const limit=redline()
      const kmh=limit*2*Math.PI*car.radius*.06/diff
      el('out-finalDrive').textContent=diff.toFixed(3)
      sliders.forEach((slider,i)=>{
        const [lo,hi]=ratioBounds(ratios,i)
        slider.min=String(lo)
        slider.max=String(hi)
        slider.disabled=lo>=hi
        slider.value=String(ratios[i])
        const value=ratios[i].toFixed(3)
        const speed=Math.round(kmh/ratios[i])+' km/h'
        slider.setAttribute('aria-valuetext',value+'，紅線 '+speed)
        el('out-ratio-'+i).textContent=value
        el('speed-'+i).textContent=speed
        el('shift-'+i).textContent=i+1<ratios.length
          ?'↑ '+Math.round(limit*ratios[i+1]/ratios[i])+' rpm':'最高檔'
      })
      points(draft)
      showCost()
    }
    sliders.forEach((slider,i)=>slider.oninput=()=>{
      ratios[i]=Number(slider.value)
      draft.ratios=[...ratios]
      display()
    })
    final.oninput=()=>{
      draft.finalDrive=Number(final.value)
      display()
    }
    el('restoreRatios').onclick=()=>{
      delete draft.ratios
      delete draft.finalDrive
      gears()
    }
    display()
  }
  function components(){
    const h=vehicle.health
    const diag=diagnosis(h,car.rotor)
    editor.innerHTML=`
      <div class="between upgrade-title"><strong>${diag||'選擇升級零件'}</strong><span>最低耐久 ${pct(condition(h))}</span></div>
      <div class="upgrades">${partKeys.map(k=>{
        const spec=partSpec(k,car.rotor), selected=!!draft.hardware?.[k]
        const turboOnly=k==='turbo'||k==='controller'
        const inactive=turboOnly&&!hasTurbo(draft.induction)||k==='intercooler'&&draft.induction==='na'
        return `<button data-upgrade="${k}" aria-pressed="${selected}" ${inactive&&!selected?'disabled':''}>
          <span class="between"><b>${spec.name}</b><output class="${h[k]<=.70?'critical':''}">${pct(h[k])}</output></span>
          <span class="upgrade-bar"><i style="width:${h[k]*100}%"></i></span>
          <b>${selected?'✓ ':''}${spec.upgrade}</b>
          ${tag(vehicle.installed.has(k),spec.price)}
          <small>${inactive?'請先安裝'+(turboOnly?'渦輪':'增壓器'):spec.tip}</small>
        </button>`
      }).join('')}</div>
      <p>亮橘色表示已選擇升級件，再按一次切回原廠。改裝會保留磨損，請到車庫維修。</p>`
    for(const b of editor.querySelectorAll<HTMLButtonElement>('[data-upgrade]')){
      const k=b.dataset.upgrade as Part
      b.onclick=()=>{
        draft.hardware={...draft.hardware,[k]:draft.hardware?.[k]?0:1}
        const top=el('content').scrollTop
        render();el('content').scrollTop=top
      }
    }
  }
  function mapsPanel(){
    const key=curve, map=maps[key], ceiling=redline()
    const lock=key==='boostMap'&&(!hasTurbo(draft.induction)||!draft.hardware?.controller)
    const points=draft.hardware?.[key]?.slice()??[map.base,map.base,map.base,map.base]
    editor.innerHTML=`
      <button id="toGrid">負載 × 轉速 · 2D ECU Map ›</button>
      <div class="switch tabs">${mapKeys.map(k=>`<button data-map="${k}" aria-pressed="${k===key}">${maps[k].name}</button>`).join('')}</div>
      ${lock?'<p>先選渦輪進氣，並在「零件」勾選電子增壓控制器。</p>':`
      <div class="map-knot">
        <svg viewBox="0 0 306 66" role="img" aria-label="${map.name}曲線">
          <path d="M3 3H303 M3 33H303 M3 63H303 M103 3V63 M203 3V63" stroke="#4f5d77" stroke-dasharray="3 3"/>
          <polyline fill="none" stroke="#ff975e" stroke-width="3"/>
          ${points.map((_,i)=>`<circle cx="${3+i*100}" r="3" fill="#fff"/>`).join('')}
        </svg>
      </div>
      ${points.map((value,i)=>{
        const rpm=Math.round(i*ceiling/3)
        return `<label class="map-row">${rpm} rpm<input type="range" aria-label="${rpm} rpm ${map.name}" min="${map.min}" max="${map.max}" value="${value}" step="1"><output></output></label>`
      }).join('')}
      <button id="flatMap" class="secondary">重設這條曲線</button>
      <p>系統會在轉速節點間平滑調整。${key==='boostMap'?'目標增壓乘以各點比例。':'修正值加在 ECU 的全域設定上。'}${profile.career?'每條調整費 $120，重設免費。':''}</p>`}`
    el('toGrid').onclick=()=>{
      showGrid(editor,draft,ceiling,update,()=>{mapsPanel();el('content').scrollTop=0},profile.career)
      el('content').scrollTop=0
    }
    for(const b of editor.querySelectorAll<HTMLButtonElement>('[data-map]')){
      b.onclick=()=>{curve=b.dataset.map as MapKey;mapsPanel()}
    }
    if(lock)return
    function refreshMap(){
      const line=points.map((v,i)=>{
        const y=63-60*(v-map.min)/(map.max-map.min)
        editor.querySelectorAll('circle')[i].setAttribute('cy',String(y))
        editor.querySelectorAll('output')[i].textContent=(v>0&&key!=='boostMap'?'+':'')+v+map.unit
        return (3+i*100)+','+y
      })
      editor.querySelector('polyline')!.setAttribute('points',line.join(' '))
    }
    refreshMap()
    editor.querySelectorAll<HTMLInputElement>('.map-row input').forEach((slider,i)=>{
      slider.oninput=()=>{
        points[i]=+slider.value
        draft.hardware={...draft.hardware,[key]:points.slice()}
        refreshMap();update(true)
      }
      slider.onchange=()=>update()
    })
    el('flatMap').onclick=()=>{
      draft.hardware={...draft.hardware,[key]:undefined}
      mapsPanel();update()
    }
  }
  const tabs=document.querySelectorAll<HTMLButtonElement>('#tuneNav [data-tab]')
  function render(){
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(tab===i)))
    el('bench').hidden=tab===5
    if(tab===5){
      window.clearTimeout(timer)
      gears()
      return
    }
    if(tab===6||tab===7){
      if(tab===6)components()
      else mapsPanel()
      update()
      return
    }
    const list=controls[tab].filter(([key])=>
      (key!=='launchRpm'||mods.ecu[draft.ecu].launch)&&(tab!==0||draft.induction!=='na'))
    const launchIndex=list.findIndex(([key])=>key==='launchRpm')
    if(launchIndex!==-1){
      const {min,max,target}=launchControl(car,draft)
      const [key,label,,,step,unit]=list[launchIndex]
      list[launchIndex]=[key,label,min,max,step,unit]
      draft.launchRpm=target
    }
    editor.innerHTML=section()+list.map(([key,baseLabel,min,max,step])=>{
      const label=car.rotor&&key==='cam'?'高轉進氣埠':car.rotor&&(key==='bore'||key==='stroke')?'等效'+baseLabel:baseLabel
      return `<label for="in-${key}" class="range"><span class="between">${label}<output id="out-${key}"></output></span><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${draft[key]}" id="in-${key}"></label>`
    }).join('')
    const sectionKey=tab===0?'air':tab===1?'pipe':tab===4?'core':null
    if(sectionKey){
      editor.insertAdjacentHTML('beforeend',knobs(sectionKey,draft.engineering,draft.induction,car.rotor,car.gears.length))
      wireKnobs(editor,draft,update,car.gears.length)
    }
    for(const b of editor.querySelectorAll<HTMLButtonElement>('[data-part]')){
      const key=b.dataset.part as Induction
      drawPart(b.querySelector('canvas')!,key)
      b.onclick=()=>{draft.induction=key;render()}
    }
    for(const b of editor.querySelectorAll<HTMLButtonElement>('[data-mod]')){
      const key=b.dataset.mod as ModKey
      b.onclick=()=>{
        const item=Number(b.dataset.item)
        if(!car.allowed[key].includes(item))return
        draft={...draft,[key]:item}
        render()
      }
    }
    for(const b of editor.querySelectorAll<HTMLButtonElement>('[data-drive]')){
      b.onclick=()=>{draft.drive=b.dataset.drive as Drive;render()}
    }
    for(const b of editor.querySelectorAll<HTMLButtonElement>('[data-bov]')){
      b.onclick=()=>{draft.bov=b.dataset.bov as BlowOff;render()}
    }
    if(tab===2)for(const key of ['twoStep','antiLag'] as const){
      const toggle=el<HTMLInputElement>(key)
      toggle.onchange=()=>{draft[key]=toggle.checked;showCost()}
    }
    for(const [key,,min,max,step,unit] of list){
      const slider=el<HTMLInputElement>('in-'+key)
      function display(){
        el('out-'+key).textContent=unit==='%'?pct(draft[key]):draft[key].toFixed(step>=1?0:step<.1?2:1)+unit
      }
      slider.oninput=()=>{draft[key]=Math.min(max,Math.max(min,+slider.value));display();update(true)}
      slider.onchange=()=>update()
      display()
    }
    update()
  }
  tabs.forEach((b,i)=>b.onclick=()=>{tab=i;render();el('content').scrollTop=0})
  el('restore').onclick=()=>{draft={...structuredClone(car.stock),damage:vehicle.setup.damage};render();el('content').scrollTop=0}
  apply.onclick=()=>{if(install(draft))installed()}
  render()
  if(resume)el('content').scrollTop=resume.top
}
