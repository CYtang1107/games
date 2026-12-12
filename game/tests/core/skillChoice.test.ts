import { expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { addPlayerXp, xpToNext } from '../../src/core/progression';
import { exportSave, importSave } from '../../src/core/save';

it('queues one choice per level and restores pending offers', () => {
  const c = GameCore.newGame(41);
  expect(c.skillOffers()).toEqual([]);
  addPlayerXp(c.state.player, xpToNext(1)+xpToNext(2));
  expect(c.state.player.pendingSkills).toBe(2);
  expect(c.chooseSkill(3).ok).toBe(false);
  const first = c.skillOffers()[1]!;
  expect(c.chooseSkill(1).ok).toBe(true);
  expect(c.state.skills[0]?.name).toBe(first.name);
  expect(c.state.hotkeys[0]).toBe(c.state.skills[0]?.id);
  const saved = importSave(exportSave(c.snapshot()));
  if (!saved.ok) throw Error(saved.reason);
  const restored = new GameCore(saved.value);
  expect(restored.skillOffers()).toEqual(c.skillOffers());
  expect(restored.chooseSkill(0).ok).toBe(true);
  expect(restored.chooseSkill(0).ok).toBe(false);
});

it('has three different actions and working upgrades through level 100', () => {
  const c = GameCore.newGame(10);
  for (let level=1; level<100; level++) {
    addPlayerXp(c.state.player,xpToNext(level));
    const choices = c.skillOffers();
    expect(new Set(choices.map(sk=>sk.action)).size).toBe(3);
    const chosen = choices[0]!;
    expect(c.chooseSkill(0).ok).toBe(true);
    expect(c.state.skills.find(sk=>sk.name===chosen.name)?.level).toBe(chosen.level);
  }
  expect(c.state.skills.some(sk=>sk.level>1)).toBe(true);
});
