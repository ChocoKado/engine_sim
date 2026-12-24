import {classics,classicBody} from './classicArt.ts'

// Native 196 × 64 sprites. Keep the bodies static and the wheels on the rollers.
type Context = CanvasRenderingContext2D
export type Look = {
  color:string;wheel:number;ride:number;aero:number
  rimSize?:number;tireWidth?:number;hood?:number;wing?:number
  stripe?:number;decalColor?:string;number?:string;lightMode?:number
}
export type CarLights={headlights?:boolean;brake?:boolean;signal?:boolean;now?:number}
export const defaultLook = ():Required<Look> => ({
  color:'',wheel:0,ride:0,aero:0,rimSize:0,tireWidth:0,hood:0,wing:0,
  stripe:0,decalColor:'#ffffff',number:'',lightMode:0
})
const stock = defaultLook()
// Ride height is in millimetres. Leave the lowest splitter within the
// sprite under acceleration. The wheel contact patch always stays on row 63.
export function bodyDrop(squat:number, look:Look=stock){
  return Math.max(-1,Math.min(4,Math.round(squat-look.ride/20)))
}

// Use separate keys for geometry and paint, and cap the number of cached
// sprites so scrubbing through a full spectrum cannot fill device memory.
const bodies = new Map<string, HTMLCanvasElement>()
const axles = [37, 156]
const ink = '#0b0c18', black = '#191829', graphite = '#37374b', steel = '#626a7b'
const silver = '#b2bdcc', white = '#fff9df', ice = '#d5faff', amber = '#ff9325'
const palettes = [
  ['#673226', '#ad5612', '#e18c05', '#ffbc00', '#ffdd14', '#fff787', '#fffdd0'],
  ['#570c27', '#941127', '#c81d21', '#f3331d', '#ff502b', '#ff8853', '#ffe6af'],
  ['#101638', '#152d68', '#0b449b', '#0869dc', '#168cff', '#57bcff', '#c5fcff'],
  ['#261c36','#582044','#98223a','#cf1837','#ff4258','#ff8795','#ffdbe7'],
  ['#29303f','#58697c','#92a1b6','#c4d0db','#e2edf3','#fdfdff','#ffffff'],
  ['#512332','#993423','#d65713','#ff7319','#ff9e21','#ffcb5d','#fff4bc'],
  ['#1d1c43','#32316c','#3c4599','#465fde','#6588ff','#8ad1ff','#d4f7ff'],
  ['#582037','#ad3026','#d76511','#ffb900','#ffdf34','#fff49b','#ffffcd'],
  ['#121641','#192380','#1743ae','#1456d3','#3a88ef','#6dbafa','#cbecff'],
  ['#22353b','#3a5151','#667f76','#91a99a','#c1d4b4','#e3f1ce','#ffffee'],
  ['#471022','#831631','#b41e24','#db2923','#fa4830','#ff8a62','#ffdebb'],
  ['#2c3241','#4c5568','#7c8895','#bec6d5','#e6ecfa','#f2f6fc','#ffffff'],
  ['#4b1420','#8f1f27','#cf2d24','#f24329','#eef3fa','#ffffff','#fffdf2'],
  ['#4c0918','#850d1e','#be161c','#e62222','#ff4133','#ff8568','#ffe8cf'],
  ['#0f1333','#1b2259','#263384','#3147b3','#4d6be3','#7ea7ff','#d9ecff'],
  ['#121b24','#1e2d39','#2d4454','#3d5d70','#13b8a6','#6bf3df','#e3fffb']
]

export function bodyPalette(paintIndex:number,color:string) {
  if(!/^#[a-f0-9]{6}$/i.test(color)){
    if(!classics[paintIndex])return palettes[paintIndex]??palettes[0]
    color=classics[paintIndex].paint
  }
  // Blue ambient light on the shaded flanks, warm overhead reflections.
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
  function mix(to:number[],amount:number){
    return '#'+rgb.map((n,i)=>Math.round(n+(to[i]-n)*amount).toString(16).padStart(2,'0')).join('')
  }
  const night=[6,9,30], light=[253,253,255]
  return [mix(night,.77),mix(night,.54),mix(night,.28),color,mix(light,.2),mix(light,.52),mix([255,252,218],.87)]
}

