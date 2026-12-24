// Test routes. Layers use whole reference pixels and wrap independently.
// World movement follows distance, so braking, pausing and resets stay in sync.
type Pen = CanvasRenderingContext2D
const view = 480, height = 216

export const roads={
  bay:     {name:'港灣高架',grip:1,   air:1},
  pass:    {name:'青嶺林道',grip:.91, air:.89},
  circuit: {name:'國際賽道',grip:1.1, air:1}
}
export const routes={
  ...roads,
  city:    {name:'霓虹市區',grip:.96,air:1},
  coast:   {name:'海岸公路',grip:.98,air:1.02},
  tunnel:  {name:'山岳隧道',grip:1,air:.96},
  runway:  {name:'機場跑道',grip:1.04,air:1},
  drag:    {name:'直線賽道',grip:1.16,air:1}
}
export const lights={day:'白天',dusk:'黃昏',night:'夜晚'}
export const skies={
  clear:{name:'晴朗',grip:1},
  rain: {name:'降雨',grip:.73},
  snow: {name:'降雪',grip:.46}
}
export type Road={road:keyof typeof routes,light:keyof typeof lights,sky:keyof typeof skies,tour?:boolean,dynamic?:boolean,traffic?:boolean}
export const originalRoad:Readonly<Road>={road:'bay',light:'dusk',sky:'clear',tour:false,dynamic:false,traffic:true}
export function surface({road,sky}:Road){
  return {grip:routes[road].grip*skies[road==='tunnel'?'clear':sky].grip,air:routes[road].air}
}
export const routeSettings={
  ...originalRoad,
  get grip():number{return surface(this).grip},
  get air():number{return routes[this.road].air},
  get name():string{return [routes[this.road].name,lights[this.light],skies[this.sky].name].join(' · ')+(this.tour?' · 環線':'')+(this.dynamic?' · 動態':'')}
}

// One shared, seekable timeline for physics, sound, signage and the HUD.
// Starting at a different road rotates the ring without changing the odometer.
const ring:Road['road'][]=['bay','city','coast','pass','tunnel','runway','circuit','drag']
const sunlight:Road['light'][]=['day','dusk','night']
const weather:Road['sky'][]=['clear','rain','snow']
const sector=600, fuelOffset=404
export const crossingOffset=199
const stops=(road:Road['road'])=>road==='bay'||road==='pass'||road==='city'||road==='coast'
export function routeState(distance:number,elapsed:number,options:Road=routeSettings){
  const d=Math.max(0,distance),clock=Math.max(0,elapsed)
  const index=ring.indexOf(options.road)+Math.floor(d/sector)
  const at=(ahead:number)=>options.tour?ring[(index+ahead)%ring.length]:options.road
  const road=at(0),local=d%sector,tunnel=road==='tunnel'
  const light=options.dynamic?sunlight[(sunlight.indexOf(options.light)+Math.floor(clock/65))%3]:options.light
  const sky=tunnel?'clear':options.dynamic?weather[(weather.indexOf(options.sky)+Math.floor(clock/107))%3]:options.sky
  const phase=2*Math.PI*local/sector
  // Vertical curves meet every boundary at zero slope. The net rise over a lap is zero.
  const grade=road==='pass'?4.5*Math.sin(phase*3)+1.5*Math.sin(phase*6):
    road==='coast'?2.4*Math.sin(phase):road==='bay'&&options.tour?3*Math.sin(phase):0
  function upcoming(offset:number,has:(which:Road['road'])=>boolean){
    for(let k=0;k<=ring.length;k++){
      const remaining=offset-local+k*sector
      if(remaining>=0&&has(at(k)))return remaining
      if(!options.tour&&!has(road))break
    }
    return Infinity
  }
  const signalIn=upcoming(crossingOffset,r=>r==='city'),cycle=clock%21
  const signal=cycle<9?'green':cycle<12?'amber':'red'
  const station=stops(road)&&Math.abs(local-fuelOffset)<=25
  return {road,light,sky,tunnel,grade,name:routes[road].name,
    ...surface({road,light,sky}),local,next:at(1),station,
    serviceIn:station?0:upcoming(fuelOffset,stops),signalIn,signal}
}

function layer(width:number, rows:number, seed:number) {
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=rows
  const pen=canvas.getContext('2d')!
  pen.imageSmoothingEnabled=false
  const random=(n:number)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return Math.floor(seed/4294967296*n)
  }
  function box(color:string,x:number,y:number,w=1,h=1){
    pen.fillStyle=color
    pen.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
  }
  function line(color:string,x:number,y:number,u:number,v:number,w=1,h=1){
    const n=Math.max(Math.abs(u-x),Math.abs(v-y),1)
    for(let i=0;i<=n;i++)box(color,x+(u-x)*i/n,y+(v-y)*i/n,w,h)
  }
  function ellipse(color:string,x:number,y:number,rx:number,ry=rx){
    for(let i=-ry;i<=ry;i++){
      const r=Math.round(rx*Math.sqrt(1-(i/(ry+.2))**2))
      box(color,x-r,y+i,2*r+1)
    }
  }
  return {canvas,box,line,ellipse,random}
}

