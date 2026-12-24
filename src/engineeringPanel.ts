import {hasTurbo,type Induction,type Setup} from './data'
import {adjustments,tables,compressorEfficiency,value,type Engineering,type Dimension,type TableKey} from './engineering'
import './engineering.css'

const number=(n:number)=>String(Math.round(n*1000)/1000)
export function knobs(section:'core'|'air'|'pipe',e:Engineering|undefined,induction:Induction,rotor=false,gears=0){
  const keys:Dimension[]=[]
  let note='',extra=''
  if(section==='core'){
    keys.push('block','crank','crankWeight')
    if(!rotor)keys.push('piston','pistonWeight','rodWeight','rod','chamber','head','valves','duration','lift')
    keys.push('intake')
    note='鋁合金缸體較輕，散熱快。旋轉件減重能加快轉速變化，也降低超轉承受力。'
  }else if(section==='pipe'){
    keys.push('header','diameter','length')
    note='不等長歧管強化低轉脈動，等長歧管有利高轉流量。管長會改變共鳴。'
    extra='<h3>排氣歧管排列</h3><div class="switch">'+['等長','不等長'].map((label,i)=>
      `<button data-knob="unequalHeader" data-n="${i}" aria-pressed="${!!e?.unequalHeader===!!i}">${label}</button>`).join('')+'</div>'
  }else{
    if(induction==='na')return ''
    if(hasTurbo(induction)){
      keys.push('impeller','turbine','ar','spring')
      note='大葉輪及較高 A/R 有利高速流量，起壓較慢。彈簧設定為增壓控制下限，0 代表不限制。'
      extra='<div class="compressor" aria-label="壓縮機效率圖"></div>'
      if(gears)extra+='<h3>道路分檔增壓 · 目標比例</h3>'+Array.from({length:gears},(_,i)=>
        slider('gear'+i,(i+1)+' 檔',30,100,1,e?.gears?.[i]??100,'%')).join('')
    }
    if(['roots','screw','centrifugal','twincharge'].includes(induction)){
      keys.push('pulley')
      note+=' 速比越大，皮帶傳動損失與嘯聲越強。'
    }
    if(induction==='twincharge')keys.push('crossover')
  }
  const titles={core:'缸體與機件',air:'進氣與增壓',pipe:'排氣系統'}
  return '<section class="knobs"><h3>'+titles[section]+'</h3><p>'+note+'</p>'+keys.map(k=>{
    const [name,lo,hi,step,,options]=adjustments[k],n=value(e,k)
    const tip=k==='chamber'?'<p>楔型偏低轉，半球型偏高轉。提高壓縮比可縮小餘隙容積，爆震風險也會增加。</p>':
      k==='head'?'<p>SOHC 偏低轉，DOHC 偏高轉。VVT 會在低轉減少汽門重疊。加大持續角會讓怠速起伏加劇，揚程太高可能造成汽門浮動。</p>':''
    return typeof options==='string'?slider(k,name,lo,hi,step,n,options):
      '<h3>'+name+'</h3><div class="switch">'+options.map((s,i)=>
        `<button data-knob="${k}" data-n="${i}" aria-pressed="${i===n}">${s}</button>`).join('')+'</div>'+tip
  }).join('')+extra+'</section>'
}
function slider(key:string,name:string,min:number,max:number,step:number,n:number,unit:string){
  return `<label class="precision">${name}<input type="range" data-knob="${key}" min="${min}" max="${max}" step="${step}" value="${n}" aria-label="${name}"><output data-unit="${unit}">${number(n)} ${unit}</output></label>`
}
function efficiencyChart(e:Engineering|undefined,request:number){
  const flow=[.2,.4,.6,.8,1],bars=[2,1.5,1,.5]
  const target=Math.max(e?.spring??0,request)
  if(!bars.includes(target))bars.push(target)
  bars.sort((a,b)=>b-a)
  return '<h3>壓縮機效率 · 估計 %</h3><div class="islands"><span>bar</span>'+
    flow.map(f=>'<span>'+f*100+'%</span>').join('')+bars.map(b=>'<span class="'+(b===target?'target':'')+'">'+b.toFixed(2)+'</span>'+
    flow.map(f=>{
      const n=Math.round(compressorEfficiency(e??{},f,b)*100)
      return `<b class="${b===target?'target':''}" style="background:hsl(${(n-40)*4} 45% 26%)">${n}</b>`
    }).join('')).join('')+'</div><p>橫軸為轉速占紅線比例，綠色為高效率區。框線標示基礎目標增壓，未套用 ECU 與分檔限制。此圖為遊戲估算。</p>'
}
export function wireKnobs(container:HTMLElement,holder:{engineering?:Engineering;boost?:number},update:(drag?:boolean)=>void,gears=0){
  const chart=container.querySelector<HTMLElement>('.compressor')
  const boost=container.querySelector<HTMLInputElement>('#in-boost,[data-key="boost"]')
  const refresh=()=>{if(chart)chart.innerHTML=efficiencyChart(holder.engineering,boost?.valueAsNumber??holder.boost??.7)}
  refresh()
  if(chart)boost?.addEventListener('input',refresh)
  for(const node of container.querySelectorAll<HTMLInputElement|HTMLButtonElement>('[data-knob]')){
    const key=node.dataset.knob!
    function set(n:number){
      const e=holder.engineering??={}
      if(key==='unequalHeader')e.unequalHeader=!!n
      else if(key.startsWith('gear')){
        const list=e.gears??=Array(gears).fill(100)
        list[Number(key.slice(4))]=n
      }else{
        e[key as Dimension]=n
        if(['impeller','turbine','ar','spring'].includes(key))refresh()
      }
    }
    if(node instanceof HTMLButtonElement){
      node.onclick=()=>{
        set(Number(node.dataset.n))
        for(const b of node.parentElement!.children)b.setAttribute('aria-pressed',String(b===node))
        update()
      }
    }else{
      node.oninput=()=>{
        set(node.valueAsNumber)
        const out=node.nextElementSibling as HTMLOutputElement
        out.value=number(node.valueAsNumber)+' '+out.dataset.unit
        update(true)
      }
      node.onchange=()=>update()
    }
  }
}

