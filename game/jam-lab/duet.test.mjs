import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rounds, move, route, aligned } from './duet.mjs'

rounds.forEach((round, i) =>
  test(round.name, () => {
    const positions = new Map([[String(round.start), round.start]])
    for (const p of positions.values()) {
      for (const action of [0, 1]) {
        const next = move(round, p, action)
        positions.set(String(next), next)
      }
    }
    assert.equal(positions.size, [144, 72, 144][i])
    assert.equal(route(round, round.start).length, [3, 5, 7][i])
    for (const p of positions.values()) {
      const steps = route(round, p)
      assert.ok(aligned(steps.reduce((s, k) => move(round, s, k), p)))
      if (steps.length)
        assert.equal(
          route(round, move(round, p, steps[0])).length,
          steps.length - 1,
        )
    }
  }),
)
