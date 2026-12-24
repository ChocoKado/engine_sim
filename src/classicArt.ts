// The side elevations share axle locations with the original dyno rollers.
// Coordinates describe the rear deck, roof, B pillar, scuttle and nose.
type Profile={
  paint:string; wheel:number; deck:number; nose:number
  roof:[number,number,number,number,number,number,number,number]
  wing?:number; sedan?:boolean; chrome?:boolean; pop?:boolean
}
export const classics:Record<number,Profile>={
  // Japan
  16:{paint:'#e0e7ef',wheel:4,deck:20,nose:28,roof:[10,20,51,2,94,72,130,21],pop:true},
  17:{paint:'#df2628',wheel:5,deck:22,nose:33,roof:[43,22,72,6,103,82,140,25],wing:13,pop:true},
  18:{paint:'#f4261a',wheel:7,deck:23,nose:34,roof:[30,23,76,8,104,86,148,27],wing:16,pop:true},
  19:{paint:'#fff3c9',wheel:5,deck:18,nose:27,roof:[5,18,15,1,87,67,132,19]},
  20:{paint:'#95a9cb',wheel:7,deck:20,nose:27,roof:[24,20,66,4,99,71,134,22],wing:8},
  21:{paint:'#fb600c',wheel:1,deck:25,nose:29,roof:[8,25,53,4,75,55,111,22],chrome:true},
  22:{paint:'#118a73',wheel:7,deck:24,nose:32,roof:[34,24,59,6,81,56,111,24],pop:true},
  23:{paint:'#134acf',wheel:6,deck:18,nose:26,roof:[29,18,53,1,103,74,134,19],wing:3},
  24:{paint:'#e33023',wheel:5,deck:18,nose:25,roof:[29,18,54,2,109,82,138,20],wing:2,sedan:true},
  25:{paint:'#b0163c',wheel:2,deck:22,nose:32,roof:[13,22,61,5,94,65,134,24],wing:11,pop:true},
  // Europe
  26:{paint:'#f22a25',wheel:6,deck:18,nose:23,roof:[34,18,53,2,102,77,126,18],wing:12},
  27:{paint:'#d1af41',wheel:2,deck:17,nose:25,roof:[30,17,57,2,99,76,130,20]},
  28:{paint:'#739bd3',wheel:4,deck:26,nose:33,roof:[18,25,78,2,103,80,129,22],chrome:true},
  29:{paint:'#bfcbd8',wheel:2,deck:25,nose:33,roof:[32,24,72,7,104,83,143,26]},
  30:{paint:'#ed2217',wheel:0,deck:22,nose:36,roof:[20,22,74,6,103,76,141,26],wing:5,pop:true},
  31:{paint:'#f9f9ea',wheel:0,deck:22,nose:34,roof:[22,22,74,6,110,75,145,25],pop:true},
  32:{paint:'#f3351b',wheel:1,deck:22,nose:37,roof:[30,22,71,9,107,79,156,29],wing:5,pop:true},
  33:{paint:'#ffc009',wheel:0,deck:21,nose:36,roof:[39,21,72,8,105,83,150,26],wing:10,pop:true},
  34:{paint:'#323746',wheel:7,deck:17,nose:22,roof:[32,17,55,1,107,82,132,18],wing:2,sedan:true},
  35:{paint:'#bdc6d4',wheel:5,deck:27,nose:30,roof:[20,25,62,2,85,54,105,22],chrome:true},
  // United States
  36:{paint:'#ffb015',wheel:4,deck:21,nose:23,roof:[12,21,57,3,89,68,118,20],chrome:true},
  37:{paint:'#59bec9',wheel:4,deck:23,nose:32,roof:[15,23,79,9,110,86,150,27]},
  38:{paint:'#1668ce',wheel:1,deck:22,nose:31,roof:[16,22,53,6,72,53,103,25],chrome:true,pop:true},
  39:{paint:'#eb4c15',wheel:7,deck:21,nose:24,roof:[24,21,55,5,91,65,121,20],chrome:true},
  40:{paint:'#6b2faf',wheel:4,deck:18,nose:22,roof:[25,18,48,3,94,67,121,17],chrome:true},
  41:{paint:'#1846b6',wheel:0,deck:22,nose:31,roof:[20,22,50,7,72,55,108,25]},
  42:{paint:'#242535',wheel:6,deck:19,nose:26,roof:[19,19,57,3,87,63,119,20]},
  43:{paint:'#a31a34',wheel:1,deck:20,nose:22,roof:[28,20,48,2,97,66,119,19],chrome:true},
  44:{paint:'#b31d2c',wheel:7,deck:23,nose:31,roof:[11,23,64,5,87,69,122,24],pop:true},
  45:{paint:'#434d69',wheel:2,deck:15,nose:21,roof:[22,15,58,1,105,81,138,19],sedan:true},
  46:{paint:'#daab45',wheel:4,deck:24,nose:36,roof:[28,23,81,8,99,79,137,27]}
}

