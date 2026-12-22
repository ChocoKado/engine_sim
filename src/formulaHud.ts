import type {Simulation} from './sim'
import {supportsDrs, type Compound} from './dynamics'
import './formulaHud.css'

const tireColors:Partial<Record<Compound,string>>={
  soft:'#ff6964',medium:'#ffdb58',hard:'#f4f8ff',wet:'#6db9ff'
}

// Keep the existing tach, warnings, gauges and ERS controls. These wheel
// switches are local to a run and cannot silently change garage presets.
function createWheel(){
  const panel=document.querySelector<HTMLElement>('.instruments')!
  const shifter=document.getElementById('shifter')!
  const grip=(side:string)=>{
    const el=document.createElement('div')
    el.className='fw-grip fw-'+side
    const dial=document.createElement('span')
    const button=document.createElement('button')
    button.type='button'
    button.oncontextmenu=e=>e.preventDefault()
    el.append(dial,button)
    panel.append(el)
    return {dial,button}
  }
  const {dial:tire,button:pit}=grip('left')
  const {dial:fuel,button:assist}=grip('right')
  function bind(b:HTMLButtonElement,action:()=>void){
    b.onpointerdown=e=>{
      if(e.button!==0||b.disabled)return
      e.preventDefault()
      action()
    }
    b.onclick=e=>{if(!e.detail)action()}
  }
  pit.textContent='PIT'
  pit.setAttribute('aria-label','維修區限速 80 km/h')
  let current:Simulation|undefined
  const lamp=(b:HTMLButtonElement,enabled:boolean,on:boolean)=>{
    const state=on?'active':enabled?'ready':'off'
    if(b.dataset.state!==state){
      b.dataset.state=state
      b.setAttribute('aria-pressed',String(enabled))
    }
  }
  function update(s:Simulation,active:boolean){
    if(!s.car.openWheel||shifter.hidden){
      if(current){
        current=undefined
        panel.classList.remove('fw-on')
      }
      return
    }
    const drs=supportsDrs(s.car)
    if(current!==s){
      current=s
      panel.classList.add('fw-on')
      tire.style.setProperty('--dial',tireColors[s.dynamics.compound]??'#d1d8e5')
      assist.textContent=drs?'DRS':'TCS'
      assist.setAttribute('aria-label',drs?'自動可變尾翼 DRS':'循跡控制 TCS')
      bind(pit,()=>{s.pit=!s.pit})
      bind(assist,()=>{
        if(drs)s.drsRequested=!s.drsRequested
        else s.dynamics.tcs=s.dynamics.tcs?0:s.setup.dynamics?.tcs||60
      })
    }
    const heat=Math.round(s.tireTemp)+'°'
    const remaining=Math.ceil(100*s.systems.fuelLitres/s.systems.fuelCapacity)+'%'
    if(tire.textContent!==heat)tire.textContent=heat
    if(fuel.textContent!==remaining){
      fuel.textContent=remaining
      fuel.style.setProperty('--dial',s.systems.fuelLitres<5?'#ff6252':'#70e2cc')
    }
    if(pit.disabled===active)pit.disabled=assist.disabled=!active
    lamp(pit,s.pit,s.pit)
    lamp(assist,drs?s.drsRequested:s.dynamics.tcs>0,drs?s.drs:s.tcs)
  }
  return update
}

let draw:ReturnType<typeof createWheel>|undefined
export function paintFormula(s:Simulation,active:boolean){
  if(!draw&&!s.car.openWheel)return
  draw??=createWheel()
  draw(s,active)
}
