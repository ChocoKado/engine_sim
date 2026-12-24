import type {Simulation} from './sim.ts'
import type {RouteState} from './street.ts'
import type {TrackView} from './roadObjects.ts'

// An independent vanishing-point projection over the same skyline and trip clock.
export function dashboard(c:CanvasRenderingContext2D,s:Simulation,state:RouteState,view:TrackView,active:boolean){
  const lane=view.street?.lateral??0,d=s.distance,clock=view.clock??0
  const night=state.light==='night'||state.tunnel
  const wet=state.sky!=='clear',shift=Math.round((.5-lane)*158)
  const vanishing=240+Math.round(7*Math.sin(d/85)),horizon=68+Math.round(state.grade*.7+s.pitch*100)
  const box=(col:string,x:number,y:number,w:number,h=1)=>{
    c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),h)
  }
  const ink='#080b16'
  const line=(col:string,x:number,y:number,u:number,v:number,width=1)=>{
    const len=Math.ceil(Math.hypot(u-x,v-y))
    for(let i=0;i<=len;i++)box(col,x+(u-x)*i/len,y+(v-y)*i/len,width,width)
  }
  const center=(depth:number)=>vanishing+shift*depth
  for(let y=horizon;y<148;y++){
    const z=(y-horizon)/70,x=center(z),w=177*z,world=d+8/(z+.001)
    box(night?'#171629':'#5b5062',0,y,480)
    box((Math.floor(world/4)&1)?'#c65641':'#f5ddbc',x-w*1.13,y,w*2.26)
    box(night?wet?'#202f48':'#222537':wet?'#485367':'#343744',x-w,y,w*2)
    for(const edge of [-1,1])box('#c1c7c8',x+edge*w*.94,y,1+z*3)
    if(world%9<4)box('#ffdd92',x,y,1+z*4)
    if(wet&&world%1.8<.8)box('#e6faff29',x-w*.75,y,1.5*w)
  }
  for(const side of [-1,1]){
    for(let world=148-d%12;world>0;world-=12){
      const depth=8/world,x=center(depth)+side*191*depth,y=horizon+depth*70
      if(x<0||x>480)continue
      box('#161b35',x,y-depth*74,1+depth*4,Math.ceil(depth*74))
      box(night?'#ffe8a0':'#fff2df',x-(side===1?13:0)*depth,y-depth*74,1+depth*17,Math.ceil(depth*3))
      box('#f8864e',x,y-depth*15,2+depth*5,Math.ceil(depth*4))
    }
  }
  function tail(gap:number,side:number,color:string,brake:boolean){
    if(gap< -2||gap>180)return
    const z=8/(gap+8),x=Math.round(center(z)+(side-.5)*158*z),y=Math.round(horizon+70*z),w=38*z
    box(ink,x-w,y-23*z,w*2,Math.ceil(23*z))
    box(color,x-w*.72,y-36*z,w*1.44,Math.ceil(20*z))
    box('#182839',x-w*.64,y-34*z,w*1.28,Math.ceil(10*z))
    box(color,x-w,y-21*z,w*2,Math.ceil(14*z))
    box('#f2dfbd',x-7*z,y-14*z,14*z,Math.ceil(6*z))
    for(const dir of [-1,1]){
      box(brake?'#ff6948':'#d42346',x+dir*w*.69-9*z,y-20*z,18*z,Math.ceil(5*z))
      if(wet)box('#ff624855',x+dir*w*.69-6*z,y+2,12*z,Math.ceil(13*z))
    }
  }
  for(const a of view.street?.traffic??[])tail(a.position-d,a.lane,a.id%2?'#6179a4':'#ae9d79',a.braking)
  if(view.rival)tail(view.rival.delta,1,view.rival.ghost?'#56c9d1':'#ec7541',false)
  if(state.signalIn<145){
    const z=Math.min(2,12/(state.signalIn+5)),x=center(z)+48*z
    box(ink,x-17,44,35,12)
    for(let i=0;i<3;i++)box(state.signal===['red','amber','green'][i]?['#ff444e','#ffcb49','#62ffbf'][i]:'#383449',x-14+i*10,47,7,6)
  }
  if(wet){
    for(let j=0;j<58;j++)box('#cff0ff80',(j*71+clock*15)%480,(33*j+clock*43)%140,1,j%3+1)
    const a=Math.sin(clock*5)*.85
    for(const x of [130,320])line(ink,x,149,x+95*Math.sin(a),149-95*Math.cos(a),3)
  }
  // Windscreen surround, stitched dash, metal bezels and steering wheel.
  for(let y=0;y<150;y++){
    const edge=Math.max(16,78-y*.42)
    box(ink,0,y,edge);box(ink,480-edge,y,edge)
    box('#303448',edge-5,y,4);box('#303448',481-edge,y,4)
  }
  box(ink,0,0,480,23);box('#171f2a',0,114,480,102)
  box('#474b5c',0,114,480,3);box('#11141e',0,122,480,94)
  for(let i=0;i<480;i+=6)box('#cb8259',i,119,3)
  // Keep both instruments above the touch HUD and inside the paddle/tool columns.
  c.save()
  c.translate(48,-1)
  c.scale(.8,.8)
  function dial(x:number,ratio:number,label:string,value:string,units:string){
    for(let y=-26;y<=26;y++){
      const w=Math.round(Math.sqrt(676-y*y))
      box('#9c9ba6',x-w,124+y,2*w+1)
      if(w>3)box('#0c1220',x-w+2,124+y,2*w-3)
    }
    for(let i=0;i<=20;i++){
      const a=-3.84+i*.226
      box(i>=17?'#ff6845':'#e6d8b0',x+21*Math.cos(a),124+21*Math.sin(a),2,2)
    }
    c.textAlign='center';c.font='bold 6px monospace';c.fillStyle='#ccd7df';c.fillText(label,x,119)
    const angle=-3.84+Math.min(1,ratio)*4.52
    line('#ff6e3d',x,124,x+20*Math.cos(angle),124+20*Math.sin(angle),2)
    box('#fff4ba',x-2,123,5,4)
    c.fillStyle='#91f6d9';c.font='bold 8px monospace';c.fillText(value,x,135)
    c.font='bold 5px monospace';c.fillText(units,x,141)
  }
  dial(138,active?s.rpm/s.redline:0,'TACH',active?String(Math.round(s.rpm)):'0','RPM')
  dial(342,s.speed/320,'SPEED',String(Math.round(s.speed)),'KM/H')
  c.restore()
  for(let i=-108;i<=108;i++){
    const y=196-Math.sqrt(11664-i*i)
    box('#080c14',240+i,y,1,13);box('#515867',240+i,y+1,1,2);box('#272d39',240+i,y+4,1,7)
  }
  box('#ee7448',Math.round(237+Math.sin((view.street?.signal??0)*5)*14*(lane>.5?1:-1)),81,6,11)
  box('#070f18',219,96,42,22);box('#8af4d5',219,96,42,1)
  c.textAlign='center';c.fillStyle=s.electricOnly?'#9dfce6':'#ffc07f';c.font='bold 16px monospace'
  c.fillText(s.electricOnly?'EV':String(s.gear),240,113)
}