type Brush={
  rect:(color:string,x:number,y:number,w:number,h?:number)=>void
  line:(color:string,...points:number[])=>void
  poly:(color:string,...points:number[])=>void
  mirror:(x:number,y:number)=>void
  handle:(x:number,y:number)=>void
}
const ink='#0b0c18', black='#191829', grey='#374256',steel='#6f8196'
const ice='#d5faff', white='#fffbe5',amber='#ffa427',red='#ff3135'
const chrome='#c5d0d9', gold='#f4b949'

export function classicBody(id:number,colors:string[],brush:Brush,stockWing:boolean){
  const {rect:r,line:l,poly:p,mirror,handle}=brush
  const [dark,shade,low,base,paint,shine,flash]=colors
  const spec=classics[id]
  const {deck:d,nose:n,wing,sedan}=spec
  const [a,b,c,h,e,f,g,k]=spec.roof
  const vintage=spec.chrome
  const mid=[17,18,29,30,31,32,33,37,46].includes(id)
  const wedge=[30,31,32,33,37].includes(id)
  const trim=vintage?chrome:ink
  const edge=n>=30?6:2
  if(id===46){
    prototype()
    return
  }
  // Black outline, surface colour, reflected light and lower rocker.
  p(ink, 2,d+4,6,d, a,b,c-8,h+2,c,h,e,h,e+8,h+2,g,k,162,k+1,184,n-3,193,n+edge,
    192,37+edge,195,41+edge,194,53,196,56,195,57,18,57,3,52,1,46,1,37,3,35)
  p(low, 4,d+4,7,d+1,a,b+1,g,k+1,162,k+2,183,n-2,191,n+edge,190,38+edge,193,42+edge,
    192,54,19,55,5,51,3,46,3,38,5,35)
  p(base,4,d+5,8,d+1,a,b+1,g,k+1,162,k+2,183,n-2,191,n+edge,190,39+edge,
    163,42,141,38,126,42,108,45,66,44,39,37,4,43)
  p(paint,4,d+4,8,d+1,40,b+1,g,k+1,162,k+2,181,n-2,186,n+2,
    156,k+6,117,k+10,52,b+7,19,d+7,4,d+7)
  l(shine,6,d+3,26,b+1,67,b+4,g,k+2,161,k+2,181,n-2)
  l(flash,8,d+2,25,b+1,41,b+2)
  l(flash,g,k+1,161,k+2,176,n-2)
  p(low,53,36,76,41,122,41,143,34,134,50,54,51)
  p(shade,53,43,78,47,116,47,140,40,141,53,51,53)
  p(base,53,52,126,50,140,45,139,55,53,55)
  l(shine,55,52,125,50,137,46)
  r(dark,55,54,84)
  // Glasshouse, pillar, reflected sky and cabin silhouette. The C pillar
  // moves with each roof, from nearly vertical hatchbacks to mid-engine wedges.
  const roofBlack=[18,22,40,41].includes(id)
  const cl=roofBlack?black:base
  const corner=Math.min(f-4,a+Math.min(22,Math.floor(.48*(c-a))))
  const latch=Math.max(47,corner)
  const door=sedan?f:Math.max(54,f-4)
  const end=Math.min(131,g-7)
  const glassTop=h+4
  p(cl,a,b+1,c-8,h+3,c,h+1,e,h+1,e+8,h+3,g,k+1,f,k+4)
  l(roofBlack?steel:shine,a+1,b,c-8,h+3,c,h+1,e,h+1,e+8,h+3,g-1,k)
  l(roofBlack?grey:flash,c-3,h+2,e-2,h+2)
  p(ink,a+2,b,c-8,h+3,c-4,h+3,corner-4,b)
  l(steel,a+4,b-1,c-7,h+4)
  p(ink,corner,b-1,c-3,glassTop,c+3,h+3,e+2,h+3,e+9,h+5,g-3,k+3,f,k+3,corner,b+2)
  p('#254563',corner+3,b,c-1,glassTop+1,e+1,glassTop+1,e+7,h+6,g-9,k+1,f,k+1)
  p('#467b9e',corner+4,b-1,c,glassTop+1,e+1,glassTop+1,e+7,h+6,g-15,k-3,
    e-1,h+10,c,h+9)
  l('#a2cde2',corner+6,b-2,c,glassTop+1,e+1,glassTop+1,e+8,glassTop+3)
  p('#6da6c1',e-4,h+5,e+1,h+5,e-13,k,e-18,k)
  l(ice,e+8,h+3,g-1,k)
  p(ink,f,glassTop-1,f+4,glassTop-1,door+5,k+2,door,k+2)
  if(vintage)l(chrome,corner,b,c-3,glassTop,e+1,glassTop,f>e?g-4:e+8,h+6)
  const seat=door+8
  p('#15213a',seat,k+1,seat+1,k-8,seat+6,k-8,seat+8,k-3,seat+16,k+1)
  r(steel,seat+2,k-8,3)
  r(black,end-8,k-2,10,3)
  l(vintage?chrome:steel,corner,b+2,door,k+2,g-6,k+2)
  l(shade,door,k+3,door-1,35,door+5,48,end-4,48,end,44,end,k+3)
  if(sedan){
    l(dark,latch,b+3,latch,31,59,43,61,48,door+5,48)
    handle(latch+3,b+6)
  }
  if(![25,30,32,33].includes(id))handle(door+4,k+6)
  if(id!==21)mirror(end-11,k-2)

  // Recessed lamps, grille vanes, bumper inserts, side indicators.
  p(ink,3,d+4,21,d+5,18,d+12,3,d+12)
  r('#990c2a',4,d+5,13,6);r(red,5,d+5,9,4)
  r('#ffb49c',6,d+5,7);r(amber,14,d+6,4,2)
  r(ice,5,d+9,4)
  r(shade,4,d+13,14)
  l(shine,4,40,16,41)
  p(ink,3,46,17,50,21,55,6,52)
  r(steel,3,50,12,4);r(chrome,3,50,11);r(ink,2,51,4,3)
  if(mid||id===20||id===23||id===24)r(ink,8,51,3,3)
  p(ink,177,44,194,40+edge,194,52,181,52)
  r(grey,185,46,8);r(steel,187,49,6)
  r(shine,176,53,17)
  if(spec.pop){
    l(low,160,k+3,174,k+6,182,n+2)
    p(ink,172,n,190,n+3,192,n+6,182,n+6)
    l(ice,175,n+1,189,n+4)
    r(amber,184,n+4,5,2)
  }else{
    p(ink,169,n-1,184,n-1,192,n+2,192,n+9,180,n+7)
    p(steel,173,n,184,n,190,n+2,190,n+7,181,n+6)
    l(ice,173,n,184,n,189,n+2)
    r(ice,183,n+2,5,4);r(white,184,n+2,3,3)
    r(amber,177,n+2,4,2)
  }
  if(vintage){
    for(const x of [1,176]){
      r(ink,x,39,19,5);r(steel,x+1,40,17,3);r(white,x+1,40,17)
      r(chrome,x+3,41,11)
    }
    r(chrome,55,53,84);r(ink,55,54,84)
  }
  if(wing!==undefined&&stockWing){
    p(ink,4,wing,25,wing,25,wing+4,17,wing+5,22,d+1,6,d+2,9,wing+4,4,wing+4)
    p(low,11,wing+3,15,wing+3,19,d+1,10,d+1)
    l(shine,12,wing+3,14,d)
    r(paint,5,wing+1,19,2);r(flash,6,wing+1,16)
  }
  if(wedge){
    p(ink,53,46,82,49,140,46,138,54,54,54)
    l(base,54,50,83,52,137,49)
    r(black,173,54,22,3);r(steel,178,54,15)
  }

  function slits(x:number,y:number,count:number,gap=4){
    for(let i=0;i<count;i++,x+=gap){
      l(dark,x,y,x-3,y+8);l(ink,x+1,y,x-2,y+8);l(shine,x+2,y,x-1,y+8)
    }
  }
  function vent(x:number,y:number,w:number){
    p(shade,x,y,x+w,y-4,x+w-4,y+6,x+2,y+11)
    p(ink,x+2,y+1,x+w-2,y-2,x+w-5,y+5,x+3,y+9)
    l(grey,x+3,y+2,x+w-5,y)
    l(shine,x,y-1,x+w,y-5)
  }
  function sideMoulding(color:string,y:number,height=3){
    for(const [x,w] of [[3,17],[54,86],[175,17]]){
      r(dark,x,y-1,w,height+2);r(color,x,y,w,height);r(steel,x,y,w)
    }
  }
  function scoop(top:number){
    p(ink,135,k+2,146,top,161,top,163,k+2)
    p(base,138,k+1,147,top+1,157,top+1,157,k+2)
    l(flash,139,k,148,top+1,156,top+1)
  }
  function flare(x:number,y:number){
    p(low,x-23,38,x-18,y+5,x-8,y,x+9,y,x+19,y+5,x+24,38,x+17,44,x-17,44)
    p(paint,x-22,37,x-17,y+6,x-8,y+1,x+8,y+1,x+18,y+6,x+22,37,x+14,34,x-15,34)
    l(shine,x-22,36,x-16,y+5,x-8,y+1,x+8,y+1,x+18,y+6,x+21,36)
    l(flash,x-10,y+2,x+8,y+2)
  }
  switch(id){
    case 16: // Panda lower cladding, fixed rear glass trim, raised headlamp.
      r(black,4,38,188,14);r(grey,7,40,180);r(ink,56,52,82,4)
      r(ink,4,35,186,2);r(steel,57,46,80)
      r(ink,126,31,9,3);r(amber,127,32,6)
      l(ink,9,20,51,3,77,3);l(chrome,8,21,51,4)
      p(ink,163,22,177,15,182,15,182,28)
      p(base,165,22,176,17,178,17,178,26);r(ice,179,16,2,8)
      r(ink,176,31,16,5);r(amber,180,32,8,2)
      break
    case 17:
      p(ink,43,22,65,11,69,15,60,22)
      vent(55,40,26);r(black,57,42,19,2)
      sideMoulding(low,36,1)
      for(const x of [25,30,35])l(ink,x,20,x+2,22)
      r(ice,182,45,5,3);r(amber,130,32,4,2)
      break
    case 18:
      l(ink,23,23,62,13,78,9,104,9)
      l(dark,3,32,29,31,67,32,177,34)
      vent(53,38,39);p(low,71,39,120,34,86,39,69,45)
      l(shine,57,38,90,34,126,34)
      r(black,4,29,18,4);r(red,5,29,16,2)
      r(ink,177,42,16,9);r(ice,179,43,8,2)
      break
    case 19: // Short hatch, almost vertical C pillar.
      p(ink,6,17,13,3,17,3,12,17)
      if(stockWing){r(ink,4,1,20,4);r(base,5,2,16,2)}
      sideMoulding(low,36,1)
      r(black,5,18,7,12);r(red,6,19,5,9);r(ice,6,22,5,3)
      r(black,121,44,9,3);r(red,127,44,6,3)
      r(amber,132,31,5,3);r(black,178,52,16,3)
      break
    case 20:
      flare(37,24)
      p(ink,163,25,184,26,192,30,191,34,174,31)
      l(ice,165,26,184,27,190,30)
      r(white,181,28,5,3);r(ice,175,28,3,2)
      l(shine,56,40,118,38,143,31);r(black,176,42,6,8)
      r(amber,128,32,5,2)
      break
    case 21:
      l(chrome,10,26,54,5,74,5,111,23)
      flare(156,20);l(shine,45,28,84,34,128,32,138,29)
      mirror(140,17);r(ink,144,21,3,3)
      r(ink,185,28,7,9);r(chrome,186,29,5,7);r(white,188,30,3,5)
      sideMoulding(ink,47,2);r(amber,176,34,5,2)
      break
    case 22:
      p(black,31,24,45,12,58,7,63,9,55,24);l(grey,34,23,49,12,59,9)
      p(ink,155,25,171,18,176,18,176,31)
      p(paint,158,25,171,19,173,19,173,29);r(white,174,19,1,9)
      r(ink,5,28,15,7);r(red,6,29,12,5);r(ice,10,30,4,3)
      r(amber,120,32,5,2);r(chrome,123,32,2);r(black,56,52,82,4)
      break
    case 23:
      scoop(13);flare(37,22);flare(156,22)
      sideMoulding(low,34,1);r(black,176,39,10,12)
      r(gold,177,41,8,8);r(white,178,42,5,4)
      r(red,12,48,6,11);r(red,129,49,7,10)
      break
    case 24:
      flare(37,24);flare(156,23)
      for(let x=141;x<159;x+=5)l(ink,x,20,x+2,23)
      r(black,178,38,15,13);r(steel,179,40,9,9);r(white,180,41,7,7);r(ice,181,42,4,3)
      p(black,54,39,120,49,140,47,139,53,54,49)
      p(white,53,35,115,45,136,45,136,48,109,48,53,39)
      l(shine,55,41,106,50,133,50)
      break
    case 25:
      p(ink,138,24,151,19,163,21,165,24);l(shine,141,23,152,20,161,22)
      vent(54,37,33);l(shine,74,41,111,41,139,36)
      l(ink,21,21,52,10,61,7);r(chrome,61,17,2,6)
      r(black,179,46,6,5);r(ice,180,47,4,3)
      break
    case 26:
      sideMoulding(black,34)
      flare(37,22);flare(156,22);r(black,174,23,18,10)
      for(const x of [177,185]){r(steel,x,24,6,7);r(ice,x+1,25,4,5)}
      r(amber,176,40,7,3);r(ice,183,46,6,3)
      for(const [x,col] of [[116,'#47bdff'],[119,'#253d9c'],[122,red]] as const)l(col,x,31,x+2,28)
      break
    case 27:
      sideMoulding(low,35,1)
      for(let y=27;y<=31;y+=2){r(black,128,y,11);r(steel,128,y-1,11)}
      r(ink,177,27,15,6);r(ice,180,28,4,4);r(ice,186,28,4,4)
      r(amber,174,28,4,3);r(ice,181,44,5,3)
      if(stockWing){r(ink,5,15,19,2);r(base,6,16,17)}
      break
    case 28: // Sloping engine lid, whale tail and upright headlamp buckets.
      flare(37,21);flare(156,23)
      if(stockWing){
        p(ink,0,18,24,19,35,23,10,26,2,23)
        l(steel,2,19,23,20,30,22);r(paint,6,22,19,2)
      }
      p(ink,162,25,179,23,185,25,192,35,181,36)
      p(paint,163,26,179,24,184,26,187,33,181,35)
      l(chrome,180,24,186,33);l(ice,182,25,188,33)
      r(ink,53,49,85,5);r(steel,59,51,73)
      p(black,52,34,59,49,54,52,45,40)
      break
    case 29:
      p(black,32,24,62,16,74,10,78,11,66,24)
      p(ink,51,29,79,34,64,45,52,47)
      l(steel,51,30,75,34,63,43)
      l(shine,59,49,84,43,119,41,140,33)
      p(ink,158,27,176,29,190,38,184,40,169,35)
      l(ice,162,28,175,30,188,37);r(white,175,33,7,3)
      r(black,176,45,15,5);r(ice,6,33,5,2)
      break
    case 30:
      if(stockWing){
        p(ink,3,5,14,6,17,23,4,26);p(base,4,6,12,7,14,23,5,24)
        r(shine,5,8,1,14)
      }
      for(let x=30;x<62;x+=6)l(ink,x,21,x+4,18-Math.floor((x-30)/5))
      slits(22,25,4);vent(54,39,20)
      sideMoulding(ink,35,1)
      r(gold,131,29,4,4);r(ink,175,33,13,3);r(ice,179,34,7)
      break
    case 31:
      p(ink,52,29,115,34,103,46,53,49)
      for(let i=0;i<5;i++){
        l(paint,48,29+i*4,116-i*3,34+i*3)
        l(shine,49,30+i*4,116-i*3,35+i*3)
      }
      r(black,3,26,23,7);r(red,4,27,15);r(red,4,30,15)
      r(ice,181,43,11,3)
      break
    case 32:
      p(ink,39,21,62,13,69,14,65,26,42,26)
      p(base,42,21,59,15,61,16,59,21)
      l(black,65,25,117,25,149,30)
      p(black,53,30,65,31,94,40,65,45,50,42)
      l(shine,55,29,68,30,96,40,65,46)
      flare(37,24);flare(156,25)
      l(ink,88,13,88,27);r(amber,179,41,10,3)
      break
    case 33:
      vent(52,37,37);l(shine,50,25,88,34,132,37)
      p(black,34,22,60,16,71,17,58,25)
      p(base,34,21,60,14,66,15,57,19)
      slits(117,41,3);r(amber,176,40,12,2);r(ice,185,47,6,2)
      break
    case 34:
      flare(37,23);flare(156,23)
      sideMoulding(grey,37,7)
      r(black,174,22,17,11);r(chrome,175,23,15,8);r(ice,181,24,8,6)
      r(amber,174,24,6,7);r(chrome,177,43,11,4)
      for(let y=23;y<=31;y+=3)r(ice,5,y,11)
      break
    case 35:
      for(const x of [37,156]){flare(x,22);l(chrome,x-22,35,x-15,28,x+18,28,x+27,31)}
      p(black,111,30,134,30,126,42,113,43)
      for(let y=31;y<42;y+=4)r(chrome,112,y,20)
      l(chrome,56,25,60,42,96,42,100,24);l(steel,51,28,57,46,98,46,105,24)
      r(chrome,52,2,9,2);r(chrome,80,2,8,2)
      r(ink,182,26,8,12);r(chrome,183,27,6,10);r(white,185,28,4,8)
      break
    case 36:
      scoop(14);p(black,128,21,143,19,180,21,187,25,144,26)
      p(black,52,46,109,46,128,26,143,26,122,51,52,51)
      l(white,54,47,113,47,131,27);r(white,127,30,8,2)
      for(let x=5;x<17;x+=4)r(ink,x,24,2,8)
      if(stockWing){r(black,1,14,22,3);r(ink,9,17,4,5)}
      break
    case 37:
      p(black,23,22,74,12,77,17,58,26)
      vent(54,37,27)
      p('#ff6429',55,45,137,45,135,51,55,52)
      r(ink,57,46,78);r(ink,56,50,79)
      r('#ff6429',78,10,29,3);l(ice,151,28,178,30)
      r(black,4,28,14,8);r(red,5,29,6,6);r(white,6,30,3,3)
      break
    case 38:
      flare(37,20);flare(156,20);slits(119,33,4)
      p(ink,24,19,48,8,53,8,49,22)
      l(shine,49,30,71,35,109,34,132,29)
      r(ink,53,49,85,7);r(chrome,54,50,82,4);r(steel,54,53,81)
      for(let x=62;x<128;x+=4)r(grey,x,51,2,2)
      break
    case 39:
      scoop(16);slits(57,34,3)
      r(ink,4,25,18,8);r(red,5,26,14,5);r(white,10,26,3,5)
      r(black,176,24,17,10);r(chrome,182,25,9,8);r(white,183,26,7,6)
      l(white,62,5,86,5,116,20,166,22,188,24)
      r(black,112,31,22,3);r(chrome,113,31,15)
      break
    case 40:
      p(white,12,19,23,18,19,47,9,47);r(black,14,20,2,27)
      p(black,7,23,22,23,21,30,6,30);r(red,7,25,12,2)
      r(black,175,22,18,11)
      for(let y=23;y<33;y+=2)r(grey,175,y,17)
      for(const x of [71,113]){l(shade,x,31,x+9,34,x-1,41);l(shine,x,32,x+8,34,x,39)}
      break
    case 41:
      flare(156,21);flare(37,23)
      p(ink,108,33,133,29,126,47,108,47,120,40)
      l(shine,104,32,133,28,127,48)
      l(steel,115,35,129,32,124,42)
      r(black,52,49,87,7);r(chrome,55,51,80)
      r(steel,56,52,10,3);r(ink,57,53,7)
      l(ice,51,8,70,8,107,26,149,24,175,28)
      break
    case 42:
      scoop(14);flare(37,22);flare(156,22)
      l(gold,6,20,38,15,56,5,88,5,118,21,156,21,185,25)
      l(gold,58,49,121,49,136,45);slits(125,31,3)
      p(gold,134,22,154,15,151,20,167,20,141,28)
      if(stockWing){r(ink,3,15,20,5);r(gold,5,16,14)}
      break
    case 43:
      scoop(14);sideMoulding(chrome,44,2)
      l(chrome,5,25,33,23,61,29,108,29,169,22)
      r(ink,182,22,11,17)
      for(const y of [23,31]){r(chrome,183,y,9,7);r(ice,184,y+1,7,5)}
      r(black,106,33,15,4);r(chrome,107,34,12,2)
      break
    case 44:
      sideMoulding(ink,36,2);slits(124,28,3)
      l(black,17,22,62,6,87,6,124,25)
      r(steel,58,51,77);r(amber,175,36,10,2)
      r(black,3,27,17,7);r(red,4,28,6,5);r(red,12,28,6,5)
      break
    case 45:
      p(ink,3,15,10,18,13,37,4,36)
      p(red,4,17,8,19,11,35,5,34);l(white,6,20,8,32)
      p(ink,166,21,188,22,192,26,191,38,183,33)
      l(chrome,168,22,186,23,190,26,190,35)
      l(ice,171,23,185,25,187,31);r(amber,188,25,2,9)
      l(shine,15,20,75,28,140,27,176,24);l(chrome,57,49,132,48)
      break
  }

  // LMDh prototype. Extended splitter, teardrop canopy, sail, wheel vents,
  // vertical running lights, illuminated number plate and a two-plane wing.
  function prototype(){
    p(ink,1,28,12,25,37,23,48,20,77,8,92,8,103,11,137,28,154,25,168,26,186,32,
      192,43,190,52,196,54,196,58,9,58,0,53)
    r(black,7,51,184,6);r(steel,15,55,172)
    p(low,3,29,30,25,74,21,132,29,157,26,169,28,185,33,190,41,182,49,125,42,53,52,3,47)
    p(ink,17,24,28,10,78,8,94,17,51,31)
    p(base,20,24,29,12,68,10,75,15,50,22)
    l(flash,29,12,69,10);l(dark,29,15,67,12)
    p(ink,36,25,62,9,79,6,98,8,108,12,140,29,105,35,63,33)
    p(paint,38,25,63,11,78,7,99,10,110,17,84,29)
    p(ink,50,18,71,6,84,6,87,14,67,15)
    r(steel,77,7,8,5);r(ink,79,8,6,4);l(flash,68,8,77,7)
    p(ink,54,28,78,11,95,10,108,13,137,28,107,36,73,34)
    p('#142841',70,27,82,13,96,12,109,15,128,27,108,31)
    p('#4c7891',72,24,82,13,96,12,110,16,121,24,96,18,80,19)
    l(ice,80,15,87,13,98,13,111,17,132,28)
    l(steel,75,26,102,31,133,29);l(black,103,14,110,30)
    r(ink,92,1,1,9);r(steel,93,4,1,5);r(red,84,6,6,2)
    if(stockWing){
      p(ink,0,8,25,5,25,16,17,18,18,27,12,27,9,19,1,19)
      p(base,2,9,23,6,23,15,2,18);l(flash,2,9,22,7);l(black,2,14,22,11);r(steel,14,17,1,9)
    }
    p(ink,4,25,28,21,48,23,87,34,125,28,153,26,176,28,190,36,185,50,132,54,5,52)
    p(paint,3,27,29,23,48,24,77,33,91,35,118,30,147,27,173,29,185,34,169,40,148,39,
      124,34,110,39,75,44,39,33,6,41)
    p(low,3,31,35,27,51,29,73,39,113,38,124,36,140,41,118,49,78,52,52,43,4,42)
    l(flash,5,27,29,23,46,24,77,34,91,35,133,29,162,27,179,31)
    l(shine,52,29,72,36,90,38,113,35)
    p(black,54,37,65,39,94,48,119,43,136,35,139,46,116,52,53,52)
    p(grey,59,40,94,49,119,45,110,49,91,51)
    p(ink,102,37,128,32,125,40,108,44);l(steel,106,38,124,35)
    r(white,80,34,17,12);r(red,80,34,17,2);r(ink,83,37,5,2);r(ink,86,39,2,6);r(ink,83,40,4)
    r(ink,83,43,5,2);r(ink,91,37,3,8)
    for(const x of [24,29,34,39,144,149,154,159])l(black,x,28,x+3,25)
    for(const x of [13,26,53,65,118,133,179])l(steel,x,52,x+3,55)
    mirror(110,23)
    r(steel,1,43,13,3);r(ink,1,44,10);r(red,3,28,14,2);r(red,3,30,2,8)
    l(ice,171,31,184,34,189,46);l(white,184,35,188,46)
    r(white,180,34,4,2);r(ice,181,37,4,2);r(ice,182,40,4,2)
    r(ink,172,51,22,6);r(gold,175,54,20);r(red,173,50,10)
    l(steel,173,43,183,47);l(grey,175,47,190,50)
  }
}
