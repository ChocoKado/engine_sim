import './dynamics.css'
import type {Car, Setup} from './data'
import type {Simulation} from './sim'
import {ratingPanel} from './ratingPanel'
import {compounds, defaultDynamics, shiftSeconds, supportsDrs, type Compound, type Dynamics, type Systems} from './dynamics'

type Modal=(title:string, html:string, actions:string)=>void
type TireState={tireTemp:number,tireWear:number}

export function readSystems(s:Simulation,page:number){
  const v=s.systems
  switch(page){
    case 0:return '機油 '+Math.round(v.oilTemp)+'° '+v.oilPressure.toFixed(1)+' bar'
    case 1:return 'IAT '+Math.round(v.iat)+'° EGT '+Math.round(v.egt)+'°'
    case 2:return 'AFR '+(v.afr?v.afr.toFixed(1):'斷油')+' · '+Math.round(v.turboRpm/1000)+'k rpm'
    case 3:return v.fuelLitres.toFixed(1)+' L · '+v.fuelLph.toFixed(1)+' L/h'
    case 4:return '煞車 '+Math.round(v.brakeTemp)+'° · '+(s.brakeLock?'鎖死':s.abs?'ABS 介入':s.dynamics.abs?'ABS 開':'ABS 關')
    default:{
      const status=s.pit?'PIT 80':supportsDrs(s.car)?s.drs?'DRS 開':s.drsRequested?'DRS 備':'DRS 關':s.dynamics.compound&&compounds[s.dynamics.compound].name
      return 'TCS '+(s.tcs?'介入':s.dynamics.tcs+'%')+' · '+status
    }
  }
}

const tireInfo:Record<Compound,string>={
  street:'日常駕駛，耐磨且滾阻低',performance:'冷胎起步抓地強，連續激駕容易過熱',
  sport:'暖胎後抓地提高，濕地較滑',slick:'高溫乾地抓地強，雨天易打滑',
  drag:'乾地起步強，滾阻與磨耗高',wet:'雨天抓地較佳，乾地容易過熱',
  soft:'抓地較高，消耗最快',medium:'抓地與壽命均衡',hard:'耐高溫，暖胎較慢'
}

