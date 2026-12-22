import type {Setup} from './data.ts'

// One upgraded specification per slot. Wear is stored on the car, so changing
// the tune or going back to a stock part cannot silently repair damage.
export const PARTS = {
  piston:{name:'活塞',upgrade:'鍛造活塞',price:1050,tip:'耐爆震與高溫，增加少量往復慣性。'},
  rod:{name:'連桿',upgrade:'H 型連桿',price:1150,tip:'降低高缸壓與強制退檔造成的斷裂風險，略增慣性。'},
  crank:{name:'曲軸',upgrade:'平衡曲軸',price:1550,tip:'承受高轉扭力，降低慣性，收油後掉轉更快。'},
  valves:{name:'汽門',upgrade:'強化彈簧',price:750,tip:'汽門浮動門檻提高 950 rpm。彈簧較硬，摩擦也較高。'},
  camshaft:{name:'凸輪軸',upgrade:'高揚程凸輪',price:820,tip:'增加高轉進氣量，犧牲低轉扭力，建議搭配強化彈簧。'},
  turbo:{name:'渦輪',upgrade:'滾珠軸承',price:1300,tip:'提早起壓，增加高壓耐久。尺寸可在進氣頁調整。'},
  controller:{name:'增壓控制器',upgrade:'電子控制',price:620,tip:'解鎖各轉速區間的增壓設定，改善中段起壓反應。'},
  intercooler:{name:'中冷器',upgrade:'大型前置',price:780,tip:'降低增壓進氣溫度及爆震，管路容積會稍微延後起壓。'},
  radiator:{name:'散熱器',upgrade:'雙排鋁水箱',price:550,tip:'高負載時加強散熱，降低熱衰退。'},
  injectors:{name:'噴油嘴',upgrade:'高流量',price:680,tip:'提高噴油量上限，高轉供油還會受到汽油泵限制。'},
  pump:{name:'汽油泵',upgrade:'高壓泵',price:480,tip:'增加供油壓力，高增壓時可搭配高流量噴油嘴。'}
} as const

export type Part = keyof typeof PARTS
export const partKeys = Object.keys(PARTS) as Part[]
export type Health = Record<Part,number>
export type MapKey = 'fuelMap'|'timingMap'|'boostMap'
export type Hardware = Partial<Record<Part,0|1>> & Partial<Record<MapKey,number[]>>
export const maps = {
  fuelMap:{name:'供油修正',unit:'%',min:-15,max:15,base:0},
  timingMap:{name:'點火修正',unit:'°',min:-6,max:6,base:0},
  boostMap:{name:'增壓比例',unit:'%',min:20,max:100,base:100}
} as const
export const mapKeys = Object.keys(maps) as MapKey[]
export function newHealth():Health {
  return {piston:1,rod:1,crank:1,valves:1,camshaft:1,turbo:1,controller:1,
    intercooler:1,radiator:1,injectors:1,pump:1}
}

export function condition(health:Health){
  let min=1
  for(const key of partKeys)min=Math.min(min,health[key])
  return min
}
const rotary = {
  piston:{name:'頂封片',upgrade:'強化頂封片',tip:'提高耐爆震及耐熱性，略增慣性。'},
  rod:{name:'轉子',upgrade:'強化轉子',tip:'可承受較高燃燒壓力及轉速，略增慣性。'},
  crank:{name:'偏心軸',upgrade:'平衡偏心軸',tip:'降低轉動慣性，增加高轉耐久。'},
  valves:{name:'側封片',upgrade:'耐熱側封片',tip:'提升高轉密封性與耐久，略增摩擦。'},
  camshaft:{name:'進氣埠',upgrade:'擴大進氣埠',tip:'進氣面積加大，高轉動力提升，低轉扭力略降。'}
} as const
export function partSpec(key:Part,rotor=false) {
  const part=PARTS[key]
  return rotor && key in rotary ? {...part,...rotary[key as keyof typeof rotary]} : part
}
export function diagnosis(health:Health,rotor=false){
  const low = condition(health)
  if(low>.7)return ''
  const key=partKeys.find(k=>health[k]===low)!
  const name=partSpec(key,rotor).name
  if(low>0)return name+'磨損 '+Math.round(low*100)+'%'
  if(rotor)return name+'損壞'
  switch(key){
    case 'piston':return '爆缸'
    case 'rod':return '斷連桿'
    case 'valves':return '汽門浮動受損'
    default:return name+'損壞'
  }
}

// Four knots, from zero rpm to the current rev limit. Fuel and ignition are
// offsets from the global settings. Boost is a fraction of the target ceiling.
export function mapValue(hw:Hardware|undefined,key:MapKey,rev:number) {
  const values=hw?.[key]
  if(!values)return maps[key].base
  const x=Math.max(0,Math.min(1,rev))*3
  const i=Math.min(2,Math.floor(x))
  return values[i]+(values[i+1]-values[i])*(x-i)
}
export function upgradeCost(before:Setup,after:Setup,owned:Set<string>) {
  const hw=after.hardware
  if(!hw)return 0
  let cost=0
  for(const k of partKeys){
    if(hw[k]!==undefined && hw[k]!==0 && hw[k]!==1)return Infinity
    if(hw[k]&&!owned.has(k))cost+=PARTS[k].price
  }
  for(const k of mapKeys){
    const curve=hw[k], {min,max,base}=maps[k]
    if(curve===undefined)continue
    if(!Array.isArray(curve)||curve.length!==4)return Infinity
    for(const n of curve)if(!Number.isInteger(n)||n<min||n>max)return Infinity
    if(curve.some(value=>value!==base) &&
       curve.some((v,i)=>v!==(before.hardware?.[k]?.[i]??base)))cost+=120
  }
  return cost
}
export function rememberParts(after:Setup,owned:Set<string>){
  for(const k of partKeys)if(after.hardware?.[k])owned.add(k)
}
