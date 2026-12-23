// Drawing can run more slowly than the fixed 60 Hz physics/audio loop.
// Keep fractional frame time so 90 Hz and 120 Hz displays don't drift.
export class RenderClock {
  private due=0
  private drawn=-1
  private rate=0

  reset(){
    this.drawn=-1
    this.due=0
  }

  tick(now:number,fps:number){
    const period=1000/fps
    if(this.rate===fps && this.drawn>=0 && now+.5<this.due)return null
    const dt=this.drawn<0?0:Math.min(.16,Math.max(0,now-this.drawn)*.001)
    if(this.rate!==fps || this.drawn<0 || now-this.due>=period)this.due=now
    this.rate=fps
    this.due+=period
    this.drawn=now
    return dt
  }
}

export function renderSize(economy:boolean){
  const scale=economy?2:3
  return {width:480*scale,height:216*scale}
}
