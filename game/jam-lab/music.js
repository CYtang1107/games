let audio,
  bus,
  beat = 0,
  next = 0
export let enabled = true
export function unlock() {
  if (!enabled) return
  if (!audio) {
    audio = new AudioContext()
    bus = audio.createGain()
    bus.gain.value = 0.65
    bus.connect(audio.destination)
  }
  audio.resume()
}
export function toggle() {
  enabled = !enabled
  if (enabled) unlock()
  if (bus)
    bus.gain.setTargetAtTime(enabled ? 0.65 : 0, audio.currentTime, 0.025)
}
export function tone(hz, delay = 0, length = 2, volume = 0.1, end = hz) {
  if (!enabled || !audio) return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime + delay
  o.frequency.setValueAtTime(hz, t)
  o.frequency.exponentialRampToValueAtTime(end, t + length * 0.8)
  o.connect(g).connect(bus)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(volume, t + (end === hz ? 0.025 : 0.38))
  g.gain.exponentialRampToValueAtTime(0.0001, t + length)
  o.start(t)
  o.stop(t + length)
}
export function sing(n = 1) {
  tone(145 * n, 0, 3, 0.16, 294 * n)
  tone(270 * n, 0.5, 3, 0.09, 176 * n)
}
export function music(level) {
  if (!audio || !enabled || audio.currentTime < next) return
  const root = [146.83, 110, 130.81, 98][Math.floor(beat / 8) % 4]
  if (beat % 8 === 0) tone(root, 0, 6, 0.09, root * 1.003)
  if (beat % 2 === 0 || level > 1)
    tone(root * [2, 3, 4, 5, 3, 4, 6, 4][beat % 8], 0, 2.8, 0.034)
  next = audio.currentTime + 0.61
  beat++
}