function paintBody(ctx: Context, model: number, paintIndex: number, look:Look) {
  const tones=bodyPalette(paintIndex,look.color)
  const [dark, shade, low, base, paint, shine, flash] = tones
  const originalWing=!look.wing&&look.aero!==2
  const formula=model>=6&&model<=9
  function rect(c: string, x: number, y: number, w: number, h = 1) {
    ctx.fillStyle = c
    ctx.fillRect(x,y,w,h)
  }
  // Polygons use whole scanlines even at the steepest slopes.
  function poly(c: string, ...points: number[]) {
    const ys = points.filter((_,i) => i % 2)
    const end = Math.max(...ys)
    for (let y = Math.min(...ys); y < end; y++) {
      const crossings = []
      for (let i=0, j=points.length-2; i<points.length; j=i,i+=2) {
        const a = points[i+1], b = points[j+1]
        if ((a > y+.5) === (b > y+.5)) continue
        crossings.push(Math.round(points[i]+(points[j]-points[i])*(y+.5-a)/(b-a)))
      }
      crossings.sort((a,b)=>a-b)
      for (let i=1; i<crossings.length; i+=2) rect(c,crossings[i-1],y,crossings[i]-crossings[i-1])
    }
  }
  function line(c: string, ...points: number[]) {
    for (let i=2; i<points.length; i+=2) {
      const x = points[i-2], y = points[i-1], dx = points[i]-x, dy = points[i+1]-y
      const n = Math.max(Math.abs(dx),Math.abs(dy),1)
      for (let k=0; k<=n; k++) rect(c, Math.round(x+dx*k/n), Math.round(y+dy*k/n),1)
    }
  }
  function mirror(x: number,y: number) {
    rect(ink,x+6,y+2,5,5)
    rect(ink,x,y+1,10,4)
    rect(ink,x+1,y,8,6)
    rect(low,x+1,y+1,8,3)
    rect(paint,x+1,y+1,7,2)
    rect(flash,x+2,y+1,5)
  }
  function cabin(x: number, y: number) {
    poly('#14233a',x,y, x+2,y-4, x+2,y-9, x+7,y-9, x+8,y-4, x+12,y,
      x+23,y, x+28,y-4, x+34,y-4, x+39,y)
    rect('#3a567a',x+2,y-9,5)
    line(graphite,x+23,y-4, x+27,y)
  }
  function handle(x: number, y: number) {
    rect(shade,x,y,9,2)
    rect(dark,x+1,y+1,7,2)
    rect(shine,x+1,y,7)
    rect(flash,x+2,y,4)
    rect(shine,x+2,y+3,5)
  }

  if (model === 0) {
    // AP1. Short deck, fabric roof, long flat bonnet and a narrow waist crease.
    poly(ink, 5,23, 8,19, 30,18, 41,10, 53,6, 72,5, 80,6, 109,23, 155,24,
      177,27, 190,32, 192,38, 194,41, 194,49, 195,56, 171,56, 139,57,
      53,57, 21,54, 5,52, 2,44, 2,36, 4,33)
    poly(low, 6,24, 9,20, 34,20, 106,24, 154,25, 176,28, 189,33, 190,38,
      192,41, 192,53, 56,54, 7,50, 4,45, 4,37, 6,33)
    poly(base, 6,25, 10,20, 31,20, 119,25, 157,25, 179,29, 189,34, 191,40,
      191,47, 156,42, 131,47, 71,46, 22,41, 5,45, 4,36, 6,34)
    poly(paint, 7,22, 12,20, 36,20, 113,24, 165,26, 182,30, 179,34,
      139,32, 127,33, 63,30, 31,29, 6,27)
    line(shine, 8,20, 28,20, 60,23, 110,25, 156,25, 178,28)
    line(flash, 106,25, 150,25, 168,27)
    line(shine, 14,24, 55,26, 151,29)
    line(low, 16,25, 52,27, 147,30)
    poly(paint, 51,28, 145,31, 127,34, 63,33)
    poly(low, 55,37, 78,44, 121,44, 139,40, 136,47, 69,47)
    poly(shade,54,46, 67,48, 128,48, 141,46, 139,52, 53,52)
    rect(paint,53,51,87,3)
    rect(shine,57,51,79)
    rect(shade,54,54,85)
    // Soft-top seams and a shallow, raked windshield
    poly(ink, 26,20, 43,9, 53,6, 72,5, 80,6, 111,24, 89,24, 61,23)
    poly(black, 29,19, 45,9, 55,7, 74,6, 79,8, 60,10, 55,21)
    line(steel, 31,18, 44,10, 54,7, 74,6)
    line(graphite, 36,19, 52,9, 59,8)
    line(graphite, 47,20, 52,11, 55,9)
    poly('#294865', 57,21, 61,10, 71,9, 79,10, 99,22)
    poly('#527da1', 59,17, 61,10, 73,9, 79,10, 93,19, 81,15)
    line('#97d2e4', 61,11, 71,9, 79,10, 88,16)
    poly('#6c9ab7', 78,10, 81,12, 72,21, 69,21)
    cabin(59,22)
    line(ice, 81,8, 104,21)
    line(steel, 56,22, 96,23)
    line(shade, 59,23, 59,31, 63,46, 67,49, 106,49, 110,46, 111,34, 109,25)
    handle(64,29)
    mirror(93,19)
    rect(shade,118,38,10)
    rect(flash,119,37,8)
    rect(shade,129,32,5,3)
    rect('#ff641f',129,32,5,2)
    rect(white,130,32,3)
    // Tail strip and chrome exhaust
    poly(ink,5,24, 20,25, 18,31, 5,33)
    rect('#bf1430',6,25,12,5)
    rect('#ff4034',6,26,10,2)
    rect('#ffc99a',6,26,8)
    rect('#ff8b24',14,28,4,2)
    rect('#ffdddd',7,29,5)
    rect(shade,6,34,18)
    rect(shine,5,36,12)
    poly(shade, 5,45, 16,48, 24,47, 20,53, 7,50)
    rect(ink,3,50,12,4)
    rect(silver,3,50,10)
    rect(steel,5,51,4,2)
    // Projector lamp and front lip
    poly(ink,166,28, 179,29, 190,33, 191,39, 176,37)
    poly(steel,169,29, 187,33, 189,37, 177,36)
    poly(ice,171,30, 186,33, 189,36, 181,35, 176,34)
    rect(amber,173,31,3,2)
    rect(white,181,33,4,3)
    rect(shine,176,40,15)
    poly(dark,180,43, 194,42, 194,51, 182,51)
    rect(ink,183,44,11,6)
    rect(graphite,185,45,8)
    rect(graphite,185,48,8)
    rect(paint,174,52,19,2)
    rect(shine,176,52,17)
    if(paintIndex===3){
      // AP2 with a matching hardtop, rear deck spoiler and revised valance.
      poly(ink,24,20, 42,8, 55,4, 78,4, 88,9, 78,8, 54,23)
      poly(paint,27,19, 43,9, 55,5, 77,5, 85,8, 60,9, 54,21)
      poly(base,32,19, 45,12, 60,9, 54,21, 41,20)
      poly(low,36,19, 43,16, 56,13, 54,21)
      line(flash,37,13, 51,7, 59,5, 77,5)
      line(shine,30,19,45,19,56,21)
      if(originalWing){
        poly(ink,4,16, 17,16, 22,20, 8,21)
        line(shine,6,17,16,17,20,19)
        rect(paint,8,18,9,2)
      }
      rect('#820d30',6,25,12,6)
      for(const x of [7,13]){
        rect('#ff4444',x,26,4,4);rect(white,x+1,27,2,2)
      }
      poly(ink,177,43,192,40,192,51,184,51)
      line(flash,179,43,191,40)
      rect(ice,185,44,3,3)
      rect(graphite,181,48,11)
      rect(black,176,54,19,2)
    }
  } else if (model === 1) {
    // A80. Arched hatch, curved glass, a high pedestal wing and scalloped air ducts.
    poly(ink, 3,27, 8,22, 22,19, 53,7, 69,3, 89,3, 100,5, 110,9, 133,22,
      161,24, 178,28, 190,34, 194,40, 195,52, 196,57, 54,57, 18,55,
      4,51, 1,45, 1,37, 3,34)
    poly(low, 5,27, 10,23, 27,19, 67,5, 98,7, 132,23, 160,25, 178,29,
      189,35, 192,40, 193,54, 47,55, 18,53, 6,50, 3,44, 3,37, 5,34)
    poly(base, 5,27, 10,23, 35,18, 116,22, 155,25, 175,28, 188,35, 192,43,
      188,49, 135,46, 72,47, 24,42, 6,46, 3,38, 5,35)
    poly(paint, 5,27, 9,23, 28,19, 77,16, 132,23, 161,25, 180,30, 173,35,
      144,31, 127,35, 95,33, 56,28, 35,27, 11,30)
    poly(shine, 8,24, 26,19, 46,19, 65,23, 45,22, 14,25)
    line(flash, 11,23, 26,20, 39,20)
    line(shine, 109,27, 145,25, 162,26, 179,30)
    line(flash, 133,24, 161,25, 172,28)
    poly(low, 63,32, 80,40, 105,43, 126,40, 140,34, 135,48, 64,49)
    poly(shade, 55,31, 75,44, 107,47, 130,43, 139,39, 135,50, 50,54)
    poly(dark, 54,39, 72,44, 86,47, 71,53, 54,53)
    poly(ink, 57,41, 76,46, 63,53, 55,52)
    line(black, 58,43, 58,50, 68,48)
    line(black, 61,44, 61,49)
    line(shine, 55,38, 67,42, 80,45)
    poly(base, 54,53, 69,52, 82,48, 137,48, 143,43, 140,55, 53,55)
    line(shine, 55,53, 72,52, 82,49, 131,49, 138,46)
    rect(shade,56,54,83)
    // Hatch and side glass
    poly(paint, 21,21, 54,8, 69,4, 88,4, 99,6, 111,11, 134,23, 77,24)
    poly(ink, 24,19, 54,8, 66,6, 49,12, 37,19)
    line('#7f97b4', 28,18, 52,9)
    line(shine, 45,14, 59,8, 71,4, 90,4, 101,7, 112,12)
    rect(flash,67,5,25)
    poly(ink, 45,19, 59,10, 72,7, 91,7, 102,10, 128,24, 72,24, 45,22)
    poly('#2b486a', 49,19, 61,12, 73,9, 91,9, 100,11, 120,22, 73,22, 49,21)
    poly('#4b84a5', 51,18, 63,11, 79,9, 91,9, 102,12, 113,19, 86,15)
    line('#94d9eb', 55,16, 62,12, 73,9, 90,9, 100,11)
    poly('#70aac5', 80,9, 87,9, 73,21, 69,21)
    poly(ink, 67,8, 71,8, 66,23, 62,23)
    line(ice,101,7, 128,21)
    cabin(76,22)
    line(steel, 49,22, 76,23, 112,23)
    line(shade, 63,23, 65,33, 75,43, 91,46, 119,46, 123,42, 123,30, 121,24)
    handle(68,26)
    mirror(111,20)
    // The SZ-R keeps a clean, wingless liftback.
    if(paintIndex!==4&&originalWing){
      poly(ink, 6,25, 10,17, 7,9, 1,7, 1,4, 22,4, 22,7, 14,9, 20,17, 29,20)
      poly(low, 9,23, 11,17, 8,8, 12,8, 18,18, 23,20)
      poly(paint, 9,22, 12,18, 9,8, 11,8, 16,18, 21,20)
      rect(base,2,5,19,2)
      rect(flash,3,5,15)
      line(shine,10,9, 15,18, 20,20)
    }
    poly(dark, 4,27, 9,26, 20,27, 16,33, 4,34)
    rect('#b01135',5,28,12,4)
    rect('#fb2623',5,28,9,3)
    rect('#ffb570',5,28,8)
    rect(amber,14,28,3,3)
    rect(shade,4,35,18)
    rect(shine,4,37,12)
    poly(dark,4,46, 19,50, 21,54, 6,50)
    rect(ink,1,49,14,6)
    rect(steel,3,50,9,4)
    rect(silver,2,50,11)
    rect(ice,3,50,6)
    rect(ink,2,51,3,3)
    // Oval headlamps, bumper ducts and lower grille
    poly(ink,167,29, 177,30, 189,35, 191,39, 181,39, 173,35)
    line(ink,168,29, 178,30, 188,35)
    poly(steel,170,30, 178,31, 187,35, 189,38, 181,38, 175,34)
    line(ice,172,31, 178,32, 186,35)
    rect(amber,174,32,3,2)
    rect(ice,180,33,3,3)
    rect(white,185,35,3,2)
    rect(shine,179,41,13)
    rect(amber,176,41,6,2)
    poly(dark,175,45, 194,43, 194,53, 181,52)
    rect(ink,179,46,4,4)
    rect(ink,186,44,8,8)
    rect(steel,187,46,7)
    rect(graphite,187,49,7)
    rect(base,173,53,21,2)
    rect(shine,176,53,16)
    if(paintIndex===4){
      poly(low,175,42,192,41,193,52,176,51)
      rect(ink,180,45,13,4)
      rect(ice,182,46,4,2)
      line(shine,177,41,191,41)
      rect(black,13,29,5,3)
      rect(ice,14,30,3)
      rect(steel,58,49,7)
    }
  } else if (model===2){
    drawFastback()
  } else if(model===3){
    drawSkyline()
  } else if(model===4){
    drawRotaryCoupe()
  } else if(model===5){
    drawRallySedan()
  } else if (classics[model]){
    classicBody(model,tones,{rect,line,poly,mirror,handle},originalWing)
  } else {
    drawFormula(model-6)
  }

  function drawFastback() {
    // S550. Continuous fastback, high rear haunches and a blunt, undercut snout.
    poly(ink, 3,16, 19,17, 31,14, 61,4, 77,1, 96,1, 107,4, 132,18,
      164,19, 184,22, 192,25, 194,29, 192,38, 194,41, 192,52, 196,54,
      196,57, 51,57, 18,55, 4,50, 1,43, 3,32, 7,24)
    poly(low, 5,18, 22,18, 34,14, 67,4, 95,3, 104,5, 132,20,
      163,20, 183,23, 191,26, 192,29, 190,39, 192,42, 190,52,
      169,54, 51,54, 18,53, 7,48, 3,43, 5,33, 9,25)
    poly(base, 6,18, 19,18, 35,15, 114,17, 169,21, 184,24, 191,26,
      190,38, 191,42, 175,44, 145,34, 125,39, 79,42, 51,37, 27,38, 5,41)
    poly(paint, 7,18, 25,17, 44,13, 83,19, 113,19, 165,20, 189,25, 179,28,
      138,27, 105,31, 60,27, 29,23, 10,23)
    poly(shine, 10,18, 39,15, 65,20, 87,23, 66,23, 37,19, 11,20)
    line(flash,10,18, 35,16, 56,19)
    poly(shine, 75,24, 129,21, 160,21, 186,24, 145,24, 115,26)
    line(flash,136,21, 161,21, 182,23)
    poly(shade, 22,22, 42,22, 65,26, 112,27, 155,24, 139,27, 109,29, 62,28, 44,24)
    poly(low, 59,30, 104,33, 138,29, 131,40, 74,42)
    poly(shade, 56,34, 66,40, 114,40, 141,35, 137,50, 55,50)
    poly(dark, 55,38, 65,47, 130,44, 141,38, 138,51, 54,52)
    poly(base, 54,49, 121,46, 134,43, 141,37, 139,52, 53,53)
    line(shine,57,49, 123,46, 134,43)
    rect(black,52,53,91,3)
    rect(steel,58,53,77)
    // Dark center stripes edge the roof and run the length of the bonnet.
    poly(black, 24,17, 62,4, 77,2, 98,2, 108,5, 132,19, 164,19,
      190,24, 191,26, 164,22, 129,21, 98,10, 70,9, 38,16)
    line(graphite, 35,14, 62,5, 77,2, 96,2, 107,5, 133,19, 164,20, 187,24)
    poly(paint, 34,16, 62,6, 77,4, 96,4, 107,7, 130,20, 107,22, 64,22)
    line(shine, 51,11, 67,6, 78,5, 96,5, 104,7, 124,18)
    poly(ink, 41,16, 66,7, 75,6, 96,6, 105,8, 128,22, 90,24, 63,21)
    poly('#233654', 46,16, 66,9, 79,8, 95,8, 103,9, 121,21, 88,22, 63,19)
    poly('#476c93', 47,16, 69,8, 95,8, 104,10, 114,16, 81,14)
    line('#90bfdf', 51,15, 68,9, 86,8, 100,9)
    poly('#698bab',78,8, 89,8, 74,20, 66,19)
    poly('#54799b',91,8, 95,8, 79,21, 76,21)
    poly(ink, 64,8, 69,7, 67,21, 61,20)
    line(steel, 43,16, 65,21, 90,23, 113,22)
    line(ice,106,5, 129,18)
    cabin(76,22)
    line(dark,64,21, 61,29, 61,39, 66,46, 119,44, 123,41, 124,32, 122,23)
    handle(68,26)
    mirror(111,18)
    rect(ink,133,31,6,3)
    rect(ice,133,31,2,2)
    rect(ice,137,31,2,2)
    rect('#ee3133',135,33,1)
    // Three inset vertical tails, integrated diffuser and twin exhaust tips
    poly(ink, 7,22, 22,23, 18,32, 4,32)
    for (const x of [9,13,17]) {
      line('#ff4546',x,24,x-2,30)
      line('#ffe2ae',x+1,24,x-1,30)
      line('#bc1d36',x+2,24,x,30)
    }
    rect(shine,5,33,15)
    rect(shade,8,39,9,3)
    rect('#fa3943',8,39,8)
    poly(black,3,43, 11,46, 21,46, 22,54, 6,50)
    rect(steel,5,48,12,5)
    rect(silver,4,48,12)
    rect(ink,4,49,3,3)
    rect(ink,9,49,3,3)
    // Brow and three LED bars, black lower fascia
    poly(ink,168,25, 193,27, 192,34, 178,34)
    poly(steel,171,26, 190,28, 189,31, 179,31)
    line(white,172,26, 190,28)
    rect(ice,184,28,4,3)
    for (const x of [174,177,180]) line(ice,x,28,x+2,32)
    rect(amber,174,34,5,2)
    poly(paint,174,37, 191,35, 192,39, 180,39)
    poly(ink,175,41, 194,38, 192,52, 179,51)
    rect(graphite,180,42,5,6)
    rect(ice,180,43,4,2)
    rect(graphite,188,41,5)
    rect(graphite,188,44,5)
    rect(graphite,188,47,5)
    rect(paint,174,51,18,2)
    rect(steel,174,54,20)
    if(paintIndex===5){
      // Mach 1 satin graphics, chin splitter and a short black deck wing.
      if(originalWing){
        rect(ink,3,10,21,4);rect(graphite,4,10,17)
        rect(black,10,14,5,4);rect(steel,10,14,2,3)
      }
      poly(ink,135,19,156,17,169,20,171,23,146,22)
      rect(graphite,143,19,15)
      poly(black,55,44,76,45,126,43,140,39,139,47,55,50)
      line(shine,57,50,127,47,137,44)
      line('#e7d8b8',57,44,113,43,137,41)
      for(let x=103;x<114;x+=4)line(silver,x,47,x+2,45)
      rect(black,173,53,23,4);rect(steel,175,54,19)
      rect(ink,132,30,9,5);rect(flash,134,31,5)
    }
  }

  function exhaust(){
    rect(ink,2,49,15,6);rect(steel,3,50,11,4);rect(ice,3,50,11)
    rect(ink,2,51,4,3);rect(graphite,8,53,7)
  }
  function drawSkyline(){
    // R34. Angular nose, recessed projector units, kink at the rear quarter glass.
    const nur=paintIndex===9
    poly(ink,2,18,24,16,49,4,60,2,97,2,108,5,134,19,165,20,187,23,
      193,26,193,35,195,38,194,52,196,55,196,57,17,57,2,51,1,36,3,32)
    poly(low,4,20,44,14,131,20,168,21,190,25,191,35,193,39,192,54,
      20,54,5,50,3,38,5,32)
    poly(base,5,19,43,15,162,21,191,26,191,34,178,41,114,44,72,44,4,39)
    poly(paint,4,19,46,13,134,20,169,22,191,26,190,28,112,28,54,25,20,26,4,24)
    poly(shine,6,19,35,16,95,22,164,21,184,24,122,23,51,22)
    line(flash,6,19,23,17,38,17,61,20)
    line(flash,125,21,164,21,184,24)
    line(shade,4,33,38,29,70,31,129,32,150,29)
    line(shine,5,34,39,30,71,32,128,33,150,30)
    poly(shine,54,26,92,27,146,26,138,28,83,28)
    poly(shade,51,38,84,44,120,43,141,38,139,52,52,52)
    poly(base,50,51,126,49,139,43,139,55,51,55)
    line(shine,56,51,125,50,138,45)
    rect(shade,54,53,85,2)
    // Roof and triangular rear glass
    poly(paint,22,18,50,5,60,3,97,3,108,6,134,20,110,22,41,20)
    poly(ink,25,17,51,5,58,5,41,16)
    line('#809db8',29,16,49,6)
    line(shine,39,12,53,5,61,3,97,3,107,6,132,19)
    rect(flash,62,4,32)
    poly(ink,40,18,55,8,64,6,96,6,106,9,129,22,70,22,42,20)
    poly('#2a4766',45,18,57,9,66,8,95,8,104,10,122,20,70,20)
    poly('#527d9b',46,17,57,9,66,8,96,8,105,10,113,15,85,12,72,12)
    line('#a3d0df',49,16,59,9,65,8,96,8,106,11)
    poly('#74a9c3',87,8,95,8,81,20,75,20)
    poly(ink,67,7,73,7,70,21,64,21)
    cabin(78,20)
    line(ice,109,7,131,19)
    line(steel,42,20,67,21,118,21)
    line(dark,65,22,63,29,67,44,71,48,121,47,125,43,124,26,120,22)
    handle(69,24);mirror(112,17)
    line(low,27,20,26,25,34,25,34,21)
    rect(ink,132,33,6,4);rect(silver,133,33,4);rect('#ff304c',134,34,3,2)
    if(originalWing){
      poly(ink,3,4,22,4,23,8,18,9,17,16,22,17,7,19,10,15,10,9,3,9)
      rect(nur?graphite:base,4,5,17,3)
      rect(nur?silver:flash,5,5,15)
      rect(low,11,9,5,8);rect(shine,12,9,2,7)
      rect(ink,4,6,3,5);rect(paint,5,6,2,4)
    }
    poly(ink,3,22,19,23,15,30,3,30)
    rect('#aa1024',4,23,11,6)
    rect('#ff3830',4,23,8,4);rect('#ffbea7',5,24,5)
    rect(white,5,28,6);rect(amber,13,24,3,3)
    rect(shine,3,36,15);rect(dark,4,44,14,4);rect('#f7493f',5,45,9)
    exhaust()
    poly(ink,166,25,192,26,192,34,177,33,171,31)
    poly(steel,170,26,190,27,190,32,178,32)
    line(ice,170,26,190,27)
    rect(amber,174,28,4,3);rect(white,181,28,3,3);rect(ice,187,28,3,3)
    rect(shine,176,35,16);rect(shade,176,37,16)
    rect(ink,178,40,5,10);rect(graphite,179,41,3,8)
    rect(ink,186,39,8,13)
    for(let y=42;y<52;y+=3)rect(steel,186,y,7)
    rect(black,173,53,23,4);rect(steel,175,54,18)
    if(nur){
      poly(black,139,22,149,18,164,19,170,23)
      line(steel,142,21,150,19,162,20)
      rect(ink,150,21,11)
      rect(black,56,53,82,4);rect(steel,60,53,69)
      rect('#ff532f',178,46,4,2)
      rect(graphite,129,40,7,4);rect(silver,128,40,5)
    }
  }

  function drawRotaryCoupe(){
    // FD. Deeply curved rear glass, recessed handle, low hood and pop-up lamp.
    const spirit=paintIndex===10
    poly(ink,2,31,8,25,25,21,48,12,64,7,74,6,90,6,102,8,112,12,135,25,
      158,26,175,30,188,35,194,41,195,53,196,57,42,57,15,54,2,48,1,40)
    poly(low,3,32,9,26,31,20,73,18,132,26,157,27,176,31,190,38,193,43,193,54,
      42,55,15,52,4,47)
    poly(base,4,31,10,26,41,17,117,23,137,26,161,28,179,33,191,39,193,44,187,47,
      145,40,111,48,79,45,32,39,4,44)
    poly(paint,4,30,17,24,43,17,110,23,131,27,159,27,174,31,165,33,142,32,
      124,36,106,33,80,31,49,29,28,27,8,31)
    line(shine,6,29,16,24,29,21,43,21,73,26)
    line(flash,10,27,24,23,36,22)
    line(shine,57,28,104,30,136,28,163,28,178,32)
    line(flash,128,28,140,27,157,27,174,31)
    poly(low,55,32,85,43,106,44,126,39,138,36,138,47,64,49)
    poly(shade,53,38,65,46,110,46,137,39,140,52,53,54)
    poly(base,53,50,71,50,122,47,140,43,143,54,52,55)
    line(shine,54,50,77,50,124,47,137,44)
    line(shade,54,54,136,54)
    // Flush canopy
    poly(paint,23,22,49,13,67,8,74,7,91,7,102,9,113,14,135,26,85,26,50,22)
    poly(ink,24,22,50,12,66,8,55,13,44,22)
    line('#9bc3da',29,20,49,13,60,10)
    line(shine,42,20,56,12,67,8,75,7,91,7,102,9,112,14)
    rect(flash,72,8,20)
    poly(ink,45,21,58,13,70,10,93,10,102,12,129,27,83,26,52,24)
    poly('#284369',49,21,59,15,72,12,93,12,102,14,121,25,72,23)
    poly('#5686a7',49,21,59,15,72,12,93,12,101,14,111,20,83,17,63,19)
    line('#a8dbf3',53,19,61,15,71,12,93,12,101,14)
    poly('#75b5ce',87,12,93,12,79,24,74,23)
    cabin(77,24)
    poly(ink,63,13,72,11,67,25,58,24)
    rect(steel,63,17,2,5)
    line(ice,109,12,130,24)
    line(shade,61,24,61,32,67,43,79,48,115,46,119,41,119,30,117,26)
    mirror(108,22)
    poly(dark,123,32,141,31,134,49,120,51,123,43)
    poly(ink,125,33,140,32,132,47,123,49)
    poly(low,126,35,132,33,128,45,124,46)
    line(flash,122,32,140,30)
    rect(amber,125,29,5,2)
    if(originalWing){
      const up=spirit?9:16
      poly(ink,5,24,10,up+4,2,up+3,2,up,22,up,23,up+4,16,up+5,22,22,9,26)
      poly(low,8,24,12,up+3,15,up+3,19,22)
      rect(paint,3,up+1,19,2)
      rect(flash,4,up+1,13)
      line(shine,13,up+4,18,22)
    }
    poly(ink,3,29,9,27,26,28,18,35,3,36)
    rect('#ad1734',4,30,14,4);rect('#f54245',5,30,10,3)
    rect('#ffc2a7',5,30,6);rect(amber,15,30,4,2)
    rect(shine,4,37,12);rect(dark,4,44,12,3);exhaust()
    if(!spirit){
      poly(ink,157,27,173,21,178,22,178,32,169,30)
      poly(paint,160,27,172,23,174,24,174,30)
      rect(ice,175,23,2,7)
      line(flash,162,26,172,23)
    }else{
      line(shade,158,27,170,31,182,33)
      rect(black,54,53,86,4);rect(steel,55,53,80)
    }
    poly(ink,170,32,184,34,192,39,183,39,177,37)
    line(ice,174,33,183,35,189,38)
    rect(amber,178,35,4,2);rect(white,185,36,3,2)
    poly(ink,178,45,194,41,194,51,182,52)
    rect(steel,188,45,5);rect(graphite,188,48,6)
    rect(paint,174,52,20,3);rect(shine,178,52,15)
    if(spirit)rect(black,173,54,23,3)
  }

  function drawRallySedan(){
    // Impreza. Four doors, tall greenhouse, flared arches and a bonnet scoop.
    const wrx=paintIndex===11
    poly(ink,2,20,9,16,27,16,47,4,60,1,103,1,114,4,137,20,168,21,188,25,
      192,28,192,37,195,41,194,57,23,57,6,53,1,47,1,37,3,34)
    poly(low,4,21,9,17,33,16,133,21,166,22,185,25,191,29,190,37,193,42,192,54,
      19,54,5,50,3,44,4,36)
    poly(base,4,20,9,17,40,16,130,21,168,22,186,26,190,29,191,38,186,44,128,42,
      114,46,67,46,39,38,4,42)
    poly(paint,4,20,12,17,57,15,132,21,165,22,188,27,187,30,132,29,91,27,23,24,5,25)
    line(shine,7,18,28,17,62,21,121,23,167,22,186,26)
    line(flash,9,18,24,17,43,19)
    line(flash,126,23,165,22,181,25)
    line(shade,17,28,44,27,111,30,158,29,186,33)
    line(shine,18,29,44,28,111,31,158,30)
    poly(low,55,35,76,43,128,42,141,39,136,49,55,49)
    poly(shade,53,44,75,47,129,45,143,40,137,53,54,54)
    poly(base,52,51,127,49,139,44,142,54,53,55)
    line(shine,54,51,128,49,139,44)
    // Steep rear windshield and two separate doors
    poly(paint,25,17,48,5,61,2,100,2,113,5,136,21,84,22,41,18)
    poly(ink,28,16,48,5,52,5,37,16)
    line(steel,30,15,47,6)
    line(shine,39,11,50,5,62,2,101,2,113,5,131,18)
    rect(flash,62,3,38)
    poly(ink,38,16,51,6,60,5,102,5,111,8,131,22,97,22,47,19)
    poly('#304f72',43,16,53,8,65,7,102,7,109,9,124,20,96,20,48,17)
    poly('#5985a6',43,16,53,8,65,7,102,7,109,9,117,15,92,12,56,14)
    line('#a3d3e2',46,14,54,8,63,7,102,7,109,9)
    poly('#80b8d9',69,7,75,7,65,17,60,17)
    poly('#81b1d1',96,7,103,7,91,20,85,20)
    cabin(84,20)
    poly(ink,77,5,83,5,82,21,76,21)
    line(ink,52,8,50,18)
    line(ice,113,6,134,20)
    line(steel,43,18,82,21,121,21)
    line(dark,48,19,45,23,47,30,57,40,63,49,119,48,124,44,126,25,122,22)
    line(dark,78,20,78,33,81,48)
    handle(52,23);handle(85,25);mirror(114,18)
    rect(amber,131,32,6,2);rect(white,132,32,4)
    // Hood scoop facing forward
    poly(ink,139,21,147,wrx?18:15,160,wrx?18:15,161,22)
    poly(paint,142,21,149,wrx?19:16,157,wrx?19:16,157,22)
    rect(flash,148,wrx?19:16,10)
    if(originalWing){
      const up=wrx?12:3
      poly(ink,4,up,25,up,24,up+4,19,up+5,24,17,5,18,6,up+3,4,up+3)
      rect(base,5,up+1,18,2);rect(flash,6,up+1,15)
      rect(low,8,up+3,8,16-up-2)
      rect(paint,10,up+3,4,16-up-2)
      rect(shine,10,up+3,1,16-up-2)
    }
    poly(ink,4,20,17,21,14,32,3,33)
    rect('#a81238',5,21,10,10);rect('#ff4a49',5,22,8,8)
    rect(ice,6,24,9,3);rect(amber,13,24,2,3);rect(white,6,22,6)
    rect(shine,4,35,12);rect(dark,3,45,13,4);exhaust()
    poly(ink,169,25,191,27,192,36,179,35,174,33)
    poly(steel,172,26,190,28,191,34,180,34)
    rect(ice,182,28,6,5);rect(white,183,29,4,3)
    rect(amber,176,28,4,3);line(ice,172,26,188,28)
    rect(paint,177,37,15,2)
    rect(black,178,40,15,11)
    rect(graphite,179,41,8,9)
    rect(wrx?ice:amber,180,43,5,5)
    rect(white,181,44,3,2)
    rect(steel,189,43,4);rect(steel,189,46,4)
    rect(shine,175,52,18)
    rect(ink,173,55,21,2)
    if(!wrx){
      rect(shade,55,53,84,3);rect(shine,56,53,78)
      rect('#ed392e',16,51,4,8);rect('#ed392e',135,51,4,8)
    }
  }

  function drawFormula(era:number){
    // Open-wheel single-seaters across four regulations:
    // 0 = 1988 1.5L V6T, 1 = 2004 3.0L V10, 2 = 2012 2.4L V8 KERS, 3 = 2024 1.6L V6T ERS.
    const low88=era===0, v10=era===1, kers=era===2, halo=era===3
    // Flat carbon floor, rear diffuser kick and plank shadow.
    poly(ink,3,44,18,41,176,43,194,48,194,57,14,57,3,53)
    rect(black,14,52,166,5)
    rect(graphite,20,54,154,2)
    poly(dark,4,44,24,38,56,38,54,53,6,52)
    // Main monocoque tub, engine cover and nose profile per era.
    if(low88){
      // 1988 low wedge chassis, tall roll hoop, wide flat rectangular sidepods.
      poly(ink,18,24,48,22,74,10,85,10,95,21,134,24,168,31,191,41,192,53,18,53)
      poly(base,20,25,52,23,75,12,84,12,95,22,135,25,168,32,189,42,188,50,20,50)
      poly(paint,22,25,68,21,96,22,140,26,174,35,166,40,94,37,24,36)
      // Red-and-white two-tonechevron split when using factory or custom paint.
      poly('#f4f7fc',56,23,95,22,136,26,162,32,146,37,88,36,64,29)
      line(flash,75,12,84,12,95,22,136,25,169,32)
      // Exposed steel roll hoop & turbo air scoop.
      poly(steel,74,11,83,11,89,22,85,22,81,14,76,22,72,22)
      rect(ink,67,16,8,6);rect(graphite,68,17,6,4)
      // Boxy 80s sidepod + intercooler louvers.
      poly(low,46,31,126,31,132,36,130,51,44,51)
      poly(paint,48,32,124,32,128,36,126,47,48,47)
      line(shine,49,32,123,32)
      rect(ink,122,34,7,12);rect(dark,123,35,5,10)
      for(let x=64;x<106;x+=6)rect(ink,x,34,3,5)
      // Massive low-slung wide 80s rear wing.
      if(originalWing){
        poly(ink,2,13,25,13,25,37,16,38,14,45,6,45,4,37,2,36)
        rect(paint,3,14,21,18)
        rect('#f4f7fc',4,15,19,8)
        rect(flash,4,15,17,2)
        rect(low,4,24,19,8)
        rect(ink,5,19,16,2)
      }
      // Low 80s box front wing.
      poly(ink,170,45,194,45,194,56,168,56)
      rect('#f4f7fc',172,47,21,4)
      rect(paint,171,51,22,4)
      rect(flash,173,47,18)
    }else if(v10){
      // 2004 high-nose V10 screamer: sculpted airbox, chimney winglets & shark gills.
      poly(ink,19,25,44,18,67,6,83,6,94,18,118,21,148,22,184,27,191,32,188,38,174,37,170,48,19,52)
      poly(base,21,26,46,19,68,8,82,8,93,19,120,22,150,23,183,28,189,32,186,36,166,35,160,48,21,50)
      poly(paint,23,25,52,18,69,8,81,8,93,19,149,23,183,28,177,33,125,33,48,34)
      line(flash,69,8,81,8,93,19,148,23,182,28)
      // Overhead oval V10 airbox & white sponsor flash.
      rect(ink,82,9,5,6);rect('#f5f7fc',64,13,18,5);rect(flash,66,13,14)
      // Sculpted sidepod, chimney winglet & 4 diagonal cooling gills.
      poly(low,44,30,122,28,131,34,126,50,42,50)
      poly(paint,46,31,120,29,127,34,122,46,46,46)
      poly(ink,88,21,95,21,97,30,89,30);rect(paint,89,22,6,7);rect(shine,90,22,4)
      for(let i=0;i<4;i++)line(ink,62+i*6,33,66+i*6,40)
      poly(ink,119,31,129,32,126,46,118,46);rect(dark,121,33,6,11)
      line(shine,48,31,118,29)
      // Curved dual-plane 2004 rear wing.
      if(originalWing){
        poly(ink,3,7,23,7,24,30,16,33,14,44,7,44,5,31,3,29)
        rect('#f5f7fc',4,8,18,6);rect(flash,5,8,15)
        rect(paint,4,15,18,13);rect(low,5,21,16,6)
        line(shine,5,15,21,15)
      }
      // Twin front-wing pylons hanging from high nosecone + spoon wing.
      rect(ink,173,35,4,14);rect(paint,174,36,2,12)
      rect(ink,181,35,4,14);rect(steel,182,36,2,12)
      poly(ink,169,47,194,46,194,56,167,56)
      rect('#f5f7fc',171,48,22,3);rect(paint,170,51,23,4);rect(flash,173,48,17)
    }else if(kers){
      // 2012 V8 KERS: tall narrow rear wing, dorsal shark fin & stepped high nose.
      poly(ink,18,23,22,11,67,9,82,6,92,18,124,21,139,21,146,24,186,25,191,29,188,34,172,34,166,48,18,52)
      // Dorsal shark fin & engine spine.
      poly(low,20,23,24,12,68,10,70,24)
      poly(paint,22,22,25,13,67,11,68,22)
      line(shine,25,12,67,10)
      poly(base,44,19,69,9,81,7,91,19,124,22,139,22,146,25,185,26,189,29,186,32,166,32,158,48,20,50)
      poly(paint,46,19,70,9,81,8,91,19,138,22,146,25,184,26,180,30,122,31,46,33)
      line(flash,70,8,81,8,91,19,138,22)
      line(flash,146,25,184,26)
      rect(ink,81,9,5,6)
      // Tightly undercut sidepods with KERS high-voltage amber/red flash.
      poly(low,44,30,121,27,131,32,122,49,42,49)
      poly(paint,46,31,119,28,128,32,119,44,47,44)
      poly(ink,52,44,124,41,121,51,48,51)
      line('#ffcb3d',54,37,88,34,114,35)
      line('#ef343b',56,38,89,35,114,36)
      poly(ink,119,29,130,31,124,45,117,44);rect(dark,121,31,6,11)
      // Tall narrow 2012 rear wing.
      if(originalWing){
        poly(ink,4,4,19,4,20,29,15,34,13,44,7,44,5,30)
        rect(paint,5,5,13,22)
        rect('#ffcb3d',6,6,11,3)
        rect(low,6,15,11,11)
        line(flash,6,5,17,5)
      }
      // Tall vertical nose pylons & wide multi-element 2012 front wing.
      rect(ink,173,32,4,17);rect(paint,174,33,2,15)
      rect(ink,181,32,4,17);rect(steel,182,33,2,15)
      poly(ink,167,47,195,45,195,56,166,56)
      rect(paint,169,48,25,4);rect('#ffcb3d',171,52,22,2);rect(flash,171,48,19)
    }else{
      // 2024 1.6L V6T ERS: Ground-effect venturi floor, downwash sidepod & Halo.
      poly(ink,18,26,38,16,66,7,82,7,94,18,128,21,164,27,192,38,194,45,170,47,18,52)
      poly(base,20,27,40,17,67,9,81,9,93,19,128,22,164,28,190,39,189,43,164,44,20,50)
      poly(paint,22,27,45,17,68,9,80,9,93,19,132,23,166,29,188,39,176,41,120,34,44,35)
      line(flash,68,9,80,9,93,19,130,22,165,28,187,38)
      rect(ink,81,10,5,6)
      // Sweeping water-slide downwash sidepod + teal ERS hybrid ribbon & venturi strakes.
      poly(low,40,34,94,27,128,28,134,34,126,48,38,49)
      poly(paint,42,35,95,28,126,29,131,34,122,44,42,45)
      line('#25f2d6',44,39,88,33,124,34)
      line('#e8fdfb',46,38,88,32,108,33)
      poly(ink,123,29,133,31,129,44,121,43);rect(dark,125,31,6,10)
      // Ground-effect floor edge wing & strakes.
      rect(graphite,54,48,76,4);line(silver,56,49,126,49)
      for(let x=64;x<122;x+=14)line(ink,x,48,x-4,53)
      // Curved modern swept rear wing + lower beam wing.
      if(originalWing){
        poly(ink,2,6,21,8,22,29,16,35,14,44,6,44,3,30)
        poly(paint,4,8,19,10,19,26,4,25)
        line('#25f2d6',5,9,18,11)
        rect(low,5,17,14,8)
        rect(graphite,6,36,12,4)
      }
      // Low drooping ground-effect nose & swept multi-flap front wing.
      poly(ink,168,43,195,42,195,56,166,56)
      rect(graphite,169,45,25,9)
      rect(paint,170,49,24,4)
      line('#25f2d6',171,46,193,45)
      line(flash,172,50,192,50)
    }
    // Cockpit opening, driver helmet & visor (plus titanium Halo on 2024 car).
    poly(ink,86,19,116,21,114,27,85,26)
    // Helmet dome & visor.
    const helm=low88?'#ffcf33':v10?'#f5f7fc':kers?'#49b6ff':'#25f2d6'
    rect(ink,91,13,12,9)
    rect(helm,92,14,10,7)
    rect(white,94,14,6,2)
    rect('#152238',98,16,5,3)
    rect(ice,99,16,3)
    if(halo){
      // Curved Halo protection bar + forward central titanium pillar.
      line(ink,85,20,97,11,115,12,122,22)
      line(ink,85,21,97,12,115,13,121,22)
      line(graphite,86,20,97,12,114,13,120,21)
      line(silver,90,17,98,12,112,13)
      line(ink,114,13,118,22);line(graphite,115,13,119,22)
    }
    // Rear central exhaust pipe & FIA rain/ERS harvest tail lamp.
    rect(ink,3,41,10,6);rect(steel,4,42,7,3);rect(silver,4,42,6)
    rect(ink,2,46,6,5);rect('#c9192b',3,47,4,3);rect('#ff6f61',4,47,2,2)
    // Exposed carbon double-wishbone suspension arms & pushrods at both open axles.
    for(const x of axles){
      const hubX=x, bodyX=x<90?x+15:x-16
      line(ink,bodyX,36,hubX,44);line(graphite,bodyX,37,hubX,45)
      line(ink,bodyX,50,hubX,50);line(steel,bodyX,49,hubX,49)
      line(ink,bodyX,32,hubX,47)
    }
    if(halo){
      // 2024 18-inch front-wheel wake deflector eyebrows.
      poly(ink,141,28,154,26,158,29,144,31)
      line(silver,143,29,154,27)
    }
  }

  if(look.aero===1){
    // Body-colour lip, vented front valance and tapered side extensions.
    poly(ink,52,51,117,52,139,45,140,59,52,59)
    poly(paint,53,53,113,53,138,48,138,56,54,56)
    line(flash,57,53,115,53,136,49)
    rect(shade,53,56,85)
    poly(ink,174,48,180,53,195,51,196,59,171,59)
    rect(paint,173,54,21,3);rect(flash,176,54,16)
    rect(ink,182,46,11,3);rect(silver,184,47,8)
    poly(ink,8,55,22,50,22,59,8,57)
    rect(paint,10,55,11,2)
  }
  if(!formula&&look.hood){
    const hoodY=classics[model]?.roof[7]??[24,24,19,20,26,21][model]
    const tip=classics[model]?.nose??[28,30,24,23,31,26][model]
    if(look.hood===1){
      poly(black,133,hoodY+1,161,hoodY+1,178,tip-1,172,tip+1,146,hoodY+5,132,hoodY+3)
      line(steel,134,hoodY+2,160,hoodY+2,174,tip)
      for(let x=144;x<163;x+=4)line(graphite,x,hoodY+2,x+2,hoodY+4)
    }else{
      poly(ink,135,hoodY+2,148,hoodY-6,165,hoodY-6,165,hoodY+3)
      poly(base,139,hoodY+1,149,hoodY-5,158,hoodY-5,158,hoodY+2)
      line(flash,140,hoodY,149,hoodY-5,162,hoodY-5)
      rect(graphite,160,hoodY-3,4,4)
    }
  }
  const deck=classics[model]?.deck??[21,24,18,19,26,18,22,19,18,19][model]??20
  if(look.wing===2){
    poly(ink,2,deck-4,15,deck-4,26,deck+2,7,deck+3)
    poly(base,4,deck-3,15,deck-3,23,deck+1,8,deck+2)
    line(flash,4,deck-3,14,deck-3,22,deck)
  }
  if(look.wing===3||(!look.wing&&look.aero===2)){
    // Tall lattice strut, twin end plates and carbon-fibre lower trim.
    poly(ink,5,deck,10,7,18,7,22,deck-2,15,deck-1,13,11,10,deck)
    line(steel,7,deck-2,12,6,16,7,19,deck-3)
    line(steel,10,deck-8,18,deck-4)
    rect(ink,0,2,28,5);rect(graphite,1,3,25,2);rect(silver,4,3,20)
    rect(ink,1,1,11,8);rect(steel,3,2,8);rect(paint,2,5,8,2)
  }
  if(look.aero===2){
    poly(ink,51,47,66,52,127,51,141,42,141,60,51,60)
    poly(graphite,53,51,71,54,125,53,139,48,139,57,54,57)
    line(paint,54,54,73,56,123,55,136,52)
    rect(steel,56,58,80)
    rect(ink,172,54,24,6);rect(steel,175,57,21)
    for(const y of [45,49])line(black,180,y,194,y+2)
    poly(ink,8,54,22,52,21,60,7,56)
    line(steel,7,55,18,58)
    rect(ink,139,26,11,2);rect(shade,140,29,7)
    for(let x=0;x<3;x++)line(ink,54+x*4,32,58+x*4,37)
  }
  const accent=look.decalColor&&/^#[a-f0-9]{6}$/i.test(look.decalColor)?look.decalColor:'#ffffff'
  if(look.stripe===1){
    rect(ink,53,41,87,7)
    rect(accent,53,42,87,3);rect(accent,53,46,87)
  }else if(look.stripe===2){
    for(const x of [65,79,93]){
      poly(ink,x-11,50,x+1,33,x+13,33,x+1,50)
      poly(accent,x-9,49,x+2,34,x+10,34,x,49)
    }
  }else if(look.stripe===3){
    rect(ink,55,39,84,10)
    for(let i=0;i<21;i++)rect(accent,55+4*i,40+4*(i%2),4,4)
  }else if(look.stripe===4){
    poly(ink,53,29,76,29,107,42,138,35,138,39,104,50,65,39,53,39)
    poly(accent,53,30,75,30,105,44,138,36,138,38,104,48,64,36,53,37)
    line(white,54,39,65,39,105,50,137,41)
  }
  if(look.number&&/^\d{1,2}$/.test(look.number)){
    // 3 × 5 race numerals use the same pixel grid at all device scales.
    const digits=[0x7b6f,0x2c97,0x73e7,0x73cf,0x5bc9,0x79cf,0x79ef,0x7249,0x7bef,0x7bcf]
    const x=94-4*look.number.length
    rect(ink,x-4,32,8*look.number.length+6,16)
    rect(white,x-3,33,8*look.number.length+4,14)
    rect(accent,x-3,33,8*look.number.length+4,2)
    for(const [i,digit] of [...look.number].entries())for(let j=0;j<15;j++)
      if((digits[Number(digit)]>>(14-j))&1)rect(ink,x+i*8+j%3*2,36+Math.floor(j/3)*2,2,2)
  }
  if(!formula)for (const x of axles) {
    // Three stepped rings follow the arch, including the painted inner lip.
    for (let dy=-19;dy<=6;dy++) {
      const width = (r:number) => Math.floor(Math.sqrt(r*r-Math.min(dy,0)**2))
      const w=width(19.1)
      rect(look.aero===2?graphite:dy<-13?shine:low,x-w,48+dy,2*w+1)
      if (dy < -18) continue
      const v=width(18.3)
      rect(look.aero===2?black:dy<-5?paint:shade,x-v,48+dy,2*v+1)
      if (dy < -16) continue
      const u=width(16.7)
      rect(ink,x-u,48+dy,2*u+1)
    }
    rect(look.aero===2?steel:flash,x-4,29,8)
    if(look.aero===2)for(const side of [-1,1]){
      rect(silver,x+side*18,46,1)
      rect(silver,x+side*15,38,1)
      rect(silver,x+side*9,32,1)
    }
  }
}

