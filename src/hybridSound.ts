// Both clips are dry mono effects, routed through the existing seven-channel mixer.
export class HybridSound {
  private electric?:AudioBuffer
  private ignition?:AudioBuffer
  private motor?:AudioBufferSourceNode
  private catchSource?:AudioBufferSourceNode
  private volume:GainNode
  private started=false
  private ctx:AudioContext
  private detail:GainNode

  constructor(ctx:AudioContext,drive:GainNode,detail:GainNode){
    this.ctx=ctx;this.detail=detail
    this.volume=ctx.createGain()
    this.volume.gain.value=0
    this.volume.connect(drive)
    const load=async (file:string)=>{
      const res=await fetch('/audio/'+file+'.wav')
      if(!res.ok)throw Error(file)
      return ctx.decodeAudioData(await res.arrayBuffer())
    }
    // Independent downloads. A missing sample never delays the engine or physics.
    void load('traction').then(b=>this.electric=b).catch(()=>{})
    void load('catch').then(b=>this.ignition=b).catch(()=>{})
  }
  update(ev:boolean,burst:number,speed:number,load:number,details:boolean){
    const ctx=this.ctx,now=ctx.currentTime
    if(ev&&this.electric&&!this.motor){
      const loop=this.motor=ctx.createBufferSource()
      loop.loop=true;loop.buffer=this.electric;loop.connect(this.volume);loop.start()
    }
    if(this.motor){
      const v=Math.min(1,speed/60)
      this.motor.playbackRate.setTargetAtTime(.32+v*1.23,now,.028)
      this.volume.gain.setTargetAtTime(ev?(.015+load*.145)*Math.min(1,v*12):0,now,.023)
      if(!ev){this.motor.stop(now+.12);this.motor=undefined}
    }
    if(!this.started&&burst>0&&this.ignition&&details){
      const src=this.catchSource=ctx.createBufferSource(),gain=ctx.createGain()
      src.buffer=this.ignition;gain.gain.value=.46
      src.connect(gain);gain.connect(this.detail)
      src.start(now,Math.max(0,.55-burst))
    }
    this.started=burst>0
  }
  stop(){
    this.motor?.stop();this.catchSource?.stop()
    this.motor=undefined;this.catchSource=undefined;this.started=false
    this.volume.gain.cancelScheduledValues(this.ctx.currentTime)
    this.volume.gain.value=0
  }
}