function dusk(){
  const {canvas,box,random,ellipse}=layer(view,height,738)
  const bands=['#443875','#564084','#6a498f','#815399','#9a5c9d','#b1649d',
    '#c66b9b','#dc7495','#eb7c8c','#f68784','#fe947e','#ffa575','#ffb677',
    '#ffc782','#ffcf8c','#ffd693']
  bands.forEach((c,i)=>{
    const y=i*5
    box(c,0,y,view,5)
    if(i)for(let j=0;j<45;j++)box(c,random(view),y-1,1+random(13))
  })
  for(let i=0;i<64;i++)box('#fff2cd80',random(view),random(29))
  // The sun breaks through bands of sea mist. Halo rings are baked once.
  for(let r=105;r>20;r-=5)ellipse('#ffae5c17',385,54,r,Math.round(r*.91))
  for(let i=0;i<22;i++){
    const x=random(view),y=10+random(43),w=10+random(51)
    const c=y<30?'#a95e99':'#f09196'
    box(c,x,y,w)
    for(let j=0;j<6;j++){
      const k=x+random(w),e=1+random(w/3)
      box(c,k,y-random(2),e,2)
      box('#ffb584a0',k,y+1,e)
    }
    box('#ffd1939a',x-5,y+3,3+random(w))
  }
  ellipse('#ffda7e',385,54,24)
  ellipse('#fff2b5',385,54,22)
  ellipse('#fffacf',385,51,19)
  for(let i=0;i<6;i++)box('#ffb064',359,52+i*4,53,1+Math.floor(i/2))
  box('#ffdd8d',342,52,70)
  box('#ffd68e',372,58,61)
  box('#ffbc70',351,64,66)
  // Violet mountain chains with a snow-covered volcanic cone.
  for(let x=0;x<view;x++){
    const base=67+Math.sin(x/23)*4+Math.sin(x/8)*2+random(2)
    const slope=Math.abs(x-217)
    const edge=41+Math.max(0,slope-5)*.47+random(2)
    const top=Math.round(Math.min(edge,base))
    box('#c97992',x,top,1,82-top)
    if(edge<base){
      box(x>216?'#ed938e':'#ad6c93',x,top,1,81-top)
      if(top<47+random(4)){
        const snow=Math.max(1,48+random(4)-top)
        box(x>216?'#ffe1ad':'#efb0b3',x,top,1,snow)
      }
      if(x>218 && (x%5===0 || x%7===0))box('#ce8095',x,top+2,1,2+random(5))
    }
    const ridge=68+Math.sin(x/24)*4+Math.sin(x/7)*1.4+random(2)
    box('#925e8b',x,ridge,1,17)
  }
  return canvas
}

function atmosphere({road,light,sky}:Road){
  if(light==='dusk' && sky==='clear')return dusk()
  const {canvas,box,random,ellipse}=layer(view,95,413)
  const dark=light==='night',storm=sky!=='clear'
  const band=storm?
    dark?['#090f23','#12172e','#1b2440','#29304c','#38405c','#55506a','#5c6281','#7d8196']:
    light==='dusk'?['#463b5d','#58476a','#705577','#8f6584','#a97c88','#c18c8e','#de9c90','#f0b095']:
    ['#516085','#586f91','#677e9c','#8297b4','#98abc1','#abbfce','#bbd0df','#dfedfa']:
    dark?['#0e1031','#131843','#1c2253','#252963','#353272','#504284','#775595','#ac77ab']:
    ['#3881ca','#3f9ddc','#56b3ef','#6fc9f8','#8ddafa','#a9e7fc','#c6f2ff','#e9f9ff']
  band.forEach((c,i)=>{
    box(c,0,i*11,view,12)
    if(i)for(let j=0;j<42;j++)box(c,random(view),i*11-random(3),1+random(16),3)
  })
  const sunX=road==='pass'?282:road==='circuit'?210:365
  const sunY=road==='pass'?27:43
  if(!storm){
    if(dark)for(let i=0;i<245;i++){
      const x=random(view),y=random(66)
      if(!random(16)){
        box('#a1d7ff55',x-1,y,3)
        box('#a1d7ff55',x,y-1,1,3)
      }
      box(random(3)?'#cde9ff80':'#fff9db',x,y)
    }
    const x=sunX,y=sunY,r=dark?15:12
    for(let i=60;i>r;i-=4)ellipse(dark?'#99bdff12':'#ffecd41a',x,y,i)
    ellipse(dark?'#d9efff':'#ffeda0',x,y,r)
    ellipse('#fffef0',x+1,y-1,r-2)
    if(dark)for(const [u,v,s] of [[-4,-6,3],[6,8,2],[-8,4,2],[7,-7,1]])
      ellipse('#d4e5f3',x+u,y+v,s)
  }
  const cloud=storm?'#18274230':dark?'#7762acaa':'#f7fdff'
  for(let i=0;i<(storm?28:13);i++){
    const x=random(view+60)-50,y=8+random(storm?47:59),w=14+random(84)
    if(!storm && x<sunX+20 && x+w>sunX-20 && y>sunY-18 && y<sunY+16)continue
    for(let k=0;k<9;k++){
      const h=1+random(storm?6:12),u=x+random(w),r=4+random(13)
      box(cloud,u,y-h,r,h)
      box(cloud,u+2,y-h-2,r-4,2)
    }
    box(storm?'#acbccb35':dark?'#c28cb3':'#acd4ea',x,y,w+6,2)
    box(storm?'#6884a635':dark?'#9b7798':'#e7f5fe',x-7,y+4,random(w))
  }
  return canvas
}

function waterfront(){
  const width=960
  const {canvas,box,random}=layer(width,92,302)
  for(let x=0;x<width;){
    const w=3+random(11),y=57+random(18)+(x>344&&x<416?7:0)
    const color=['#98618d','#a06490','#b16e8c'][random(3)]
    box(color,x,y,w,84-y)
    box('#efa486',x+w-1,y,1,82-y)
    if(!random(2))box(color,x+1,y-3,Math.floor(w*.65),4)
    for(let j=y+2;j<80;j+=3)if(!random(3))box('#ffd58a',x+1,j,w-2)
    x+=w+random(3)
  }
  // Waterfront skyline and thin, broken reflections.
  for(let x=0;x<width;){
    const w=4+random(13)
    const y=64+random(13)
    box('#724f80',x,y,w,83-y)
    if(!random(4))box('#664c79',x+1,y-random(13),1,15)
    for(let j=y+1;j<81;j+=3)for(let k=x+2;k<x+w-1;k+=3){
      if(!random(3))box(random(3)?'#fda48c':'#f9cb88',k,j,2)
    }
    x+=w+1
  }
  box('#5d4772',0,81,width,2)
  box('#c77f97',0,83,width)
  box('#746394',0,84,width,8)
  for(let x=0;x<width;x+=3){
    const light=['#ffa784','#acd3e1','#ffb79c','#be8ec1'][random(4)]
    if(!random(4)){
      box(light,x,81,2)
      for(let i=0;i<4;i++)box(light,x+random(3),84+random(7),1+random(4))
    }
    box('#4e5587',x,84+random(8),2+random(6))
  }
  return canvas
}