const wheels=[
  {spokes:5, rim:11, metal:'#eff6ff', shadow:'#8694ab'},
  {spokes:6, rim:11, metal:'#fff3d0', shadow:'#bda78b'},
  {spokes:10,rim:12, metal:'#a1abc3', shadow:graphite},
  {spokes:6, rim:12, metal:'#ffbd58', shadow:'#a05420'},
  {spokes:5, rim:12, metal:'#525364', shadow:ink},
  {spokes:8, rim:11, metal:'#faffff', shadow:'#b3c8de'},
  {spokes:12,rim:11, metal:'#fcdb70', shadow:'#af6d24'},
  {spokes:6, rim:12, metal:'#b1bbcd', shadow:steel},
]
const originalWheels=[0,1,2,7,0,4,7,0,6,2,4,5,3,1,6,4]
const wheelChoices=[0,5,3,4,2]

function paintWheel(ctx: Context, x: number, angle: number, design: number,look:Look) {
  const y = 48
  function disc(c:string,r:number) {
    ctx.fillStyle = c
    for (let dy=-r;dy<=r;dy++) {
      const w = Math.floor(Math.sqrt((r+.35)**2 - dy*dy))
      ctx.fillRect(x-w, y+dy, 2*w+1, 1)
    }
  }
  const {spokes,metal,shadow}=wheels[design]
  const rim=look.rimSize?Math.round(look.rimSize*.6):wheels[design].rim
  const lip=(look.tireWidth??0)>280?2:(look.tireWidth??0)>220?1:0
  disc(ink,15)
  disc(look.tireWidth===195?'#363444':black,14)
  disc(lip===2?graphite:ink,13)
  disc(shadow,rim)
  disc(metal,rim-1)
  if(lip)disc(lip===2?steel:shadow,rim-2)
  disc(ink,rim-2-lip)
  disc(design===4?'#868da1':design===2?'#252338':graphite,rim-4-Math.floor(lip/2))
  ctx.fillStyle = '#e5342b'
  ctx.fillRect(x+rim-6,y-3,3,6)
  for(let i=0;i<spokes;i++) {
    const phase = i*Math.PI*2/spokes + angle - (design===2 && i%2 ? .24 : 0)
    const dx=Math.sin(phase), dy=-Math.cos(phase)
    for(let r=2;r<rim-1-lip;r++) {
      const u = x+Math.round(r*dx), v = y+Math.round(r*dy)
      if (spokes>=8) {
        ctx.fillStyle = shadow
        ctx.fillRect(u-1,v-1,2,2)
        ctx.fillStyle = metal
        ctx.fillRect(u,v-1,1,1)
      } else {
        ctx.fillStyle = shadow
        ctx.fillRect(u-1,v,3,2)
        ctx.fillStyle = metal
        ctx.fillRect(u-1,v-1,2,2)
      }
    }
  }
  disc(shadow,3)
  disc(metal,2)
  disc(graphite,1)
}

