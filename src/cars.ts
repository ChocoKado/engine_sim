// Native 196 × 64 sprites. Keep the bodies static and the wheels on the rollers.
type Context = CanvasRenderingContext2D
const bodies: HTMLCanvasElement[] = []
const axles = [37, 156]
const ink = '#0b0c18', black = '#191829', graphite = '#37374b', steel = '#626a7b'
const silver = '#b2bdcc', white = '#fff9df', ice = '#d5faff', amber = '#ff9325'
const palettes = [
  ['#673226', '#ad5612', '#e18c05', '#ffbc00', '#ffdd14', '#fff787', '#fffdd0'],
  ['#570c27', '#941127', '#c81d21', '#f3331d', '#ff502b', '#ff8853', '#ffe6af'],
  ['#101638', '#152d68', '#0b449b', '#0869dc', '#168cff', '#57bcff', '#c5fcff'],
  ['#261c36','#582044','#98223a','#cf1837','#ff4258','#ff8795','#ffdbe7'],
  ['#29303f','#58697c','#92a1b6','#c4d0db','#e2edf3','#fdfdff','#ffffff'],
  ['#512332','#993423','#d65713','#ff7319','#ff9e21','#ffcb5d','#fff4bc']
]

function paintBody(ctx: Context, model: number, paintIndex: number) {
  const [dark, shade, low, base, paint, shine, flash] = palettes[paintIndex]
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
    // Tall wing rising from the curved rear deck
    poly(ink, 6,25, 10,17, 7,9, 1,7, 1,4, 22,4, 22,7, 14,9, 20,17, 29,20)
    poly(low, 9,23, 11,17, 8,8, 12,8, 18,18, 23,20)
    poly(paint, 9,22, 12,18, 9,8, 11,8, 16,18, 21,20)
    rect(base,2,5,19,2)
    rect(flash,3,5,15)
    line(shine,10,9, 15,18, 20,20)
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
  } else {
    drawFastback()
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
  }

  for (const x of axles) {
    // Three stepped rings follow the arch, including the painted inner lip.
    for (let dy=-19;dy<=6;dy++) {
      const width = (r:number) => Math.floor(Math.sqrt(r*r-Math.min(dy,0)**2))
      const w=width(19.1)
      rect(dy<-13?shine:low,x-w,48+dy,2*w+1)
      if (dy < -18) continue
      const v=width(18.3)
      rect(dy<-5?paint:shade,x-v,48+dy,2*v+1)
      if (dy < -16) continue
      const u=width(16.7)
      rect(ink,x-u,48+dy,2*u+1)
    }
    rect(flash,x-4,29,8)
  }
}

function paintWheel(ctx: Context, x: number, angle: number, model: number) {
  const y = 48
  function disc(c:string,r:number) {
    ctx.fillStyle = c
    for (let dy=-r;dy<=r;dy++) {
      const w = Math.floor(Math.sqrt((r+.35)**2 - dy*dy))
      ctx.fillRect(x-w, y+dy, 2*w+1, 1)
    }
  }
  const spokes = model === 2 ? 10 : model === 1 ? 6 : 5
  const rim = model === 2 ? 12 : 11
  const metal = model === 2 ? '#a1abc3' : model === 1 ? '#fff3d0' : '#eff6ff'
  const shadow = model === 2 ? graphite : model === 1 ? '#bda78b' : '#8694ab'
  disc(ink,15)
  disc(black,14)
  disc(ink,13)
  disc(shadow,rim)
  disc(metal,rim-1)
  disc(ink,rim-2)
  disc(model === 2 ? '#252338' : graphite,rim-4)
  ctx.fillStyle = '#e5342b'
  ctx.fillRect(x+rim-6,y-3,3,6)
  for(let i=0;i<spokes;i++) {
    const phase = i*Math.PI*2/spokes + angle - (model === 2 && i%2 ? .24 : 0)
    const dx=Math.sin(phase), dy=-Math.cos(phase)
    for(let r=2;r<rim-1;r++) {
      const u = x+Math.round(r*dx), v = y+Math.round(r*dy)
      if (model === 2) {
        ctx.fillStyle = steel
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

export function drawCar(ctx: CanvasRenderingContext2D, model: number, wheelAngle: number, squat: number, paintIndex = model, frontAngle = wheelAngle): void {
  if (!bodies[paintIndex]) {
    const canvas = document.createElement('canvas')
    canvas.width = 196
    canvas.height = 64
    paintBody(canvas.getContext('2d')!, model, paintIndex)
    bodies[paintIndex] = canvas
  }
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(bodies[paintIndex], 0, Math.max(-1,Math.min(2,Math.round(squat))))
  paintWheel(ctx,axles[0],wheelAngle,model)
  paintWheel(ctx,axles[1],frontAngle,model)
  ctx.restore()
}