function metropolis(){
  const {canvas,box,line,ellipse,random}=layer(1280,93,184)
  const lamps:[number,number][]=[]
  function beacon(x:number,y:number){
    lamps.push([x,y])
    box('#ff5470',x,y,2)
  }
  function tower(x:number,y:number,w:number,style=0){
    const side=Math.max(3,Math.round(w*.22)),end=x+w
    const ink=['#372f5b','#302f57','#493862','#47365d'][style]
    const hot=x<385 || x>920
    box(ink,x,y,w,90-y)
    box('#201f42',x+1,y+2,w-2,88-y)
    box('#65507d',x,y,w)
    box('#e38687',hot?end-1:x,y,1,89-y)
    box(ink,x+3,y-2,w-7,2)
    if(!random(3)){
      box(ink,x+3,y-8,1,9)
      beacon(x+3,y-9)
    }
    for(let j=y+4;j<88;j+=4){
      box('#42385f',x+1,j,w-2)
      for(let i=x+2;i<end-side-1;i+=4){
        const c=['#ffa68b','#edbf87','#9875a2','#81bbc8','#4b527f'][random(5)]
        if(random(3))box(c,i,j-2,2,1+random(2))
      }
      if(style===1||style===3)box('#9081b066',x+2,j,w-4)
    }
    box(ink,end-side,y+1,side-1,89-y)
    for(let i=end-side+1;i<end-1;i+=3)box('#8f6379',i,y+2,1,86-y)
    if(style===2)box('#ffba75',x+2,y+3,w-5)
    if(style===3)box('#6be4ed',x+2,y+3,1,84-y)
    for(let i=2;i<w-2;i+=6)box('#ffde9a',x+i,86,2)
  }
  function mast(x:number,y:number){
    const foot=87
    line('#453455',x,y,x-12,foot,2)
    line('#3c305a',x,y,x+12,foot,2)
    for(let j=0;j<8;j++){
      const a=y+Math.round((foot-y)*j/8), b=y+Math.round((foot-y)*(j+1)/8)
      const r=1+Math.round(12*j/8)
      line('#78405b',x-r,a,x+r,b)
      line('#b45561',x+r,a,x-r,b)
      box(j%2?'#ffe1a8':'#cf5a5c',x-r,a,r*2+1,2)
      box('#56345b',x-r,a+2,r*2+1)
    }
    box('#854162',x,y-17,2,17)
    for(let j=0;j<4;j++)box('#ffe5b3',x,y-15+j*4,2,2)
    box('#573054',x-5,y-2,12,5)
    box('#ff9f72',x-5,y-1,12,2)
    box('#ffffbd',x-3,y,7)
    beacon(x,y-18)
  }
  function sign(x:number,y:number,color:string){
    // Tiny vertical sign spelling ミナト, built from individual glass tubes.
    box('#16152e',x-1,y-1,11,27)
    box(color,x,y,9,25)
    box('#342141',x+1,y+1,7,23)
    for(let i=0;i<3;i++){
      box(color,x+2,y+2+i*2,3)
      box(color,x+5,y+3+i*2,2)
    }
    box(color,x+2,y+11,5)
    box(color,x+4,y+9,1,5)
    box(color,x+3,y+14)
    box(color,x+3,y+17,1,6)
    box(color,x+4,y+19,2)
    box(color,x+5,y+20,2)
  }
  tower(0,53,21,0); tower(18,33,26,2); tower(46,44,17,3)
  tower(65,58,18,1); mast(100,34)
  tower(117,52,19); tower(135,65,14,3)
  tower(170,73,16,1); tower(239,75,18); tower(264,68,12,2)
  tower(277,58,17,1); tower(294,70,20,2);tower(321,72,16)
  tower(413,68,17); tower(432,45,29,1); tower(463,58,24,3)
  sign(39,47,'#ff7393'); sign(436,53,'#79f3e1')
  for(let x=493;x<1260;){
    const w=12+random(21)
    if(x<608||x>850){
      const y=27+random(46)
      tower(x,y,w,random(4))
      if(y<50&&!random(4))sign(x-4,y+6,'#ffd386')
    }
    x+=w+random(8)
  }
  // A second district features a suspension bridge over open water.
  for(let j=0;j<=260;j++){
    const t=(j%130)/130,y=38+34*4*t*(1-t)
    box('#4f4268',600+j,y,1,2)
    if(j%10===0)box('#674e76',600+j,y+1,1,78-y)
    if(j%7===0)box('#ffe198',600+j,y)
  }
  for(const x of [600,730,860]){
    for(const dx of [-4,3]){
      box('#3e3259',x+dx,32,3,57)
      box('#ffb988',x+dx+2,33,1,46)
      beacon(x+dx,31)
    }
    for(const y of [36,50,64])box('#4c395e',x-1,y,5,3)
    ellipse('#544364',x,89,9,2)
  }
  box('#393558',592,77,278,5)
  box('#f3987d',592,77,278)
  for(let i=0;i<=260;i+=7)box('#ffda8d',600+i,76,2)
  return {canvas,lamps}
}

// Snow fields, tree line and the lake shore share one slowly moving layer.
function highland(){
  const width=960
  const {canvas,box,random}=layer(width,96,8283)
  for(let x=0;x<width;x++){
    const a=x*Math.PI*2/width
    const ridge=41+9*Math.sin(a*7)+8*Math.sin(a*4)+4*Math.sin(a*11)+Math.sin(a*51)
    const top=Math.round(ridge+random(3))
    box('#6886ab',x,top,1,80-top)
    const snow=Math.max(0,48-top+random(6))
    box('#9ebada',x,top,1,snow+4)
    if(snow>0){
      const lit=Math.cos(a*7)+Math.cos(a*4)*.45>0
      box(lit?'#eff7fe':'#b6d7e8',x,top,1,snow)
      if(!random(3))box(lit?'#e0f1f8':'#c9d9ec',x,top+snow,1,random(6))
    }
    const y=60+Math.sin(a*3)*7+Math.sin(a*8)*3+random(2)
    box('#42708a',x,y,1,79-y)
    const h=69+Math.sin(a*5)*6-random(5)
    box('#375d71',x,h,1,80-h)
    if(!random(4))box('#527f87',x,h+3,2,3)
  }
  box('#77ccc0',0,79,width,17)
  box('#296575',0,81,width,4)
  box('#428b99',0,84,width,8)
  for(let i=0;i<320;i++)box(random(3)?'#68b1b3':'#b4e2d3',random(width),80+random(11),random(15))
  return canvas
}