export function headlightsOn(look:Look,auto:boolean){
  return look.lightMode===1||(!look.lightMode&&auto)
}

// Draw transient lighting separately so braking or blinking never dirties
// the cached body. Lamps move with the body even under pitch and squat.
function lamps(ctx:Context,model:number,look:Look,lights:CarLights,offset:number,dy:number){
  const formula=model>=6&&model<=9,spec=classics[model]
  const rear=dy+(spec?spec.deck+6:[26,28,25,24,30,23,46,46,46,46][model])
  const front=dy+(spec?spec.nose+3:[33,35,29,29,35,30][model])
  function glow(color:string,x:number,y:number,w:number,h:number){
    const a=ctx.globalAlpha
    ctx.fillStyle=color
    ctx.globalAlpha=a*.2;ctx.fillRect(offset+x-3,y-3,w+6,h+6)
    ctx.globalAlpha=a*.48;ctx.fillRect(offset+x-1,y-1,w+2,h+2)
    ctx.globalAlpha=a;ctx.fillRect(offset+x,y,w,h)
  }
  const lit=headlightsOn(look,!!lights.headlights)
  if(lit&&!formula){
    glow(ice,184,front,7,3)
    ctx.fillStyle='#ffffff';ctx.fillRect(offset+185,front,5,2)
    if(model===46)glow(ice,187,front,2,7)
  }
  if(lit||lights.brake){
    glow(lights.brake?'#ff3026':'#ec1b30',5,rear,formula?4:10,lights.brake?4:2)
    if(lights.brake){ctx.fillStyle='#fff2c7';ctx.fillRect(offset+6,rear+1,formula?2:7,1)}
  }
  if(!formula&&lights.signal&&Math.floor((lights.now??0)/380)%2===0){
    glow(amber,14,rear,5,3);glow(amber,177,front+1,5,3)
    ctx.fillStyle=white;ctx.fillRect(offset+15,rear,3,1);ctx.fillRect(offset+178,front+1,3,1)
  }
}

