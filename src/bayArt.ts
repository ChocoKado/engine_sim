import {cars,type Car} from './data.ts'
import {displayBays,profile} from './game.ts'
import {drawCar,type Look} from './cars'

type Brush=CanvasRenderingContext2D
const width=480, height=216
const ink='#080e1c', night='#111929', slate='#222e46', iron='#34435b', steel='#536987'
const chrome='#91adc2', rust='#b55535'

function layer(w:number,h:number){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const pen=canvas.getContext('2d')!
  pen.imageSmoothingEnabled=false
  return pen
}

// All geometry is rasterized on the reference grid, including the soft edges
// of light cones. No subpixel antialiasing when the room gets scaled up.
function pixels(pen:Brush){
  function box(c:string,x:number,y:number,w=1,h=1){
    pen.fillStyle=c
    pen.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
  }
  function line(c:string,x:number,y:number,u:number,v:number,w=1,h=1){
    const n=Math.max(Math.abs(u-x),Math.abs(v-y),1)
    for(let i=0;i<=n;i++)box(c,x+(u-x)*i/n,y+(v-y)*i/n,w,h)
  }
  function oval(c:string,x:number,y:number,w:number,h=w){
    for(let i=-h;i<=h;i++){
      const d=Math.round(w*Math.sqrt(1-(i/(h+.2))**2))
      box(c,x-d,y+i,d*2+1)
    }
  }
  function glow(c:string,x:number,y:number,w:number,h:number){
    for(let n=1;n<=7;n++)oval(c,x,y,Math.round(w*n/7),Math.round(h*n/7))
  }
  function cone(c:string,top:number,left:number,right:number,bottom:number,a:number,b:number){
    for(let y=top;y<bottom;y++){
      const t=(y-top)/(bottom-top)
      const l=Math.round(left+t*(a-left))
      box(c,l,y,Math.round(right+t*(b-right))-l)
    }
  }
  return {box,line,oval,glow,cone}
}

