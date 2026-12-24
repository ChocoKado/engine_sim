// Auxiliary PCM buses only. This layer reads the rendered firing waveform,
// never the crank clock, sample bank, or random stream of the primary voice.
const tau=Math.PI*2
const unit=x=>Math.max(0,Math.min(1,x))

export class DriveSounds{
  constructor(rate){
    this.rate=rate
    this.delta=tau/rate
    this.env=1-Math.exp(-1/(rate*.025))
    this.hitFall=Math.exp(-1/(rate*.024))
    this.damp=1-Math.exp(-this.delta*2600)
    this.seed=33
    this.echo=new Float32Array(Math.ceil(.21*rate))
    this.cursor=0
    this.tapA=Math.round(rate*.071)
    this.tapB=Math.round(rate*.153)
    this.tapC=Math.round(rate*.021)
    this.enabled=false
    this.shift=this.joint=this.wind=this.hiss=this.road=this.pitch=0
    this.cog=this.belt=this.spool=this.twin=this.pulse=0
    this.gain=this.mix=this.speed=this.whistle=this.load=0
    this.ring=this.air=this.prev=this.exhaust=this.low=this.leak=0
  }
  control(state){
    if(!state.running||state.detail===false){
      if(this.enabled)this.echo.fill(0)
      this.enabled=false
      this.gain=this.shift=this.joint=this.mix=0
      this.speed=this.whistle=this.load=this.pitch=this.road=this.wind=this.hiss=0
      this.ring=this.air=this.prev=this.exhaust=this.low=this.leak=0
      return
    }
    const seam=Math.floor((state.distance??0)/18)
    if(this.enabled&&state.road){
      if(this.gear!==state.gear)this.shift=1
      if(this.seam!==seam)this.joint=unit((state.speed??0)/100)
    }
    this.gear=state.gear??1
    this.seam=seam
    this.state=state
    this.enabled=true
    const e=state.engineering??{}
    // Quarter-wave pipe resonator, driven by live combustion rather than
    // an oscillator. Keep the two-pole resonator's radius below unity.
    const hz=3*395/(4*(e.length??2.4))*(600/(e.header??600))**.2
    const radius=Math.exp(-Math.PI*hz/(this.rate*3.2))
    this.coef=2*radius*Math.cos(this.delta*hz)
    this.decay=radius*radius
    this.send=(1-radius)*((e.diameter??65)/65)**.6
    this.inlet=1-Math.exp(-this.delta*910*360/(e.intake??360))
    const t=state.induction
    this.ratio=t==='roots'?3.5:t==='screw'?5.3:t==='centrifugal'?13:t==='twincharge'?4:0
    this.ratio*=(e.pulley??1)*(1.25-.5*(state.size??.5))
    this.turbo=t==='turbo'||t==='twin'||t==='sequential'||t==='compound'||t==='twincharge'
    this.secondary=t==='twin'?.64:t==='compound'?.9:t==='sequential'?unit((state.rpm-2500)/1200):0
    this.bypass=t==='twincharge'?unit(((e.crossover??4200)+600-state.rpm)/1200):1
    const duration=(e.duration??256)-256
    this.pulseGain=1+((state.cam??.5)-.5+Math.max(0,duration)/140)*unit(1-state.rpm/2200)
    this.unequal=!!e.unequalHeader
    this.cold=unit((72-(state.temp??85))/47)
    this.wheelSize=60/(e.impeller??60)
    const damage=Math.max(state.wear??0,state.faultLevel??0)
    this.fault=unit((damage-.30)/.5)
    this.rattle=unit((damage-.55)/.45)
  }
  process(outputs){
    if(!this.enabled){
      for(let i=4;i<7;i++){
        outputs[i][0].fill(0)
        outputs[i][1].fill(0)
      }
      return
    }
    const [engine,,,,trans,road,detail]=outputs
    const s=this.state, mic=s.perspective
    const tunnel=mic==='tunnel'||s.tunnel
    const room=!tunnel&&(s.garage??s.road===false)
    const driver=mic==='driver', tail=mic==='tail', bay=mic==='bay'
    const mech=driver||bay?1.48:tail?.58:1
    const induction=bay?1.65:tail?.49:driver?.68:1
    const pipe=tail?1.7:bay?.62:driver?.82:1
    const targetSpeed=s.road?Math.min(2.2,(s.speed??0)/180):0
    const wet=s.wet?1.7:1
    const wear=this.fault
    const targetTurbo=this.turbo?unit(s.spool??0):0
    const rpm=s.rpm??900
    const turboHz=(s.turboRpm??(targetTurbo*157000))/60
    const whine=(s.openWheel?.020:.006)*mech
    const speedA=this.delta*Math.min(this.rate*.38,turboHz)
    const speedB=this.delta*Math.min(this.rate*.38,turboHz*(s.induction==='compound'?.64:1.046))
    const mesh=13+this.gear*2
    const exhaustLevel=.155*pipe*(1+.2*(s.pipe??0)+.26*this.cold)
    const n=this.echo.length
    for(let i=0;i<detail[0].length;i++){
      this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
      const noise=this.seed/2147483648-1
      this.gain+=(1-this.gain)*this.env
      this.mix+=((tunnel?1:room?.45:0)-this.mix)*this.env
      this.speed+=(targetSpeed-this.speed)*this.env
      this.load+=((s.load??0)-this.load)*this.env
      this.pitch+=(rpm-this.pitch)*this.env
      this.whistle+=(targetTurbo-this.whistle)*this.env
      this.wind+=(noise-this.wind)*.039
      this.road+=(noise-this.road)*.16
      this.hiss+=(noise-this.hiss)*.5
      const crank=this.delta*this.pitch/60
      this.cog+=crank*mesh
      if(this.cog>tau)this.cog-=tau
      this.pulse+=crank
      if(this.pulse>tau)this.pulse-=tau
      const moving=s.road?unit(this.speed*20):0
      const gears=whine*moving*(.32+.68*this.load)*(Math.sin(this.cog)+.18*Math.sin(this.cog*2))
      this.shift*=this.hitFall
      this.joint*=this.hitFall
      const clunk=this.shift*(.041*this.road+.032*Math.sin(this.pulse))*mech
      const shaft=(gears+clunk+moving*.0027*Math.sin(this.pulse))*this.gain
      trans[0][i]=shaft
      trans[1][i]=shaft*.92
      const input=(engine[0][i]+engine[1][i])*.5
      this.air+=(input-this.air)*this.inlet
      const roar=(input-this.air)*(.06+.12*this.load)*induction
      const next=(input-this.prev)*this.send+this.coef*this.exhaust-this.decay*this.low
      this.prev=input;this.low=this.exhaust;this.exhaust=next
      const boom=next*exhaustLevel*this.pulseGain*(this.unequal?(this.pulse<Math.PI?1.4:.6):1)
      this.belt+=crank*this.ratio
      if(this.belt>tau)this.belt-=tau
      this.spool+=speedA
      if(this.spool>tau)this.spool-=tau
      this.twin+=speedB
      if(this.twin>tau)this.twin-=tau
      const blower=this.ratio?this.bypass*(.004+.013*this.load)*(Math.sin(this.belt)+.18*this.hiss):0
      const whistle=this.whistle**2*(.55+.45*this.wheelSize)*(.008*Math.sin(this.spool)+this.secondary*.005*Math.sin(this.twin)+.011*(this.hiss-this.road))
      const rattle=wear*(.031*this.road+.020*Math.sin(this.pulse*4))*Math.max(0,1-this.pulse*1.25)
      this.leak+=((this.pulse>.55&&this.pulse<1?.042:0)-this.leak)*.07
      const leak=this.leak*this.hiss*this.rattle
      const fault=leak+rattle
      const f=(roar+(whistle+blower)*induction+fault)*this.gain
      detail[0][i]=Math.tanh(boom*this.gain+f*.88)
      detail[1][i]=Math.tanh(boom*this.gain*.92+f)
      // Offset reflections and a damped feedback path. The dry input is
      // never subtracted from the engine bus, even at full tunnel level.
      const a=this.echo[(this.cursor+n-(room?this.tapC:this.tapA))%n],b=this.echo[(this.cursor+n-this.tapB)%n]
      this.ring+=((input+boom+.4*a+.17*b)*this.mix-this.ring)*this.damp
      this.echo[this.cursor]=this.ring
      if(++this.cursor===n)this.cursor=0
      const rush=(driver?.7:1)*this.speed*(.067*this.speed*this.wind+.022*wet*(this.road-this.wind))
      const seam=.045*this.joint*this.wind
      road[0][i]=(rush+seam+.16*a+.06*b)*this.gain
      road[1][i]=(rush*.94+seam+.07*a+.16*b)*this.gain
    }
  }
}
