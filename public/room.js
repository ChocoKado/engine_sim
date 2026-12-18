// Original 320 × 148 dyno bay, cached at native pixel resolution.
function makeBay(canvas) {
  const ctx = canvas.getContext('2d');
  const wall = document.createElement('canvas');
  wall.width = canvas.width; wall.height = canvas.height;
  let pen = wall.getContext('2d');
  function rect(c,x,y,w,h=1) { pen.fillStyle=c; pen.fillRect(x,y,w,h); }
  function step(c,x,y,dx,dy,n,w=1,h=1) {
    for (let i=0;i<n;i++) rect(c, x+dx*i, y+dy*i,w,h);
  }
  function disc(c,x,y,r) {
    for (let v=-r;v<=r;v++) {
      const u=Math.round(Math.sqrt(r*r-v*v));
      rect(c,x-u,y+v,u*2+1);
    }
  }
  let seed=87;
  function rand(n) { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return Math.floor(n*seed/4294967296); }
  const night='#101425', steel='#272e46', mid='#3f4b66', trim='#6c7790';
  const cream='#ffe6af', amber='#ffac51', red='#fa5233';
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
    rect(c,x,y,1,8+rand(5)); rect(c,x-1,y,3,3); rect(mid,x,y);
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
  pen=ctx;
  let angle=0;
  return (status,now,dt)=>{
    ctx.drawImage(wall,0,0);
    if (status.running) {
      angle+=Math.min(0.42,status.rpm*0.000075)*dt/16;
      for (let n=0;n<8;n++) {
        const age=(now/620+n/8)%1;
        ctx.globalAlpha=(1-age)*0.23;
        rect('#bba7bb',Math.floor(64-age*38),Math.floor(104-age*10+Math.sin(n)*4),4+n,2+n);
      }
      ctx.globalAlpha=1;
      for(const x of [88,110,207,229]) {
        rect(night,Math.round(x+4*Math.cos(-2*angle)),Math.round(124+4*Math.sin(-2*angle)),2,2);
      }
    }
    ctx.save(); ctx.translate(62,57);
    drawCoupe(ctx,angle,status.running ? status.throttle*0.64+Math.sin(now/67)*0.41:0);
    ctx.restore();
  };
}
