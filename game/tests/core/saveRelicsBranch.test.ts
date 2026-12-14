import { describe, expect, it } from 'vitest';
import { GameCore } from '../../src/core/GameCore';
import { importSave } from '../../src/core/save';
import { newGameState, SAVE_VERSION } from '../../src/core/state';

/**
 * The relics-and-storms branch kept save version 5 but wrote three new optional fields:
 * gear.locked, world.started and activeGate.path. Such a save must upgrade through the
 * same 5 -> 6 -> 7 -> 8 chain as any other version 5 save and keep those fields.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function relicsBranchSave(): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = newGameState(3) as any;
  delete s.bossRecord;
  delete s.achievements;
  delete s.towerBest;
  delete s.equipped.helm;
  delete s.equipped.charm;
  s.version = 5;
  s.world.started = true;
  s.inventory.gear.push({
    id: 'g7', baseId: 'iron_bow', name: 'Jade Thunderbow', slot: 'weapon', rarity: 'legendary', affixes: [], locked: true,
  });
  s.world.gates.push({ id: 'gate1', rank: 'E', seed: 9, spawnPointId: 'p1', trial: false });
  s.world.activeGate = {
    gateId: 'gate1', floor: 3, path: 'wager', opened: [], bossKilled: false, pityAtEntry: 0,
    loot: { gear: [], tomes: [], materials: {} },
  };
  return s;
}

describe('a save from the relics-and-storms branch (version 5 with locks, paths and started)', () => {
  it('loads at the current version and keeps the lock, the path and the started flag', () => {
    const r = importSave(JSON.stringify(relicsBranchSave()));
    expect(r.ok, r.ok ? '' : r.reason).toBe(true);
    if (!r.ok) return;
    const s = r.value;
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.bossRecord).toEqual({});
    expect(s.achievements).toBeDefined();
    expect(s.towerBest).toBe(0);
    expect(s.equipped.helm).toBeNull();
    expect(s.world.started).toBe(true);
    expect(s.world.activeGate?.path).toBe('wager');
    expect(s.inventory.gear.find((g) => g.id === 'g7')?.locked).toBe(true);
  });

  it('the path still applies after the upgrade: High stakes gives an Epic+ vault', () => {
    const r = importSave(JSON.stringify(relicsBranchSave()));
    if (!r.ok) throw new Error(r.reason);
    const core = new GameCore(r.value);
    core.state.world.activeGate!.bossKilled = true;
    expect(core.openChest('vault').ok).toBe(true);
    const got = core.state.world.activeGate!.loot.gear.at(-1) ?? core.state.inventory.gear.at(-1)!;
    expect(['epic', 'legendary']).toContain(got.rarity);
  });

  it('rejects a bad path or lock, as their branch did', () => {
    const badPath = relicsBranchSave();
    badPath.world.activeGate.path = 'shortcut';
    expect(importSave(JSON.stringify(badPath)).ok).toBe(false);
    const badLock = relicsBranchSave();
    badLock.inventory.gear[0].locked = 'yes';
    expect(importSave(JSON.stringify(badLock)).ok).toBe(false);
  });
});

describe('descent paths and the tower', () => {
  it('a tower run refuses a path and descends without one', () => {
    const core = new GameCore(newGameState(4));
    expect(core.enterTower().ok).toBe(true);
    expect(core.clearTowerFloor().ok).toBe(true);
    expect(core.descend('haven').ok).toBe(false);
    expect(core.descend().ok).toBe(true);
    expect(core.state.world.activeGate?.path).toBeUndefined();
    expect(core.state.world.activeGate?.floor).toBe(2);
  });

  it('a tower boss floor hands out no guardian relic', () => {
    const core = new GameCore(newGameState(4));
    core.enterTower();
    const rank = core.state.player.rank;
    const boss = core.data.monsters.find((m) => m.boss && m.rank === rank)!;
    core.handle({ type: 'Kill', monsterId: boss.id, firstStrike: false, lowHp: false, sinceLastKillMs: 9000 });
    const all = [...core.state.inventory.gear, ...core.state.world.activeGate!.loot.gear];
    expect(all.some((g) => g.locked)).toBe(false);
  });
});
