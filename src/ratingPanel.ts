import {rating,labels,maxima,type Rating} from './rating'
import type {Car,Setup} from './data'
import {previewPull} from './dyno'
import './rating.css'

const delta=(a:number,b:number)=>'<b class="'+(b>a?'more':b<a?'less':'')+'">'+(b>a?'+':'')+(b-a)+'</b>'
export function ratingPanel(car:Car,installed:Setup){
  const before=rating(car,installed),base=rating(car,car.stock)
  const btn=document.createElement('button'),panel=document.createElement('section')
  const actions=document.getElementById('actions')!
  btn.id='points';btn.type='button';btn.setAttribute('aria-label','性能評分明細')
  panel.id='breakdown'
  panel.hidden=true
  actions.prepend(btn,panel)
  function toggle(){
    panel.hidden=!panel.hidden;btn.setAttribute('aria-expanded',String(!panel.hidden))
  }
  btn.onclick=toggle
  let previous=before,last=0,configuration=JSON.stringify(installed)
  let key='',pull:ReturnType<typeof previewPull>|undefined
  function paint(next:Rating,setup:Setup){
    const state=JSON.stringify(setup)
    if(state!==configuration)last=next.total-previous.total
    configuration=state
    previous=next
    btn.innerHTML='<span>性能 '+next.rank+' · '+before.total+' → '+next.total+'</span>'+delta(before.total,next.total)+'<span> ▴</span>'
    panel.innerHTML='<div class="points-head"><b>試裝評分 · '+next.total+' / 1,000</b><button>收起</button></div>'+
      '<div class="point-row"><span>評估項目</span><span>現裝</span><span>試裝</span><span>變化</span></div>'+
      labels.map((label,i)=>'<div class="point-row"><span>'+label+' / '+maxima[i]+'</span><span>'+before.values[i]+'</span><span>'+next.values[i]+'</span>'+delta(before.values[i],next.values[i])+'</div>').join('')+
      '<div>上次變更 '+delta(0,last)+'　相對原廠 '+delta(base.total,next.total)+'</div>'+
      '<p>離合器承載為峰值扭力的 '+next.margin.toFixed(2)+' 倍。'+(next.margin<1?'扭力超出承載，建議先強化離合器。':
      next.excess>.12?'起步有打滑風險，可換高性能街胎或調低一檔增壓。':'預估乾地起步抓地充足。')+
      ' 各分項獨立取整，純外觀改動不計分。</p>'
    panel.querySelector('button')!.onclick=toggle
  }
  return (setup:Setup,measured?:ReturnType<typeof previewPull>)=>{
    const fingerprint=JSON.stringify({...setup,ratios:undefined,finalDrive:undefined})
    if(measured||fingerprint!==key)pull=measured??previewPull(car.id,setup)
    key=fingerprint
    paint(rating(car,setup,pull),setup)
  }
}
