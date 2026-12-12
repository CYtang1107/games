import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import type { Naming } from '../../src/core/skills/naming';
import { namingPrompt, parseNaming, playSummary, readAiOn, SkillNamer, writeAiOn, type NamerDeps } from '../../src/game/aiSkills';
import type { Sampler } from '../../src/platform/claude';

const reply = { name: 'Ironfall', description: 'Slam the ground; nearby foes reel.', why: 'Your hammer has done most of the talking.' };

function game(): GameCore {
  const c = GameCore.newGame(5);
  for (let i = 0; i < 30; i++) c.handle({ type: 'WeaponHit', weapon: 'sword' });
  for (let i = 0; i < 100; i++) c.handle({ type: 'WeaponHit', weapon: 'hammer' });
  c.handle({ type: 'Block', parry: true });
  return c;
}

function namer(c: GameCore, json: Sampler['json'] | null, over: Partial<NamerDeps> = {}) {
  const asked: string[] = [];
  const sampler: Sampler | null = json ? { json: (input, signal) => { asked.push(input); return json(input, signal); } } : null;
  const n = new SkillNamer({
    connect: async () => sampler,
    enabled: () => true,
    lang: () => 'en',
    state: () => c.state,
    apply: (id: string, naming: Naming) => c.nameSkill(id, naming).ok,
    ...over,
  });
  return { n, asked };
}

afterEach(() => vi.useRealTimers());

describe('play summary and prompt', () => {
  it('sends counts only, led by the main weapon', () => {
    const c = game();
    const sum = playSummary(c.state);
    expect(sum.mainWeapon).toEqual({ kind: 'hammer', share: 77 });
    expect(sum.weaponHits).toEqual({ sword: 30, hammer: 100 });
    expect(sum.parries).toBe(1);
    expect(sum.topTags[0]).toBe('hammer');
    const skill = c.state.skills[0]!;
    const text = namingPrompt(sum, skill, 'ja', ['Old Name']);
    expect(text).toContain('Japanese');
    expect(text).toContain('mostly with the hammer (77% of weapon hits)');
    expect(text).toContain('heavy, earthy');
    expect(text).toContain(skill.action);
    expect(text).toContain(skill.element);
    expect(text).toContain('"name"');
    expect(text).toContain('Old Name');
  });

  it('parses and trims a reply, and rejects other shapes', () => {
    expect(parseNaming({ name: ' Ironfall ', description: 'a ', why: ' b' })).toEqual({ name: 'Ironfall', description: 'a', why: 'b' });
    for (const bad of [null, 'Ironfall', [], { name: 'x', description: 'y' }, { name: 1, description: 'y', why: 'z' }]) {
      expect(parseNaming(bad)).toBeNull();
    }
  });

  it('keeps the setting in the browser, on by default', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(readAiOn(store)).toBe(true);
    writeAiOn(store, false);
    expect(readAiOn(store)).toBe(false);
    writeAiOn(store, true);
    expect(readAiOn(store)).toBe(true);
  });
});

describe('SkillNamer', () => {
  it('renames a new skill with a good reply', async () => {
    const c = game();
    const { n, asked } = namer(c, async () => reply);
    expect(await n.gained(c.state.skills[0]!)).toBe(true);
    expect(c.state.skills[0]!.name).toBe('Ironfall');
    expect(asked).toHaveLength(1);
  });

  it('keeps the built-in name on a bad, failing or late reply', async () => {
    const c = game();
    const built = c.state.skills[0]!.name;
    expect(await namer(c, async () => ({ ...reply, name: '<script>' })).n.gained(c.state.skills[0]!)).toBe(false);
    expect(await namer(c, async () => { throw { code: 'unknown' }; }).n.gained(c.state.skills[0]!)).toBe(false);
    vi.useFakeTimers();
    let aborted = false;
    const slow = namer(c, (_i, signal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => { aborted = true; });
      setTimeout(() => resolve(reply), 20_000);
    }));
    const pending = slow.n.gained(c.state.skills[0]!);
    await vi.advanceTimersByTimeAsync(8100);
    expect(await pending).toBe(false);
    expect(aborted).toBe(true);
    expect(c.state.skills[0]!.name).toBe(built);
  });

  it('does nothing when off, offline or for a unique skill', async () => {
    const c = game();
    const skill = c.state.skills[0]!;
    const off = namer(c, async () => reply, { enabled: () => false });
    expect(await off.n.gained(skill)).toBe(false);
    expect(off.asked).toHaveLength(0);
    expect(await namer(c, null).n.gained(skill)).toBe(false);
    const unique = namer(c, async () => reply);
    expect(await unique.n.gained({ ...skill, source: 'unique' })).toBe(false);
    expect(unique.asked).toHaveLength(0);
  });

  it('stops for the visit after not_granted and pauses after rate_limited', async () => {
    const c = game();
    const skill = c.state.skills[0]!;
    const refused = namer(c, async () => { throw { code: 'not_granted' }; });
    expect(await refused.n.gained(skill)).toBe(false);
    expect(await refused.n.gained(skill)).toBe(false);
    expect(refused.asked).toHaveLength(1);
    expect(await refused.n.available()).toBe(false);
    let clock = 0;
    const limited = namer(c, async () => { throw { code: 'rate_limited' }; }, { now: () => clock });
    expect(await limited.n.gained(skill)).toBe(false);
    clock = 30_000;
    expect(await limited.n.gained(skill)).toBe(false);
    expect(limited.asked).toHaveLength(1);
    clock = 61_000;
    await limited.n.gained(skill);
    expect(limited.asked).toHaveLength(2);
  });

  it('does not overwrite a skill that changed while waiting', async () => {
    const c = game();
    const skill = c.state.skills[0]!;
    const { n } = namer(c, async () => {
      c.nameSkill(skill.id, { ...reply, name: 'Someone Else' });
      return reply;
    });
    expect(await n.gained(skill)).toBe(false);
    expect(c.state.skills[0]!.name).toBe('Someone Else');
  });
});
