// Each chart has an unbroken route from the first star to the last.
export const charts = [
  {
    points: [
      [-2, 0],
      [-0.9, -0.69],
      [0.15, 0.23],
      [1, -0.59],
      [2, 0.13],
    ],
    edges: ['01', '12', '23', '34'],
  },
  {
    points: [
      [-2, 0.28],
      [-1, -0.47],
      [-0.05, 0.45],
      [0.13, -0.93],
      [1, 0.01],
      [2, -0.61],
    ],
    edges: ['01', '12', '23', '31', '14', '45'],
  },
  {
    points: [
      [-2, -0.2],
      [-1, 0.08],
      [-0.3, -0.87],
      [0.12, 0.1],
      [-0.4, 0.93],
      [1, -0.55],
      [1.08, 0.72],
      [2, 0.02],
    ],
    edges: ['01', '12', '23', '34', '41', '13', '35', '56', '63', '37'],
  },
]
export function step(chart, path, next) {
  const last = path.at(-1)
  return chart.edges.find(
    (e) => e === String(last) + next || e === String(next) + last,
  )
}
export function remaining(chart, path) {
  const used = new Set(path.slice(1).map((v, i) => step(chart, [path[i]], v)))
  return chart.edges.filter((e) => !used.has(e))
}
export function solve(chart, path) {
  const left = remaining(chart, path)
  if (!left.length) return path
  for (const edge of left) {
    if (!edge.includes(path.at(-1))) continue
    const other = Number(edge.replace(path.at(-1), ''))
    const result = solve(chart, [...path, other])
    if (result) return result
  }
}
