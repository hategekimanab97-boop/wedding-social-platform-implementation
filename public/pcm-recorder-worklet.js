class PcmRecorderProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.targetSampleRate = Math.min(options.processorOptions.targetSampleRate, sampleRate)
    this.sampleStep = sampleRate / this.targetSampleRate
    this.sourceFrame = 0
    this.nextSamplePosition = 0
    this.previousSample = 0
    this.samples = new Float32Array(4096)
    this.sampleCount = 0
    this.stopped = false
    this.port.onmessage = ({ data }) => {
      if (data?.type !== 'stop') return
      this.flush()
      this.stopped = true
      this.port.postMessage({ type: 'stopped' })
    }
    this.port.postMessage({ type: 'sample-rate', value: this.targetSampleRate })
  }

  process(inputs, outputs) {
    for (const channel of outputs[0] ?? []) channel.fill(0)
    if (this.stopped) return false

    const channels = inputs[0]
    if (!channels?.length || !channels[0].length) return true

    const frameCount = channels[0].length
    for (let frame = 0; frame < frameCount; frame += 1) {
      let current = 0
      for (const channel of channels) current += channel[frame] ?? 0
      current /= channels.length
      const sourcePosition = this.sourceFrame + frame

      if (sourcePosition === 0) {
        this.push(current)
        this.nextSamplePosition += this.sampleStep
      } else {
        while (this.nextSamplePosition <= sourcePosition) {
          const fraction = this.nextSamplePosition - (sourcePosition - 1)
          this.push(this.previousSample + (current - this.previousSample) * fraction)
          this.nextSamplePosition += this.sampleStep
        }
      }
      this.previousSample = current
    }
    this.sourceFrame += frameCount
    return true
  }

  push(sample) {
    this.samples[this.sampleCount] = sample
    this.sampleCount += 1
    if (this.sampleCount === this.samples.length) this.flush()
  }

  flush() {
    if (!this.sampleCount) return
    const chunk = this.samples.slice(0, this.sampleCount)
    this.port.postMessage({ type: 'samples', value: chunk.buffer }, [chunk.buffer])
    this.samples = new Float32Array(4096)
    this.sampleCount = 0
  }
}

registerProcessor('pcm-recorder', PcmRecorderProcessor)