function room(){
  const wall=layer(width,height)
  const {box,line,oval,glow,cone}=pixels(wall)
  let seed=7931
  function pick(max:number){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return Math.floor(max*seed/4294967296)
  }
  function cable(x:number,y:number,u:number,v:number,sag:number,c=ink){
    for(let i=x;i<=u;i++){
      const t=(i-x)/(u-x)
      box(c,i,y+t*(v-y)+4*t*(1-t)*sag)
    }
  }

  // Corrugated back wall with a low course of dark brick and a paint stripe.
  box('#161e31',0,0,width,height)
  box('#303d57',0,40,width,88)
  for(let x=0;x<width;x+=6){
    box('#222e48',x,45,2,48)
    box('#42516a',x+2,45,1,48)
  }
  for(let y=89;y<128;y+=6){
    for(let x=(y%4?-13:0);x<width;x+=23){
      box([slate,'#25324c','#202f47'][pick(3)],x,y,22,5)
      box('#131c30',x,y+5,23)
      box('#1b2439',x-1,y,1,5)
    }
  }
  box('#753d37',0,87,width,4)
  box('#cf6f3c',0,87,width)
  box('#0d1527',0,120,width,8)
  box('#28394e',0,121,width)
  for(let i=0;i<900;i++)box(i%2?'#0a102236':'#a5bad013',pick(width),48+pick(73),pick(5)+1)
  for(const x of [16,81,138,190,286,330,373,470]){
    box('#101a2d',x,38,6,89)
    box(steel,x+1,47,4,75)
    box(slate,x+2,47,3,75)
    for(let y=56;y<120;y+=15)box('#8199ae',x+2,y)
  }

  // High clerestory windows, some panes replaced with opaque sheet metal.
  for(let i=0;i<9;i++){
    const x=144+i*21
    box(night,x,54,21,30)
    box(ink,x+1,55,19,28)
    box('#395069',x+2,56,17,26)
    for(let j=0;j<3;j++){
      box(['#5a7695','#506985','#516582','#3a4b6a'][pick(4)],x+2,56+j*8,17,8)
      box('#263550',x+2,63+j*8,17)
      box('#a1bdd42b',x+3,57+j*8,13)
    }
    box('#23344c',x+10,56,1,24)
    line('#aacce929',x+15,56,x+3,68,2)
    if(i%3===1)line('#aacce929',x+15,59,x+3,71)
  }
  box('#6585a0',143,82,191)
  box(ink,143,83,191,2)
  box('#192538',143,86,191)
  // Workshop pennant. Custom seven-row stencil, with an orange speed mark.
  box('#090f1eee',192,56,96,25)
  box('#141b2a',193,56,94,23)
  box('#3a4758',193,56,94)
  box('#080e1d',193,79,94)
  for(const x of [194,285])for(const y of [57,77])box('#8f856f',x,y)
  const stencil:Record<string,number[]>={R:[30,17,17,30,20,18,17],E:[31,16,16,30,16,16,31],V:[17,17,17,17,17,10,4],O:[14,17,17,17,17,17,14],M:[17,27,21,21,17,17,17]}
  for(let k=0;k<3;k++)line('#e8733c',202+k*4,63,198+k*4,73,2)
  ;[...'REVROOM'].forEach((letter,i)=>{
    stencil[letter].forEach((row,y)=>{
      for(let x=0;x<5;x++)if(row&(16>>x))
        box(i<3?'#fff0ce':'#ff8550',212+9*i+(i>=3?3:0)+x+Math.floor((6-y)/3),64+y,2)
    })
  })
  box('#714338',211,73,63)
  box('#fba05f',210,73,26)
  for(let i=0;i<17;i++)box('#151c2d',204+pick(67),60+pick(15),1+pick(2))
  box('#111925',141,92,186,4)
  box('#4f6473',142,92,185)
  for(let x=157;x<319;x+=9){
    const h=pick(7)+4
    box('#131926',x,92-h,5,h)
    box(['#805249','#586477','#425c66'][pick(3)],x+1,93-h,3,h-1)
    box('#a0afb3',x+1,92-h,2)
  }

  // West-facing shutter. The sunset is visible between a viaduct and the
  // partly raised slats. Keep the distant silhouettes well below the eaves.
  const colors=['#354e83','#465a95','#6568ae','#8877b9','#aa81ba','#ca87af','#eb93a3','#ff9f8b','#ffae80','#ffc182','#ffd496']
  colors.forEach((c,i)=>box(c,352,54+i*5,128,5))
  for(let n=0;n<50;n++){
    const x=354+pick(109),y=63+pick(29)
    box('#fcbdda36',x,y,3+pick(14))
    if(n%3===0)box('#b981ba68',x-2,y+1,7+pick(17))
  }
  glow('#ffbfd117',407,87,40,31)
  oval('#ffd499',407,87,12)
  oval('#fff2b8',407,87,10)
  for(let i=0;i<4;i++)box('#ffab84',395,88+i*3,25,i<2?1:2)
  for(let depth=0;depth<3;depth++){
    const tint=['#a0628e','#594978','#302f54'][depth]
    for(let x=353;x<480;){
      const w=5+pick(10),h=7+pick(22)
      const y=112+depth*7-h+(Math.abs(x-406)<15?11:0)
      box(tint,x,y,w,128-y)
      box(tint,x+1,y-2,w-3,3)
      if(pick(3)===0)box(tint,x+2,y-6,1,5)
      box('#ffaa932f',x+(x<406?w-1:0),y,1,113-y)
      for(let v=y+1;v<117;v+=3)for(let u=x+1;u<x+w-1;u+=3)
        if(!pick(4))box(pick(2)?'#efab95':'#a782aa',u,v,2)
      x+=w+1
    }
  }
  // Radio mast, transformer pole and sagging power lines.
  for(const sign of [-1,1]){
    line('#544469',381,73,381+sign*5,103,2)
    line('#544469',381,80,381+sign*4,91)
    line('#544469',381,86,381+sign*5,99)
  }
  box('#544469',381,69,1,12)
  box('#544469',378,77,7,2)
  box('#544469',377,84,9)
  const pole='#1e233e'
  box(pole,442,68,3,57)
  box('#cc7f81',442,70,1,38)
  box(pole,434,74,19,2)
  box(pole,436,81,15)
  for(const x of [436,439,448,451])box(pole,x,71,1,4)
  box(pole,446,83,6,10)
  cable(350,67,436,73,12,'#332949')
  cable(350,71,439,74,12,'#3a3053')
  cable(350,84,441,82,15,'#3a3053')
  cable(445,75,479,71,4,pole)
  for(let i=0;i<15;i++)box('#1b243c',353+i*9,110,1,12)
  box('#293351',353,110,127)
  box('#141d31',353,117,127,8)
  box('#ce7c85',353,117,127)
  box('#4f4670',353,121,127,5)
  box('#f28b84',353,125,127,2)
  for(let y=28;y<64;y+=5){
    box('#161e34',354,y,126,5)
    box('#374964',355,y,125,3)
    box('#526388',355,y,125)
    box('#273751',355,y+3,125)
  }
  box('#0c1225',349,65,131,3)
  box('#d37d89',349,67,131)
  for(const x of [351,461]){
    box(ink,x,28,11,100)
    box(slate,x+2,35,6,87)
    box('#4a5570',x+3,35,1,87)
    box('#ed987e',x+(x===351?10:0),68,1,59)
  }
  box(night,472,34,8,95)

  // Angled roof trusses, battens and suspended conduit across the ceiling.
  box('#0b1122',0,0,width,39)
  for(let x=-34;x<531;x+=20)line('#202c45',x,0,240+(x-240)*.54,39,6)
  for(const y of [6,20,33]){
    box(ink,0,y,width,6)
    box('#34445b',0,y+1,width)
    box('#1b273b',0,y+2,width,3)
  }
  for(const sign of [-1,1]){
    for(let i=0;i<3;i++){
      const x=240+sign*(80+i*98)
      const u=240+sign*(28+i*54)
      line('#090e1d',x,0,u,36,12,5)
      line('#37475f',x,0,u,36,3,2)
      line('#101828',x+3,0,u+3,36,6,3)
    }
  }
  box('#161e32',0,34,480,18)
  for(let x=-13;x<480;x+=21){
    line('#384564',x,34,x+13,49,3)
    line('#0a1428',x+2,34,x+15,49,2)
    box('#56647c',x+1,36,2)
  }
  box('#090e1b',0,49,480,5)
  box('#4d5c72',0,49,480)
  box('#141e32',0,51,480,2)
  box('#873e2d',31,38,449,3)
  box('#d57242',31,38,449)
  for(let x=44;x<480;x+=32){
    box(ink,x,37,3,5)
    box('#80808b',x,38,2,3)
  }
  cable(0,36,113,41,14)
  cable(24,35,106,42,12)
  cable(302,39,354,40,19)
  cable(304,40,350,40,15)
  cable(376,34,477,42,13)
  // Fluorescent rails, each pair with a warmer halo under the ballast.
  function lamp(x:number,y:number,w:number){
    glow('#ffeb9c0a',x+w/2,y+4,w*.73,17)
    for(const u of [x+4,x+w-5]){
      box('#0d1424',u-1,y-15,2,15)
      box('#4a596a',u,y-14,1,14)
    }
    box(ink,x-2,y-2,w+4,7)
    box('#617786',x,y-1,w)
    box('#3b4754',x,y,w)
    box('#9a9583',x+1,y+1,w-2,2)
    box('#ffe894',x+2,y+2,w-4,3)
    box('#fffce2',x+3,y+2,w-6,2)
    box('#ffcc6d70',x+4,y+5,w-8)
    box('#fff5bf',x+5,y+3,w-10)
    cone('#ffdf9a09',y+6,x+1,x+w-1,128,x-26,x+w+26)
    cone('#ffefb50c',y+6,x+2,x+w-2,119,x-12,x+w+12)
  }
  lamp(143,44,82)
  lamp(255,44,82)
  lamp(35,49,46)
  lamp(390,46,43)

  // The machine shop. Pegboard, socket rail, combination spanners and hoses.
  box(ink,0,57,109,64)
  box('#344260',1,59,106,58)
  box('#5e6f82',0,59,107)
  for(let y=61;y<101;y+=3)for(let x=0;x<107;x+=3)box('#1e2942',x,y)
  for(let i=0;i<7;i++){
    const x=35+6*i,y=68,h=16-i
    box(ink,x,y+2,2,h)
    box(ink,x-1,y+1,4,4)
    box(chrome,x-1,y,3,4)
    box(iron,x,y,1,2)
    box(steel,x,y+4,1,h-3)
    box(chrome,x,y+5,1,h-6)
    box('#b9ccc4',x-1,y+h,3,2)
    box(iron,x,y+h)
  }
  box(ink,30,62,48,2)
  box(chrome,32,62,44)
  for(let i=0;i<10;i++){
    const x=35+4*i
    box('#161e32',x,87,2,5)
    box(steel,x,87,1,4)
    box('#a8b9ba',x,86,2)
  }
  for(let i=0;i<5;i++){
    const x=81+4*i
    box(i%2?'#c06048':'#b99853',x,71,2,7)
    box(ink,x+1,78,1,10-pick(4))
    box(chrome,x,71)
  }
  box(ink,78,69,24,2)
  box('#8c939a',79,69,22)
  for(const [x,c] of [[13,rust],[18,'#e08044']] as const){
    oval(ink,x,75,11,13)
    oval(c,x,75,10,12)
    oval('#251e31',x,75,8,10)
    oval('#844138',x,75,6,8)
    oval('#212c42',x,75,5,7)
    box('#adadb3',x-1,60,2,5)
  }
  box('#5d2b34',26,77,2,22)
  box('#ec9850',26,77,1,19)
  box(ink,0,93,111,5)
  box('#728799',0,93,109)
  box('#805449',0,94,109,2)
  box('#d9ab6b',0,94,104)
  function bottle(x:number,y:number,c:string,h:number){
    box(ink,x,y-h,5,h)
    box(c,x+1,y-h+1,3,h-1)
    box('#b5bcd1',x+1,y-h-2,3,2)
    box('#eee2c3',x+1,y-5,3,2)
    box('#ffffff66',x+1,y-h+1,1,h-1)
  }
  for(const x of [4,11,18,82,91,98])bottle(x,93,pick(2)?'#2f94a4':rust,7+pick(4))
  box('#222538',0,98,113,33)
  box('#070b18',0,99,111,24)
  for(let x=4;x<112;x+=12){
    box('#334459',x,103,10,19)
    box('#485976',x+1,103,9)
    box('#a1abb2',x+2,109,4)
  }
  function chest(x:number,y:number,w:number,drawers:number){
    const h=drawers*5+6
    box(ink,x-2,y-1,w+4,h+3)
    box('#752637',x,y,w,h)
    box('#a5393a',x+1,y,w-4,h-2)
    box('#dd5a3f',x+1,y,1,h-1)
    box('#d88c66',x,y,w)
    box('#202035',x+1,y+2,w-4,1)
    for(let i=0;i<drawers;i++){
      const v=y+4+i*5
      box('#521b2c',x+2,v,w-6,5)
      box('#cb4739',x+2,v+1,w-6,3)
      box('#f2784a',x+2,v+1,w-6)
      box('#6a3541',x+6,v+1,w-14,2)
      box('#e4beb0',x+6,v+1,w-14)
    }
    for(const u of [x+4,x+w-6]){
      oval(ink,u,y+h+3,2)
      box('#5d7188',u,y+h+2)
    }
    box(iron,x-5,y+1,4,2)
    box('#ede2bf',x+w-10,y+drawers*5+1,3,2)
  }
  chest(43,98,49,5)
  // A tall blue gas cylinder with gauge, brass valve and carrying handle.
  oval(ink,105,103,7,9)
  box(ink,98,103,15,25)
  oval('#285374',105,103,5,7)
  box('#274469',100,103,10,22)
  box('#5e98ad',101,101,2,23)
  box('#d8d5b7',100,104,10,3)
  box('#183049',107,102,2,22)
  box('#f6ce78',103,93,5,4)
  oval(ink,107,92,3)
  oval('#bfd5db',107,92,2)
  box('#8e463b',107,92,2)
  for(const x of [118,340]){
    // Hydraulic two-post lift with caution tape and an emergency disconnect.
    box(ink,x-2,38,19,95)
    box('#343f50',x,40,15,92)
    box('#172236',x+3,40,10,90)
    box('#46566b',x+3,40,1,87)
    box('#788ca0',x,42,2,76)
    box('#151e2e',x-2,40,19,4)
    box('#56647a',x-2,40,19)
    box('#8c4528',x+3,46,9,43)
    box('#eb8839',x+3,46,3,43)
    box('#ba602c',x+6,46,4,43)
    for(let y=49;y<87;y+=7)box('#511f21',x+7,y,2,2)
    box('#17202e',x+2,88,10,17)
    box('#647188',x+3,89,9,13)
    box('#262038',x+4,90,7,11)
    box('#6bdec4',x+5,92,3,2)
    box('#fb583a',x+5,96,4,3)
    box('#080f1e',x-1,105,17,24)
    for(let y=106;y<125;y+=7)line('#d68b40',x,y+4,x+11,y,3,3)
    box(ink,x-4,129,23,5)
    box('#314459',x-4,129,23)
    box('#75869a',x-4,131,3)
    box('#75869a',x+15,131,3)
  }
  for(let i=0;i<2;i++){
    const x=146+18*i
    box(ink,x,57,17,24)
    box('#313550',x+1,58,15,22)
    box('#eee3b9',x+3,61,11,2)
    for(let y=67;y<=74;y+=3)box(i===0?'#707e93':'#ba664c',x+3,y,11)
    box('#496d8a',x+4,74,5,3)
  }
  chest(295,96,36,3)
  // Round extraction fan housing. Its rotor is cached separately.
  box(ink,298,56,34,34)
  box('#485770',299,57,32,32)
  box('#151e31',300,58,30,30)
  oval('#0a1021',315,73,15)
  oval('#697987',315,73,14)
  oval('#25334a',315,73,13)
  box('#9f6d53',304,87,23)
  for(const x of [301,328])for(const y of [59,86])box('#9a9f9b',x,y)
  return wall
}

