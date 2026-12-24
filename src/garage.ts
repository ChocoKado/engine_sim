import './garage.css'
import {rating} from './rating'
import {regions,regionFor,type Region} from './regions'
import {brands, cars} from './data'
import {condition} from './components'
import {profile, current, money, catalogue, displacementCc, displayBays} from './game'
import {drawCar} from './cars'

type Car = (typeof cars)[number]
type Brand = (typeof brands)[number]

function preview(car: Car) {
  return `<span class="gr-stage"><canvas width="196" height="64" data-preview="${car.id}" aria-hidden="true"></canvas></span>`
}

function renderPreviews() {
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('.garage [data-preview]')) {
    const car = cars[Number(canvas.dataset.preview)]
    drawCar(canvas.getContext('2d')!, car.sprite, 0, 0, car.paint,0,profile.garage[car.id].look)
  }
}

function account() {
  const count = profile.garage.filter(entry => entry.owned).length
  return `<div class="gr-account">
    <span>${profile.career ? '生涯資金 <b>'+money(profile.cash)+'</b>' : '自由沙盒'}</span>
    <span>已擁有 <b>${count} / ${catalogue().length}</b></span>
  </div>`
}

function brandTile(brand: Brand, index: number) {
  const owned = brand.models.filter(car => profile.garage[car.id].owned).length
  const featured = brand.models.find(car=>car.electricStartKmh) ?? brand.models.find(car=>car.id>=16&&car.id!==profile.model) ?? brand.models[0]
  return `<button class="gr-brand" data-brand="${index}" style="--marque:${brand.color}">
    <strong>${brand.name}</strong>
    ${preview(featured)}
    <span class="gr-caption">${featured.electricStartKmh?'EV → V8':profile.career ? '已有 '+owned+'/'+brand.models.length : brand.models.length+' 款車型'}
      <i data-lucide="chevron-right" aria-hidden="true"></i>
    </span>
  </button>`
}

// Each quantity uses a common scale across marques, including the mass bar.
const specs = [
  ['referenceHp', '馬力', 'hp', '#ff9864'],
  ['referenceNm', '扭力', 'Nm', '#79e4cc'],
  ['mass', '車重', 'kg', '#9eb4ea'],
  ['redline', '紅線', 'rpm', '#ff7188']
] as const

function modelCard(car: Car, brand: Brand) {
  const owned = profile.garage[car.id].owned
  const selected = car.id === profile.model
  const shortName = car.project?car.name:car.name.slice(brand.name.length).trim()
  const shortfall = car.price - profile.cash
  const locked = !owned && shortfall > 0
  const label = selected ? '使用中' : owned ? '切換車輛' : locked ? '還差 '+money(shortfall) : '購買並駕駛'
  const metrics = specs.map(([key, label, unit, color]) => {
    const max = Math.max(...catalogue().map(c => c[key]))
    return `<div>
      <span>${label}</span><b>${car[key].toLocaleString('en-US')} <em>${unit}</em></b>
      <span class="gr-meter" aria-hidden="true"><i style="width:${100*car[key]/max}%;background:${color}"></i></span>
    </div>`
  }).join('')
  return `<article class="gr-card${selected ? ' gr-selected' : ''}">
    <div class="gr-model"><strong>${shortName}</strong><span>${car.series}</span></div>
    <div class="gr-engine">${car.code} · ${car.family} · ${displacementCc(car.stock,car.id).toLocaleString('en-US')} cc${car.ersKw?' · ERS '+car.ersKw+'kW':''}${car.donor?' · 源自 '+car.donor:''}</div>
    ${car.electricStartKmh?'<div>'+preview(car)+'<div class="gr-ev">純電起步 → '+car.electricStartKmh+' km/h 點燃 V8</div></div>':preview(car)}
    <div class="gr-metrics">${metrics}</div>
    <div class="gr-price">${owned ? '已擁有' : '售價 <b>'+money(car.price)+'</b>'}</div>
    <button class="car ${locked || selected ? '' : 'primary'}" data-car="${car.id}"
      aria-label="${car.name} ${car.series}　${label}${!owned && !locked ? ' '+money(car.price) : ''}"
      ${selected || locked ? 'disabled' : ''}>${label}</button>
  </article>`
}

