// Bay expressway. Layers use whole reference pixels and wrap independently.
// World movement follows distance, so braking, pausing and resets stay in sync.
type Pen = CanvasRenderingContext2D
const view = 480, height = 216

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

function guardrail(){
  const {canvas,box,random}=layer(960,15,927)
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

function tarmac(){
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
  return canvas
}

function repeat(ctx:Pen, canvas:HTMLCanvasElement, x:number, y:number){
  const start=-((Math.floor(x)%canvas.width+canvas.width)%canvas.width)
  ctx.drawImage(canvas,start,y)
  if(start+canvas.width<view)ctx.drawImage(canvas,start+canvas.width,y)
}

export function makeRoadArt(){
  const sky=dusk(),far=waterfront(),city=metropolis()
  const rail=guardrail(),road=tarmac()
  return (ctx:Pen,distance:number,now:number)=>{
    ctx.drawImage(sky,0,0)
    repeat(ctx,far,distance*.125,0)
    repeat(ctx,city.canvas,distance*.48,0)
    const offset=Math.floor(distance*.48)%city.canvas.width
    for(const [x,y] of city.lamps){
      if((now+x*3)%1480>290)continue
      const px=(x-offset+city.canvas.width)%city.canvas.width
      if(px>=view)continue
      ctx.fillStyle='#ff4d7950';ctx.fillRect(px-1,y-1,4,3)
      ctx.fillStyle='#fff0bc';ctx.fillRect(px,y,2,1)
    }
    repeat(ctx,rail,distance*6.5,90)
    repeat(ctx,road,distance*14,105)
  }
}
