import * as T from 'three'
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 20)
camera.position.z = 8
let renderer
try {
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
} catch (e) {
  document.querySelector('#story').textContent =
    'WebGL 2 is needed. Try Edge or Chrome with hardware acceleration.'
  throw e
}
const model = new T.Group(),
  tail = new T.Group(),
  fins = []
scene.add(model, new T.HemisphereLight(0xd4ffff, 0xd9aecc, 1.6))
function light(color, strength, x, y, z) {
  const l = new T.DirectionalLight(color, strength)
  l.position.set(x, y, z)
  scene.add(l)
}
light(0xffe5c0, 2.4, -4, 7, 5)
light(0x57ffff, 4, 1, 3, -5)
const mat = (color, metalness = 0.15) =>
  new T.MeshStandardMaterial({ color, metalness, roughness: 0.4 })
const gold = mat(0xf6ba59, 0.36),
  navy = mat(0x073556),
  blue = mat(0x148aaa),
  cream = mat(0xffe2ad)
const star = new T.MeshBasicMaterial({ color: 0xffefa5 })
function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function bead(parent, m, x, y, z, r) {
  return mesh(parent, new T.SphereGeometry(r, 16, 10), m, x, y, z)
}
function line(parent, points, r, m) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  mesh(
    parent,
    new T.TubeGeometry(path, Math.max(12, points.length * 2), r, 6, false),
    m,
  )
}
// Sweep elliptical cross sections from the nose to the tail stock.
const rings = [
  [-2.35, 0, 0.01],
  [-2.31, 0.03, 0.25],
  [-2.16, 0.06, 0.48],
  [-1.86, 0.08, 0.68],
  [-1.47, 0.09, 0.8],
  [-1, 0.08, 0.87],
  [-0.55, 0.06, 0.88],
  [-0.14, 0.035, 0.82],
  [0.32, 0.02, 0.7],
  [0.75, 0.035, 0.55],
  [1.14, 0.11, 0.39],
  [1.48, 0.24, 0.27],
  [1.75, 0.42, 0.2],
  [2, 0.68, 0.12],
  [2.12, 0.82, 0.02],
]
function skin([x, y, r], a, d = 0) {
  return [x, y + (r + d) * Math.sin(a), (r + d) * Math.cos(a) * 0.94]
}
function panel(start, end, material) {
  const vertices = [],
    idx = []
  for (let i = 0; i < rings.length; i++) {
    for (let j = 0; j <= 32; j++) {
      vertices.push(...skin(rings[i], start + ((end - start) * j) / 32))
      const k = i * 33 + j
      if (i && j) idx.push(k - 34, k - 1, k, k - 34, k, k - 33)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  mesh(model, geo, material)
}
panel(-0.22, 0.39, navy)
panel(0.39, Math.PI - 0.39, blue)
panel(Math.PI - 0.39, Math.PI + 0.22, navy)
panel(Math.PI + 0.22, 2 * Math.PI - 0.22, cream)
for (const i of [4, 7, 8, 10, 12]) {
  line(
    model,
    Array.from({ length: 49 }, (_, j) =>
      skin(rings[i], (j * Math.PI) / 24, 0.006),
    ),
    i === 7 ? 0.037 : 0.02,
    gold,
  )
}
for (let a = 0; a < 9; a++) {
  line(
    model,
    rings.slice(1, 11).map((r) => skin(r, Math.PI + 0.35 + a * 0.305, 0.002)),
    0.009,
    gold,
  )
}
for (const s of [-1, 1]) {
  const side = (a) => (s > 0 ? a : Math.PI - a)
  for (const a of [-0.22, 0.39, 1.18])
    line(
      model,
      rings.slice(0, 14).map((r) => skin(r, side(a), 0.008)),
      0.014,
      gold,
    )
  for (const i of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    bead(
      model,
      star,
      ...skin(rings[i], side(0.61 + 0.14 * Math.sin(i * 2)), 0.018),
      i % 3 ? 0.033 : 0.056,
    )
  }
  const [x, y, z] = skin(rings[5], side(0.05), 0.008)
  bead(model, gold, x, y, z, 0.16)
  bead(model, navy, x, y, z + s * 0.044, 0.139)
  bead(model, star, x - 0.025, y + 0.015, z + s * 0.142, 0.067)
  const fin = new T.Group()
  model.add(fin)
  fins.push(fin)
  fin.position.set(-0.47, -0.08, s * 0.73)
  const blade = mesh(
    fin,
    new T.SphereGeometry(1, 24, 16),
    blue,
    0.53,
    -0.42,
    s * 0.43,
  )
  blade.scale.set(0.91, 0.22, 0.22)
  blade.rotation.set(0, -s * 0.7, -0.65, 'YXZ')

  const tip = mesh(
    tail,
    new T.SphereGeometry(1, 24, 16),
    blue,
    0.12,
    0.12,
    s * 0.49,
  )
  tip.scale.set(0.32, 0.108, 0.78)
  tip.rotation.set(-s * 0.24, s * 0.41, 0.3)
}
model.add(tail)
tail.position.set(1.96, 0.67, 0)
const maskMat = new T.MeshBasicMaterial({ color: 0xffda84 })
export function whale(g, x, y, size, a, b, mask = false, time = 0) {
  const side = Math.min(1500, Math.ceil(6 * size))
  if (renderer.domElement.width !== side) renderer.setSize(side, side, false)
  model.rotation.set(0, a, b, 'ZYX')
  tail.rotation.z = 0.24 * Math.sin(time * 2)
  fins.forEach(
    (f, i) => (f.rotation.x = (i ? 1 : -1) * Math.sin(time * 1.7) * 0.31),
  )
  scene.overrideMaterial = mask ? maskMat : null
  renderer.render(scene, camera)
  g.drawImage(
    renderer.domElement,
    x - 3 * size,
    y - 3 * size,
    6 * size,
    6 * size,
  )
}