export function showGarage(
  modal: (title:string, html:string, actions:string) => void,
  choose: (i:number) => void, repair: () => void, tune: () => void, cost: number
) {
  const personal=catalogue().filter(c=>c.project)
  const makes=personal.length?[{name:'自製車',color:'#f08e7d',models:personal},...brands]:brands
  let region:Region=regionFor(makes.find(b=>b.models.includes(cars[profile.model]))?.name??'')??'日系'
  function showroom(side=-1){
    const fleet=catalogue().filter(c=>profile.garage[c.id].owned)
    const {bays}=profile,slots=displayBays()
    modal('收藏展廳 · '+fleet.length+' 台',`<div class="garage">
      ${bays.expanded?`<div class="gr-bays">
        ${slots.map((id,i)=>`<button data-slot="${i}" aria-pressed="${side===i}" ${fleet.length<2?'disabled':''}>
          <span>${i?'右':'左'}側</span><b>${side===i?'點選下方車輛':id<0?'空車位':cars[id].name+' '+cars[id].series}</b>
        </button>`).join('')}
        <button id="grAuto">自動排列</button>
      </div>`:''}
      <div class="gr-fleet">${fleet.map(c=>`
      <button class="gr-show" data-show="${c.id}" aria-pressed="${(side<0?profile.model:slots[side])===c.id}" ${side>=0&&profile.model===c.id?'disabled':''}>
        <small>${c.series} · ${c.family}</small>${preview(c)}<b>${c.name}</b>
      </button>`).join('')}</div></div>`,'<button id="toBrands">返回品牌</button><button class="primary" id="grExpand">'+
        (bays.expanded?'單車展示':'擴建為三車位')+'</button>')
    renderPreviews()
    document.getElementById('toBrands')!.onclick=()=>listBrands()
    document.getElementById('grExpand')!.onclick=()=>{bays.expanded=!bays.expanded;showroom()}
    if(bays.expanded){
      document.getElementById('grAuto')!.onclick=()=>{bays.slots=[-1,-1];showroom()}
      for(const b of document.querySelectorAll<HTMLButtonElement>('[data-slot]'))b.onclick=()=>{
        const next=Number(b.dataset.slot)
        showroom(side===next?-1:next)
      }
    }
    for(const b of document.querySelectorAll<HTMLButtonElement>('[data-show]'))b.onclick=()=>{
      const id=Number(b.dataset.show)
      if(side<0){choose(id);return}
      if(slots[1-side]===id)bays.slots[1-side]=slots[side]
      bays.slots[side]=id
      showroom()
    }
  }
  function listModels(index: number) {
    const brand = makes[index]
    modal(brand.name+' 車系', `<div class="garage" style="--marque:${brand.color}">
      <div class="gr-tools">
        ${account()}
        <div class="gr-nav">
          <button id="gr-back"><i data-lucide="chevron-left" aria-hidden="true"></i>返回品牌</button>
          <span>基準規格 · ${brand.models.length} 款</span>
        </div>
      </div>
      <div class="gr-models">${brand.models.map(car => modelCard(car,brand)).join('')}</div>
    </div>`, '')
    renderPreviews()
    const back = document.querySelector<HTMLButtonElement>('#gr-back')!
    back.onclick = () => listBrands(index)
    back.focus({preventScroll:true})
    for (const button of document.querySelectorAll<HTMLButtonElement>('.garage [data-car]')) {
      button.onclick = () => choose(Number(button.dataset.car))
    }
  }

  function listBrands(focus?:number) {
    const car = cars[profile.model]
    const {wear, temp, setup, tireTemp, tireWear, clutchTemp, clutchWear} = current()
    const points=rating(car,setup)
    const health = Math.max(0,Math.round(100*Math.min(1-wear,condition(current().health))))
    modal('車庫與車商', `<div class="garage">
      ${account()}
      <section class="gr-current">
        ${preview(car)}
        <div>
          <span class="gr-driver">使用中 · ${setup.drive}${car.ersKw?' · 電量 '+Math.round(current().battery*100)+'%':''}</span>
          <strong>${car.name} <span>${car.series}</span></strong>
          <div class="gr-condition">
            <span>性能 <b>${points.rank} ${points.total}</b></span>
            <span>耐久 <b class="${health<=70 ? 'gr-alert' : ''}">${health}%</b></span>
            <span>水溫 <b class="${temp>112 ? 'gr-alert' : ''}">${Math.round(temp)} °C</b></span>
          </div>
        </div>
      </section>
      <div class="thermal">
        <div>輪胎 · 剩餘胎紋<b>${Math.round(tireTemp)} °C · ${Math.round(100*(1-tireWear))}%</b></div>
        <div>離合器 · 耐久<b>${Math.round(clutchTemp)} °C · ${Math.round(100*(1-clutchWear))}%</b></div>
      </div>
      <div class="gr-service">
        <button id="repair" class="secondary" ${cost>profile.cash?'disabled':''}>${car.ersKw?'保養與充電':'維修與冷卻'}${cost?' '+money(cost):''}</button>
        <button id="goTune" class="primary"><i data-lucide="wrench" aria-hidden="true"></i>改裝零件</button>
      </div>
      <div class="gr-tabs">${(Object.keys(regions) as Region[]).filter(r=>r!=='自製'||personal.length).map(r=>`
        <button data-region="${r}" aria-pressed="${r===region}">${r}<small>${makes.filter(b=>regionFor(b.name)===r).reduce((n,b)=>n+b.models.length,0)}</small></button>`).join('')}
        <button id="grShow">展廳</button></div>
      <div class="gr-brands">${regions[region].map(m=>makes.findIndex(b=>b.name===m)).filter(i=>i>=0).map(i=>brandTile(makes[i],i)).join('')}</div>
      <p>${profile.career ? '完成馬力測試可賺 $1,200，跑完道路加速測試可賺 $3,200。' : '沙盒已解鎖所有車輛與零件。'}</p>
    </div>`, '')
    renderPreviews()
    for(const b of document.querySelectorAll<HTMLButtonElement>('[data-region]'))b.onclick=()=>{
      region=b.dataset.region as Region;listBrands()
    }
    document.getElementById('grShow')!.onclick=()=>showroom()
    document.querySelector<HTMLButtonElement>('#repair')!.onclick = repair
    document.querySelector<HTMLButtonElement>('#goTune')!.onclick = tune
    for (const button of document.querySelectorAll<HTMLButtonElement>('.garage [data-brand]')) {
      const index = Number(button.dataset.brand)
      button.onclick = () => listModels(index)
      if (index === focus) button.focus()
    }
  }

  listBrands()
}
