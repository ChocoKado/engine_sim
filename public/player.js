// Start audio only on a user gesture. The audition also works directly from file://.
const $=s=>document.querySelector(s);
const buttons=Array.from(document.querySelectorAll('.select button'));
const draw=makeBay($('#bay'));
let state={running:false,auto:false}, selected=1, held=false, pending=false;
let ac, output, ready, send;
const bar=Array.from({length:24},()=>$('.meter').appendChild(document.createElement('b')));
const level=$('#level'), auto=$('#auto'), hold=$('#hold');
let unmuted=level.value;
function volume(){
  const value=Number(level.value);
  if (value>0) unmuted=value;
  if (output) output.gain.setTargetAtTime(value/100,ac.currentTime,0.01);
  $('output').value=value+'%';
  $('#mute').setAttribute('aria-pressed',!value);
  $('#mute').setAttribute('aria-label',value?'靜音':'解除靜音');
  $('#waves').setAttribute('d',value?'M16 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6');
}
level.oninput=volume;
$('#mute').onclick=()=>{ level.value=Number(level.value)?0:unmuted; volume(); };

async function setupAudio() {
  output=ac.createGain();
  output.gain.value=Number(level.value)/100;
  output.connect(ac.destination);
  if (ac.audioWorklet) {
    const src = EngineVoice.toString() + `
      class Dyno extends AudioWorkletProcessor {
        constructor() {
          super();
          this.motor = new EngineVoice(sampleRate);
          this.count = 0;
          this.port.onmessage = ({data}) => {
            this.motor.control(data);
            if (data.action === 'stop') this.port.postMessage(this.motor.snapshot());
          };
        }
        process(inputs,outputs) {
          const [l,r]=outputs[0];
          const wasRunning=this.motor.running;
          this.motor.process(l,r);
          if (wasRunning && (!this.motor.running || (this.count++%6===0)))
            this.port.postMessage(this.motor.snapshot());
          return true;
        }
      }
      registerProcessor('dyno-voice',Dyno);
    `;
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    try {
      // Some local-file browser engines can leave the module request pending indefinitely.
      await Promise.race([ac.audioWorklet.addModule(url),new Promise((_,reject)=>{
        setTimeout(()=>reject(new Error('Audio worklet setup timeout')),250);
      })]);
      const worklet = new AudioWorkletNode(ac,'dyno-voice',{numberOfInputs:0,outputChannelCount:[2]});
      worklet.connect(output);
      send=m=>worklet.port.postMessage(m);
      worklet.port.onmessage=({data})=>state=data;
      return;
    } catch (e) { console.info('Using scheduled audio buffers.',e); }
    finally { URL.revokeObjectURL(url); }
  }
  // Non-secure LAN previews and older browsers can lack AudioWorklet.
  const motor=new EngineVoice(ac.sampleRate);
  let next=0, timer;
  function pump() {
    next=Math.max(ac.currentTime+0.002,next);
    while(next<ac.currentTime+0.085&&(motor.running||motor.gain>=0.0001)){
      const buf=ac.createBuffer(2,1024,ac.sampleRate);
      const l=buf.getChannelData(0),r=buf.getChannelData(1);
      for (let k=0;k<1024;k+=128) motor.process(l.subarray(k,k+128),r.subarray(k,k+128));
      const s=ac.createBufferSource();
      s.buffer=buf; s.connect(output); s.start(next); next+=buf.duration;
      state=motor.snapshot();
    }
    timer=motor.running||motor.gain>=0.0001?setTimeout(pump,18):null;
  }
  send=m=>{motor.control(m);state=motor.snapshot();if(!timer&&motor.running)pump();};
}
async function play(action) {
  try {
    $('#error').textContent='';
    if(!ac) ac=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    const resume=ac.resume();
    if(!ready) ready=setupAudio();
    await Promise.all([resume,ready]);
    if (document.hidden || (action==='press'&&!held)) return;
    send({action,mode:selected});
  } catch(e) {
    $('#error').textContent='無法啟動互動音訊。請開啟音訊權限，或播放下方的試聽檔。';
    $('#sample').hidden=false;
    ready=null;
  }
}
function select(mode) {
  selected=mode;
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===mode));
  if(send) send({mode});
}
buttons.forEach((b,i)=>b.onclick=()=>select(i));
auto.onclick=async()=>{
  if(pending||held) return;
  if(state.running) {send({action:'stop'}); state={running:false}; return;}
  pending=true;
  await play('pull');
  pending=false;
};
function press() {
  if(held) return;
  held=true; hold.classList.add('on'); play('press');
}
function release() {
  if (!held) return;
  held=false; hold.classList.remove('on');
  if(send) send({action:'release'});
}
hold.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary) return;
  hold.setPointerCapture(e.pointerId);press();
};
hold.onpointercancel=hold.onpointerup=hold.onlostpointercapture=release;
hold.oncontextmenu=e=>e.preventDefault();
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey) return;
  if(e.code==='Space'||(e.code==='Enter'&&e.target===hold)){
    e.preventDefault();
    if(!e.repeat) press();
  } else if(e.code==='Escape') stopAudition();
});
document.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter')release();});
function stopAudition() {
  release();
  if(send) send({action:'stop'});
  state={running:false};
}
window.addEventListener('blur',release);
window.addEventListener('pagehide',stopAudition);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudition();});

