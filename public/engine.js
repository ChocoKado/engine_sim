// A self-contained DSP core. A worklet or a scheduled-buffer fallback runs the same code.
class EngineVoice {
  constructor(rate) {
    this.rate = rate;
    this.seed = 93485;
    this.mode = 1;
    this.turbo = 1;
    this.blower = 0;
    this.rpm = 860;
    this.phase = this.rotor = this.whistle = this.time = 0;
    this.pedal = this.load = this.spool = this.pressure = this.bypass = 0;
    this.lift = this.hiss = this.breath = this.swing = 0;
    this.slow = this.fast = this.tail = this.valve = this.crackle = 0;
    this.gain = this.fly = this.shaped = this.wind = this.rumble = 0;
    this.fire = 0;
    this.threshold = 1;
    this.cut = false;
    this.running = false;
    this.auto = false;
    this.release = 0;
    this.variation = [1.13, 0.85, 1.03, 0.91];
    this.spacing = [1.024, 0.994, 0.987, 0.995];
    this.pipe = new Float32Array(Math.round(rate * 0.0106));
    this.room = new Float32Array(Math.round(rate * 0.031));
    this.p = this.r = 0;
    this.rings = [[108,1.7], [215,2.3], [380,2.15], [660,2.3], [1210,1.85],
      [312,2.1], [565,2.7], [990,1.8], [2200,1], [5900,1.4], [1650,0.9],
      [4900,1.5], [870,1.75]].map(([freq,q]) => {
      const w = 2*Math.PI*freq/rate, a = Math.sin(w)/(2*q);
      const k = a/(1+a), b1 = 2*Math.cos(w)/(1+a), b2 = (a-1)/(1+a);
      let x1=0, x2=0, y1=0, y2=0;
      return x => {
        const y = k*(x-x2)+b1*y1+b2*y2;
        x2=x1; x1=x; y2=y1; y1=y;
        return y;
      };
    });
    this.decay = [1.22, 0.19, 4.25, 0.41, 0.94, 0.63, 5.0, 0.077, 0.04, 9.5, 2.38, 18]
      .map(ms=>Math.exp(-1000/(ms*rate)));
  }
  noise() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed/2147483648 - 1;
  }
  control({action, mode}) {
    if (mode != null) this.mode = mode;
    if (action === 'stop') { this.auto = this.running = false; this.pedal = 0; }
    if (action === 'pull') {
      this.auto = this.running = true;
      this.time = this.pedal = this.release = 0;
      this.load = this.bypass = this.hiss = 0;
      this.spool = this.pressure = this.lift = 0;
    }
    if (action === 'press') {
      if (!this.running) this.rpm = 860;
      this.auto = false; this.running = true; this.pedal = 1; this.release = 0;
    }
    if (action === 'release' && !this.auto) this.pedal = 0;
  }
  update(dt) {
    const t = this.time, last = this.load;
    const idle = 860 + 14*Math.sin(17*t) + 18*Math.sin(6.3*t)+ 6*Math.sin(31.7*t);
    if (this.auto) {
      // Same controlled sweep for every induction type. Lift at 5.70 s.
      const x = Math.max(0, Math.min(1, (t-0.65)/5.05));
      this.pedal = t < 5.7 ? Math.min(1,x*11) : 0;
      this.rpm = t < 5.7 ? idle + (7200-idle)*x*(1.14-0.14*x) :
        idle + (7200-idle)*Math.pow(Math.max(0,1-(t-5.7)/2.15),1.55);
      if (t>=8) this.auto = this.running = false;
    } else {
      if (!this.pedal) {
        this.release += dt;
        if (this.release > 3.1) this.running = false;
      }
      if (this.rpm > 7470) this.cut = true;
      if (this.rpm < 7200) this.cut = false;
      const accel = this.pedal && !this.cut ? 1680+340*Math.sin(this.rpm*0.0006) :
        Math.max(-2800, (idle-this.rpm)*3.8);
      this.rpm += dt*accel;
    }
    const demand = this.pedal * (this.cut && !this.auto ? 0.12 : 1);
    this.load += (demand-last)*(1-Math.exp(-dt/0.042));
    const flow = Math.min(1,Math.max(0,(this.rpm-900)/2880));
    const target = 0.07 + 0.93*Math.sqrt(this.load)*flow;
    this.spool += (target-this.spool)*(1-Math.exp(-dt/(target>this.spool ? 0.39 : 0.68)));
    if (this.pedal===0 && last>0.55 && this.load<=0.55 && this.pressure>0.15)
      this.lift = this.pressure;
    this.pressure += (0.96*this.spool*this.spool*this.load-this.pressure)*(1-Math.exp(-dt/0.063));
    this.bypass += (Math.max(0,this.load-0.15)/0.85-this.bypass)*(1-Math.exp(-dt/0.038));
    this.lift *= Math.exp(-dt/0.255);
    if (this.lift<0.0001) this.lift=0;
    const mixRate = 1-Math.exp(-dt/0.038);
    this.turbo += ((this.mode===1 ? 1:0)-this.turbo)*mixRate;
    this.blower += ((this.mode===2 ? 1:0)-this.blower)*mixRate;
    this.time += dt;
  }
  snapshot() {
    return {
      running:this.running, auto:this.auto, time:this.time, rpm:this.rpm,
      throttle:this.pedal, lift:this.lift*this.turbo,
      boost:this.pressure*this.turbo + this.bypass*this.blower*(0.37+0.31*this.rpm/7500)
    };
  }
  process(left, right) {
    const len=left.length;
    if (!this.running && this.gain < 0.0001) { left.fill(0); right.fill(0); return; }
    const d=this.decay, bp=this.rings, tau=2*Math.PI;
    this.update(len/this.rate);
    const rate=this.rate, rpm=this.rpm, speed=rpm/7500, f=rpm/(30*rate);
    const load=this.load, turbo=this.turbo, blower=this.blower;
    const spool=this.spool, boost=this.pressure, lift=this.lift;
    const combustion=(0.42+0.58*load-0.22*speed*(1-load))*(1.08-0.36*speed);
    const rotorStep=tau*3*2.14*f/2;
    const scLevel=blower*(0.004+this.bypass*0.112)*(0.26+speed);
    const scream=tau*(510+2200*spool+440*speed*spool)/rate;
    const throttleOpen=0.11+0.89*load;
    const idleMix=Math.max(0,1-rpm/2200);
    for (let i=0;i<len;i++) {
      const noise=this.noise(), air=this.noise();
      this.gain=(this.running ? 1-d[11]:0)+this.gain*d[11];
      this.phase+=f;
      if (this.phase>=this.threshold) {
        this.phase-=this.threshold;
        this.fire=(this.fire+1)&3;
        this.threshold=this.spacing[this.fire]+this.noise()*(0.011+0.059*idleMix+0.016*(1-load));
        const overrun=(1-idleMix)*(1-load);
        const strength=this.variation[this.fire]*(1+this.noise()*(0.12+0.22*idleMix+0.41*overrun));
        this.slow+=strength; this.fast+=strength;
        this.tail+=strength; this.valve+=strength;
        this.crackle=0.67+0.33*this.noise();
      }
      this.slow*=d[0]; this.fast*=d[1]; this.tail*=d[2]; this.valve*=d[3];
      this.breath=this.breath*d[4]+noise*(1-d[4]);
      this.swing=this.swing*d[5]+air*(1-d[5]);
      this.rumble=this.rumble*d[10]+noise*(1-d[10]);
      const blast=this.slow-this.fast;
      const pulse=blast-0.205*(this.tail-this.valve);
      // Exhaust pressure pulse, turbulent edge, then a filtered pipe reflection.
      const source=(pulse+blast*(this.breath*2.25+noise*0.19)*this.crackle
        +this.rumble*(0.13+1.15*speed))*combustion;
      this.fly=this.fly*d[7]+this.pipe[this.p]*(1-d[7]);
      const pipeSound=source+this.fly*0.42;
      this.pipe[this.p]=pipeSound;
      this.p=(this.p+1)%this.pipe.length;
      const body=bp[0](pipeSound)*1.86+bp[1](pipeSound)*1.44+bp[2](pipeSound)*1.44;
      const rasp=bp[3](pipeSound)*1.24+bp[4](pipeSound)*1.02;
      const exhaust=(body*(1-0.18*turbo)+rasp*(0.77+0.59*load)*(1-0.52*turbo)
        +pipeSound*0.21);
      // The intake tract has its own spectrum and changes with throttle opening.
      const gulp=pulse+blast*this.swing*2.4+air*(0.044+speed*0.047);
      const induction=(bp[5](gulp)*1.18+bp[6](gulp)*1.48+bp[7](gulp)*0.89)
        *throttleOpen*(0.61+0.44*speed)*(1-0.48*turbo-0.18*blower);
      this.shaped=d[8]*this.shaped+(1-d[8])*(exhaust+induction);
      this.wind=d[6]*this.wind+(1-d[6])*this.shaped;
      const engine=this.shaped-this.wind+this.rumble*(0.18+speed*0.43);
      const metal=bp[8](blast*noise)*(0.055+0.084*speed);
      // Rotor coast-down is independent of crank speed. The valve vents only on a loaded lift.
      this.whistle=(this.whistle+scream*(1+this.breath*0.07))%tau;
      const whir=(Math.sin(this.whistle)+0.25*Math.sin(2*this.whistle))*
        (0.024+0.021*boost)*spool;
      const whoosh=bp[9](air), rush=bp[10](air), high=bp[11](noise), low=bp[12](noise);
      this.hiss=this.hiss*d[9]+(1-d[9])*lift;
      const valveSound=((whoosh*0.69+high*0.49)*Math.sqrt(this.hiss)+low*1.05+rush*0.83)*this.hiss*0.71;
      const compressor=turbo*(whir+(rush*0.24+whoosh*0.18)*(0.58*boost+0.42*spool)+valveSound);
      // Three-lobe, crank-driven blower. The bypass changes loudness, never drive ratio.
      this.rotor=(this.rotor+rotorStep)%tau;
      const a=this.rotor;
      const whine=scLevel*(Math.sin(a)*0.54+Math.sin(2*a)*0.9+Math.sin(3*a)*0.42+
        Math.sin(4*a)*0.21+rush*0.48)*(1+this.swing*0.76+0.29*pulse);
      const near=Math.tanh(1.54*engine)*0.8+metal;
      const extra=compressor+whine;
      const reflection=this.room[this.r];
      this.room[this.r]=0.24*(near+extra)+0.32*reflection;
      this.r=(this.r+1)%this.room.length;
      left[i]=0.89*this.gain*Math.tanh(near+extra*0.91+reflection*0.7);
      right[i]=0.89*this.gain*Math.tanh(near*0.94+extra*1.13+reflection*0.92);
    }
  }
}
