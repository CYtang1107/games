import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { namingProblem, type Naming } from '../../src/core/skills/naming';

const good: Naming = { name: 'Ironfall', description: 'Slam the ground; foes nearby reel.', why: 'You swing a hammer more than anything.' };

function withSkill(): GameCore {
  const c = GameCore.newGame(3);
  for (let i = 0; i < 100; i++) c.handle({ type: 'WeaponHit', weapon: 'hammer' });
  return c;
}

describe('nameSkill', () => {
  it('renames a generated skill and says so', () => {
    const c = withSkill();
    const id = c.state.skills[0]!.id;
    const r = c.nameSkill(id, good);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.notices).toEqual([{ type: 'skillNamed', skill: expect.objectContaining({ id, name: 'Ironfall' }) }]);
    expect(c.state.skills[0]).toMatchObject(good);
  });

  it('names a skill only once, and never a unique skill or an unknown one', () => {
    const c = withSkill();
    const id = c.state.skills[0]!.id;
    expect(c.nameSkill(id, good).ok).toBe(true);
    expect(c.nameSkill(id, { ...good, name: 'Other' })).toEqual({ ok: false, reason: 'That skill keeps its name.' });
    expect(c.nameSkill('s999', good)).toEqual({ ok: false, reason: 'Unknown skill.' });
    c.state.skills[0]!.source = 'unique';
    delete c.state.skills[0]!.why;
    expect(c.nameSkill(id, good).ok).toBe(false);
  });

  it('refuses bad text', () => {
    const c = withSkill();
    const id = c.state.skills[0]!.id;
    for (const bad of [
      { ...good, name: '' }, { ...good, name: ' Ironfall' }, { ...good, name: 'x'.repeat(25) },
      { ...good, description: 'y'.repeat(91) }, { ...good, why: '' }, { ...good, name: '<b>Iron</b>' },
      { ...good, name: 'Iron\nfall' }, { ...good, description: 'a\u200bb' }, { ...good, name: 'Iron{fall}' },
      { name: 5, description: 'a', why: 'b' } as unknown as Naming,
    ]) {
      expect(c.nameSkill(id, bad), JSON.stringify(bad)).toEqual({ ok: false, reason: 'That skill name is not allowed.' });
    }
    expect(c.state.skills[0]!.why).toBeUndefined();
  });
});

describe('namingProblem', () => {
  const skills = [
    { id: 's1', name: 'Ironfall', source: 'generated', action: 'Quake', element: 'Stone', modifier: 'Chain', uses: 0, level: 1 },
    { id: 's2', name: 'Lingering Stone Quake', source: 'generated', action: 'Quake', element: 'Stone', modifier: 'Lingering', uses: 0, level: 1 },
  ] as const;
  it('wants a name no other owned skill has, ignoring case', () => {
    expect(namingProblem({ ...good, name: 'IRONFALL' }, [...skills], 's2')).not.toBeNull();
    expect(namingProblem(good, [...skills], 's1')).toBeNull();
  });
  it('counts characters, not UTF-16 units, so Chinese and Japanese fit', () => {
    expect(namingProblem({ ...good, name: '大地の怒り'.repeat(4) }, [], 's1')).toBeNull();
    expect(namingProblem({ ...good, name: '震'.repeat(25) }, [], 's1')).not.toBeNull();
  });
});
