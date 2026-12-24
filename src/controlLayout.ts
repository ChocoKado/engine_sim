import {controlGeometry,defaultLayout,layoutLimits,type SizeKey} from './controlGeometry.ts'
import './controlLayout.css'

const layout=defaultLayout()
let observer:ResizeObserver|undefined
let probe:HTMLElement|undefined

export function layoutPanel(){
  return `<details class="pad-settings">
    <summary>自訂踏板與按鍵位置</summary>
    <div class="pad-design">
      <div class="pad-preview" aria-hidden="true">
        <div><span></span><b></b></div>
        <i>RPM</i>
        <div><span></span><b></b></div>
      </div>
      <div class="pad-sides">
        <div role="group" aria-label="油門位置">油門
          <button data-gas="left">左側</button><button data-gas="right">右側</button>
        </div>
        <div role="group" aria-label="撥片位置">撥片
          <button data-shifts="left">左側</button><button data-shifts="split">分開</button><button data-shifts="right">右側</button>
        </div>
      </div>
      ${layoutLimits.map(([key,label,min,max,step])=>`<label>${label}
        <input type="range" aria-label="${label}" data-pad-size="${key}" min="${min}" max="${max}" step="${step}">
        <output></output></label>`).join('')}
      <small>即時套用至駕駛畫面，尺寸依安全區和儀表空間限制。</small>
      <button class="secondary" id="pad-reset">恢復預設配置</button>
    </div>
  </details>`
}

function applyLayout(){
  const controls=document.querySelector<HTMLElement>('#track .drive')
  const frame=document.querySelector('main')
  if(!controls||!frame||!probe)return
  const defaults=defaultLayout()
  const custom=layoutLimits.some(([key])=>layout[key]!==defaults[key])||
    layout.gas!==defaults.gas||layout.shifts!==defaults.shifts
  const {width:w,height:h}=frame.getBoundingClientRect()
  if(!w||!h)return
  const safe=getComputedStyle(probe)
  const x=parseFloat(safe.width),b=parseFloat(safe.height),t=parseFloat(safe.paddingTop)
  const box=controlGeometry(layout,w,h,x,b,t)
  controls.toggleAttribute('data-user-layout',custom)
  controls.dataset.gas=layout.gas
  controls.dataset.shifts=layout.shifts
  controls.toggleAttribute('data-narrow',box.bank<138)
  for(const [name,n] of Object.entries({x:box.inset,b:box.bottom,bank:box.bank,travel:box.travel,button:box.button,gap:box.gap})){
    if(custom)controls.style.setProperty('--'+name,n+'px')
    else controls.style.removeProperty('--'+name)
  }
  const preview=document.querySelector<HTMLElement>('.pad-preview')
  if(!preview)return
  for(const [name,n] of Object.entries({edge:box.inset/w,bank:box.bank/w,pad:box.travel/h,key:box.button/h,rise:box.bottom/h}))
    preview.style.setProperty('--'+name,(100*n)+'%')
  preview.querySelectorAll('div').forEach((zone,i)=>{
    const side=i?'right':'left',gas=layout.gas===side
    zone.classList.toggle('is-gas',gas)
    zone.querySelector('span')!.textContent=layout.shifts==='split'?(i?'＋ 固':'電 −'):
      layout.shifts===side?'− ＋':'電 固'
    zone.querySelector('b')!.textContent=gas?'油門':'煞車'
  })
}

export function bindLayout(){
  const panel=document.querySelector<HTMLElement>('.pad-settings')
  if(!panel)return
  // Measure the same safe-area CSS variables as the main HUD, even when
  // the driving section is hidden behind the garage. Observe just once.
  if(!probe){
    probe=document.createElement('div')
    probe.className='pad-insets'
    probe.setAttribute('aria-hidden','true')
    document.body.append(probe)
    if(typeof ResizeObserver!=='undefined'){
      observer=new ResizeObserver(applyLayout)
      observer.observe(document.querySelector('main')!)
      observer.observe(probe)
    }else window.addEventListener('resize',applyLayout)
  }
  const ranges=panel.querySelectorAll<HTMLInputElement>('[data-pad-size]')
  const buttons=panel.querySelectorAll<HTMLButtonElement>('[data-gas],[data-shifts]')
  function refresh(){
    for(const b of buttons)b.setAttribute('aria-pressed',String(
      b.dataset.gas===layout.gas||b.dataset.shifts===layout.shifts))
    for(const r of ranges){
      const n=layout[r.dataset.padSize as SizeKey]
      r.value=String(n)
      r.nextElementSibling!.textContent=n+'%'
    }
    applyLayout()
  }
  for(const b of buttons)b.onclick=()=>{
    if(b.dataset.gas)layout.gas=b.dataset.gas==='right'?'right':'left'
    if(b.dataset.shifts)layout.shifts=b.dataset.shifts==='left'?'left':b.dataset.shifts==='right'?'right':'split'
    refresh()
  }
  for(const r of ranges)r.oninput=()=>{
    layout[r.dataset.padSize as SizeKey]=Number(r.value)
    refresh()
  }
  panel.querySelector<HTMLButtonElement>('#pad-reset')!.onclick=()=>{Object.assign(layout,defaultLayout());refresh()}
  refresh()
}