function pineTrail({sky}:Road){
  const {canvas,box,line,random,ellipse}=layer(1280,102,372)
  function fir(x:number,h:number,base:number){
    const trunk=3+(h>48?1:0)
    box('#302b36',x-1,base-h+3,trunk,h)
    for(let k=0;k<6;k++){
      const y=base-h+Math.floor(h*.11*k)
      for(let j=0;j<h*.24;j++){
        const w=Math.floor(j*(.44+k*.09))+random(2)
        box(k>3?'#102d37':'#173843',x-w,y+j,2*w+1)
        box(k>3?'#1e4447':'#255151',x,y+j,w)
        if(!random(3)||j===0)
          box(sky==='snow'?'#d9ebee':'#427064',x+1,y+j,w)
      }
    }
  }
  for(let x=40;x<1280;x+=320){
    // Ski lift, overhead cable and a gondola with sliding glass panels.
    box('#333442',x-2,36,5,58)
    box('#8c8b8c',x+1,36,2,57)
    box('#292c37',x-8,35,17,4)
    for(let j=0;j<320;j++){
      const t=j/320
      box('#2e3241',(x+j)%1280,35+38*t*(1-t))
    }
    const u=x+63+random(135)
    box('#252739',u,43,2,8)
    box('#252739',u-9,49,20,14)
    box('#cf4443',u-8,50,18,12)
    box('#ef8158',u-8,50,18,2)
    box('#1c303e',u-8,52,18,6)
    for(let k=0;k<3;k++)box('#71a2af',u-7+6*k,53,4,4)
    box('#ffcd86',u-7,59,16)
    box('#67383e',u-6,63,14)
  }
  for(const x of [116,545,860,1185]){
    box('#473538',x,75,35,20)
    for(let j=0;j<5;j++)box('#785045',x+1,76+4*j,33,3)
    for(let j=0;j<13;j++){
      box('#202739',x+16-j,64+j,5+j*2)
      box(sky==='snow'?'#f1fafc':'#cc6755',x+17-j,64+j,4+j*2)
    }
    box('#26263a',x-3,76,41,3)
    box('#33404d',x+24,64,5,9)
    for(let j=0;j<3;j++){
      box('#252437',x+3+11*j,81,7,8)
      box('#ffca7b',x+4+11*j,82,5,6)
      box('#6b4241',x+6+11*j,82,1,6)
    }
  }
  for(const start of [0,62,282,397,474,662,752,933,1087,1241]){
    for(let j=0;j<4;j++)fir(start+j*12,30+random(36),95+random(3))
  }
  // The narrow verge hides trunk bases and wraps at the same height.
  for(let x=0;x<1280;x+=9){
    ellipse('#1e3940',x,95,10,3+random(6))
    line(sky==='snow'?'#b8d3e1':'#4b725d',x,90+random(3),x+7,89+random(5),1,2)
  }
  return {canvas,lamps:[] as [number,number][]}
}

function meadow(){
  const {canvas,box,line,random,ellipse}=layer(960,98,115)
  for(let x=0;x<960;x++){
    const a=x*Math.PI*2/960
    const y=62+Math.sin(a*3)*6+Math.sin(a*8)*4+random(3)
    box('#58908f',x,y,1,88-y)
    box('#356c74',x,74-random(7),1,22)
    box('#4a815e',x,81-random(4),1,16)
  }
  for(const x of [45,85,205,344,388,442,594,670,702,860]){
    const y=36+random(21),angle=random(15)*.18
    line('#9fb1ba',x,y,x-1,79,3)
    box('#e8ebde',x+1,y,1,79-y)
    for(let j=0;j<3;j++){
      const a=angle+2*Math.PI*j/3,u=Math.round(17*Math.cos(a)),v=Math.round(17*Math.sin(a))
      line('#edf1e6',x,y,x+u,y+v)
      line('#bdd5d5',x,y,x+u*.55,y+v*.55,2)
    }
    ellipse('#dcecea',x,y,2)
  }
  return canvas
}

function grandstands(){
  const {canvas,box,line,random}=layer(1280,94,6345)
  const lamps:[number,number][]=[]
  for(const x of [0,310,492,790,1090]){
    const w=x===0||x===492?167:121
    // Raked rows of spectator seats under a cantilevered roof.
    box('#33384b',x,51,w,42)
    box('#192339',x,55,w,27)
    for(let j=0;j<6;j++){
      const y=57+j*5
      box('#525774',x,y+2,w,2)
      for(let i=x+1;i<x+w-4;i+=3){
        if(!random(6))continue
        box(['#e5d7c3','#ef6e52','#bc464e','#3989c2','#69c3bc','#85879c'][random(6)],i,y,2,3)
        box('#c8a683',i,y-1)
      }
    }
    for(let i=x+4;i<x+w-8;i+=32){
      box('#818999',i,45,3,48)
      line('#33384b',i,63,i+13,48)
      line('#464658',i,63,i-8,48)
    }
    box('#343245',x-2,42,w+4,11)
    box('#e2ddc9',x-2,42,w+4,2)
    box('#b74646',x-2,44,w+4,5)
    box('#df784d',x-2,46,w+4)
    for(let j=x+13;j<x+w-10;j+=27){
      box('#454761',j,31,1,12)
      const c=['#e34244','#46a1be','#f7ac59'][random(3)]
      for(let k=0;k<10;k++)box(c,j+1+k,31+Math.sin(k*.5),1,6)
    }
  }
  for(const x of [263,712,964]){
    box('#414766',x-19,39,39,52)
    for(let j=0;j<4;j++){
      const y=41+12*j
      box('#15283e',x-18,y,37,9)
      for(let k=0;k<5;k++){
        box('#426786',x-17+k*7,y+1,6,6)
        box('#ffd391',x-17+k*7,y+1,6)
      }
      box('#aea9a5',x-20,y+9,41,2)
    }
    box('#292843',x-23,34,48,6)
    box('#f26b46',x-23,35,48,3)
    box('#3c414f',x-11,25,3,10)
    box('#fa5a58',x-11,24,3,2)
    lamps.push([x-11,24])
  }
  for(const x of [18,173,435,563,675,940,1048,1255]){
    box('#38384c',x,30,2,61)
    box('#1c2539',x-7,28,16,9)
    for(let j=0;j<2;j++)for(let k=0;k<5;k++)box('#fff8c7',x-6+k*3,29+j*4,2,3)
  }
  // Mesh fence.
  box('#2d4052',0,78,1280)
  for(let x=0;x<1280;x+=8){
    if(x%32===0)box('#333548',x,76,2,16)
    line('#c4ccd42d',x,78,x+8,90);line('#cad2db29',x,90,x+8,78)
  }
  return {canvas,lamps}
}

