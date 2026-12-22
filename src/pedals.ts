// Each pad owns one pointer. A second thumb can brake or shift without
// disturbing the pointer already operating the accelerator.
export const feel={mode:'direct' as 'direct'|'relative'|'gradual'|'custom',sensitivity:100,dead:3,press:160,returnMs:140}
export class Pedal {
  private filtered=0
  private pointer?: number
  private rail: HTMLElement
  private number: HTMLElement
  private keys = new Set<string>()
  private amount = 0
  private shown = -1
  private disabled = false
  private cancelAmount:number
  private pad: HTMLElement
  private engage: () => boolean
  fixed = false

  constructor(pad: HTMLElement, engage: () => boolean, cancelAmount=0) {
    this.cancelAmount = cancelAmount
    this.pad = pad
    this.engage = engage
    this.rail = pad.querySelector('.rail')!
    this.number = pad.querySelector('b')!
    let origin=0,initial=0
    const move = (e: PointerEvent) => {
      if (e.pointerId !== this.pointer) return
      const { bottom, height } = this.rail.getBoundingClientRect()
      const f=feel.mode
      let raw=f==='relative'?initial+(origin-e.clientY)/height*1.6:(bottom-e.clientY)/height
      if(f==='custom'){
        const dead=feel.dead/100
        raw=(Math.max(0,raw-dead)/(1-dead))**(100/feel.sensitivity)
      }
      this.amount = Math.round(Math.min(1,Math.max(0,raw))*100)
      this.display()
    }
    pad.onpointerdown = e => {
      if (this.disabled || e.button !== 0 || this.pointer !== undefined) return
      e.preventDefault()
      if (!this.engage()) return
      origin=e.clientY
      initial=this.amount/100
      this.pointer = e.pointerId
      pad.setPointerCapture(e.pointerId)
      move(e)
    }
    pad.onpointermove = move
    pad.onpointerup = pad.onlostpointercapture = pad.onpointercancel = e => {
      if (e.pointerId !== this.pointer) return
      this.pointer = undefined
      if (e.type !== 'pointerup') {this.amount = this.cancelAmount;this.filtered=this.amount/100}
      else if (!this.fixed) this.amount = 0
      this.display()
    }
    pad.oncontextmenu = e => e.preventDefault()
    pad.onkeydown = e => {
      if (this.disabled || e.altKey || e.metaKey || e.ctrlKey) return
      const step = e.shiftKey ? 10 : 1
      const changes: Record<string,number> = {
        ArrowLeft:-step, ArrowRight:step, ArrowDown:-step, ArrowUp:step,
        PageUp:10, PageDown:-10, Home:-100, End:100
      }
      if (!(e.key in changes)) return
      e.preventDefault()
      if (!this.engage()) return
      this.amount = Math.min(100, Math.max(0, this.amount + changes[e.key]))
      this.display()
    }
  }

  get value() {
    if(feel.mode==='custom'||feel.mode==='gradual')return this.filtered
    return this.keys.size ? 1 : this.amount / 100
  }
  tick(dt:number){
    const target=this.keys.size?1:this.amount/100
    const custom=feel.mode==='custom'
    const ms=target>this.filtered?(custom?feel.press:190):(custom?feel.returnMs:120)
    const delta=target-this.filtered
    this.filtered+=Math.sign(delta)*Math.min(Math.abs(delta),dt*1000/Math.max(1,ms))
  }

  key(code: string, down: boolean) {
    if (down) {
      if (this.disabled || !this.engage()) return
      // A clutch starts fully disengaged. A deliberate key press takes over
      // the pedal, so releasing C can engage it after a restart.
      if (this.cancelAmount && this.pointer===undefined) this.amount=0
      this.keys.add(code)
    } else this.keys.delete(code)
    this.display()
  }

  enable(enabled: boolean) {
    this.disabled = !enabled
    this.pad.tabIndex = enabled ? 0 : -1
    this.pad.setAttribute('aria-disabled', String(!enabled))
    if (!enabled) this.clear()
  }

  clear(amount=0) {
    const id = this.pointer
    this.pointer = undefined
    if (id !== undefined && this.pad.hasPointerCapture(id)) this.pad.releasePointerCapture(id)
    this.keys.clear()
    this.amount = amount
    this.filtered=amount/100
    this.display()
  }

  display(value = this.value) {
    const n = Math.round(value * 100)
    if (this.shown === n) return
    this.shown = n
    this.pad.style.setProperty('--amount', n+'%')
    this.number.textContent = n+'%'
    this.pad.setAttribute('aria-valuenow', String(n))
    this.pad.setAttribute('aria-valuetext', n+'%')
  }
}