// One selected cell and one large editor keep all 20 cells usable on phones.
export function showGrid(root:HTMLElement,draft:Setup,redline:number,update:(drag?:boolean)=>void,back:()=>void,career:boolean){
  let key:TableKey='fuel',active=19
  const render=()=>{
    const [name,lo,hi,base,unit]=tables[key]
    const locked=key==='boost'&&(!hasTurbo(draft.induction)||!draft.hardware?.controller)
    const data=draft.engineering?.maps?.[key]?.slice()??Array<number>(20).fill(base)
    const rev=(i:number)=>Math.round(redline*(1+Math.floor(i/5))/4)
    const load=(i:number)=>20*(i%5+1)
    const label=(i:number)=>rev(i)+' rpm · '+load(i)+'%'
    root.innerHTML=`<div class="grid-tools"><button id="backMap" class="secondary">‹ 基礎曲線</button>
      <strong>負載 × 轉速</strong></div>
      <div class="switch">${(Object.keys(tables) as TableKey[]).map(k=>`<button data-grid="${k}" aria-pressed="${k===key}">${tables[k][0]}</button>`).join('')}</div>
      ${locked?'<p>請先安裝渦輪與電子增壓控制器。</p>':`
      <div class="grid-tools"><span id="gridLabel"></span><output id="gridValue"></output></div>
      <div class="grid-edit"><button aria-label="降低" class="secondary">−</button><input type="range" min="${lo}" max="${hi}" aria-label="${name}修正"><button aria-label="增加" class="secondary">＋</button></div>
      <div class="map-grid"><span>rpm</span>${data.slice(0,5).map((_,i)=>'<span>'+load(i)+'%</span>').join('')}
      ${data.map((_,i)=>(i%5===0?'<span>'+rev(i)+'</span>':'')+`<button data-cell="${i}"></button>`).join('')}</div>
      <p>選取色塊，滑動或按 ± 微調。依轉速及負載雙線性插值。${key==='torque'?'限制引擎進氣量，電機獨立輸出。':key==='boost'?'按基礎曲線等比例縮放，受彈簧下限限制。':'加在原本四點曲線的修正值上。'}${career?'每張表 $120，重設免費。':''}</p>
      <button id="resetGrid" class="secondary">重設${name}表</button>`}`
    root.querySelector<HTMLButtonElement>('#backMap')!.onclick=back
    root.querySelectorAll<HTMLButtonElement>('[data-grid]').forEach(b=>b.onclick=()=>{
      key=b.dataset.grid as TableKey;render()
    })
    if(locked)return
    const edit=root.querySelector<HTMLInputElement>('.grid-edit input')!
    const cells=root.querySelectorAll<HTMLButtonElement>('[data-cell]')
    const display=()=>{
      cells.forEach((b,i)=>{
        const n=data[i]
        b.setAttribute('aria-pressed',String(i===active))
        b.setAttribute('aria-label',name+' '+label(i)+' '+n+unit)
        b.textContent=(n>0&&!base?'+':'')+n
        b.style.background='hsl('+(n>=base?164:18)+' 40% '+(16+Math.abs(n-base)*24/(hi-lo))+'%)'
      })
      edit.value=String(data[active])
      root.querySelector('#gridLabel')!.textContent=label(active)
      root.querySelector('#gridValue')!.textContent=data[active]+unit
    }
    cells.forEach((b,i)=>b.onclick=()=>{active=i;display()})
    const adjust=(n:number,drag=false)=>{
      data[active]=Math.max(lo,Math.min(hi,n))
      const e=draft.engineering??={}
      ;(e.maps??={})[key]=data.slice()
      display();update(drag)
    }
    edit.oninput=()=>adjust(edit.valueAsNumber,true)
    edit.onchange=()=>update()
    root.querySelectorAll<HTMLButtonElement>('.grid-edit button').forEach((b,i)=>b.onclick=()=>adjust(data[active]+(i?1:-1)))
    root.querySelector<HTMLButtonElement>('#resetGrid')!.onclick=()=>{
      delete draft.engineering?.maps?.[key];render();update()
    }
    display()
  }
  render()
}