// Text on roadside fixtures is drawn once into the cached pixel layer,
// including the small sign panels that scroll behind the cars.
type Layer=ReturnType<typeof layer>
function lettering({canvas}:Layer,x:number,y:number,text:string,color:string,size=8){
  const ctx=canvas.getContext('2d')!
  ctx.font='900 '+size+'px monospace'
  ctx.fillStyle=color
  ctx.fillText?.(text,x,y)
}
function promenade(){
  const art=layer(1280,96,531),{canvas,box,line,random}=art
  const lamps:[number,number][]=[]
  const signs=['NIGHT RUN','TURBO','HOTEL','24 H','REV LAB','OCTANE','PIT STOP','PARK','CAFE','RECORDS']
  for(let i=0;i<16;i++){
    const x=i*80,y=19+random(32),c=['#e85590','#75d6ec','#ffa962','#8c92fa'][i%4]
    box('#161831',x,y,77,92-y)
    box('#43345c',x+2,y,74,2)
    box('#2a2447',x+8,y-5,37,6)
    box('#64416d',x+8,y-5,37)
    for(let j=y+4;j<51;j+=10){
      box('#383057',x+4,j,68,9)
      for(let a=x+7;a<x+70;a+=10){
        box('#141c34',a,j+1,8,7)
        if(!random(4))box(random(2)?'#ffa87c':'#909ad2',a,j+2,8,4)
        box('#58436e',a,j+7,7)
      }
    }
    box('#291f45',x+3,56,70,36)
    box('#524477',x+5,72,65,18)
    for(let j=0;j<7;j++){
      box(j===2?'#211e39':'#181935',x+6+j*9,73,8,17)
      box(c+'88',x+6+j*9,74,8,2)
      box(c+'55',x+8+j*9,78,5,random(6)+2)
    }
    box('#201831',x+1,57,73,14)
    box(c+'44',x+2,58,71,12)
    box(c,x+3,58,69);box(c,x+3,69,69)
    lettering(art,x+8,67,signs[i%signs.length],'#fffbde',9)
    if(i%2===0){
      box('#19182e',x+60,y+3,14,38)
      box(c,x+61,y+4,12,36);box('#1c1938',x+62,y+5,10,34)
      for(let k=0;k<3;k++)lettering(art,x+64,y+15+k*10,'RPM'[k],c,9)
      lamps.push([x+66,y+2])
    }
  }
  for(let x=6;x<1270;x+=160){
    box('#181831',x,31,3,61)
    box('#694668',x,31,1,58)
    box('#201633',x-5,37,20,2)
    line('#181831',x+2,50,x+17,43,2)
    box('#211c39',x+15,42,12,4);box('#ffeac5',x+16,45,11,2)
    for(let j=0;j<160;j++){
      const drop=5*Math.sin(Math.PI*j/160)
      box('#241934',x+j,34+drop);box('#241934',x+j,36+drop)
    }
  }
  return {canvas,lamps}
}

function sea(){
  const {canvas,box,ellipse,random}=layer(960,95,481)
  box('#417aae',0,65,960,30)
  box('#bdf7e1',0,65,960)
  for(let x=0;x<960;x++){
    const y=69-17*Math.cos(x/35)-6*Math.sin(x/17)
    if(y<=65)box('#697aa2',x,y,1,67-y)
    if(y<=61)box('#384f74',x,y+6,1,61-y)
  }
  box('#287e97',0,77,960,18)
  box('#23a79a',0,82,960,13)
  for(let i=0;i<500;i++)box(random(3)?'#99ddd8':'#f1f7dc',random(960),67+random(26),random(12)+1)
  for(const x of [136,430,727]){
    const y=67+random(8)
    box('#254162',x,y,57,4);box('#ec8757',x+3,y+3,50,2)
    box('#fff2bd',x+5,y-8,10,8);box('#444869',x+6,y-7,8,2)
    box('#202742',x+9,y-13,2,6);ellipse('#e4956e',x+10,y-14,1)
    for(let j=0;j<5;j++)box(j%2?'#e8ae5e':'#a85565',x+16+7*j,y-4,6,4)
  }
  return canvas
}
function palms(){
  const {canvas,box,line,ellipse,random}=layer(1280,92,83)
  const lamps:[number,number][]=[]
  for(const x of [92,790]){
    ellipse('#293d50',x,90,63,12)
    for(let j=0;j<38;j++){
      const width=5+Math.floor(j/9)
      box((j%16)<8?'#eeecd8':'#cf5449',x-width,42+j,2*width)
      box('#24365366',x,42+j,width)
    }
    box('#2e3c50',x-10,41,21,3)
    box('#232b4a',x-6,33,13,8);box('#ffc474',x-5,34,11,6)
    ellipse('#fffbc2',x,37,3)
    for(let j=0;j<7;j++)box('#9f3751',x-j,27+j,2*j+1)
    box('#25293b',x,23,1,6);lamps.push([x,23])
    box('#dbdaba',x+10,72,31,9)
    for(let k=0;k<4;k++)box('#df7445',x+10-k,67+k,32+2*k)
  }
  for(const x of [21,211,247,522,675,873,906,1041,1254]){
    const y=31+random(25)
    for(let j=y;j<92;j++){
      box('#4e3240',x+(j-y)*.25,j,5)
      box(j%4?'#ac704a':'#e59459',x+(j-y)*.25,j,2)
    }
    for(let k=0;k<9;k++){
      const u=(13+random(21))*(k%2?1:-1),v=random(31)-10
      for(let j=0;j<=20;j++){
        const t=j/20,a=x+t*u,b=y+t*v-9*Math.sin(t*Math.PI)
        const shade=k%3?'#163e46':'#285858'
        box(shade,a,b,3,2)
        if(j%6!==0)line(shade,a,b,a+u*.12,b+3+Math.sin(t*Math.PI)*5,2)
        if(j<15)box('#4e9471',a,b,2)
      }
    }
    ellipse('#383039',x+1,y+4,3)
    ellipse('#473244',x+6,y+6,3)
  }
  return {canvas,lamps}
}
function bore(){
  const art=layer(1280,92,473),{canvas,box,line}=art
  const lamps:[number,number][]=[]
  box('#11182c',0,0,1280,92)
  box('#25344a',0,24,1280,67)
  for(let x=0;x<1280;x+=40){
    box('#171c32',x,25,1,66)
    box('#344159',x+1,25,1,66)
    box('#151a30',x,0,5,24)
    line('#40455f',x+2,15,x+2,32,3)
  }
  for(let j=0;j<6;j++)box('#171c3244',0,35+j*10,1280)
  box('#555f70',0,27,1280,2)
  box('#3299a3',0,67,1280,5);box('#5de1cb',0,67,1280)
  box('#3198a4',0,74,1280,2);box('#182338',0,85,1280,7)
  for(let x=0;x<1280;x+=160){
    box('#08111f',x+12,30,86,5)
    box('#fff3c7',x+14,31,82,3)
    for(let j=0;j<45;j++)box('#f5cf7612',x+13-j*.7,34+j,84+j*1.4)
    for(let k=0;k<3;k++)for(let j=-5;j<=5;j++)box('#ffcc68',x+123+8*k-Math.abs(j),56+j,4)
    if(x%320)continue
    box('#101628',x+25,52,29,38)
    box('#723640',x+27,54,25,35);box('#cd503c',x+28,54,21,35)
    box('#fde7ab',x+43,70,5,2)
    box('#18384e',x+24,40,31,10);lettering(art,x+29,48,'EXIT','#97ffca')
    lamps.push([x+38,38])
  }
  return {canvas,lamps}
}

