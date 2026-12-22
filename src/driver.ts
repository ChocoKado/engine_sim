import type {Gearbox,Mode} from './data.ts'

export const gearboxes: Record<Gearbox,{symbol:string; name:string; info:string}>={
  paddle:{symbol:'M',name:'撥片手自排',info:'雙踏板起步，按 − 或 ＋ 換檔。自動控制離合器並補油，退檔超轉時保留原檔。'},
  automatic:{symbol:'D',name:'自排',info:'自己控制油門與煞車，系統自動選檔。按撥片可接手換檔。'},
  manual:{symbol:'MT',name:'進階手排',info:'開放離合器、半離合、補油與起步熄火。強制退檔可能鎖死驅動輪或損壞引擎。'}
}

export const defaultGearbox:Gearbox='paddle'

// Keep the distance and clock compact on narrow landscape screens.
export function roadReadout(distance:number,seconds:number){
  const metres=Math.round(distance)
  const length=metres<10000?metres+' m':(metres/1000).toFixed(2)+' km'
  const whole=Math.floor(seconds+.005)
  const clock=seconds<599.995?seconds.toFixed(2)+' s':
    Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0')
  return length+' · '+clock
}

// Scripted acceleration and D both select their own gears. Only a scripted
// test takes the throttle and brake away from the driver.
export function driverInputs(box:Gearbox,mode:Mode,automaticTest:boolean,elapsed:number,gas:number,brake:number,clutch:number){
  const fullManual=!automaticTest && mode==='road' && box==='manual'
  return {
    fullManual,
    selectGears:!automaticTest && box!=='automatic',
    gas:automaticTest ? Number(elapsed>.38) : gas,
    brake:automaticTest || mode==='free' ? 0 : brake,
    clutch:fullManual ? clutch : 0
  }
}
export function shiftIntent(box:Gearbox,clutch:number){
  return {requireClutch:box==='manual'&&clutch<.8,force:box==='manual'&&clutch>=.8}
}

export function manualAdvice(speed:number,target:number,rpm:number,redline:number,clutch:number){
  if(clutch<.8)return clutch>.34?'半離合，緩慢接合並維持少量油門':''
  if(speed<1)return '離合器已踩到底，給油後向下滑動接合'
  const tip=target>redline?'先減速或升檔':Math.abs(target-rpm)<.08*redline?'轉速吻合':target>rpm?'補油 ↑':'收油 ↓'
  return '接合目標 '+Math.round(target)+' rpm　'+tip
}