function studio(){
  const back=room()
  const base=layer(width,height)
  const {box,line,oval,glow,cone}=pixels(base)
  let seed=43
  const random=(max:number)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return Math.floor(max*seed/4294967296)
  }
  base.drawImage(back.canvas,0,0)
  // Polished concrete. Small broken reflections along the shutter join.
  for(let y=127;y<height;y++){
    box(['#222d45','#303b53','#35445e','#35435a','#303e54','#2b354e','#273149','#1f283e','#192135'][Math.floor((y-127)/10)],0,y,width)
    const offset=(y-127)*.36
    box('#ff937c1f',360-offset*2,y,112+offset*2)
    box('#9396bb22',143-offset,y,194+offset*2)
    box('#ffbc6522',116-offset,y,15+offset)
    base.globalAlpha=.22*(height-y)/(height-127)
    base.drawImage(back.canvas,0,Math.round(126-1.27*(y-127)),480,1,random(5)-2,y,480,1)
    base.globalAlpha=1
  }
  // Opaque foot plates are in front of their reflections.
  for(const x of [118,340])base.drawImage(back.canvas,x-4,127,23,8,x-4,127,23,8)
  glow('#ffbd8e0b',399,139,79,30)
  cone('#ffb48812',127,367,423,192,270,346)
  cone('#ffce9816',127,391,427,163,370,403)
  for(let i=0;i<480;i++){
    const y=128+random(82)
    box(random(2)?'#9ec5e41c':'#080c1e27',random(width),y,2+random(15))
    if(i<75)box('#ffbf9952',350+random(101),127+random(25),2+random(13))
  }
  for(let y=131;y<height;y++){
    for(const x of [48,114,187,253,333,409,475]){
      const u=x+(x-240)*(y-131)/111
      box('#0b152a63',u,y,1)
      if(y>155)box('#8ba6cc30',u+1,y)
    }
  }
  for(const y of [137,151,172,204]){
    box('#0b122354',0,y,width)
    box('#b3c8d927',0,y+1,width)
  }
  for(let y=134;y<216;y++){
    const d=y-134
    for(const x of [126-d*.86,351+d*.86]){
      box('#cd8848',x,y,4+d/26)
      box('#ffc472',x,y,1)
      box('#c7d9de6b',x+(x<240?8:-5),y,1)
    }
  }
  // Drain cover, fragments of the painted line and wheel tracks.
  for(let i=0;i<18;i++)box('#0c15285c',95+i*17,165,8,2)
  for(let i=0;i<119;i++){
    const y=134+random(82), x=random(2)?126-(y-134)*.86:351+(y-134)*.86
    box('#18203583',x+random(5),y,1+random(3))
  }
  for(const x of [178,299])for(let y=156;y<207;y++){
    const u=x+(x-240)*(y-153)/96
    box('#0911261a',u-8,y,13)
    if(random(3))box('#0909142e',u+random(6),y,2)
  }
  // Stacked used tyres, knurled edges and a five-spoke alloy leaning against them.
  function tires(x:number,y:number,n:number){
    oval('#090c18aa',x,y,25,4)
    for(let j=0;j<n;j++){
      const v=y-j*10-9
      oval(ink,x,v+7,18,4)
      box(ink,x-18,v,37,7)
      oval('#293246',x,v,18,4)
      oval(ink,x,v,13,3)
      oval('#080e1b',x,v,9,2)
      box('#1c2538',x-17,v+2,35,6)
      for(let i=-15;i<18;i+=4)line('#0c1426',x+i,v+2,x+i-3,v+7)
      box('#3d4856',x-16,v+1,12)
      box('#374056',x+10,v+2,6)
      box('#111524',x-17,v+5,35)
      if(j===1)box('#b8afa0',x+7,v+3,4,4)
    }
  }
  tires(14,145,4)
  tires(49,148,3)
  oval('#0b1123bb',46,152,26,3)
  oval(ink,40,137,15)
  oval('#272e41',40,137,14)
  oval('#10172b',40,137,13)
  oval('#8e9aa5',40,137,11)
  oval('#434d66',40,137,10)
  oval(ink,40,137,9)
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5
    line('#7b8c9d',39,136,Math.round(39+9*Math.sin(a)),Math.round(136-9*Math.cos(a)),2,2)
  }
  oval(steel,40,137,4)
  oval(slate,40,137,2)
  // Traffic cones, a hard case and the drain in the opposite corner.
  for(const [x,y] of [[447,139],[464,149]]){
    oval('#10162e8f',x,y+2,18,3)
    box(ink,x-11,y-2,22,5)
    box('#6e342c',x-10,y-1,20)
    cone('#8e362f',y-25,x-2,x+2,y,x-8,x+8)
    cone('#e96935',y-25,x-2,x+1,y,x-8,x+2)
    cone('#ffa85e',y-25,x-2,x-1,y,x-8,x-6)
    for(let k=0;k<2;k++){
      const v=y-18+k*8
      cone('#e5cfb4',v,x-4-k*2,x+4+k*2,v+4,x-5-k*2,x+5+k*2)
      box('#fff5c6',x-4-k*2,v,2,4)
    }
  }
  box('#101629',411,136,25,13)
  box('#8c403b',412,137,23,10)
  box('#be5f47',412,137,23,3)
  box('#25192a',419,133,9,4)
  box('#6f677a',420,134,7)
  for(const x of [415,430])box('#caa675',x,139,2,3)
  box(ink,396,158,75,4)
  for(let i=0;i<18;i++)box('#434a62',397+i*4,158,2,4)
  box('#5f6272',396,157,75)
  // Vignetting and contact shadow under the car.
  for(let i=0;i<7;i++){
    box('#05091914',0,0,width,42-i*5)
    box('#040a1b11',0,0,54-i*8,height)
    box('#040a1b11',426+i*8,0,54-i*8,height)
    box('#05091c1e',0,171+i*7,width,45-i*7)
  }
  glow('#0910271a',240,150,123,9)
  oval('#0b102296',239,148,105,5)
  oval('#070d1bc4',239,147,97,4)
  for(const x of [179,298])oval('#050813',x,151,16,2)
  return base.canvas
}