function airfield(){
  const art=layer(1280,96,912),{canvas,box,line,ellipse}=art
  const lamps:[number,number][]=[]
  for(const x of [68,746]){
    box('#586b83',x,47,14,48);box('#a3b4c2',x+2,47,4,46)
    for(let j=0;j<8;j++)box('#47566e',x-10+j,42+j,34-j*2)
    box('#171d34',x-10,30,34,13)
    for(let j=0;j<5;j++)box('#85c4e0',x-9+j*6,32,5,8)
    box('#d7e8e9',x-12,28,38,3)
    box('#576278',x+3,12,1,16);ellipse('#eef1ef',x+12,22,6)
    lamps.push([x+2,11])
    box('#9c9f9d',x+57,63,154,29)
    for(let j=0;j<4;j++){
      const u=x+60+j*38
      box('#343c52',u,68,32,24);box('#4d5c6b',u,69,31,6)
      line('#c8d7e1',u-3,63,u+16,56,2);line('#c8d7e1',u+35,63,u+16,56,2)
    }
  }
  // Parked passenger jets at the far apron.
  for(const x of [132,430,812,1116]){
    for(let i=0;i<27;i++)box('#cf4b54',x+i*.45,46+i,9+i*.35)
    line('#fffbe4',x+4,49,x+16,56,3,2)
    box('#f1ede3',x+11,71,111,9)
    for(let i=0;i<12;i++)box('#e3e2df',x+121+i,71+i*.5,2,9-i*.5)
    box('#24415d',x+117,73,9,2)
    box('#7c8d99',x+22,79,105,2)
    for(let i=0;i<19;i++)box('#293956',x+32+i*4,74,2,2)
    for(let i=0;i<33;i++)box('#b2becc',x+42+i,71+.2*i,8,3)
    box('#375069',x+61,80,11,5);ellipse('#20253c',x+111,84,3)
    ellipse('#20253c',x+48,84,3)
  }
  return {canvas,lamps}
}

function strip(){
  const art=layer(1280,96,918),{canvas,box,line}=art
  const lamps:[number,number][]=[]
  for(let i=0;i<8;i++){
    const x=i*160
    box('#192137',x,49,137,43)
    box('#434b60',x,49,137,13)
    box('#e15e46',x,47,137,3)
    box('#cdab88',x,47,137)
    for(let j=0;j<3;j++){
      const u=x+j*45
      box('#758397',u+2,61,2,30)
      box('#fff0bd',u+6,63,33,2)
      box('#34445d',u+8,69,31,22)
      for(let k=0;k<6;k++)box('#263045',u+8,71+k*3,31)
    }
    lettering(art,x+12,59,'PIT '+(i+1)+'   //   REV ROOM','#f0e9d4',9)
    const u=x+149
    box('#20283e',u,21,3,70);line('#20283e',u,45,u-9,28)
    box('#1a2337',u-13,20,22,11)
    for(let k=0;k<4;k++)for(let j=0;j<2;j++)box('#fff4cc',u-11+k*5,21+j*5,4,4)
    lamps.push([u,18])
  }
  return {canvas,lamps}
}

function guardrail({road,sky}:Road){
  const {canvas,box,random}=layer(960,15,927)
  if(road==='drag'||road==='runway'||road==='tunnel'){
    const strip=road==='drag',tunnel=road==='tunnel'
    box(strip?'#ece9dc':tunnel?'#141929':'#536358',0,0,960,15)
    for(let x=0;x<960;x+=32){
      if(strip){
        box('#272839',x,1,30,12)
        for(let j=0;j<7;j++)box('#d54b46',x+6+j*2,1,14,2)
      }else if(tunnel){
        box('#384455',x,1,31,10)
        box('#78dfeb',x,3,4,2)
      }else{
        box('#929895',x,3,32,9)
        box('#ffdc7a',x,5,32,1)
        box('#151931',x+17,1,2,3)
        box('#fff6a6',x+16,0,4,2)
      }
    }
    return canvas
  }
  if(road==='pass'){
    box('#202835',0,1,960,14)
    for(let i=0;i<4;i++)for(let x=-(i%2)*7;x<960;x+=15)
      box(['#575669','#665d68','#47495b'][random(3)],x,4*i,14,3)
    box(sky==='snow'?'#d6e7f1':'#989796',0,0,960,2)
    for(let x=0;x<960;x+=80){
      box('#1c1e28',x,1,21,12)
      for(let y=-4;y<=4;y++)for(let i=0;i<2;i++)
        box('#ffad44',x+5+8*i-Math.abs(y),6+y,5)
    }
    return canvas
  }
  if(road==='circuit'){
    box('#252e41',0,0,960,15)
    for(let x=0;x<960;x+=40){
      box(x%80?'#d8d7cf':'#d04645',x,1,39,11)
      box('#ffffff45',x,1,39,2)
      box('#090e2366',x,10,39,2)
    }
    return canvas
  }
  box('#222135',0,0,960,15)
  box('#dcbbc0',0,0,960)
  box('#807596',0,1,960,2)
  box('#574e70',0,4,960,6)
  box('#897993',0,4,960)
  box('#655873',0,6,960)
  box('#443f5c',0,9,960,2)
  box('#302d46',0,12,960)
  for(let x=0;x<960;x+=48){
    box('#26243e',x,4,2,7)
    box('#a48b9c',x+2,4,1,6)
    box('#363149',x+5,7,2,2)
    box('#d2bac0',x+5,7)
    box('#363149',x+43,7,2,2)
    box('#d2bac0',x+43,7)
    box('#4a425e',x+8+random(18),8,2+random(8))
    if(x%96===0){
      box('#30293f',x+21,3,9,7)
      box('#ff7956',x+22,4,7,4)
      box('#ffdb8e',x+22,4,7)
    }
  }
  return canvas
}

