// Milliseconds from the first print. A single buffer keeps the contacts on the audio clock.
export const HITS = [0, 115, 180, 230] as const
export type Sound = 'stamp' | 'copy' | 'save' | 'clear' | 'touch' | 'pet'
const lengths: Record<Sound, number> = {
  stamp: .392, copy: .121, save: .168, clear: .113, touch: .081, pet: .18
}

export function synthesize(name: Sound, rate: number) {
  const samples = new Float32Array(Math.ceil(lengths[name] * rate))
  const tau = Math.PI * 2
  let state = 3713
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 2147483648 - 1
  }
  // Damped wood resonance with a short, soft layer of paper noise.
  function tap(ms: number, pitch: number, peak: number, duration: number, softness: number) {
    const offset = Math.round(ms * rate / 1000)
    let air = 0, low = 0
    for (let i=0; i<duration*rate && i+offset<samples.length; i++) {
      const t = i/rate, v = t/duration
      const phase = tau * pitch * (t + .0028 * (1 - Math.exp(-t/.009)))
      const attack = 1 - Math.exp(-t * 2500)
      const body = .66*Math.sin(phase) + .24*Math.sin(1.62*phase) +
        .21*Math.sin(2.39*phase) + .14*Math.sin(3.53*phase)
      air += (random()-air) * Math.min(.8, 12000/rate)
      low += (air-low) * Math.min(.6, 2400/rate)
      const surface = (air-low) * Math.exp(-v*6.5) * softness
      samples[offset+i] += peak * attack * (1-v) * (body*Math.exp(-v*4.2) + surface)
    }
  }
  function bell(ms: number, freq: number, peak: number, glide = 0) {
    const offset = Math.round(ms*rate/1000)
    const end = samples.length-offset
    for (let i=0; i<end; i++) {
      const t = i/rate, v = i/end
      const phase = tau * (freq * t + .5 * glide * t * v)
      samples[i+offset] += peak * (1-Math.exp(-t*700)) * (1-v)**3 *
        (Math.sin(phase) + .20*Math.sin(phase*2) + .09*Math.sin(phase*3))
    }
  }
  function brush(peak: number, upward: boolean) {
    let hi = 0, lo = 0
    for (let i=0; i<samples.length; i++) {
      const v = i/samples.length
      const k = upward ? v : 1-v
      hi += (random()-hi)*Math.min(.9,(4500+20000*k)/rate)
      lo += (hi-lo)*Math.min(.7,(700+4500*k)/rate)
      samples[i] += (hi-lo)*Math.sin(Math.PI*v)**2 * peak * (.9+.1*Math.sin(i/rate*370))
    }
  }
  switch(name) {
    case 'stamp':
      tap(HITS[0], 214, .43, .114, 1.45)
      tap(HITS[1], 356, .32, .065, 2.48)
      tap(HITS[2], 432, .32, .054, 2.35)
      tap(HITS[3], 250, .465, .136, 1.40)
      bell(HITS[3]+4, 760, .088, -41)
      bell(HITS[3]+11, 1140, .032, -48)
      break
    case 'copy': tap(0, 456, .24, .063, .29); bell(4, 640, .167, 498); break
    case 'touch': tap(0, 354, .26, .075, .55); break
    case 'pet': bell(0, 480, .12, 300); bell(63, 785, .108, -150); break
    case 'clear': brush(.145, false); bell(0, 560, .052, -450); break
    case 'save': brush(.148, true); tap(7, 504, .15, .05, .68); tap(118, 345, .17, .049, .9); break
  }
  return samples
}

export class Speaker {
  enabled = true
  private ctx?: AudioContext
  private clips = new Map<Sound, AudioBuffer>()
  private current?: { node: AudioBufferSourceNode; gain: GainNode }

  // Called synchronously inside an input gesture. Audio is always optional.
  unlock = () => {
    if (!this.enabled || !window.AudioContext) return
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch { /* Continue silently when a browser disables Web Audio. */ }
  }

  stop() {
    const c = this.ctx
    const voice = this.current
    if (!voice || !c) return
    this.current = undefined
    const now = c.currentTime
    voice.gain.gain.setTargetAtTime(0, now, .002)
    voice.node.stop(now+.012)
  }

  play(name: Sound) {
    const c = this.ctx
    if (!this.enabled || !c || c.state !== 'running' || document.hidden) return
    this.stop()
    try {
      let buffer = this.clips.get(name)
      if (!buffer) {
        const samples = synthesize(name, c.sampleRate)
        buffer = c.createBuffer(1, samples.length, c.sampleRate)
        buffer.getChannelData(0).set(samples)
        this.clips.set(name, buffer)
      }
      const gain = c.createGain()
      gain.gain.value = .56
      const node = c.createBufferSource()
      node.buffer = buffer
      node.connect(gain).connect(c.destination)
      node.onended = () => {
        if (this.current?.node === node) this.current = undefined
        node.disconnect()
        gain.disconnect()
      }
      this.current = {node, gain}
      node.start()
    } catch { /* The image remains available even if sound is interrupted. */ }
  }
}
