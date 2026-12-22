import {cars,parts,type Drive,type Induction} from './data'
import {blueprint,layouts,ersPacks,assemble,buildPrice,design,displacementBounds,problem,rateDesign,type Layout,type ErsOption} from './projects'
import {profile,catalogue,money} from './game'
import {drawCar} from './cars'
import './studio.css'

type Modal=(title:string,html:string,actions:string)=>void
const field=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const choices=(key:string,items:string[],active:string,labels:Record<string,string>={})=>
  `<div class="build-choices" id="${key}">`+items.map(k=>
    `<button data-val="${k}" aria-pressed="${k===active}">${labels[k]??k}</button>`).join('')+'</div>'

export function showStudio(modal:Modal,done:()=>void){
  const b=blueprint(), fleet=catalogue().filter(c=>profile.garage[c.id].owned)
  let tab=0,frame=0,first=-1
  modal('造車工房',`<div id="studio">
    <div class="blueprint">
      <div id="carTitle"></div>
      <canvas width="196" height="64" id="buildPreview" aria-label="底盤預覽"></canvas>
      <div id="carTech"></div>
      <div id="envelope"></div>
      <div id="budget"></div>
    </div>
    <div class="draft">
      <div id="buildTabs" class="switch">
        <button>品牌與底盤</button><button>自製引擎</button><button>引擎移植</button>
      </div>
      <div id="buildFields"></div>
    </div>
  </div>`,'<button id="buildCancel">取消</button><button id="buildCommit" class="primary">組裝新車</button>')
  const commit=field<HTMLButtonElement>('buildCommit')
  const fields=field('buildFields')
  const preview=field<HTMLCanvasElement>('buildPreview').getContext('2d')!
  const tabs=[...field('buildTabs').querySelectorAll('button')]
  const price=()=>profile.career?'製造費 '+money(buildPrice(b))+' · 持有 '+money(profile.cash):'自由沙盒 · 免費組裝'
  function update(){
    const shell=cars[b.chassis]
    preview.clearRect(0,0,196,64)
    drawCar(preview,shell.sprite,0,0,shell.paint,0,profile.garage[b.chassis].look)
    field('carTitle').textContent=(b.brand+' '+b.name).trim()
    const issue=problem(b)
    commit.disabled=!!issue||profile.cash<buildPrice(b)
    field('budget').textContent=issue||(commit.disabled?'資金不足 · ':'')+price()
    field('budget').classList.toggle('over',commit.disabled)
    cancelAnimationFrame(frame)
    if(issue){field('envelope').textContent='';return}
    const car=design(b)
    field('carTech').textContent=[car.family,parts[car.stock.induction],...(car.ersKw?['ERS '+car.ersKw+'kW']:[]),b.mass+' kg',b.drive].join(' · ')
    frame=requestAnimationFrame(()=>{
      if(!commit.isConnected)return
      rateDesign(car)
      field('envelope').textContent=car.referenceHp+' hp  /  '+car.referenceNm+' Nm'
    })
  }
  const range=(key:'mass'|'area'|'cd'|'cc'|'compression'|'redline',name:string,min:number,max:number,step:number,unit:string)=>
    `<label class="build-range">${name}<input aria-label="${name}" type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${b[key]}"><output>${b[key]} ${unit}</output></label>`
  function rotate(key:'chassis'|'donor',dir:number){
    const i=fleet.findIndex(c=>c.id===b[key])
    const c=fleet[(i+dir+fleet.length)%fleet.length]
    b[key]=c.id
    if(key==='chassis')Object.assign(b,{mass:c.mass,cd:c.cd,area:c.area,drive:profile.garage[c.id].setup.drive})
    render()
  }
  function picker(key:'chassis'|'donor'){
    const c=cars[b[key]!]
    return `<div class="build-picker"><button aria-label="上一台${key==='chassis'?'底盤':'來源車'}" data-dir="-1">◀</button>
      <b>${c.name} ${c.series}</b><button aria-label="下一台${key==='chassis'?'底盤':'來源車'}" data-dir="1">▶</button></div>`
  }
  function orderRow(){
    const list=field('orderRow')
    list.innerHTML=b.order.map((n,i)=>`<button aria-pressed="${first===i}" aria-label="位置 ${i+1}，編號 ${n}">${n}</button>`).join('')
    list.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>{
      if(first<0)first=i
      else{
        const swap=b.order[i];b.order[i]=b.order[first];b.order[first]=swap
        first=-1
      }
      orderRow();update()
    })
  }
  function render(){
    const y=fields.scrollTop
    tabs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===tab)))
    if(tab===0){
      fields.innerHTML=`<div class="identity">
        <label>自創品牌<input id="makerName" maxlength="14" autocomplete="off"></label>
        <label>車型名稱<input id="modelName" maxlength="14" autocomplete="off"></label>
        </div>
        <h3>底盤原型</h3>${picker('chassis')}
        ${choices('layoutDrive',['FWD','RWD','AWD'],b.drive,{FWD:'前驅 FWD',RWD:'後驅 RWD',AWD:'四驅 AWD'})}
        ${range('mass','車重',500,2600,1,'kg')}
        ${range('cd','風阻',.2,1.1,.01,'Cd')}
        ${range('area','迎風面積',1.2,3,.01,'m²')}
        <p>沿用原型的車身與齒比。組裝會新增車輛，原車保留。試玩進度在重新整理時重置。</p>`
      for(const key of ['brand','name'] as const){
        const el=field<HTMLInputElement>(key==='brand'?'makerName':'modelName')
        el.value=b[key]
        el.oninput=()=>{b[key]=el.value;update()}
      }
    }else if(tab===1){
      const [min,max]=displacementBounds(b.layout)
      fields.innerHTML=`${choices('engineLayout',Object.keys(layouts),b.layout,{H4:'對臥 4',H6:'對臥 6','2R':'雙轉子','3R':'三轉子'})}
        ${range('cc','排氣量',min,max,10,'cc')}
        ${range('compression','壓縮比',7,14,.1,'∶ 1')}
        ${range('redline','紅線',5000,19000,100,'rpm')}
        <h3>點火順序 <small>依序點兩個編號交換</small></h3><div id="orderRow"></div>
        <h3>電能回收系統 · ERS</h3>${choices('buildErs',['0','60','120'],String(b.ers??0),{'0':ersPacks[0].name,'60':ersPacks[60].name,'120':ersPacks[120].name})}
        <h3>進氣方式</h3>${choices('buildInlet',Object.keys(parts),b.induction,parts)}
        <p>更換引擎形式會重設點火順序與排氣量。選配 KERS / ERS 後可透過煞車與收油回充電池。改裝工房可進一步調整。</p>`
      orderRow()
    }else{
      const c=cars[b.donor!], setup=profile.garage[c.id].setup
      fields.innerHTML=`<h3>選擇引擎來源車</h3>${picker('donor')}
        <div class="donor"><canvas id="donorImage" width="196" height="64"></canvas><div>
        <strong>${c.code} · ${c.family}</strong><br>${parts[setup.induction]}${c.ersKw?' · ERS '+c.ersKw+' kW':''}<br>壓縮比 ${setup.compression} ∶ 1</div></div>
        <p>移植來源車目前的引擎與改裝配置，搭配你選的底盤和變速箱。來源車保留，組裝後零件耐久從 100% 開始。</p>`
      drawCar(field<HTMLCanvasElement>('donorImage').getContext('2d')!,c.sprite,0,0,c.paint,0,profile.garage[c.id].look)
    }
    fields.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(btn=>{
      btn.onclick=()=>rotate(tab===0?'chassis':'donor',Number(btn.dataset.dir))
    })
    fields.querySelectorAll<HTMLButtonElement>('[data-val]').forEach(btn=>btn.onclick=()=>{
      const k=btn.dataset.val!
      switch(btn.parentElement!.id){
        case 'engineLayout':
          if(k!==b.layout){
            b.layout=k as Layout; b.order=[...layouts[b.layout]]
            b.cc=b.order.length*(b.layout.endsWith('R')?650:500)
            first=-1
          }
          break
        case 'layoutDrive': b.drive=k as Drive; break
        case 'buildInlet': b.induction=k as Induction; break
        case 'buildErs': b.ers=Number(k) as ErsOption; break
      }
      render()
    })
    fields.querySelectorAll<HTMLInputElement>('input[type=range]').forEach(el=>el.oninput=()=>{
      const key=el.dataset.key as 'mass'|'cd'|'area'|'cc'|'redline'|'compression'
      b[key]=el.valueAsNumber
      const out=el.nextElementSibling!
      out.textContent=el.value+' '+out.textContent!.split(' ').slice(1).join(' ')
      update()
    })
    fields.scrollTop=y
    update()
  }
  tabs.forEach((btn,i)=>btn.onclick=()=>{
    if(i===2&&b.donor===null)b.donor=fleet.find(c=>c.id!==b.chassis)?.id??b.chassis
    if(i===1)b.donor=null
    fields.scrollTop=0;tab=i;render()
  })
  field('buildCancel').onclick=()=>field<HTMLDialogElement>('sheet').close()
  commit.onclick=()=>{
    try{ assemble(b) }
    catch(error){field('budget').textContent=(error as Error).message;return}
    done()
  }
  render()
}