function tarmac({road,sky}:Road){
  const {canvas,box,random}=layer(960,height-105,67)
  box('#38354c',0,0,960,111)
  box('#252339',0,0,960,3)
  box('#484057',0,3,960)
  box('#d08776',0,5,960)
  box('#42384f',0,6,960)
  box('#302e46',0,24,960,87)
  box('#353049',0,27,960,10)
  box('#2a283e',0,44,960,67)
  box('#232136',0,51,960,60)
  box('#1e1d31',0,65,960,46)
  box('#19182c',0,82,960,29)
  for(let i=0;i<1800;i++){
    const y=3+random(108)
    box(random(2)?'#9488a01f':'#0e0a242d',random(960),y,1+random(y/6+2))
  }
  for(let x=0;x<960;x+=80){
    box('#28243a',x+7,33,44,4)
    box('#e7d6cc',x+7,33,44,3)
    box('#bcaebe',x+7,35,44)
    for(let i=0;i<6;i++)box('#6a5c7c66',x+7+random(40),33+random(3),1+random(4))
    box('#695c6b',x+58,34,4,2)
    box('#ffbd77',x+58,34,3)
  }
  if(road==='runway'){
    for(let x=0;x<960;x+=160){
      for(let j=0;j<5;j++)box('#ebebe4',x+4,5+j*4,70,2)
      box('#ffeac6',x+94,4,11,2)
    }
  }else if(road==='drag'){
    for(let j=0;j<10;j++)box('#08081455',0,10+random(20),960,random(3)+1)
    for(let x=0;x<960;x+=60)box('#ff9b36',x,31,60,2)
  }else if(road==='pass') {
    box('#342c36',0,3,960,8)
    box('#f9bd66',0,8,960)
    box('#ffd17d',0,10,960)
    for(let j=0;j<250;j++)box('#a9958266',random(960),4+random(3),1+random(4))
  }else if(road==='circuit'){
    for(let x=0;x<960;x+=15)box(x%30?'#f7e7d0':'#c04845',x,4,15,5)
    box('#ebe7dc',0,10,960)
    for(let j=0;j<6;j++)box('#06091944',0,15+random(13),960,1)
    for(let x=0;x<960;x+=160){
      box('#f7f3eb99',x,16,6,9)
      for(const y of [16,24])box('#f7f3eb99',x+6,y,48)
    }
  }
  if(sky==='rain'){
    box('#101a36a3',0,0,960,111)
    for(let i=0;i<230;i++) {
      const y=random(60),x=random(960)
      box('#81a4dd36',x,y,random(32))
      if(y<36)box('#d7edf299',x,y,random(5))
    }
    for(let x=0;x<960;x+=42){
      const c=x%84?'#dab89b55':'#aad9ec40'
      for(let j=0;j<36;j++)if(!random(2))box(c,x+random(12),j,random(12)+2)
    }
  }else if(sky==='snow'){
    box('#b8c8df84',0,0,960,111)
    for(const y of [14,24])box('#14213e75',0,y,960,5)
    for(let i=0;i<630;i++){
      const y=random(50)
      if(y>=14&&y<=28)continue
      box('#dcecff9f',random(960),y,random(20)+1,1+random(2))
    }
  }
  return canvas
}

function repeat(ctx:Pen, canvas:HTMLCanvasElement, x:number, y:number){
  const start=-((Math.floor(x)%canvas.width+canvas.width)%canvas.width)
  ctx.drawImage(canvas,start,y)
  if(start+canvas.width<view)ctx.drawImage(canvas,start+canvas.width,y)
}

function weatherLayer({sky}:Road){
  if(sky==='clear')return
  const {canvas,box,line,random}=layer(view,height,17)
  for(let i=0;i<380;i++){
    const x=random(view),y=random(height)
    if(sky==='snow'){
      const r=random(6)?1:2
      box(random(3)?'#f3faffee':'#f3faff88',x,y,r,r)
    }else line(random(3)?'#bfe6ff66':'#ccefff44',x,y,x-2,y+random(6)+3)
  }
  return canvas
}

function headlights({light,sky}:Road){
  if(light!=='night'&&sky==='clear')return
  const {canvas,box,ellipse}=layer(view,140,763)
  const dark=light==='night'
  for(let i=0;i<148;i++){
    const h=3+Math.floor(i*.14)
    box(dark?'#faf0bd31':'#fdffdb15',332+i,103-h,1,2*h)
    box(dark?'#ffffd324':'#fffeea0e',332+i,102-Math.floor(h*.55),1,h)
    if(i<93)box('#feffde37',330+i,102-Math.floor(h*.26),1,Math.ceil(h*.56))
  }
  for(let i=1;i<=6;i++){
    ellipse('#fff8b714',331,103,4*i,i*2)
    ellipse('#ff344520',145,92,i*3,i*2)
  }
  if(sky==='rain'){
    ellipse('#f54e6566',129,118,22,2)
    ellipse('#faf0bd42',388,118,57,3)
  }
  return canvas
}

function stationArt(){
  const art=layer(216,78,1),{canvas,box,line}=art
  box('#181b35',0,73,216,5)
  box('#23192b',16,54,61,20)
  box('#7b3743',18,55,57,17)
  for(let j=0;j<5;j++)box('#ffa962',24+j*10,57,8,11)
  for(const x of [80,141]){
    box('#1d2337',x+11,30,9,44);box('#87a2a9',x+13,32,4,41)
    box('#942e37',x,49,14,24);box('#ef5142',x+1,49,11,23)
    box('#241b2e',x+2,51,10,8);box('#6cd9cd',x+3,53,7,3)
    line('#1b203a',x+13,53,x+18,58,2);box('#181e36',x+18,58,2,6)
  }
  box('#221e38',21,25,159,12);box('#fff8ca',22,26,157,9)
  box('#f65239',22,26,157,6)
  box('#ffb740',22,32,157,2)
  for(let j=0;j<10;j++)box('#ffefa312',33-j,37+3*j,132+2*j,3)
  box('#18263a',189,8,7,70);box('#aeb5be',192,10,2,62)
  box('#18263a',174,1,39,43);box('#dc5434',176,3,35,13)
  lettering(art,179,13,'FUEL','#fffadc',11)
  lettering(art,179,27,'95 98','#ffe069',9)
  lettering(art,178,39,'REST','#83f7d6',11)
  box('#222337',16,43,61,12);box('#7ce6ce',16,43,61,1)
  lettering(art,20,53,'PIT + FIX','#fdf1bc',9)
  return canvas
}

