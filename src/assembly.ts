import {cars,parts} from './data'
import {current,profile} from './game'
import {drawBay} from './engineBay'

// Compose the installed parts from the same pixel drawings as the inspector.
// The build is committed before playback, so skipping or closing is safe.
export function showAssembly(modal:(title:string,html:string,actions:string)=>void){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const car=cars[profile.model],setup=current().setup
  const names=['底盤與支架',car.rotor?'轉子總成':'活塞與曲軸','進氣與冷卻','供油與排氣','裝配完成']
  modal('造車工房 · 組裝',`<div class="assembly">
    <canvas width="244" height="154" aria-label="動力總成組裝動畫"></canvas>
    <section><strong>${car.name}</strong><p>${car.code} · ${parts[setup.induction]}<br>${car.referenceHp} hp · ${car.referenceNm} Nm</p>
    <b></b><i></i></section>
  </div>`,'<button class="primary" id="finishAssembly">進入車庫</button>')
  const dialog=document.querySelector<HTMLDialogElement>('#sheet')!
  const canvas=dialog.querySelector('canvas')!,context=canvas.getContext('2d')!
  const label=dialog.querySelector('.assembly b')!,meter=dialog.querySelector<HTMLElement>('.assembly i')!
  function image(cut:boolean){
    const layer=document.createElement('canvas')
    layer.width=244;layer.height=154
    drawBay(layer,setup,cut?'piston':'intake')
    return layer
  }
  const open=image(true),sealed=image(false)
  const start=performance.now()
  dialog.querySelector<HTMLButtonElement>('#finishAssembly')!.onclick=()=>dialog.close()
  function tick(now:number){
    if(!canvas.isConnected||!dialog.open)return
    const t=Math.max(0,(now-start)/440)
    const stage=Math.min(4,Math.floor(t))
    label.textContent=String(stage+1).padStart(2,'0')+' / '+names[stage]
    meter.style.setProperty('--assembled',Math.min(100,t*25)+'%')
    context.fillStyle='#0b1021'
    context.fillRect(0,0,244,154)
    // Each subassembly slides in along a guide. Final frame exactly matches
    // the player's colour, cylinder layout, induction and installed hardware.
    function fit(layer:HTMLCanvasElement,x:number,y:number,w:number,h:number,
      step:number,dx:number,dy:number){
      if(t<step)return
      const left=Math.max(0,1-(t-step))**3
      context.drawImage(layer,x,y,w,h,x+Math.round(dx*left),y+Math.round(dy*left),w,h)
    }
    fit(sealed,0,0,43,154,0,-43,0)
    fit(sealed,196,0,48,154,0,48,0)
    fit(open,92,0,66,115,1,0,-115)
    fit(sealed,43,0,49,115,2,-62,0)
    fit(sealed,43,115,153,39,2,0,39)
    fit(sealed,158,0,38,115,3,48,0)
    fit(sealed,92,0,66,115,3,0,-115)
    if(t<5)requestAnimationFrame(tick)
    else dialog.close()
  }
  requestAnimationFrame(tick)
}
