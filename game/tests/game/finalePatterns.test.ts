import { describe, expect, it } from 'vitest';
import { climberPhase, DARK_NEAR, DARK_WARN_MS, darkSpots, ECHOES, finaleVolley, isDarkTurn, volleyHits, type Arena } from '../../src/game/finalePatterns';
import { rankPattern } from '../../src/game/bossPatterns';
import { insideZone, pattern } from '../../src/game/patterns';
import { PLAYER_SPEED } from '../../src/game/tuning';
import { buildFinaleMap, finaleArena } from '../../src/world/finaleMap';

const arena: Arena = finaleArena();
const boss = { x: (arena.west + arena.east) / 2, y: arena.north + 60 };
const target = { x: boss.x - 70, y: boss.y + 50 };
/** A grid of places to stand in the arena. */
const spots = Array.from({ length: 12 * 9 }, (_, i) => ({
  x: arena.west + 8 + (i % 12) * (arena.east - arena.west - 16) / 11, y: arena.north + 8 + Math.floor(i / 12) * (arena.south - arena.north - 16) / 8,
}));

describe('phases', () => {
  it('change at 60% and 25%', () => {
    expect([1, 0.61, 0.6, 0.26, 0.25, 0.01].map((s) => climberPhase(9000 * s, 9000))).toEqual([1, 1, 2, 2, 3, 3]);
  });
});

describe('phase 1: the Climber', () => {
  it('two charges in a row, the second at once, then a crescent, over and over', () => {
    const kinds = [0, 1, 2, 3, 4, 5].map((t) => finaleVolley(1, t, boss, target, arena, 1).kind);
    expect(kinds).toEqual(['charge', 'charge', 'crescent', 'charge', 'charge', 'crescent']);
    expect(finaleVolley(1, 0, boss, target, arena, 1).restMs).toBeLessThan(400);
  });

  it('a charge runs through the player, past them, and stops inside the arena from anywhere', () => {
    const v = finaleVolley(1, 0, boss, target, arena, 1);
    expect(volleyHits(v, target)).toBe(true);
    expect(Math.hypot(v.move!.x - boss.x, v.move!.y - boss.y)).toBeGreaterThan(Math.hypot(target.x - boss.x, target.y - boss.y));
    // Every pair of places, checked with one expect at the end: an expect per circle takes seconds.
    const outside = (z: { x: number; y: number }) => !(z.x > arena.west && z.x < arena.east && z.y > arena.north && z.y < arena.south);
    const bad: string[] = [];
    for (const from of spots) for (const to of spots) {
      const { move, zones } = finaleVolley(1, 0, from, to, arena, 1);
      if (!zones.length || [move!, ...zones].some(outside)) bad.push(`${from.x},${from.y} to ${to.x},${to.y}`);
    }
    expect(bad).toEqual([]);
  });

  it('the crescent opens toward the player and leaves the back safe', () => {
    const v = finaleVolley(1, 2, boss, target, arena, 1);
    const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
    expect(v.zones).toHaveLength(7);
    expect(volleyHits(v, { x: boss.x + 46 * Math.cos(aim), y: boss.y + 46 * Math.sin(aim) })).toBe(true);
    expect(volleyHits(v, { x: boss.x - 46 * Math.cos(aim), y: boss.y - 46 * Math.sin(aim) })).toBe(false);
  });

  it('every volley can be stepped out of during its warning', () => {
    for (const phase of [1, 2, 3] as const) for (let turn = 0; turn < 12; turn++) for (const from of [boss, spots[0]!, spots[107]!]) {
      const v = finaleVolley(phase, turn, from, target, arena, 3);
      if (v.kind === 'dark') continue;
      const step = (PLAYER_SPEED * v.warnMs) / 1000;
      let out = false;
      for (let r = 0; r <= step && !out; r += 4) for (let a = 0; a < 24 && !out; a++) {
        const p = { x: target.x + r * Math.cos((a * Math.PI) / 12), y: target.y + r * Math.sin((a * Math.PI) / 12) };
        out = p.x > arena.west && p.x < arena.east && p.y > arena.north && p.y < arena.south && !volleyHits(v, p);
      }
      expect(out, `phase ${phase} turn ${turn}`).toBe(true);
    }
  });
});

describe("phase 2: the Guardians' echoes", () => {
  it('borrow each guardian in turn, with that guardian\'s own pattern', () => {
    const at = (t: number) => finaleVolley(2, t, boss, target, arena, 1);
    expect([0, 1, 2, 3, 4].map((t) => at(t).echo)).toEqual([...ECHOES, ECHOES[0]]);
    expect(at(0).zones).toEqual(rankPattern('slime_king', boss, target, true, 0).zones);
    expect(at(0).move).toEqual(target);
    expect(at(5).zones).toEqual(rankPattern('bell_colossus', boss, target, true, 1).zones);
    expect(at(2).zones).toEqual(rankPattern('lantern_wraith', boss, target, true, 0).zones);
    expect(at(3).zones).toEqual(pattern(5, boss, target, true, 0));
  });
});

describe('phase 3: the open Gate', () => {
  it('every third volley is the dark; the phase 1 moves run faster between', () => {
    const kinds = Array.from({ length: 9 }, (_, t) => finaleVolley(3, t, boss, target, arena, 1).kind);
    expect(kinds).toEqual(['charge', 'charge', 'dark', 'crescent', 'charge', 'dark', 'charge', 'crescent', 'dark']);
    expect(isDarkTurn(2)).toBe(true);
    expect(finaleVolley(3, 0, boss, target, arena, 1).warnMs).toBeLessThan(finaleVolley(1, 0, boss, target, arena, 1).warnMs);
  });

  it('has 2 or 3 safe circles inside the arena, one always on screen and within walking reach, and hurts everywhere else', () => {
    // Half a second to look, then a walk (no roll needed) to the far corner of the box.
    expect((PLAYER_SPEED * (DARK_WARN_MS - 500)) / 1000).toBeGreaterThan(Math.hypot(DARK_NEAR.x, DARK_NEAR.y));
    for (let seed = 0; seed < 8; seed++) for (const p of spots) for (const wave of [0, 1]) {
      const safe = darkSpots(arena, p, wave, seed);
      expect([2, 3]).toContain(safe.length);
      for (const z of safe) {
        expect(z.x - z.radius).toBeGreaterThanOrEqual(arena.west); expect(z.x + z.radius).toBeLessThanOrEqual(arena.east);
        expect(z.y - z.radius).toBeGreaterThanOrEqual(arena.north); expect(z.y + z.radius).toBeLessThanOrEqual(arena.south);
      }
      expect(safe.some((z) => Math.abs(z.x - p.x) <= DARK_NEAR.x && Math.abs(z.y - p.y) <= DARK_NEAR.y)).toBe(true);
    }
    const v = finaleVolley(3, 2, boss, target, arena, 1);
    for (const p of spots) expect(volleyHits(v, p)).toBe(!v.safe.some((z) => insideZone(p, z)));
  });
});

describe('the arena', () => {
  it('is 22 x 16 tiles of open floor inside a wall, with ten lanterns and the Gate on the north wall', () => {
    const m = buildFinaleMap();
    expect((arena.east - arena.west) / 16).toBe(22);
    expect((arena.south - arena.north) / 16).toBe(16);
    expect(m.lanterns).toHaveLength(10);
    for (const p of [m.entrance, m.boss, ...m.lanterns]) expect(m.tiles[p.y]![Math.floor(p.x)]).toBe('cave');
    expect(m.tiles[m.gate.y]![Math.floor(m.gate.x)]).toBe('rock');
  });
});
