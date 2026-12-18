import * as echo from './echo'
import { whale } from './whale'
import { backdrop } from './ocean'
import { charts, step, remaining, solve } from './paths'
import { unlock, tone, toggle, sing, music, enabled } from './music'
const $ = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  g = canvas.getContext('2d')
const ghost = document.createElement('canvas')
const levels = [
  [
    'The lost call',
    'Her calf is calling from the other side of the ice.',
    0.13,
    0.03,
    1.17,
    0,
  ],
  [
    'The broken current',
    'She knows this bend in the river of stars.',
    -0.71,
    0.49,
    0.67,
    -0.51,
  ],
  [
    'The last crossing',
    'One more song. This time, a voice answers.',
    0.86,
    -0.5,
    -0.83,
    0.54,
  ],
]
let mode,
  stage = 0,
  w,
  h,
  u,
  sky,
  drag,
  yaw,
  pitch,
  hold,
  path,
  points,
  help,
  age,
  clock = 0,
  last = 0,
  focus = 0,
  assisted = false
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const keys = new Set(),
  notes = [294, 330, 392, 440, 494, 587, 660, 784]
const text = (id, v) => {
  if ($(id).textContent !== v) $(id).textContent = v
}
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
function target() {
  if (mode !== 'turn') return
  const c = ghost.getContext('2d')
  c.clearRect(0, 0, w, h)
  whale(c, w / 2, h * 0.51, u, levels[stage][2], levels[stage][3], true)
}
function resize() {
  w = canvas.width = ghost.width = innerWidth
  h = canvas.height = ghost.height = innerHeight
  u = Math.min(w / 5.9, h / 7.3)
  sky = backdrop(w, h)
  points = charts[stage].points.map(([x, y]) => [
    w / 2 + x * u,
    h * 0.51 + y * u,
  ])
  target()
}
function enter(next) {
  mode = document.body.dataset.mode = next
  drag = null
  hold = 0
  help = false
  age = 0
  keys.clear()
  const title = mode === 'title',
    end = mode === 'end',
    trace = mode === 'trace',
    turn = mode === 'turn'
  const [name, line, , , a, b] = levels[stage]
  text(
    'chapter',
    title
      ? 'Chapter Zero'
      : end
        ? 'Chapter Zero   ·   Reunited'
        : 'Memory   0' + (stage + 1) + '   /   03',
  )
  text('title', title ? 'WHALEFALL' : end ? 'Two voices, home' : name)
  text(
    'story',
    title
      ? 'A song beneath the ice'
      : end
        ? assisted
          ? 'The stars remember the way home.'
          : 'Listen. A third voice is singing beneath the ice.'
        : line,
  )
  const duet = mode === 'duet',
    coda = mode === 'coda'
  $('voices').hidden = !duet
  $('leave').hidden = !duet
  $('duet').hidden = !title && !end && !coda
  text('duet', 'Echo duet')
  $('go').hidden = !title && !end && !coda
  $('reset').disabled = $('help').disabled = false
  for (const id of ['reset', 'meter', 'help'])
    $(id).hidden = !turn && !trace && !duet
  text('go', title ? 'Begin the journey' : 'Play again')
  text('reset', trace ? 'Undo' : 'Reset')
  text('help', 'Hint')
  text(
    'hint',
    title
      ? 'Headphones recommended'
      : end
        ? assisted
          ? 'Trace the sky without hints to hear a hidden call.'
          : 'Hidden call   ✦   The deep awakens'
        : turn
          ? 'Drag or use arrow keys to match the gold silhouette. Hold still to sing.'
          : trace
            ? 'Light every line once. Tap connected stars or use their number keys.'
            : 'Follow the song…',
  )
  canvas.style.cursor = trace ? 'pointer' : turn ? 'grab' : 'default'
  if (duet) {
    text('reset', 'Undo')
    echo.startDuet()
  }
  if (coda) echo.finish()
  if (turn) {
    yaw = a
    pitch = b
    target()
  }
  if (trace) {
    path = [0]
    focus = 0
    points = charts[stage].points.map(([x, y]) => [
      w / 2 + x * u,
      h * 0.51 + y * u,
    ])
    sing()
  }
  if (mode === 'cross') {
    sing(1.5)
    notes.slice(0, 5).forEach((n, i) => tone(n, i * 0.19))
  }
  if (end) {
    sing()
    sing(2)
    if (!assisted) sing(0.5)
  }
}
function prologue() {
  const p = clamp((age - 1) / 3, 0, 1)
  const ice = p * p * (3 - 2 * p)
  const y = h * 0.48
  whale(
    g,
    w / 2 - u * (0.38 + 0.6 * ice),
    y - u * 0.45 * ice,
    0.68 * u,
    0.28,
    0.14,
    false,
    age,
  )
  whale(
    g,
    w / 2 + u * (0.89 + 0.7 * ice),
    y + u * (0.68 + 0.57 * ice),
    0.34 * u,
    0.18,
    -0.1,
    false,
    age,
  )
  g.save()
  g.lineWidth = 2
  g.shadowBlur = 10
  g.shadowColor = '#58ffff'
  for (let i = 0; i < 26; i++) {
    const x = w / 2 + (i - 13) * u * 0.24
    const top = y + u * (0.37 + 0.065 * Math.sin(i * 11))
    const rise = clamp(ice * 2 - Math.abs(i - 13) / 13, 0, 1)
    if (!rise) continue
    g.globalAlpha = rise
    g.strokeStyle = '#98ffff'
    g.fillStyle = '#4497cf88'
    g.beginPath()
    g.moveTo(x, top)
    g.lineTo(x + 0.24 * u, y + u * (0.37 + 0.065 * Math.sin((i + 1) * 11)))
    g.lineTo(x + 0.11 * u, top + u * rise * (0.17 + 0.08 * Math.cos(i)))
    g.closePath()
    g.fill()
    g.stroke()
  }
  g.restore()
  if (age > 2.5) text('story', 'Only a path of stars can lead her calf home.')
  if (age > 5.5) enter('turn')
}
function begin() {
  unlock()
  assisted = false
  stage = 0
  sing(0.8)
  if (reduced) {
    enter('turn')
    return
  }
  enter('intro')
  text('title', 'The night the sea froze')
  text('story', 'The ice came between them before dawn.')
  text('hint', 'Tap or press Enter to skip')
}
$('go').onclick = begin
$('duet').onclick = () => enter('duet')
$('leave').onclick = () => enter('title')
function reset() {
  if (mode === 'duet') return echo.undo()
  if (mode === 'trace') {
    if (path.length > 1) path.pop()
    help = false
    focus = path.at(-1)
    text(
      'hint',
      solve(charts[stage], path)
        ? 'Light every line once. You can revisit stars.'
        : 'Still cut off. Undo another line.',
    )
  } else if (mode === 'turn') enter('turn')
}
$('reset').onclick = reset
function hint() {
  if (mode === 'duet') return echo.guide()
  if (mode !== 'trace' && mode !== 'turn') return
  assisted = true
  help = true
  if (mode === 'trace') {
    const solution = solve(charts[stage], path)
    text(
      'hint',
      solution
        ? 'Follow the pulse to star ' + (solution[path.length] + 1) + '.'
        : 'Undo a line to get back on course.',
    )
  }
}
$('help').onclick = hint
$('sound').onclick = () => {
  toggle()
  text('sound', enabled ? 'Sound on' : 'Sound off')
  tone(440)
}
function motion() {
  text('motion', reduced ? 'Still' : 'Motion')
}
$('motion').onclick = () => {
  reduced = !reduced
  motion()
}
function connect(i) {
  const chart = charts[stage]
  const edge = step(chart, path, i)
  if (i === path.at(-1)) return
  if (!edge || !remaining(chart, path).includes(edge)) {
    text(
      'hint',
      edge
        ? 'That line is already lit. Undo to retrace it.'
        : 'Choose a star joined to the glowing one.',
    )
    tone(130, 0, 0.4)
    return
  }
  help = false
  path.push(i)
  focus = i
  tone(notes[i])
  const left = remaining(chart, path)
  if (!left.length) {
    enter('cross')
    return
  }
  text(
    'hint',
    solve(chart, path)
      ? 'Light every line once. You can revisit stars.'
      : 'That cuts off a star. Undo the last line.',
  )
}
canvas.onpointerdown = (e) => {
  unlock()
  if (mode === 'intro') {
    enter('turn')
    return
  }
  if (mode === 'turn') {
    canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY, yaw, pitch]
  } else if (mode === 'trace') {
    const distances = points.map(([x, y]) =>
      Math.hypot(x - e.clientX, y - e.clientY),
    )
    const nearest = Math.min(...distances)
    const i = nearest < Math.max(21, u * 0.21) ? distances.indexOf(nearest) : -1
    if (i >= 0) connect(i)
  }
}
canvas.onpointermove = (e) => {
  if (!drag) return
  yaw = drag[2] + (e.clientX - drag[0]) / u
  pitch = drag[3] - (e.clientY - drag[1]) / u
}
canvas.onlostpointercapture = () => (drag = null)
onkeydown = (e) => {
  if (
    e.target.tagName === 'BUTTON' &&
    !e.target.hidden &&
    [' ', 'Enter'].includes(e.key)
  )
    return
  if (e.repeat) return
  if (mode === 'duet') {
    if (e.key === 'Escape') enter('title')
    if (['1', '2'].includes(e.key)) echo.call(+e.key - 1)
  }
  if (e.key === 'Enter' && mode === 'intro') enter('turn')
  if (e.key === 'Enter' && ['title', 'end'].includes(mode)) begin()
  if (e.key === 'Backspace' || e.key === 'r') reset()
  if (e.key === 'h') hint()
  if (mode === 'trace' && /^[1-8]$/.test(e.key)) connect(+e.key - 1)
  keys.add(e.key)
}
onkeyup = (e) => keys.delete(e.key)
onblur = () => {
  keys.clear()
  drag = null
}
function circle(x, y, r, color, fill = false) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = color
    g.fill()
  } else {
    g.strokeStyle = color
    g.stroke()
  }
}
function rotate(dt) {
  const [, , a, b] = levels[stage]
  yaw = clamp(
    yaw + (keys.has('ArrowRight') - keys.has('ArrowLeft')) * dt * 1.18,
    -1.5,
    1.5,
  )
  pitch = clamp(
    pitch + (keys.has('ArrowUp') - keys.has('ArrowDown')) * dt * 1.18,
    -1,
    1,
  )
  const error = Math.hypot(a - yaw, b - pitch)
  hold = error < 0.115 ? hold + dt : 0
  if (help)
    text(
      'hint',
      hold
        ? 'Stay still…'
        : Math.abs(a - yaw) > Math.abs(b - pitch)
          ? a > yaw
            ? 'Turn right →'
            : 'Turn left ←'
          : b > pitch
            ? 'Tilt up ↑'
            : 'Tilt down ↓',
    )
  const x = w / 2,
    y = h * 0.51
  g.lineWidth = 1
  for (const r of [1.6, 1.68]) circle(x, y, u * r, '#fff1c65c')
  for (let i = 0; i < 72; i++) {
    const angle = (i * Math.PI) / 36
    circle(
      x + 1.64 * u * Math.cos(angle),
      y + 1.64 * u * Math.sin(angle),
      i % 6 ? 1 : 2,
      '#ffe09a',
      true,
    )
  }
  g.save()
  g.shadowBlur = 22
  g.shadowColor = '#ffc04c'
  g.globalAlpha = 0.72
  g.drawImage(ghost, 0, 0)
  g.restore()
  whale(g, x, y, u, yaw, pitch)
  const fraction = clamp(1 - Math.max(0, error - 0.115) / 2.45, 0, 1)
  text('meter', hold ? 'Singing…' : Math.round(fraction * 100) + '% aligned')
  g.lineWidth = 3
  g.beginPath()
  g.arc(x, y, 1.68 * u, -Math.PI / 2, Math.PI * (fraction * 2 - 0.5))
  g.strokeStyle = hold ? '#8effea' : '#ffda80'
  g.stroke()
  if (hold >= 0.85) enter('trace')
}
function trace(t) {
  const chart = charts[stage],
    left = remaining(chart, path)
  const blocked = !solve(chart, path)
  const next = help ? solve(chart, path)?.[path.length] : -1
  g.save()
  g.globalAlpha = 0.35
  whale(g, w / 2, h * 0.51, u, levels[stage][2], levels[stage][3])
  g.globalAlpha = 1
  for (const e of chart.edges) {
    const dim = left.includes(e)
    g.beginPath()
    g.moveTo(...points[e[0]])
    g.lineTo(...points[e[1]])
    g.lineWidth = dim ? 2 : 4
    g.strokeStyle = dim ? '#c6ecffb0' : '#ffda84'
    g.setLineDash(dim ? [5, 6] : [])
    g.shadowBlur = dim ? 0 : 13
    g.shadowColor = '#ffbd4c'
    g.stroke()
  }
  g.setLineDash([])
  g.lineWidth = 2
  const r = clamp(0.14 * u, 13, 22)
  points.forEach(([x, y], i) => {
    const active = i === focus,
      color =
        active && blocked ? '#ff9c83' : path.includes(i) ? '#ffe492' : '#d0f5ff'
    g.shadowBlur = active ? 16 : 0
    if (active || next === i)
      circle(x, y, r + 6 + 3 * Math.sin(t * 4), next === i ? '#76ffdc' : color)
    circle(x, y, r, active ? color : '#0a2342', true)
    circle(x, y, r, color)
    g.fillStyle = active ? '#162441' : color
    g.font = 'bold ' + r * 1.1 + 'px Georgia'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(i + 1, x, y)
  })
  g.restore()
  text(
    'meter',
    chart.edges.length - left.length + ' / ' + chart.edges.length + ' lines',
  )
}
function crossing() {
  const distance = clamp(age / 3, 0, 1) * (path.length - 1)
  const i = Math.min(path.length - 2, Math.floor(distance))
  const [x, y] = points[path[i]],
    [xx, yy] = points[path[i + 1]]
  g.beginPath()
  for (const v of path) g.lineTo(...points[v])
  g.lineWidth = 2
  g.strokeStyle = '#fff2a5'
  g.stroke()
  const cx = x + (xx - x) * (distance - i),
    cy = y + (yy - y) * (distance - i)
  if (!reduced)
    for (let j = 0; j < 46; j++) {
      const radius = u * age * 0.32 * (1 + (j % 5) / 7)
      circle(
        cx + radius * Math.cos(j * 5),
        cy + radius * Math.sin(j * 5),
        1 + (j % 3),
        '#fff0b3',
        true,
      )
    }
  g.save()
  g.translate(reduced ? w / 2 : cx, reduced ? h * 0.51 : cy)
  g.scale(-1, 1)
  whale(g, 0, 0, u * 0.34, 0.2, 0.1, false, reduced ? 0 : age)
  g.restore()
  if (age > 3.35) {
    if (stage === 2) enter('end')
    else {
      stage++
      enter('turn')
    }
  }
}
function frame(ms) {
  const dt = Math.min(0.08, (ms - last) / 1000)
  last = ms
  age += dt
  if (!reduced) clock += dt
  const t = reduced ? 0 : clock
  sky(g, t)
  music(stage)
  if (mode === 'duet') {
    if (echo.drawDuet(g, w, h, dt, reduced)) enter('coda')
  } else if (mode === 'intro') prologue()
  else if (mode === 'turn') rotate(dt)
  else if (mode === 'trace') trace(t)
  else if (mode === 'cross') crossing()
  else {
    const end = mode === 'end' || mode === 'coda'
    const y = h * 0.53 + u * 0.09 * Math.sin(t * 1.1)
    whale(
      g,
      w / 2 - (end ? 0.42 : 0) * u,
      y,
      u * (end ? 0.86 : 1.06),
      0.27 + 0.13 * Math.sin(t * 0.5),
      0.12 + 0.045 * Math.sin(t),
      false,
      t,
    )
    if (end)
      whale(
        g,
        w / 2 + u * 1.24,
        h * 0.67 + u * 0.09 * Math.cos(t),
        u * 0.4,
        0.19,
        0.2,
        false,
        t + 1,
      )
  }
  requestAnimationFrame(frame)
}
onresize = resize
resize()
motion()
enter('title')
requestAnimationFrame(frame)
