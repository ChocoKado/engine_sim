import {makeRoadArt} from './roadArt'
import {drawCar,bodyDrop,type Look} from "./cars"
import type {Simulation} from "./sim"
export type Mode="free"|"dyno"|"road"
export function makeBay(canvas:HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const wall = document.createElement('canvas');
  wall.width=320; wall.height=180;
  let pen = wall.getContext('2d')!;
  function rect(c:string,x:number,y:number,w:number,h=1) { pen.fillStyle=c; pen.fillRect(x,y,w,h); }
  function step(c:string,x:number,y:number,dx:number,dy:number,n:number,w=1,h=1) {
    for (let i=0;i<n;i++) rect(c, x+dx*i, y+dy*i,w,h);
  }
  function disc(c:string,x:number,y:number,r:number) {
    for (let v=-r;v<=r;v++) {
      const u=Math.round(Math.sqrt(r*r-v*v));
      rect(c,x-u,y+v,u*2+1);
    }
  }
  let seed=87;
  function rand(n:number) { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return Math.floor(n*seed/4294967296); }
  const night='#101425', steel='#272e46', mid='#3f4b66', trim='#6c7790';
  const cream='#ffe6af', amber='#ffac51', red='#fa5233';
  rect('#111326',0,0,320,180)
  step('#262a40',0,2,0,5,2,320,2)
  step('#33384e',3,0,18,0,18,2,12)
  pen.translate(0,12)
  rect(steel,0,0,320,148);
  for(let y=0;y<120;y+=8) {
    rect('#1f273d',0,y,320);
    step('#1f273d',(y%16?0:11),y,22,0,15,1,8);
  }
  for (let i=0;i<160;i++) rect('#313750',rand(320),rand(104),rand(5)+1);
  // Open roller shutter and the sunset on the far side of the industrial district.
  const sky=['#5f65a0','#756fac','#9975af','#bc80aa','#db86a1','#f09196',
      '#ff9a84','#ffab7c','#ffbd81','#ffc68b','#ffc78c'];
  sky.forEach((c,i)=>rect(c,60,11+i*7,197,7));
  for (let i=0;i<52;i++) {
    const y=rand(6), x=61+rand(167);
    rect(sky[y+1],x,15+y*7+rand(3),rand(24)+3);
  }
  disc('#ffdf9a',210,52,15); disc('#fff3bf',210,52,12);
  rect('#ffb384',194,56,29); rect('#ffae89',194,59,27,2);
  for(let i=0;i<2;i++) {
    const color= i?'#514675':'#996084';
    for(let x=60;x<257;) {
      let h=rand(i?25:27)+15, y=(i?81:69)-h, w=7+rand(16);
      if (x > 172 && x<225) y+=16;
      rect(color,x,y,w,92-y);
      rect(color,x+1,y-3,Math.floor(w*0.6),3);
      if (rand(2)) rect(color,x+3,y-7,1,6);
      for(let k=y+3;k<80;k+=4) for(let j=x+2;j<x+w-2;j+=4) {
        if (rand(3)===0) rect(rand(2)?'#faac8d':'#e38986',j,k,2,1);
      }
      x+=w+1;
    }
  }
  // Towers and wires.
  rect('#403858',92,23,2,57); rect('#403858',87,29,11,2);
  rect('#403858',89,24,9,1); rect('#ff694b',92,21,2);
  for(let x=0;x<145;x++){
    const y=29+Math.round(12*Math.sin(x*0.022));
    rect('#443958',92+x,y,1); rect('#443958',92+x,y+4,1);
  }
  rect('#383351',60,73,200,30); rect('#2c2944',61,75,198,2);
  rect('#605778',60,80,200,1);
  step('#24243e',61,66,14,0,15,2,18);
  rect('#24243e',60,67,200,2);
  rect(night,60,0,199,15); rect('#df7162',62,15,196);
  for(let i=0;i<3;i++) {
    rect(mid,62,4+4*i,195,2); rect('#31354f',62,6+4*i,195);
  }
  for(const x of [53,253]) {
    rect(night,x,0,14,107); rect(mid,x+3,5,9,96); rect(steel,x+4,4,6,94);
    rect('#946176',x+10,15,2,82);
    rect('#e58a7c',x+11,16,1,71);
    step(night,x+5,20,0,10,7,2,2);
    rect(night,x,76,13,25);
    for(let j=0;j<3;j++)step(amber,x+1,81+7*j,2,-1,5,2,3);
  }
  // Vents, pegboard, mounted wrenches, drawers.
  rect('#1c2036',0,0,320,6); rect(night,0,6,320,3);
  for(const x of [0,273]) {
    rect(mid,x,14,49,6); rect(night,x,20,49,2); rect('#7f8293',x,15,49);
    step(steel,x+2,14,17,0,3,2,6);
  }
  rect(night,5,32,40,35); rect(mid,6,33,38,32);
  for(let y=35;y<65;y+=3) step('#2c334a',8,y,3,0,12);
  for(let j=0;j<6;j++){
    const x=10+6*j, y=38+rand(7),c=j<3?'#929cae':amber;
    rect(night,x,y,2,13);
    rect(c,x,y,1,8+rand(5)); rect(c,x-1,y,3,3); rect(mid,x,y,1);
  }
  rect(night,0,70,52,36); rect(trim,0,70,50,2);
  rect('#972740',3,74,41,26); rect('#d53839',5,74,38,25);
  for(let i=0;i<4;i++) {
    rect('#571a35',5,79+i*6,38); rect('#ff6a4c',6,74+i*6,36);
    rect('#811b36',12,75+i*6,25,2); rect('#dca48d',12,75+i*6,24);
  }
  for(let i=0;i<4;i++) {
    const x=7+i*8,h=5+rand(5);
    rect(night,x,70-h,6,h); rect(i%2?'#4497a5':amber,x+1,70-h,4,h-1);
    rect('#cec8bf',x+2,68-h,2,2); rect('#38485e',x+1,72-h,4,2);
  }
  // Painted bay number, utility cabinet and cooling fan.
  rect('#1f253b',271,26,45,38);
  rect(mid,272,27,43); rect('#13182c',272,62,43);
  const digits=['011100010','110110110','110110010','110110010','110110010','110110010','011100111'];
  digits.forEach((line,j)=>[...line].forEach((p,i)=>{ if(p==='1')rect('#f7ac68',279+i*3,33+j*3,3,3); }));
  rect(mid,278,57,28); rect(night,284,78,5,28); rect(night,269,102,34,4);
  disc(night,286,86,19); disc(trim,286,86,17); disc('#333d58',286,86,16);
  disc('#161e33',286,86,14);
  for(let i=0;i<6;i++) {
    const angle=i*Math.PI/3;
    for(let l=0;l<10;l++) {
      const a=angle+l*0.064;
      rect('#4e5c74',283+Math.round(l*Math.cos(a)),83+Math.round(l*Math.sin(a)),6,6);
    }
  }
  disc(mid,286,86,5); disc('#202539',286,86,3);
  step('#2c354e',272,74,0,4,7,29);
  rect('#131625',311,59,4,45); rect(mid,312,60,1,40);
  for(const x of [0,83,184,270]) {
    rect('#15192c',x,4,51,6); rect('#565b70',x+1,4,49);
    rect('#c0b4af',x+3,7,45,2); rect('#fff6d2',x+4,8,43,2);
    rect('#ffe99b22',x+2,10,47,3);
  }
  // Floor, inspection pit, paired rollers.
  rect('#394058',0,105,320,43);
  rect(mid,0,106,320,2); rect('#1c233a',0,111,320,13);
  rect('#50263e',54,111,202,13); rect('#101122',54,115,206,6);
  for(let x=1;x<320;x+=20) rect(steel,x,109,16);
  rect(night,26,120,268,14); rect('#777789',29,120,262,2);
  rect('#293448',30,123,260,8); rect('#626077',28,133,264,1);
  rect('#212739',17,134,286,2);
  for(let x=33;x<290;x+=10)step('#de864a',x,129,1,-1,6,4,1);
  for (const x of [99,218]) {
    rect(night,x-23,118,46,14);
    for(const k of [x-11,x+11]) {
      disc('#111322',k,124,8); disc('#4b566a',k,124,7);
      disc('#272d44',k,124,5); disc('#74768a',k,124,3);
      rect('#b8b4ad',k-2,117,5);
    }
  }
  for(let y=137;y<148;y++){
    for(let i=0;i<10;i++)rect(rand(2)?'#2c324c':'#4a475e',rand(315),y,2+rand(9));
    for(let i=0;i<5;i++)rect('#ed74612f',62+rand(180),y,4+rand(20));
  }
  rect('#33374f',0,148,320,20)
  step('#25293f',0,148,0,12,2,320)
  for(let y=148;y<168;y++) {
    for(let i=0;i<14;i++)rect(rand(2)?'#262c40':'#3b4057',rand(320),y,1+rand(15))
    rect('#b85e5d3b',85+rand(130),y,rand(16))
  }
  for(let side=0;side<2;side++) for(let n=0;n<28;n++)
    rect('#d88350',side===0?30-n:282+n,140+n,7)
  const drawRoad=makeRoadArt()
  pen=ctx;ctx.imageSmoothingEnabled=false
  ctx.scale(3,3)
  let angle=0, drivenOffset=0, lastPops=0, flashAt=-Infinity, launchPop=false
  let lastSim:Simulation|undefined, lastMode:Mode|undefined, lastDistance=0, nextPuff=0
  const smoke:{born:number, distance:number, drift:number, radius:number, life:number}[]=[]
  const marks:{start:number, end:number, born:number, strength:number}[]=[]

  // A layered puff uses opaque pixels within each contour, with alpha fading by age.
  function puff(x:number,y:number,r:number,alpha:number,steam=false) {
    x=Math.round(x); y=Math.round(y); r=Math.round(r)
    const small=Math.round(r*.6)
    ctx.globalAlpha=alpha
    disc(steam?'#656782':'#c1c9e1',x,y,r)
    disc(steam?'#9ba0ac':'#e3edff',x-small,y+1,small)
    disc(steam?'#bec0ca':'#fff9f3',x+1,y-small,small)
    rect(steam?'#d4ced0':'#fffefa',x-r,y-small,r,1)
    ctx.globalAlpha=1
  }
  function drawSkid(distance:number,now:number,strength:number,axles:number[]) {
    // Use the same world coordinates as the lane paint. New rubber stays on the
    // asphalt after the tire has recovered, including the end of a braking run.
    const road=Math.round(distance*14)
    if(strength>0) {
      const tail=marks.at(-1)
      if(tail && tail.end===lastDistance && now-tail.born<140) {
        tail.end=distance
        tail.strength=Math.max(strength,tail.strength)
      } else if(distance>lastDistance) {
        marks.push({start:lastDistance,end:distance,born:now,strength})
      }
      if(now>=nextPuff) {
        smoke.push({born:now,distance,drift:34+rand(31),radius:5+rand(4)+strength*3,life:620+rand(360)})
        nextPuff=now+88-52*strength
      }
    }
    while(marks.length && (now-marks[0].born>2700 || road-Math.round(marks[0].end*14)>axles[axles.length-1]+87)) marks.shift()
    for(const mark of marks) {
      const left=Math.round(mark.start*14)-road
      const width=Math.round(mark.end*14)-road-left
      ctx.globalAlpha=Math.min(1,(2700-now+mark.born)/1000)*(.5+.45*mark.strength)
      for(const axle of axles){
        rect('#080a14',left+axle,142,width,4)
        rect('#1b192c',left+axle,144,width)
      }
      ctx.globalAlpha=1
    }
    for(let i=smoke.length-1;i>=0;i--) {
      const p=smoke[i], age=(now-p.born)/p.life
      const offset=3+(distance-p.distance)*9+p.drift*age
      if(age>=1 || offset>axles[axles.length-1]+95){smoke.splice(i,1);continue}
      for(const axle of axles)puff(axle-offset,141-age*(p.drift*.33+6),2+age*p.radius,.64*(1-age))
    }
  }
  function drawFlame(model:number,y0:number,squat:number,now:number) {
    const t=(now-flashAt)/(launchPop?106:188)
    if(t<0 || t>=1) return
    const x=62+([3,1,4,2,2,2,5,5,5,5][model]??2), y=y0+Math.round(squat)+([52,52,50,52,52,52,43,43,43,43][model]??52)
    const frame=Math.floor(t*10), seed=lastPops*7+frame
    const strength=(launchPop ? .79 : 1)*Math.min(1,.68+t*4,(1-t)*1.8)
    const length=Math.round((32+lastPops%4*3)*strength)
    const tilt=lastPops%2===0?1:-1
    ctx.globalAlpha=Math.min(1,4*(1-t))
    // Tapered lobes with a short blue base, a white-hot core and breaking tips.
    for(let i=0;i<length;i++) {
      const f=i/length, wobble=Math.sin(seed+i*.6)
      const cy=y+Math.round((tilt*2+wobble)*f)
      const h=Math.round((1.8+4.4*Math.sin(Math.PI*f))*strength*(1-f*.68))
      rect('#ff652332',x-i-1,cy-h-3,1,2*h+7)
      rect(i<4?'#6074ff':'#fa4823',x-i-1,cy-h,1,2*h+1)
      if(h>0)rect(i<4?'#85dcff':'#ffb832',x-i-1,cy-h+1,1,2*h-1)
      if(f<.62+wobble*.06)rect('#fffcd3',x-i-1,cy-1,1,h>1?3:1)
      if(f>.47 && f<.9 && h>0)rect('#ff8131',x-i-1,cy-tilt*(h+1),1)
    }
    for(let i=0;i<4;i++) {
      const offset=(i*7+lastPops*5)%13
      rect(i%2?'#ff9250':'#ffe897',x-16-Math.round(t*27)-offset,y+Math.round((offset-6)*(t+1)),2,1)
    }
    ctx.globalAlpha=1
  }

  const contact={RWD:[99],FWD:[218],AWD:[99,218]}
  return (s:Simulation,model:number,mode:Mode,active:boolean,now:number,dt:number,cut:boolean,explode:number,look:Look)=>{
    const advancing=active && dt>0
    if(lastSim!==s || lastMode!==mode || s.distance<lastDistance || cut) {
      lastSim=s; lastMode=mode
      lastDistance=s.distance
      lastPops=s.pops
      drivenOffset=0; flashAt=-Infinity; nextPuff=0
      marks.length=0; smoke.length=0
    }
    if(advancing && s.pops>lastPops) {
      flashAt=now
      launchPop=s.launch
    }
    lastPops=s.pops
    if(cut){
      ctx.save()
      ctx.fillStyle='#101524';ctx.fillRect(0,0,480,216)
      ctx.scale(1.5,1.2)
      drawMotor(ctx,s,model,active,explode,now)
      ctx.restore()
      return
    }
    ctx.save()
    if(mode==='road'){
      drawRoad(ctx,s.distance,now)
      ctx.translate(80,-20)
      rect('#12101e',58,140,202,6)
      const roll=advancing?s.speed/3.6/s.car.radius*dt:0
      const locked=advancing && s.lockup && s.speed>0
      const spin=advancing && !locked?s.slip:0
      angle+=roll
      drivenOffset+=locked?-roll:spin*dt*34
      drawSkid(s.distance,now,locked?Math.min(1,s.speed/24):spin>.08?spin:0,contact[s.setup.drive])
      lastDistance=s.distance
    } else {
      rect('#242940',0,0,480,216)
      // Extend both workshop walls while keeping the rollers aligned to the wheels.
      ctx.save();ctx.scale(-1,1)
      ctx.drawImage(wall,0,0,80,180,-80,-10,80,180)
      ctx.drawImage(wall,240,0,80,180,-480,-10,80,180)
      ctx.restore()
      ctx.translate(80,-10)
      ctx.drawImage(wall,0,0)
      if(mode==='dyno' && active) {
        angle+=Math.min(0.45,Math.max(0,s.rpm-850)*0.00008)*dt*60
        for(const x of [88,110,207,229])rect(night,Math.round(x+4*Math.cos(-2*angle)),Math.round(136+4*Math.sin(-2*angle)),2,2)
      }
    }
    const y0=mode==='road'?79:69
    const shake=(s.temp<65 ? .28:0)+s.knock*.7+(s.fault ? .23:0)
    const squat=active?s.throttle*.65+Math.sin(now/72)*.36+(.18+shake)*Math.sin(now/21):0
    if(s.fault) {
      // A hot engine can vent after shutdown. Evaluate the plume directly so
      // engine-off redraws with zero dt never enqueue a batch of particles.
      for(let i=0;i<9;i++) {
        const age=(now/1770+i/9)%1
        const drift=active && mode==='road'?Math.min(75,s.speed*.55):0
        const x=215+Math.sin(i*7+age*6)*age*9-(drift+7)*age
        puff(x,y0+22-age*48,2+age*9,.7*(1-age),true)
      }
    }
    if(active){
      for (let n=0;n<7;n++) {
        const age=(now/620+n/7)%1
        ctx.globalAlpha=(1-age)*0.22
        rect('#bba7bb',Math.floor(68-age*36),Math.floor(y0+49-age*9+Math.sin(n)*4),5+n,2+n)
      }
      ctx.globalAlpha=1
    }
    if(active) drawFlame(model,y0,bodyDrop(squat,look),now)
    ctx.save();ctx.translate(62,y0)
    const slipAngle=mode==='road'?drivenOffset:0
    const rear=angle+(s.setup.drive==='FWD'?0:slipAngle)
    const front=angle+(s.setup.drive==='RWD'?0:slipAngle)
    drawCar(ctx,model,rear,squat,s.car.paint,front,look)
    if(mode==='road'&&active&&s.brake>0){
      const y=([26,28,25,24,29,23,46,46,46,46][model]??26)+bodyDrop(squat,look)
      ctx.globalAlpha=.25+.4*s.brake
      rect('#ff2831',1,y-2,17,7)
      rect('#ff2831',-3,y-1,7,5)
      ctx.globalAlpha=1
      rect('#ff4d42',6,y,10,3)
      rect('#ffead3',6,y,8,1)
    }
    ctx.restore()
    ctx.restore()
  }
}

