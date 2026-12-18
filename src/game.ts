import {cars,Simulation,type Mode,type Induction,type Setup} from './sim'

export const parts:Record<Induction,string>={
  na:'自然進氣',turbo:'單渦輪',twin:'並聯雙渦輪',sequential:'序列雙渦輪',
  roots:'Roots 機增',screw:'雙螺桿機增',centrifugal:'離心式機增',compound:'複合渦輪',twincharge:'渦輪＋機增'
}
export const family=['I4','I6','V8']
export const series=['AP1','A80','S550']
export const price=[0,12500,16500]
export const money=(n:number)=>'$'+n.toLocaleString('en-US')
export const litres=(setup:Setup,i:number)=> (Math.PI*setup.bore**2*setup.stroke*cars[i].cylinders/4e6).toFixed(2)
export type Pull={hp:number,nm:number,rpm:number,points:number[][],name:string}
export type Sprint={t100:number,t200:number,t400:number,name:string}
const entry=(i:number,career:boolean)=>({
  owned:!career||!i,setup:{...cars[i].stock,damage:career},wear:0,temp:85,
  pulls:[] as Pull[],runs:[] as Sprint[],parts:new Set<Induction>([cars[i].stock.induction,'na'])
})
const fresh=(career:boolean)=>({career,model:career?0:1,cash:5500,garage:cars.map((_,i)=>entry(i,career))})
export const profiles=[fresh(false),fresh(true)]
export let profile=profiles[0]
export const current=()=>profile.garage[profile.model]
export const tuneName=()=> parts[current().setup.induction]+' · '+litres(current().setup,profile.model)+' L'
export const setProfile=(career:boolean)=>profile=profiles[+career]
export function newMotor(){
  const car=current()
  const s=new Simulation(profile.model,car.setup)
  s.wear=car.wear; s.temp=car.temp
  return s
}
export function quote(s:Setup){
  if(!profile.career)return 0
  const upgrade=!current().parts.has(s.induction)?(['compound','twincharge','sequential'].includes(s.induction)?3400:2000):0
  let tune=0
  for(const key of ['bore','stroke','compression','size','exhaust','cam','fuel','timing','boost'] as const)
    if(s[key]!==current().setup[key]&&s[key]!==cars[profile.model].stock[key])tune+=['bore','stroke','compression'].includes(key)?700:180
  return upgrade+tune
}
export function reward(mode:Mode) {
  if(!profile.career)return ''
  const payout=mode==='road'?3200:1200
  profile.cash+=payout
  return '　+'+money(payout)
}
export function chart(canvas:HTMLCanvasElement,cur:Pull,previous?:Pull){
  const c=canvas.getContext('2d')!
  const max=Math.ceil(Math.max(cur.hp,cur.nm,previous?.hp||0,previous?.nm||0)/100)*100
  const limit=Math.ceil(cars[profile.model].redline/1000)*1000
  const x=(rpm:number)=>70+rpm/limit*665, y=(v:number)=>288-v/max*250
  c.fillStyle='#131723';c.fillRect(0,0,770,350)
  c.font='20px monospace';c.textAlign='right'
  for(let j=0;j<5;j++){
    c.fillStyle='#414858';c.fillRect(70,y(max*j/4),665,1)
    c.fillStyle='#abb3c8';c.fillText(String(max*j/4),61,y(max*j/4)+6)
  }
  c.textAlign='center'
  for(let i=0;i<=limit;i+=2000)c.fillText(String(i),x(i),324)
  function line(p:Pull,column:number,color:string){
    c.strokeStyle=color;c.lineWidth=4;c.beginPath()
    for(const pt of p.points)c.lineTo(x(pt[0]),y(pt[column]))
    c.stroke()
  }
  if(previous){c.setLineDash([9,9]);line(previous,1,'#bc7359');line(previous,2,'#518886');c.setLineDash([])}
  line(cur,1,'#ff794d');line(cur,2,'#7ce6ce')
}
