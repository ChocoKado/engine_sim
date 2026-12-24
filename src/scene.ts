import {makeRoadArt,routeState} from './roadArt.ts'
import {roadObjects,type TrackView} from './roadObjects.ts'
import {dashboard} from './cockpit.ts'
import {drawCar,bodyDrop,headlightsOn,type Look} from "./cars.ts"
import type {Simulation} from "./sim.ts"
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
  // Extend the test cell to widescreen once. Side walls have their own
  // fixtures, so the bay number and exhaust fan are not mirrored.
  const room=document.createElement('canvas')
  room.width=480;room.height=180
  pen=room.getContext('2d')!
  pen.drawImage(wall,80,0)
  for(const x of [0,400]){
    rect('#1b2337',x,0,80,117)
    step('#30394c',x,14,0,8,13,80)
    rect('#394058',x,117,80,43)
    rect('#25283e',x,121,80,4)
    rect('#33374f',x,160,80,20)
    step('#25293f',x,160,0,12,2,80)
    for(let y=125;y<179;y++)rect(rand(2)?'#222536':'#494b61',x+rand(58),y,3+rand(14))
    rect('#313b52',x+3,13,74,7);rect('#fff7ca',x+5,17,70,3)
    rect('#f4ce9733',x+3,20,74,4)
    for(const u of [x+2,x+73]){
      rect('#0e1322',u,0,6,121);rect('#38425d',u+2,0,3,116)
      for(let j=0;j<4;j++)step(amber,u,102+4*j,1,-1,6,1,2)
    }
  }
  // Exhaust extraction trunk and flex hose on the left, gas cylinders and
  // regulator gauges on the right.
  rect('#101727',15,28,52,46);rect('#455371',17,30,48,41)
  rect('#141b30',20,33,42,34)
  step('#526183',21,36,0,4,8,40,2)
  for(let k=0;k<55;k++){
    const x=40+Math.round(22*(1-Math.cos(k/22)))
    rect(night,x-8,68+k,17,1)
    rect(k%4===0?mid:steel,x-6,68+k,12)
    rect(k%4===0?steel:trim,x-3,68+k,3)
  }
  rect(night,74,114,6,18)
  for(const x of [417,438,459]){
    const c=x===438?'#c85046':'#388995'
    rect(night,x-4,70,8,52)
    rect('#b37946',x-2,65,4,18)
    disc(night,x,62,8);disc('#c6ba9b',x,62,6);disc('#fff8cc',x,62,5)
    step('#a34533',x,62,1,-1,4)
    disc(night,x,87,9);disc(c,x,87,7)
    rect(night,x-9,88,19,36);rect(c,x-7,87,15,35)
    rect('#ffffff38',x-6,88,3,32);rect('#18283a55',x+4,87,4,35)
    rect(cream,x-7,89,15,4)
  }
  rect(night,405,102,66,4);rect(trim,405,102,66)
  rect(night,405,121,66,5)
  rect('#131c2d',412,29,51,20);rect('#db7e42',414,31,47,16)
  pen.fillStyle='#241b21';pen.font='bold 10px monospace';pen.fillText('CAUTION',416,42)
  const drawRoad=makeRoadArt()
  let fan=0
  function dynoMachine(s:Simulation,active:boolean,dt:number,angle:number){
    const load=active?Math.min(1,s.rpm/s.redline):0
    const lit=load>.95?red:load>.8?amber:'#6af8da'
    // The rim lights, test-cell fan and contact rollers follow actual load.
    rect(night,267,35,42,35)
    rect(trim,268,36,40,33)
    rect('#192238',269,37,38,31)
    ctx.font='bold 8px monospace'
    ctx.fillStyle='#c9e2ef';ctx.fillText('DYNO',272,46)
    ctx.fillStyle=lit;ctx.fillText(Math.round(s.hp)+'',272,56)
    for(let j=0;j<10;j++)rect(j<Math.round(load*10)?lit:mid,272+j*3,59,2,5)
    disc(night,286,98,20)
    disc('#bb622f',286,98,18)
    disc('#ffad54',286,98,17)
    disc('#132139',286,98,15)
    if(active)fan+=dt*(9+load*19)
    for(let j=0;j<6;j++){
      const a=fan+Math.PI*j/3
      for(let r=3;r<=13;r++){
        const x=286+Math.round(Math.cos(a+.04*r)*r),y=98+Math.round(Math.sin(a+.04*r)*r)
        rect(steel,x-1,y-1,3,3)
        rect('#8098b1',x-1,y-1,3,1)
      }
    }
    disc(night,286,98,4);disc('#da874c',286,98,3)
    step('#0f1f3a99',274,88,0,4,6,25)
    if(active)for(let j=0;j<5;j++)rect('#a2e7fd77',266-Math.floor((fan*3+j*5)%18),88+j*5,3+j)
    for(const x of [88,110,207,229]){
      for(let j=0;j<6;j++){
        const a=-angle*1.92+j*Math.PI/3
        rect(j%2?'#cdd6e3':'#111929',x+Math.round(5*Math.cos(a)),136+Math.round(5*Math.sin(a)),2,2)
      }
    }
  }
  function straps(){
    for(const side of [-1,1]){
      const x=side<0?68:250
      for(let j=0;j<40;j++){
        const a=x+side*j,b=114+Math.round(j*.53)
        rect(night,a,b,1,5)
        rect(j%6===0?'#ad4c26':'#ffa847',a,b+1,1,3)
        rect('#ffe6ab',a,b+1,1)
      }
      const u=x+side*19
      rect(night,u-6,123,13,7);rect(trim,u-5,124,11,4);rect(cream,u-2,125,5,2)
      disc(night,x+side*39,136,5);disc(trim,x+side*39,136,3)
    }
  }
  pen=ctx;ctx.imageSmoothingEnabled=false
  let scale=canvas.width/480 || 3
  ctx.scale(scale,scale)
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

  let sprung=0,velocity=0,gear=1
  const contact={RWD:[99],FWD:[218],AWD:[99,218]}
  return (s:Simulation,model:number,mode:Mode,active:boolean,now:number,dt:number,cut:boolean,explode:number,look:Look,view:TrackView={})=>{
    // Changing the backing size resets the context and its transform.
    if(canvas.width && canvas.width!==480*scale){
      scale=canvas.width/480
      ctx.scale(scale,scale)
      ctx.imageSmoothingEnabled=false
    }
    const advancing=active && dt>0
    if(lastSim!==s){sprung=velocity=0;gear=s.gear}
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
      const clock=view.clock??s.elapsed
      const state=view.state??routeState(s.distance,clock)
      // A slight tilt conveys the grade; the camera follows most of it to
      // leave the two lower corners of the short landscape viewport clear.
      if(state.grade){
        const slope=state.grade*.0045
        ctx.translate(240,120)
        ctx.rotate(-slope)
        const crop=1+2.6*Math.abs(slope)
        ctx.scale(crop,crop)
        ctx.translate(-240,-120)
      }
      const lat=view.racing?0:view.street?.lateral??0
      const lit=headlightsOn(look,state.light==='night'||state.tunnel||state.sky!=='clear')
      drawRoad(ctx,s.distance,clock*1000,state,lit&&!view.cockpit,lat)
      if(view.cockpit){
        dashboard(ctx,s,state,view,active)
        ctx.restore()
        return
      }
      roadObjects(ctx,state,s.distance,clock,s.car,view)
      ctx.translate(80-Math.round(lat*24),-20-Math.round(lat*19))
      rect('#12101e',58,140,202,6)
      const roll=advancing?s.speed/3.6/s.car.radius*dt:0
      const locked=advancing && (s.lockup||s.brakeLock) && s.speed>0
      const spin=advancing && !locked?s.slip:0
      angle+=roll
      drivenOffset+=locked?-roll:spin*dt*34
      drawSkid(s.distance,now,locked?Math.min(1,s.speed/24):spin>.08?spin:0,contact[s.setup.drive])
      lastDistance=s.distance
    } else {
      rect('#242940',0,0,480,216)
      const y=mode==='dyno'?-19:-10
      ctx.translate(80,y)
      ctx.drawImage(room,-80,0)
      if(mode==='dyno'){
        if(active)angle+=Math.max(0,s.rpm-s.car.idle)*.004*dt
        dynoMachine(s,active,dt,angle)
      }
    }
    const y0=mode==='road'?79:69
    const shake=(s.temp<65 ? .28:0)+s.knock*.7+(s.fault ? .23:0)
    const squat=active&&!s.electricOnly?s.throttle*.65+Math.sin(now/72)*.36+(.18+shake)*Math.sin(now/21):0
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
    if(active&&!s.electricOnly){
      for (let n=0;n<7;n++) {
        const age=(now/620+n/7)%1
        ctx.globalAlpha=(1-age)*0.22
        rect('#bba7bb',Math.floor(68-age*36),Math.floor(y0+49-age*9+Math.sin(n)*4),5+n,2+n)
      }
      ctx.globalAlpha=1
    }
    // Damped body response to torque interruption. Wheel contacts stay on the road.
    if(mode==='road'&&advancing){
      if(gear!==s.gear){
        velocity=(s.gear>gear?1:-1)*.22*Math.min(1,s.speed/35)
        gear=s.gear
      }
      const h=Math.min(dt,.06)/6
      for(let n=0;n<6;n++){
        velocity-=h*(sprung*(130+1.8*s.dynamics.spring)+velocity*12)
        sprung+=velocity*h
      }
    }
    const pitch=mode==='road'?s.pitch+sprung:0
    const tailDrop=bodyDrop(squat,look)-Math.round(pitch*91)
    if(active&&!s.electricOnly) drawFlame(model,y0,tailDrop,now)
    ctx.save();ctx.translate(62,y0)
    const slipAngle=mode==='road'?drivenOffset:0
    const rear=angle+(s.setup.drive==='FWD'?0:slipAngle)
    const front=angle+(s.setup.drive==='RWD'?0:slipAngle)
    const state=view.state
    drawCar(ctx,model,rear,squat,s.car.paint,front,look,pitch,{
      headlights:mode==='road'&&!!state&&(state.tunnel||state.light==='night'||state.sky!=='clear'),
      brake:mode==='road'&&active&&s.brake>.03,signal:!!view.street?.signal,now})
    if(s.drs&&s.car.openWheel){
      const y=tailDrop+(model===8?7:10)
      rect('#0f1427',4,y,16,5)
      rect('#a7ffff',4,y,16)
      rect('#46ffd2',4,y+4,16)
    }
    if(mode==='road'&&state?.sky==='rain'){
      // Broken specular highlights are sampled from the actual live livery.
      const xy=ctx.getTransform()
      const scale=Math.hypot(xy.a,xy.b)
      for(let i=0;i<15;i++){
        ctx.globalAlpha=(15-i)*.017
        const x=Math.round(Math.sin(i*3+now*.006)*3)
        ctx.drawImage(canvas,xy.e,xy.f+(62-i*2)*scale,196*scale,scale,x,65+i,196,1)
      }
      ctx.globalAlpha=1
    }
    ctx.restore()
    if(mode==='dyno')straps()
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
