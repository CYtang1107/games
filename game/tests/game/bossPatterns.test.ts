import { describe, expect, it } from 'vitest';
import {
  RANK_BOSSES, extraVolleys, inFire, phaseThree, rankPattern, safeSpots, skyState, SKY, trialHp,
} from '../../src/game/bossPatterns';
import { insideZone } from '../../src/game/patterns';
import { MONSTERS } from '../../src/data/monsters';

const boss = { x: 100, y: 80 };
const target = { x: 160, y: 110 };
const arena = { west: 16, east: 240, north: 16, south: 176 };

describe('rank boss patterns', () => {
  it('every rank boss in the data has a pattern, and each pattern is its own', () => {
    const bosses = MONSTERS.filter((m) => m.boss).map((m) => m.id);
    expect([...RANK_BOSSES].sort()).toEqual([...bosses].sort());
    const shapes = new Set(RANK_BOSSES.map((id) => JSON.stringify(rankPattern(id, boss, target, false, 0).zones)));
    expect(shapes.size).toBe(RANK_BOSSES.length);
  });

  it('zones depend only on the spots given when the warning starts (frozen targets)', () => {
    for (const id of RANK_BOSSES) {
      for (const turn of [0, 1, 2]) {
        expect(rankPattern(id, { ...boss }, { ...target }, true, turn)).toEqual(rankPattern(id, boss, target, true, turn));
      }
    }
  });

  it('phase two adds danger: never fewer zones, and more for most bosses', () => {
    let more = 0;
    for (const id of RANK_BOSSES) for (const turn of [0, 1]) {
      const a = rankPattern(id, boss, target, false, turn).zones.length;
      const b = rankPattern(id, boss, target, true, turn).zones.length;
      expect(b).toBeGreaterThanOrEqual(a);
      if (b > a) more++;
    }
    expect(more).toBeGreaterThanOrEqual(RANK_BOSSES.length);
  });

  it('slime king slams where the player stood and lands there', () => {
    const v = rankPattern('slime_king', boss, target, false, 0);
    expect(v.zones.some((z) => insideZone(target, z))).toBe(true);
    expect(v.move).toEqual(target);
  });

  it('stone warden drops rocks, then charges along a line through the player to its end', () => {
    const rocks = rankPattern('stone_warden', boss, target, false, 0);
    expect(rocks.move).toBeUndefined();
    expect(rocks.zones.length).toBeGreaterThanOrEqual(5);
    const charge = rankPattern('stone_warden', boss, target, false, 1);
    expect(charge.zones.some((z) => insideZone(target, z))).toBe(true);
    const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
    for (const z of charge.zones) {
      const a = Math.atan2(z.y - boss.y, z.x - boss.x);
      expect(Math.abs(a - aim)).toBeLessThan(1e-9);
    }
    const end = charge.zones.at(-1)!;
    expect(charge.move).toEqual({ x: end.x, y: end.y });
  });

  it('lantern wraith beams sweep: the spokes turn between volleys', () => {
    const a = rankPattern('lantern_wraith', boss, target, false, 0).zones;
    const b = rankPattern('lantern_wraith', boss, target, false, 1).zones;
    expect(a).not.toEqual(b);
    expect(a.every((z) => Math.hypot(z.x - boss.x, z.y - boss.y) <= 120)).toBe(true);
  });

  it('bell colossus rings alternate, so the gap of one volley is struck by the next', () => {
    const a = rankPattern('bell_colossus', boss, target, false, 0).zones;
    const b = rankPattern('bell_colossus', boss, target, false, 1).zones;
    for (const r of [14, 42, 70, 98]) {
      const p = { x: boss.x + r, y: boss.y };
      expect(a.some((z) => insideZone(p, z)) !== b.some((z) => insideZone(p, z))).toBe(true);
    }
  });

  it('hive sovereign marks hatch spots that become adds', () => {
    const v = rankPattern('hive_sovereign', boss, target, false, 0);
    expect(v.adds).toHaveLength(2);
    expect(rankPattern('hive_sovereign', boss, target, true, 0).adds).toHaveLength(3);
    for (const a of v.adds!) expect(v.zones.some((z) => z.x === a.x && z.y === a.y)).toBe(true);
  });

  it('eclipse monarch alternates a cross and an X on the player, and phase two casts both', () => {
    const plus = rankPattern('eclipse_monarch', boss, target, false, 0).zones;
    const x = rankPattern('eclipse_monarch', boss, target, false, 1).zones;
    expect(plus.some((z) => z.x === target.x + 16 && z.y === target.y)).toBe(true);
    expect(x.some((z) => z.x === target.x + 16 && z.y === target.y)).toBe(false);
    expect(rankPattern('eclipse_monarch', boss, target, true, 0).zones.length).toBeGreaterThan(plus.length);
  });

  it('an unknown boss falls back to a single slam on the player', () => {
    const v = rankPattern('nobody', boss, target, false, 0);
    expect(v.zones).toHaveLength(1);
    expect(insideZone(target, v.zones[0]!)).toBe(true);
  });
});

