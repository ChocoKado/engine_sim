import { MotorMixer } from './mixer.js'

class MotorProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.voice = new MotorMixer(sampleRate)
    this.port.onmessage = event => this.voice.control(event.data)
  }

  process(_inputs, outputs) {
    this.voice.process(outputs)
    return true
  }
}

registerProcessor('motor-voice', MotorProcessor)
