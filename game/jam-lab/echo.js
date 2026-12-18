import { rounds, aligned, move, route } from './duet.mjs'
import { whale } from './whale'
import { tone, sing, unlock } from './music'
const $ = (id) => document.getElementById(id)
const voices = [$('mother'), $('calf')]
const colors = ['#ffd280', '#83fff2']
const names = ['Mother', 'Calf']
let index, history, angles, elapsed, usedHint, total
const state = () => history.at(-1)
const round = () => rounds[index]
const set = (id, label) => ($(id).textContent = label)
function refresh() {
  set('hint', 'Bring both lights to the top. Each call turns the rings.')
  set('meter', history.length - 1 + ' calls')
  $('reset').disabled = history.length === 1
  const done = aligned(state())
  for (const b of [...voices, $('help')]) b.disabled = done
  if (done) {
    elapsed = 0
    set('hint', 'The two voices meet.')
    sing(1 + index * 0.25)
  }
}
function setup(i) {
  index = i
  history = [round().start]
  angles = state().slice()
  elapsed = 0
  set('chapter', 'Echo duet   ·   0' + (i + 1) + ' / 03')
  set('title', round().name)
  set(
    'story',
    [
      'A new song rises from the ice.',
      'Now the calf follows her mother’s call.',
      'Each voice pulls the other against the current.',
    ][i],
  )
  round().calls.forEach((call, j) => {
    set(
      j ? 'cstep' : 'mstep',
      call
        .map((v, k) =>
          v ? names[k] + ' ' + (v > 0 ? '↻' : '↺') + Math.abs(v) : '',
        )
        .filter(Boolean)
        .join('   ·   '),
    )
  })
  refresh()
}
export function startDuet() {
  unlock()
  total = 0
  usedHint = false
  setup(0)
}
export function call(j) {
  if (aligned(state())) return
  history.push(move(round(), state(), j))
  tone(j ? 587 : 294)
  tone(j ? 880 : 440, 0.12, 1.6, 0.055)
  refresh()
}
voices.forEach((b, j) => (b.onclick = () => call(j)))
export function undo() {
  if (history.length > 1) {
    history.pop()
    elapsed = 0
    refresh()
  }
}
export function guide() {
  if (aligned(state())) return
  usedHint = true
  const path = route(round(), state())
  set(
    'hint',
    'Call ' +
      names[path[0]] +
      ' next. Shortest route from here is ' +
      path.length +
      (path.length === 1 ? ' call.' : ' calls.'),
  )
}
export function finish() {
  set('chapter', 'Echo duet   ·   Complete')
  set('title', 'The ice sings back')
  set(
    'story',
    total +
      ' calls   ·   ' +
      (usedHint
        ? 'Guided by starlight'
        : total === 15
          ? 'Perfect harmony'
          : 'Two voices in harmony'),
  )
  set('hint', 'Beneath the ice, something enormous turns in its sleep.')
  set('duet', 'Replay duet')
  set('go', 'Main story')
}
let pair
export function drawDuet(g, w, h, dt, still) {
  const done = aligned(state())
  const r = Math.min(w * 0.38, h * 0.211),
    y = h * (h < 540 ? 0.418 : 0.44)
  g.save()
  g.translate(w / 2, y)
  for (let j = 0; j < 2; j++) {
    const radius = r * (j ? 0.73 : 1)
    const diff = ((state()[j] - angles[j] + 18) % 12) - 6
    angles[j] = still ? state()[j] : angles[j] + diff * (1 - Math.exp(-dt * 14))
    const a = (angles[j] * Math.PI) / 6
    g.strokeStyle = colors[j]
    g.lineWidth = 1
    g.beginPath()
    g.arc(0, 0, radius, 0, Math.PI * 2)
    g.stroke()
    for (let k = 0; k < 12; k++) {
      g.save()
      g.rotate((k * Math.PI) / 6)
      g.fillStyle = k === 0 ? '#fff7d8' : colors[j]
      g.fillRect(-1.5, -radius - 4, 3, 8)
      if (!k) {
        g.lineWidth = 2
        g.strokeRect(-10, -radius - 10, 20, 20)
      }
      g.restore()
    }
    g.save()
    g.rotate(a)
    g.shadowColor = colors[j]
    g.shadowBlur = 18
    g.fillStyle = colors[j]
    g.beginPath()
    g.arc(0, -radius, 8, 0, Math.PI * 2)
    g.fill()
    g.shadowBlur = 0
    g.translate(0, -radius)
    g.rotate(-a)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold 12px system-ui'
    g.fillStyle = '#082336'
    g.fillText(j + 1, 0, 0)
    g.restore()
  }
  g.fillStyle = '#ffebac'
  g.textAlign = 'center'
  g.font = '21px Georgia'
  g.fillText('✦', 0, -r - 15)

  const size = Math.ceil(2 * r)
  if (!pair || pair.width !== size) {
    pair = document.createElement('canvas')
    pair.width = pair.height = size
    const p = pair.getContext('2d')
    whale(p, r * 0.955, r * 0.87, r * 0.245, 0.18, 0.12)
    whale(p, r * 1.13, r * 1.26, r * 0.13, 0.18, 0.12)
  }
  g.drawImage(pair, -r, -r)
  g.restore()
  if (done) {
    elapsed += dt
    if (elapsed > 1.45) {
      total += history.length - 1
      if (index === rounds.length - 1) return true
      setup(index + 1)
    }
  }
  return false
}