export function drawCar(ctx: Context, model: number, wheelAngle: number, squat: number, paintIndex = model, frontAngle = wheelAngle,look:Look=stock,pitch=0,lights?:CarLights): void {
  const key=[model,paintIndex,look.color,look.aero,look.wing,look.hood,look.number,look.stripe,look.decalColor].join('/')
  let canvas=bodies.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = 196
    canvas.height = 64
    paintBody(canvas.getContext('2d')!, model, paintIndex,look)
    if(bodies.size>=64)bodies.delete(bodies.keys().next().value!)
    bodies.set(key,canvas)
  }
  ctx.save()
  ctx.imageSmoothingEnabled = false
  // Separate sprung motion from the wheel contact patches. Use the centre
  // between the axles as the pivot and clamp to the available arch clearance.
  const drop=bodyDrop(squat,look)
  if(pitch){
    ctx.save()
    ctx.translate(97,48)
    ctx.rotate(Math.max(-.036,Math.min(.036,pitch)))
    ctx.drawImage(canvas,-97,drop-48)
    if(lights)lamps(ctx,model,look,lights,-97,drop-48)
    ctx.restore()
  }else{
    ctx.drawImage(canvas,0,drop)
    if(lights)lamps(ctx,model,look,lights,0,drop)
  }
  const design=(look.wheel?wheelChoices[look.wheel]:originalWheels[paintIndex]??classics[paintIndex]?.wheel)??0
  paintWheel(ctx,axles[0],wheelAngle,design,look)
  paintWheel(ctx,axles[1],frontAngle,design,look)
  ctx.restore()
}