// Work against a local draft. The same confirmation commits setup and pit work.
export function showDynamics(modal:Modal,car:Car,setup:Setup,systems:Systems,done:()=>void,entry?:TireState){
  const base=defaultDynamics(car)
  const draft={...base,...setup.dynamics}
  let tab=0,fill=false,warm=false,fresh=false
  const sections=['油料','輪胎','底盤']
  if(car.openWheel||car.ersKw)sections.push(car.openWheel?'賽車':'電能')
  const tires:Compound[]=car.openWheel?['soft','medium','hard','wet']:['street','performance','sport','slick','drag','wet']
  modal('整備與調校','<section class="dynamics"><div class="dy-menu">'+sections.map((name,i)=>
    '<button data-section="'+i+'">'+name+'</button>').join('')+'</div><div class="dy-page"></div></section>',
    '<button id="dy-reset">回復原廠</button><button id="dy-apply" class="primary">套用整備</button>')
  const points=ratingPanel(car,setup)
  const root=document.querySelector<HTMLElement>('.dynamics')!
  const page=root.querySelector<HTMLElement>('.dy-page')!
  const keyButton=(key:string,label:string,on:boolean,value='')=>
    '<button data-dy="'+key+'" data-value="'+value+'" aria-pressed="'+on+'">'+label+'</button>'
  const toggle=(key:keyof Dynamics,label:string)=>keyButton(key,label,!!draft[key])
  const range=(key:keyof Dynamics,label:string,min:number,max:number,step:number,unit:string)=>
    '<label><span>'+label+'<output>'+draft[key]+unit+'</output></span><input data-range="'+key+
    '" aria-label="'+label+'" type="range" min="'+min+'" max="'+max+'" step="'+step+
    '" data-unit="'+unit+'" value="'+draft[key]+'"></label>'
  const group=(label:string,content:string,full=false)=>
    '<div'+(full?' class="dy-wide"':'')+'><strong>'+label+'</strong><div class="dy-pick">'+content+'</div></div>'
  const note=(text:string)=>'<p class="dy-wide">'+text+'</p>'
  function fuel(){
    const quantity=fill?systems.fuelCapacity:systems.fuelLitres
    return group('燃油 '+quantity.toFixed(1)+' / '+systems.fuelCapacity+' L',
      keyButton('fill',fill?'已選加滿':'加滿油箱',fill))+
      group('辛烷值 RON',[92,95,98,102].map(n=>keyButton('octane',String(n),draft.octane===n,String(n))).join(''))+
      '<div class="dy-wide dy-stats">'+[
        ['機油',Math.round(systems.oilTemp)+' °C'],['進氣',Math.round(systems.iat)+' °C'],
        ['排氣',Math.round(systems.egt)+' °C'],['總里程',systems.odometer.toFixed(1)+' km']
      ].map(([name,value])=>'<div>'+name+'<b>'+value+'</b></div>').join('')+'</div>'+
      note('高壓縮比與高增壓更容易爆震，可提高辛烷值。連續拉轉會讓進氣升溫，影響輸出。測試版整備免費。')
  }
  function tire(){
    const changed=fresh||draft.compound!==(setup.dynamics?.compound??base.compound)
    const temp=warm?75:changed?25:entry?.tireTemp??25
    const life=changed?100:100*(1-(entry?.tireWear??0))
    return group('胎種 · '+tireInfo[draft.compound],tires.map(t=>keyButton('compound',compounds[t].name,t===draft.compound,t)).join(''),true)+
      range('pressure','冷胎胎壓',base.pressure-10,base.pressure+10,1,' psi')+
      (entry?group('胎溫 '+Math.round(temp)+' °C · 胎紋 '+Math.round(life)+'%',
        keyButton('fresh','換新胎',changed)+keyButton('warm','暖胎毯',warm)):'')+
      note('選擇不同胎種會換上新胎。建議冷胎胎壓 '+base.pressure+' psi，偏低會增加滾阻。暖胎毯將胎溫調至 75 °C。')
  }
  function chassis(){
    return (car.chassis?.governor?group('電子限速 · '+car.chassis.governor+' km/h',
      keyButton('governor','原廠限速',draft.governor!==false,'1')+keyButton('governor','解除限速',draft.governor===false,'0')):'')+
      group('煞車與防鎖死',toggle('abs','ABS '+(draft.abs?'開':'關'))+toggle('racePads',draft.racePads?'競技來令片':'街道來令片'))+
      range('tcs','循跡控制',0,100,5,'%')+range('lsd','差速器鎖定',0,100,5,'%')+
      range('spring','懸吊硬度',0,100,5,'%')+range('wing','尾翼角度',0,25,1,'°')+
      (setup.drive==='AWD'?range('frontShare','四驅前軸扭力',15,85,5,'%'):'')+
      note('競技來令片更耐熱，冷車制動較弱。循跡控制可抑制打滑。硬懸吊減少俯仰，尾翼角度越大，高速下壓力與風阻越高。')
  }
  function race(){
    return (car.electricStartKmh?group('起步方式',
      keyButton('engineStart','電推至 '+car.electricStartKmh+' km/h',!draft.engineStart,'0')+
      keyButton('engineStart','V8 直接起步',!!draft.engineStart,'1'),true):'')+
      (car.ersKw?group('ERS 自動模式 · 動力分配',
      keyButton('strategy','均衡',draft.strategy==='balanced','balanced')+
      keyButton('strategy','排位',draft.strategy==='qualify','qualify')+
      keyButton('strategy','耐久',draft.strategy==='endurance','endurance'))+
      range('recover','電能回收',0,100,5,'%'):'')+
      (car.openWheel?group('撥片升檔 '+Math.round(shiftSeconds(car,true,true)*1000)+' ms',
        toggle('pit','PIT 80 km/h')+(supportsDrs(car)?toggle('drs','自動 DRS'):''),true):'')+
      (car.electricStartKmh?note('預設由電動馬達靜音起步並消耗電量，達 '+car.electricStartKmh+' km/h 瞬間點燃 V8；切換 V8 直接起步可比較純引擎起跑加速。'):'')+
      (car.ersKw?note('均衡在重油門時放電，排位提前助力，耐久限制電能輸出。行駛時點電量條可切換全輸出或強制充電。'):'')+
      (car.openWheel?note('PIT 將車速限制在 80 km/h。'+(supportsDrs(car)?'自動 DRS 在乾地超過 110 km/h 且油門大於 70% 時降低風阻，煞車即關閉。':'此年代沒有可變尾翼。')):'')
  }
  function render(){
    points({...setup,dynamics:draft})
    root.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((item,i)=>item.setAttribute('aria-pressed',String(tab===i)))
    page.innerHTML=[fuel,tire,chassis,race][tab]()
    page.scrollTop=0
    page.querySelectorAll<HTMLButtonElement>('[data-dy]').forEach(b=>{
      b.onclick=()=>{
        const key=b.dataset.dy!, value=b.dataset.value!
        if(key==='fill')fill=!fill
        else if(key==='fresh')fresh=!fresh
        else if(key==='warm')warm=!warm
        else if(key==='octane')draft.octane=Number(value)
        else if(key==='compound')draft.compound=value as Compound
        else if(key==='strategy')draft.strategy=value as Dynamics['strategy']
        else if(key==='governor')draft.governor=value==='1'
        else if(key==='engineStart')draft.engineStart=value==='1'
        else if(key==='abs'||key==='racePads'||key==='drs'||key==='pit')draft[key]=!draft[key]
        const scroll=page.scrollTop
        render()
        page.scrollTop=scroll
        page.querySelector<HTMLButtonElement>('[data-dy="'+key+'"][data-value="'+value+'"]')?.focus({preventScroll:true})
      }
    })
    page.querySelectorAll<HTMLInputElement>('[data-range]').forEach(input=>{
      input.oninput=()=>{
        Object.assign(draft,{[input.dataset.range!]:input.valueAsNumber})
        points({...setup,dynamics:draft})
        input.closest('label')!.querySelector('output')!.value=input.value+input.dataset.unit
      }
    })
  }
  root.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((item,i)=>item.onclick=()=>{tab=i;render()})
  document.querySelector<HTMLButtonElement>('#dy-reset')!.onclick=()=>{
    Object.assign(draft,base)
    fill=warm=fresh=false
    render()
  }
  document.querySelector<HTMLButtonElement>('#dy-apply')!.onclick=()=>{
    if(fill)systems.fuelLitres=systems.fuelCapacity
    if(entry){
      if(fresh||draft.compound!==(setup.dynamics?.compound??base.compound)){
        entry.tireTemp=25
        entry.tireWear=0
      }
      if(warm)entry.tireTemp=75
    }
    setup.dynamics=draft
    done()
  }
  render()
}