// Cutaway diagram. Angles come from the simulated crank, and gas colour denotes stroke.
function drawMotor(c:CanvasRenderingContext2D,s:Simulation,_model:number,active:boolean,xp:number,time:number){
  const box=(color:string,x:number,y:number,w:number,h:number)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
  const dot=(color:string,x:number,y:number,r:number)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  const shaft=(color:string,x:number,y:number,u:number,v:number,w:number)=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
  const stages=['#326a8e','#985a54','#ed763f','#653758']
  box('#101524',0,0,320,180)
  for(let i=0;i<320;i+=10)box('#1c2539',i,0,1,180)
  for(let i=0;i<180;i+=10)box('#1c2539',0,i,320,1)
  const steel='#8997ae',dark='#21293d',light='#d9dbe1',hot='#ff7748',cold='#73cee9'
  if(s.car.rotor){
    const rotors=Math.max(1,Math.round(s.car.cylinders/2))
    const span=rotors>=3?88:112,R=rotors>=3?32:37,x0=160-(rotors-1)*span/2,cy=88
    shaft('#394861',x0-R-14,cy+xp*24,x0+(rotors-1)*span+R+14,cy+xp*24,8)
    shaft('#8293aa',x0-R-14,cy-2+xp*24,x0+(rotors-1)*span+R+14,cy-2+xp*24,1)
    for(let j=0;j<rotors;j++){
      const cx=x0+j*span,hy=cy-xp*10,ry=cy+xp*5,sy=cy+xp*24
      const ecc=s.crank*2+j*Math.PI*2/rotors,rot=ecc/3+j*Math.PI/rotors
      // Epitrochoid housing, ports and dual spark plugs.
      c.save()
      c.beginPath()
      for(let k=0;k<=64;k++){
        const t=k*Math.PI*2/64
        const rad=R*(1-.075*Math.cos(2*t))
        const px=cx+rad*Math.cos(t),py=hy+rad*1.12*Math.sin(t)
        if(k===0)c.moveTo(px,py);else c.lineTo(px,py)
      }
      c.closePath()
      c.fillStyle='#151e2f';c.fill()
      c.lineWidth=5;c.strokeStyle='#404e66';c.stroke()
      c.lineWidth=1.5;c.strokeStyle=steel;c.stroke()
      if(!xp){
        c.clip()
        for(let f=0;f<3;f++){
          const mid=rot+(f+.5)*Math.PI*2/3
          const norm=((mid+Math.PI*.65)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)
          const stage=Math.floor(norm/(Math.PI*.5))%4
          c.fillStyle=stages[stage]
          c.beginPath();c.moveTo(cx,hy)
          c.arc(cx,hy,R*1.25,rot+f*Math.PI*2/3,rot+(f+1)*Math.PI*2/3)
          c.closePath();c.fill()
        }
      }
      c.restore()
      box(cold,cx-R-9,hy-15,9,7);box(hot,cx-R-9,hy+9,9,7)
      for(const py of [hy-9,hy+5]){
        box('#e9d6a1',cx+R-1,py-2,10,4)
        if(active&&!xp&&Math.cos(ecc)>0.45)dot('#ffec9b',cx+R-3,py,3.2)
      }
      // Curved-flank Reuleaux rotor, apex seals and eccentric journal.
      const ex=cx+4.5*Math.cos(ecc),ey=ry+4.5*Math.sin(ecc),rr=R*.68
      const pts=Array.from({length:3},(_,f)=>{
        const a=rot+f*Math.PI*2/3
        return [ex+rr*Math.cos(a),ey+rr*Math.sin(a)] as const
      })
      c.fillStyle='#6d7d96';c.strokeStyle=light;c.lineWidth=1.6
      c.beginPath();c.moveTo(pts[0][0],pts[0][1])
      for(let f=0;f<3;f++){
        const [ax,ay]=pts[f],[bx,by]=pts[(f+1)%3]
        const mx=(ax+bx)/2+(ax+bx-2*ex)*.22,my=(ay+by)/2+(ay+by-2*ey)*.22
        c.quadraticCurveTo(mx,my,bx,by)
      }
      c.closePath();c.fill();c.stroke()
      for(const [ax,ay] of pts)dot('#ffd36b',ax,ay,2.4)
      dot(dark,ex,ey,11);dot(steel,ex,ey,8)
      dot('#36455f',cx+4.5*Math.cos(ecc),sy+4.5*Math.sin(ecc),6.5)
      dot('#a6b2c3',cx,sy,3.5)
      c.font='bold 8px monospace';c.textAlign='center';c.fillStyle='#dce1f1'
      c.fillText('R'+(j+1),cx,170)
    }
    return
  }
  const n=s.car.cylinders, width=Math.min(51,276/n),x0=160-n*width/2
  const vOff=Math.min(9,Math.max(5,Math.floor(width*.26))),vw=Math.min(10,Math.max(6,Math.floor(width*.32)))
  const roof=50-xp*20,base=129+xp*13
  shaft('#394861',x0,base,x0+n*width,base,8)
  shaft('#8293aa',x0,base-2,x0+n*width,base-2,1)
  for(let j=0;j<n;j++){
    const a=s.phase[j],x=x0+width*(j+0.5),r=14, kx=x+r*Math.sin(a),ky=base-r*Math.cos(a)
    const top=ky-Math.sqrt(39**2-(kx-x)**2)-8-xp*15
    const stage=Math.floor(a/Math.PI)%4
    box('#404e66',x-width/2,49,width-1,67)
    box('#151e2f',x-width/2+3,50,width-7,67)
    box(steel,x-width/2,49,2,70)
    if(!xp)box(stages[stage],x-width/2+3,49,width-7,top-49)
    box(dark,x-width/2,roof-21,width-1,21)
    box(steel,x-width/2+1,roof-5,width-3,5)
    for(const side of [-1,1]){
      const open=(side===-1?stage===0:stage===3)
      const v=roof+(open?Math.abs(Math.sin(a))*5:0)
      box(side<0?cold:hot,x+side*vOff-vw/2+1,roof-11,vw-2,5)
      box(light,x+side*vOff-1,v-16,2,16);box(light,x+side*vOff-vw/2,v-1,vw,2)
      if(open&&active) {
        const y=(time/38)%15
        box(side<0?cold:hot,x+side*vOff,roof+(side<0?y:12-y),2,3)
      }
    }
    box('#e9d6a1',x-2,roof-15,4,16)
    if(active&&stage===2&&a<Math.PI*2.5&&!xp)dot('#ffec9b',x,roof+3,4)
    dot('#36455f',x,base,11)
    shaft('#71839d',x,base,kx,ky,10)
    dot('#233048',x,base,4)
    shaft(steel,x,top+8,kx,ky,6);shaft('#515f7c',x,top+8,kx,ky,2)
    dot('#a6b2c3',kx,ky,5);dot(dark,kx,ky,3)
    box(steel,x-width/2+4,top,width-9,15)
    box(light,x-width/2+4,top,width-9,3)
    for(const i of [4,7])box('#30394d',x-width/2+4,top+i,width-9,1)
    dot(dark,x,top+11,2.7)
    c.font='bold 8px monospace';c.textAlign='center';c.fillStyle='#dce1f1';c.fillText(String(j+1),x,170)
  }
}
