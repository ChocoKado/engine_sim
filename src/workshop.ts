import {cars, controls, mods, parts, inductionPrice, type ModKey, type Induction} from './data'
import {current, profile, money, litres, quote, install, chart} from './game'
import {previewPull} from './dyno'
import {drawPart} from './parts'

const labels={pipe:'排氣管',ecu:'ECU 電腦',flywheel:'飛輪',clutch:'離合器'}
const delta=(a:number,b:number)=>{
  const d=Math.round(a)-Math.round(b)
  return (d>0?'+':'')+d
}
const pct=(x:number)=>Math.round(x*1000)/10+'%'

export function showWorkshop(
  modal:(title:string,html:string,actions:string)=>void, installed:()=>void
){
  const model=profile.model, car=cars[model], vehicle=current()
  let draft={...vehicle.setup}, tab=0
  modal('改裝工房 · '+car.code,`
    <div class="between bench-title"><span>馬力機預估</span><output id="previewSpec"></output></div>
    <div class="between gains"><b id="previewHP"></b><b id="previewNm"></b></div>
    <canvas id="previewChart" width="770" height="350" aria-label="原廠與改裝馬力扭力曲線"></canvas>
    <div class="legend"><span>原廠</span><span>改裝</span><span>轉速 rpm</span></div>
    <div class="switch tabs">${['進氣','排氣','ECU','傳動','本體'].map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')}</div>
    <div id="editor"></div>`,
    '<button id="restore">恢復原廠</button><button id="apply" class="primary">套用改裝</button>')
  const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const editor=el('editor'),canvas=el<HTMLCanvasElement>('previewChart'),apply=el<HTMLButtonElement>('apply')
  const stock=previewPull(model,car.stock)
  let timer:number|undefined
  function plot(){
    if(!canvas.isConnected)return
    const run=previewPull(model,draft)
    chart(canvas,run,stock)
    el('previewHP').textContent=Math.round(run.hp)+' hp ('+delta(run.hp,stock.hp)+')'
    el('previewNm').textContent=Math.round(run.nm)+' Nm ('+delta(run.nm,stock.nm)+')'
  }
  function update(drag=false){
    el('previewSpec').textContent=litres(draft,model)+' L  ·  '+(car.redline+mods.ecu[draft.ecu].rpm)+' rpm'
    const cost=quote(draft)
    apply.disabled=cost>profile.cash
    apply.textContent=apply.disabled?'還差 '+money(cost-profile.cash):cost?'安裝 '+money(cost):'套用改裝'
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
  function section(){
    const pipe=mods.pipe[draft.pipe],ecu=mods.ecu[draft.ecu]
    switch(tab){
      case 0:{
        const buttons=car.allowed.induction.map(key=>
          `<button data-part="${key}" aria-pressed="${key===draft.induction}"><canvas></canvas>${parts[key]}${tag(vehicle.parts.has(key),inductionPrice[key])}</button>`)
        const tip=draft.induction==='na'?'自然進氣反應直接，增壓錶維持零。':
          ['screw','roots','centrifugal'].includes(draft.induction)?'機械增壓由曲軸驅動，起壓快，驅動壓縮機會消耗部分動力。':
          '大渦輪在高轉維持增壓，起壓較慢。高增壓會提高爆震和過熱風險，收油時可聽見洩壓。'
        return '<div class="interactive induction">'+buttons.join('')+'</div><p>'+tip+'</p>'
      }
      case 1:return choices('pipe')+`<p>低轉流量 ${pct(pipe.low)}　高轉流量 ${pct(pipe.high)}<br>直通管犧牲低轉扭力來換取高轉馬力，排氣共鳴更強。搭配競技電腦時，街道管偶爾回火，直通管更頻繁。</p>`
      case 2:return choices('ecu')+`<p>進氣效率 ${pct(ecu.gain)}　紅線 +${ecu.rpm} rpm<br>${ecu.launch?'一檔靜止時按住離合器並全油門，放開離合器彈射起步。搭配改裝排氣管可在高轉收油回火。':'競技電腦可解鎖彈射起步與高轉收油回火。'} 供油過稀或點火過早會加重爆震。</p>`
      case 3:return choices('flywheel')+`<p>飛輪慣性 ${pct(mods.flywheel[draft.flywheel].inertia)}　輕量飛輪拉轉與掉轉更快，手動補油後要更快接合。</p>`+
        choices('clutch')+`<p>可承受 ${Math.round(car.clutchNm*mods.clutch[draft.clutch].capacity)} Nm　超出負荷會打滑。強化後能傳遞更多扭力，起步時更容易讓輪胎打滑。</p>`
      default:return '<p>增加缸徑或行程可提高排氣量與轉動慣性。高壓縮比提升效率，也會增加高增壓下的爆震風險。</p>'
    }
  }
  const tabs=document.querySelectorAll<HTMLButtonElement>('[data-tab]')
  function render(){
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(tab===i)))
    const list=controls[tab].filter(([key])=>
      (key!=='launchRpm'||mods.ecu[draft.ecu].launch)&&(tab!==0||draft.induction!=='na'))
    editor.innerHTML=section()+list.map(([key,label,min,max,step])=>
      `<label class="range"><span class="between">${label}<output id="out-${key}"></output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${draft[key]}" id="in-${key}"></label>`
    ).join('')+(profile.career?'<p>生涯餘額 '+money(profile.cash)+'　已購零件可免費重裝。</p>':'')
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
  tabs.forEach((b,i)=>b.onclick=()=>{tab=i;render()})
  el('restore').onclick=()=>{draft={...car.stock,damage:vehicle.setup.damage};render()}
  apply.onclick=()=>{if(install(draft))installed()}
  render()
}