describe('trial boss', () => {
  it('has 25% more HP', () => {
    expect(trialHp(300, false)).toBe(300);
    expect(trialHp(300, true)).toBe(375);
  });
  it('casts one extra volley in phase two only', () => {
    expect(extraVolleys(false, true)).toBe(0);
    expect(extraVolleys(true, false)).toBe(0);
    expect(extraVolleys(true, true)).toBe(1);
  });
});

describe('dragon phase three', () => {
  it('starts at 25% HP', () => {
    expect(phaseThree(26, 100)).toBe(false);
    expect(phaseThree(25, 100)).toBe(true);
  });

  it('flies for three waves, then lands stunned for 2 s, then is done', () => {
    expect(skyState(0)).toEqual({ air: true, wave: 0, stunned: false, done: false });
    expect(skyState(SKY.waveMs * 2 + 10)).toMatchObject({ air: true, wave: 2 });
    expect(skyState(SKY.waveMs * SKY.waves + 1)).toMatchObject({ air: false, stunned: true, done: false });
    expect(SKY.stunMs).toBe(2000);
    expect(SKY.waveMs * SKY.waves).toBeGreaterThanOrEqual(3600);
    expect(SKY.waveMs * SKY.waves).toBeLessThanOrEqual(4400);
    expect(skyState(SKY.waveMs * SKY.waves + SKY.stunMs)).toMatchObject({ stunned: false, done: true });
  });

  it('leaves 2 or 3 safe spots inside the arena, apart from each other', () => {
    for (let wave = 0; wave < 30; wave++) {
      const spots = safeSpots(arena, wave, 1234);
      expect(spots.length).toBeGreaterThanOrEqual(2);
      expect(spots.length).toBeLessThanOrEqual(3);
      for (const s of spots) {
        expect(s.x - s.radius).toBeGreaterThanOrEqual(arena.west);
        expect(s.x + s.radius).toBeLessThanOrEqual(arena.east);
        expect(s.y - s.radius).toBeGreaterThanOrEqual(arena.north);
        expect(s.y + s.radius).toBeLessThanOrEqual(arena.south);
      }
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
        expect(Math.hypot(spots[i]!.x - spots[j]!.x, spots[i]!.y - spots[j]!.y)).toBeGreaterThanOrEqual(2 * spots[i]!.radius);
      }
    }
  });

  it('moves the safe spots every wave', () => {
    for (let wave = 0; wave < 10; wave++) {
      expect(safeSpots(arena, wave + 1, 7)).not.toEqual(safeSpots(arena, wave, 7));
    }
    expect(safeSpots(arena, 3, 7)).toEqual(safeSpots(arena, 3, 7));
  });

  it('fire covers everything but the safe spots', () => {
    const spots = safeSpots(arena, 0, 99);
    expect(inFire(spots[0]!, spots)).toBe(false);
    const far = { x: -500, y: -500 };
    expect(inFire(far, spots)).toBe(true);
  });
});