let lastTime=0, lastAuto=false;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function display(now) {
  const on=state.running;
  const rpm=on?Math.round(state.rpm):0;
  draw(reduced.matches?{running:false}:state,now,Math.min(50,now-lastTime));
  lastTime=now;
  $('#rpm').textContent=String(rpm).padStart(4,'0');
  $('#boost').textContent=(on?state.boost:0).toFixed(2);
  $('#throttle').textContent=on?Math.round(state.throttle*100):0;
  bar.forEach((b,i)=>b.classList.toggle('lit',i<Math.round(rpm*24/8000)));
  $('.dash').classList.toggle('active',on);
  $('#state span').textContent=!on?'待機':state.lift>0.1?'洩壓':state.throttle>0?
    (rpm>7180?'高轉速':'加速'):rpm<960?'怠速':'收油';
  if (on!==lastAuto) {
    $('#auto span').textContent=on?'停止試聽':'自動拉轉';
    $('#play').setAttribute('d',on?'M2 2h14v14H2Z':'M3 1l13 8L3 17Z');
    lastAuto=on;
  }
  $('#auto small').textContent=on?(state.auto?(Math.max(0,8-state.time)).toFixed(1)+'s':''):'8s';
  if(on || held || now<140) requestAnimationFrame(display);
  else setTimeout(()=>requestAnimationFrame(display),70);
}

// Pixel sprites for the component selector.
function parts(){
  const shadow='#10121d',mid='#647088',light='#bcc7d8',white='#e3e9e5',red='#fa643e',dark='#303b54';
  for(let i=0;i<3;i++){
    const g=buttons[i].querySelector('canvas').getContext('2d');
    function box(c,x,y,w,h=1){g.fillStyle=c;g.fillRect(x,y,w,h);}
    function disk(c,x,y,r) {
      for(let k=-r;k<=r;k++){
        const d=Math.floor(Math.sqrt(r*r+r/2-k*k));
        box(c,x-d,y+k,d*2+1);
      }
    }
    if(i===0) {
      box(shadow,2,18,28,6); box(mid,2,18,28,4); box(light,2,18,28);
      for(let x=3;x<30;x+=7) {
        box(dark,x,7,5,13);box(mid,x+1,7,3,11);box(white,x+1,8,1,9);
        box(light,x,7,5,4);box(white,x-1,6,7,3);box(dark,x,6,5,2);
        box(red,x,15,5,3);box('#ffbd79',x,15,5);
        box(shadow,x+1,19,3,2);
      }
    } else if(i===1) {
      disk(shadow,14,15,12);disk(mid,15,14,11);disk(light,14,13,10);
      box(light,14,3,13,7);box(white,14,3,13,2);box(mid,20,8,7,2);
      box(mid,27,2,2,9);box(white,26,2,2,9);box(red,24,3,2,7);
      box(shadow,12,21,11,5);box(mid,13,21,9,4);box(light,12,25,11);
      disk(white,13,14,9);disk(mid,13,14,8);disk(shadow,13,14,7);
      for(let j=0;j<8;j++)for(let n=2;n<7;n++){
        const a=j*Math.PI/4+n*0.1;
        box(n>4?mid:light,13+Math.round(n*Math.cos(a)),14+Math.round(n*Math.sin(a)),1,2);
      }
      disk(red,13,14,2);box(white,13,13,1);
    } else {
      box(shadow,2,9,27,14);box(mid,3,9,24,12);box(light,5,8,20,2);
      box(mid,6,5,17,3);box(white,5,4,19,2);box(dark,8,6,13,2);
      box(red,4,10,22,4);box('#ffb160',5,10,21);
      for(let x=6;x<20;x+=3){
        box(dark,x,14,2,6);box(white,x,14,1,5);
      }
      box(light,3,21,23,2);disk(shadow,24,17,6);disk(mid,24,17,5);
      disk(white,25,16,4);disk(dark,25,16,3);disk(red,25,16,1);
    }
  }
}
parts();
requestAnimationFrame(display);