function crossing(ctx:Pen,x:number,signal:string){
  const box=(color:string,dx:number,y:number,w:number,h:number)=>{ctx.fillStyle=color;ctx.fillRect(x+dx,y,w,h)}
  box('#ece0d3',0,106,4,60)
  for(let j=0;j<9;j++)box('#ece0d3bb',8,107+7*j,30,4)
  box('#161b2f',7,35,5,69);box('#60637b',10,38,2,63)
  box('#1a2135',-22,32,40,15);box('#a4a0a4',-21,33,38,1)
  ;['red','amber','green'].forEach((key,i)=>{
    const u=-18+12*i,color=['#ff3f48','#ffc33d','#63ffa4'][i]
    box(signal===key?color:'#474556',u,36,8,8)
    if(signal===key){
      box('#fffeef',u+2,37,4,2)
      box(color+'33',u-3,33,14,14)
    }
  })
}

// Tint only opaque pixels. Never flatten parallax layers against the sky.
function tint(canvas:HTMLCanvasElement,color:string){
  const ctx=canvas.getContext('2d')!
  ctx.save()
  ctx.globalCompositeOperation='source-atop'
  ctx.fillStyle=color
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.restore()
}
function buildScene(settings:Road){
  const {road:course,light,sky:weather}=settings
  const sky=atmosphere(settings)
  const far=course==='pass'?highland():course==='coast'?sea():course==='city'?metropolis().canvas:
    course==='bay'?waterfront():meadow()
  const city=course==='pass'?pineTrail(settings):course==='circuit'?grandstands():
    course==='coast'?palms():course==='city'?promenade():course==='tunnel'?bore():
    course==='runway'?airfield():course==='drag'?strip():metropolis()
  const rail=guardrail(settings),road=tarmac(settings)
  const drops=weatherLayer(settings),beam=headlights({...settings,light:'night'})
  const station=stops(course)?stationArt():null
  const snow=weather==='snow'
  for(const canvas of [far,city.canvas,rail,road]){
    if(light==='night'){
      tint(canvas,canvas===far?'#191e54a8':canvas===city.canvas?'#161e4b69':'#11133a69')
    }else if(light==='day'&&course==='bay'){
      tint(canvas,canvas===far?'#84b5ea8c':'#60a8dc3a')
    }else if(light==='dusk'&&course!=='bay'){
      tint(canvas,canvas===far?'#f598976f':'#ca6e872c')
    }
    if(weather!=='clear'&&canvas!==road)tint(canvas,snow?'#c3e6ff40':'#44577649')
  }
  const parallax=course==='bay' ? .48 : course==='pass' ? 1.8 : course==='tunnel'?5.3:2.8
  return (ctx:Pen,distance:number,now:number,state:ReturnType<typeof routeState>,lit?:boolean,lane=0)=>{
    ctx.drawImage(sky,0,0)
    repeat(ctx,far,distance*.125,0)
    repeat(ctx,city.canvas,distance*parallax,0)
    const offset=Math.floor(distance*parallax)%city.canvas.width
    for(const [x,y] of city.lamps){
      if((now+x*3)%1480>290)continue
      const px=(x-offset+city.canvas.width)%city.canvas.width
      if(px>=view)continue
      ctx.fillStyle='#ff4d7950';ctx.fillRect(px-1,y-1,4,3)
      ctx.fillStyle='#fff0bc';ctx.fillRect(px,y,2,1)
    }
    if(station&&Math.abs(state.local-fuelOffset)<62)
      ctx.drawImage(station,Math.round(132+(fuelOffset-state.local)*6),18)
    repeat(ctx,rail,distance*6.5,90)
    repeat(ctx,road,distance*14,105)
    if(course==='city'&&Math.abs(state.local-crossingOffset)<34)
      crossing(ctx,Math.round(337+(crossingOffset-state.local)*14),state.signal)
    if(course==='tunnel'){
      ctx.fillStyle='#0e162847';ctx.fillRect(0,105,view,111)
      const x=Math.floor(distance*5.3)%160
      for(let j=-x;j<view;j+=160){
        ctx.fillStyle='#ffdb8224';ctx.fillRect(j,110,93,9)
        ctx.fillStyle='#ffe8b014';ctx.fillRect(j-5,119,102,5)
      }
    }
    if(beam&&(lit??(course==='tunnel'||light==='night'||weather!=='clear')))ctx.drawImage(beam,Math.round(-24*lane),Math.round(-19*lane))
    if(drops){
      const y=Math.floor(now*(snow ? .035 : .29))%height
      const x=distance*(snow ? 1.35 : 2.15)+now*(snow ? .011 : .086)
      repeat(ctx,drops,x,y-height)
      repeat(ctx,drops,x,y)
    }
  }
}

// Build only the active combination. The preview uses its own uncommitted draft.
export function makeRoadArt(options:Road=routeSettings){
  let last:Road|undefined,draw:ReturnType<typeof buildScene>,previous:typeof draw|undefined
  let blend:HTMLCanvasElement|undefined,transition=0
  return (ctx:Pen,distance:number,now:number,state=routeState(distance,now*.001,options),lit?:boolean,lane=0)=>{
    if(!last||state.sky!==last.sky||state.light!==last.light||state.road!==last.road){
      previous=last&&distance>0?draw:undefined
      transition=now
      last={road:state.road,sky:state.sky,light:state.light}
      draw=buildScene(last)
    }
    const amount=(now-transition)/700
    if(previous&&amount>=0&&amount<1){
      blend??=layer(view,height,0).canvas
      previous(ctx,distance,now,state,lit,lane)
      draw(blend.getContext('2d')!,distance,now,state,lit,lane)
      ctx.save()
      ctx.globalAlpha=amount
      ctx.drawImage(blend,0,0)
      ctx.restore()
    }else{
      previous=undefined
      draw(ctx,distance,now,state,lit,lane)
    }
  }
}
