import { EngineVoice } from './motor.js'

class MotorProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.voice = new EngineVoice(sampleRate)
    this.port.onmessage = event => this.voice.control(event.data)
  }

  process(_inputs, outputs) {
    const stereo = outputs[0]
    this.voice.process(stereo[0], stereo[1])
    return true
  }
}

registerProcessor('motor-voice', MotorProcessor)
