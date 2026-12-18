// Clock positions. Zero points at the north star. Each call moves both rings.
export const rounds = [
  {
    name: 'First echo',
    start: [10, 11],
    calls: [
      [1, 0],
      [0, 1],
    ],
  },
  {
    name: 'Undertow',
    start: [9, 5],
    calls: [
      [1, 1],
      [0, 2],
    ],
  },
  {
    name: 'Two hearts',
    start: [10, 11],
    calls: [
      [2, -1],
      [-1, 1],
    ],
  },
]
export const move = (round, state, call) =>
  state.map((v, i) => (v + round.calls[call][i] + 12) % 12)
export const aligned = (state) => state.every((v) => v === 0)

// Search the reachable clock positions for a shortest hint, even after overshooting.
export function route(round, start) {
  const queue = [[start, []]],
    seen = new Set([String(start)])
  for (const [state, path] of queue) {
    if (aligned(state)) return path
    for (const call of [0, 1]) {
      const next = move(round, state, call)
      if (seen.has(String(next))) continue
      seen.add(String(next))
      queue.push([next, [...path, call]])
    }
  }
  throw Error('Unreachable duet position')
}