function vent(frame:number){
  const fan=layer(25,25)
  const {box,line,oval}=pixels(fan)
  oval(ink,12,12,12)
  for(let i=0;i<5;i++){
    const angle=Math.PI*2*(i+frame/12)/5
    for(let length=3;length<=10;length++){
      const a=angle-length*.047
      const x=12+Math.cos(a)*length,y=12+Math.sin(a)*length
      box('#45546a',x-1,y-1,3,3)
      if(length>5)box('#596f89',x-1,y-1,2,2)
    }
  }
  for(let y=-9;y<=9;y+=3){
    const d=Math.floor(Math.sqrt(144-y*y))
    line('#172136',12-d,12+y,12+d,12+y)
  }
  oval('#85919a',12,12,3)
  oval('#2a394f',12,12,2)
  return fan.canvas
}

export function makeGarageArt(canvas:HTMLCanvasElement){
  const ctx=canvas.getContext('2d')!
  const interior=studio()
  const parked=layer(width,height), carArt=layer(196,64)
  const fan=Array.from({length:12},(_,i)=>vent(i))
  const {box}=pixels(ctx)
  let prev:Car|undefined,prevLook:Look|undefined,last=-1
  let lastExpanded=false,left=-1,right=-1,prevLeft:Look|undefined,prevRight:Look|undefined
  function sideBay(x:number,id:number){
    const {box,line}=pixels(parked)
    // Raised platforms place the collection behind the active car. Reuse
    // the full-resolution scratch sprite so noninteger scaling stays crisp.
    box('#101729de',x,72,128,49)
    for(let y=77;y<114;y+=4)box('#273148',x+2,y,124)
    box('#90dcca',x+34,73,60)
    box('#28364d',x+1,115,126,7)
    box('#070f22',x+3,121,122,2)
    for(let j=0;j<7;j++)line('#ed9b4f',x+5+4*j,119,x+7+4*j,117)
    if(id<0){
      parked.fillStyle='#7e92aa'
      parked.font='bold 8px monospace'
      parked.fillText('VACANT',x+49,98)
      return
    }
    const other=cars[id]
    carArt.clearRect(0,0,196,64)
    drawCar(carArt,other.sprite,0,0,other.paint,0,profile.garage[id].look)
    box(ink,x+9,115,110,2)
    parked.globalAlpha=.88
    parked.drawImage(carArt.canvas,x+3,76,122,40)
    parked.globalAlpha=1
  }
  return (car:Car,now:number,look:Look)=>{
    const frame=Math.floor(now/66)
    const expanded=profile.bays.expanded
    const ids=expanded?displayBays():undefined
    const l=ids?.[0]??-1,r=ids?.[1]??-1
    const liveryL=profile.garage[l]?.look,liveryR=profile.garage[r]?.look
    const redraw=prev!==car||prevLook!==look||lastExpanded!==expanded||l!==left||r!==right||
      liveryL!==prevLeft||liveryR!==prevRight
    if(!redraw&&frame===last)return
    last=frame
    if(redraw){
      prev=car;prevLook=look
      lastExpanded=expanded;left=l;right=r;prevLeft=liveryL;prevRight=liveryR
      canvas.classList?.toggle('three-bays',expanded)
      parked.drawImage(interior,0,0)
      if(expanded){sideBay(36,l);sideBay(316,r)}
      carArt.clearRect(0,0,196,64)
      drawCar(carArt,car.sprite,0,0,car.paint,0,look)
      // Short distorted reflection on the epoxy, strongest next to the tyres.
      for(let y=0;y<41;y++){
        parked.globalAlpha=(.34-.007*y)*(y%4===3?.62:1)
        const offset=Math.round(Math.sin(y*17)*y/15)
        parked.drawImage(carArt.canvas,0,63-Math.floor(y*1.33),196,1,142+offset,152+y,196,1)
      }
      parked.globalAlpha=1
      parked.drawImage(carArt.canvas,142,88)
    }
    ctx.save()
    const scale=canvas.width/width
    ctx.setTransform(scale,0,0,scale,0,0)
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(parked.canvas,0,0)
    ctx.drawImage(fan[frame%fan.length],303,61)
    if(frame%30<7)box('#ff7670',380,69,2)
    // Dust in the two light shafts drifts at different rates.
    for(let i=0;i<28;i++){
      const t=frame*(.05+i%4*.02)+i*8.3
      const x=143+i*43%194+Math.sin(t*.17)*5,y=53+t%36
      box(i%3?'#fff3c04f':'#ffe9a98f',x,y)
    }
    ctx.restore()
  }
}
