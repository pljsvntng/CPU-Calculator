let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) audioCtx = new Ctx()
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
}

export type ShipSound = 'click' | 'login' | 'calculate' | 'add' | 'clear' | 'championship'

export function playShipSound(kind: ShipSound, enabled: boolean) {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const playTone = (freq: number, start: number, duration: number, type: OscillatorType = 'square', gainPeak = 0.06) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }

  switch (kind) {
    case 'click':
      playTone(520, now, 0.06, 'triangle', 0.05)
      break
    case 'add':
      playTone(440, now, 0.06, 'square', 0.04)
      playTone(660, now + 0.05, 0.08, 'square', 0.04)
      break
    case 'clear':
      playTone(340, now, 0.08, 'sawtooth', 0.04)
      playTone(220, now + 0.07, 0.1, 'sawtooth', 0.04)
      break
    case 'login':
      playTone(392, now, 0.09, 'triangle', 0.07)
      playTone(523.25, now + 0.09, 0.09, 'triangle', 0.07)
      playTone(659.25, now + 0.18, 0.16, 'triangle', 0.07)
      break
    case 'calculate':
      playTone(523.25, now, 0.07, 'square', 0.05)
      playTone(659.25, now + 0.07, 0.07, 'square', 0.05)
      playTone(783.99, now + 0.14, 0.14, 'square', 0.05)
      break
    case 'championship':
      playTone(440, now, 0.08, 'triangle', 0.06)
      playTone(554.37, now + 0.08, 0.08, 'triangle', 0.06)
      playTone(659.25, now + 0.16, 0.08, 'triangle', 0.06)
      playTone(880, now + 0.24, 0.2, 'triangle', 0.07)
      break
  }
}
