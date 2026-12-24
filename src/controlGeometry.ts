export const layoutLimits=[
  ['width','踏板寬度',75,125,5],
  ['travel','踏板高度',75,125,5],
  ['buttons','按鍵高度',85,125,5],
  ['inset','左右內縮',0,5,1],
  ['rise','整組上移',0,8,1]
] as const
export type SizeKey=typeof layoutLimits[number][0]
export type ControlLayout=Record<SizeKey,number>&{gas:'left'|'right';shifts:'left'|'split'|'right'}
export function defaultLayout():ControlLayout{
  return {width:100,travel:100,buttons:100,inset:0,rise:0,gas:'right',shifts:'left'}
}
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))

// Compute actual hit boxes. Scaling only the illustration would change the
// relationship between finger movement and the vertical pedal percentage.
export function controlGeometry(user:ControlLayout,w:number,h:number,x:number,b:number,t:number){
  const portrait=h>=w
  const gap=portrait?h*.01:clamp(h*.016,5,15)
  // The Formula wheel occupies 50% of the screen. Allow room for a pair
  // of paddles or brake + clutch even with both display cutouts present.
  const bankLimit=(portrait?w*.5-gap*.5:w*.25-4)
  const available=Math.max(0,bankLimit-x)
  const minimum=Math.min(available,88+gap)
  const inset=x+clamp(user.inset*.01*w,0,available-minimum)
  const baseWidth=portrait?w*.45:h<=340?w*.2:w/h>=2.5?w*.17:Math.min(w*.203,h*.37)
  const bank=clamp(baseWidth*user.width*.01,minimum,bankLimit-inset)

  // Keep the upper row below the road and lane controls, the cutaway
  // service prompt, and the live dyno graph, also in a short browser tab.
  const routeTop=t+(h<=340?38:clamp(h*.11,45,60))
  const graph=Math.min(w*.23,250)*162/420
  const top=portrait?h*.71-b:Math.max(routeTop+Math.max(44,graph),h*.22+40)+6
  const room=h-top-b-gap
  const baseButton=portrait?clamp(h*.065,40,68):h<=340?38:clamp(h*.11,42,78)
  const button=clamp(baseButton*user.buttons*.01,38,Math.max(38,room-80))
  const rise=clamp(h*user.rise*.01,0,Math.max(0,room-button-80))
  const bottom=b+rise
  const travel=clamp((portrait?h*.20:Math.min(h*.36,240))*user.travel*.01,80,Math.max(50,room-button-rise))
  return {inset,bank,bottom,travel,button,gap,top}
}
