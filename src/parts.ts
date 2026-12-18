import type {Induction} from './sim'

// Shop sprites. Shared castings, fasteners and impellers keep the scale changes legible.
export function drawPart(canvas: HTMLCanvasElement, type: Induction): void {
  canvas.width = 64
  canvas.height = 48
  const ctx = canvas.getContext('2d')!
  const edge = '#0b1020', dark = '#23293e', iron = '#414b66', steel = '#6d82a0'
  const silver = '#a6bed1', light = '#dbf4ff', white = '#ffffed'
  const rust = '#89342c', red = '#e5422d', orange = '#ff8739', gold = '#ffd36b'
  const navy = '#194679', blue = '#238dd2', cyan = '#6deaff'
  function box(c:string,x:number,y:number,w:number,h=1) {
    ctx.fillStyle = c
    ctx.fillRect(x,y,w,h)
  }
  function disc(c:string,x:number,y:number,r:number) {
    for(let k=-r;k<=r;k++) {
      const d = Math.floor(Math.sqrt((r+.35)**2-k*k))
      box(c,x-d,y+k,d*2+1)
    }
  }
  function line(c:string,x:number,y:number,u:number,v:number,width=1) {
    const n = Math.max(Math.abs(x-u),Math.abs(y-v),1)
    for(let i=0;i<=n;i++) {
      box(c, Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n),width,width)
    }
  }
  function shaft(x:number,y:number,w:number,h:number) {
    box(edge,x,y,w,h)
    box(steel,x+1,y+1,w-2,h-2)
    box(light,x+1,y+2,w-2,Math.ceil(h/5))
    box(iron,x+1,y+h-3,w-2,2)
  }
  function pulley(x:number,y:number,r:number) {
    disc(edge,x,y,r)
    disc(silver,x,y,r-1)
    disc(dark,x,y,r-2)
    disc(steel,x,y,r-4)
    disc(edge,x,y,Math.max(2,r-5))
    disc(gold,x,y,1)
    box(white,x-1,y-1,1)
  }
  function turbo(x:number,y:number,r:number,mirror=false,belt=false) {
    ctx.save()
    ctx.translate(x,y)
    if(mirror) ctx.scale(-1,1)
    const t = Math.floor(r*.75), bore = Math.floor(r*.54)
    const outlet = Math.round(r*1.4), h = Math.ceil(r*.59)
    // Hot wheel behind the compressor cover.
    disc(edge,t,1,t)
    disc(belt?navy:rust,t,0,t-1)
    disc(belt?blue:red,t,-1,t-2)
    disc(belt?cyan:orange,t,-2,t-3)
    disc(belt?blue:rust,t,-1,t-5)
    box(edge,-outlet,-r,outlet,h)
    disc(edge,0,0,r)
    disc(iron,0,0,r-1)
    disc(steel,0,-1,r-2)
    disc(silver,-1,-2,r-3)
    disc(light,-1,-3,r-4)
    disc(silver,-2,-1,r-5)
    shaft(-outlet,-r,outlet,h)
    box(edge,-outlet-1,-r-1,4,h+2)
    box(silver,-outlet,-r,2,h)
    box(white,-outlet,-r+1,2,2)
    disc(steel,-1,0,bore+2)
    disc(white,-1,0,bore+1)
    disc(edge,-1,0,bore)
    for(let n=0;n<8;n++) {
      const a=n*Math.PI/4
      for(let k=2;k<bore;k++) {
        const phase=a+k/bore*.66
        const w=k>=4?2:1
        box(k>bore*.7 ? blue : cyan,Math.round(k*Math.sin(phase))-1,Math.round(k*Math.cos(phase)),w,w)
      }
    }
    disc(iron,-1,0,2)
    disc(gold,-1,0,1)
    box(white,-2,-1,1)
    box(white,0,1-r,Math.floor(.33*r))
    if(r>12) {
      box(steel,2,r-3,5,2)
      box(white,3,r-3,2)
      box(steel,t,-7,2,3)
    }
    ctx.restore()
  }
  function blower(x:number,y:number,screw=false) {
    ctx.save()
    ctx.translate(x,y)
    // Top inlet, cast plenum and bolted flange
    shaft(7,6,32,9)
    if(!screw) {
      shaft(3,0,32,13)
      for(const i of [9,19,29]) {
        disc(rust,i,6,4)
        disc(edge,i,6,3)
        box(red,i-3,5,7,2)
        box(orange,i-2,5,5)
      }
    } else {
      shaft(12,1,34,9)
      box(navy,13,2,30,5)
      box(cyan,13,2,30,2)
      for(let i=15;i<43;i+=4) box(edge,i,5,2,2)
    }
    box(edge,1,12,43,22)
    shaft(0,11,46,5)
    shaft(0,32,46,6)
    box(steel,2,16,40,16)
    box(edge,4,16,36,16)
    if(screw) {
      for(let i=0;i<2;i++) {
        const y0 = 16+i*8
        box(rust,5,y0,33,7)
        for(let j=6;j<36;j+=6) {
          const dx = i ? -4 : 4, x0 = i ? j+4 : j
          line(orange,x0,y0,x0+dx,y0+5,2)
          line(gold,x0,y0+1,x0+dx,y0+4,2)
          box(white,j+2,y0+1,2)
        }
      }
    } else {
      box(rust,4,16,36,16)
      for(let i=5;i<38;i+=5) {
        box(red,i,16,4,15)
        box(orange,i,16,2,14)
        box(gold,i,17,2,3)
      }
      shaft(3,21,35,6)
    }
    for(let i=3;i<44;i+=8) {
      box(white,i,12,2,2)
      box(white,i,33,2,2)
    }
    shaft(38,18,13,12)
    pulley(47,24,9)
    ctx.restore()
  }

  switch(type) {
    case 'na':
      // Pleated cone and curved alloy intake.
      shaft(27,17,26,14)
      for(let i=0;i<5;i++) shaft(42+i,15-i*2,14,13)
      box(edge,45,5,18,5)
      box(blue,46,6,16,3)
      box(cyan,47,6,12)
      box(edge,33,15,5,18)
      box(silver,34,16,3,16)
      box(white,34,18,3,3)
      for(let x=4;x<33;x++) {
        const h = 17-Math.floor((x-4)/4)
        box(edge,x,24-h,1,2*h+1)
        box(rust,x,25-h,1,2*h-1)
        box(red,x,26-h,1,h+3)
        box(orange,x,27-h,1,3)
      }
      for(let i=-3;i<=3;i++) {
        line(rust,4,24+i*4,31,24+i*2,2)
        line(i<0?gold:orange,4,23+i*4,31,23+i*2)
      }
      for(const x of [3,29]) {
        const h = x===3?18:12
        box(edge,x,24-h,6,h*2)
        box(steel,x+1,25-h,4,h*2-2)
        box(white,x+1,27-h,4,4)
        box(iron,x+1,20+h,4,2)
      }
      break
    case 'turbo':
      turbo(31,24,19)
      break
    case 'twin':
      shaft(22,23,20,10)
      turbo(18,25,11)
      turbo(45,25,11,true)
      break
    case 'sequential':
      shaft(24,19,24,9)
      turbo(41,21,14,true)
      turbo(15,30,9)
      box(rust,9,11,14,6)
      box(gold,10,11,12,3)
      box(white,12,11,6)
      line(orange,15,16,23,23,2)
      break
    case 'roots':
      blower(4,5)
      break
    case 'screw':
      blower(4,5,true)
      break
    case 'centrifugal':
      turbo(27,23,16,false,true)
      line(steel,36,12,54,19,3)
      line(iron,32,35,54,35,3)
      pulley(50,28,11)
      break
    case 'compound':
      shaft(12,22,11,19)
      shaft(14,33,34,10)
      box(rust,25,32,6,12)
      box(orange,26,33,4,9)
      box(gold,26,34,4,3)
      turbo(24,17,14)
      turbo(46,33,10,true)
      break
    case 'twincharge':
      blower(3,4)
      turbo(46,30,12,true)
      break
  }
}
