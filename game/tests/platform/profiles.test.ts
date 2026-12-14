import {expect,it} from 'vitest';
import {loadSave,memoryStore,SAVE_KEYS} from '../../src/core/save';
import {Session,GATE_RUN_KEY,DAY_CLOCK_KEY} from '../../src/game/session';
import {selectedHero,heroStore,SLOT_KEY,LOCAL_SAVED_AT_KEY} from '../../src/platform/profiles';

it('isolates saves, recovery and clock data but shares the language and sound settings',()=>{
  const root=memoryStore();
  const first=Session.fresh(root,101);
  const second=heroStore(root,2);
  first.core.state.player.level=7;
  first.save();
  const legacy=root.getItem(SAVE_KEYS.latest);
  expect(selectedHero(root)).toBe(1);
  expect(loadSave(heroStore(root,1)).state?.player.level).toBe(7);
  const b=Session.fresh(second,102);
  b.core.state.player.level=3;
  b.save();
  expect(loadSave(second).state?.player.level).toBe(3);
  second.setItem(second.getItem(SAVE_KEYS.latest)!,'bad data');
  expect(loadSave(second).state?.player.level).toBe(1);
  expect(root.getItem(SAVE_KEYS.latest)).toBe(legacy);
  for(const key of [DAY_CLOCK_KEY,GATE_RUN_KEY,LOCAL_SAVED_AT_KEY,SAVE_KEYS.corrupt,SAVE_KEYS.newer]){
    second.setItem(key,'isolated');
    expect(root.getItem(key)).not.toBe('isolated');
    expect(heroStore(root,3).getItem(key)).toBeNull();
  }
  second.setItem('ascent.audio','shared');
  expect(root.getItem('ascent.audio')).toBe('shared');
  expect(loadSave(root).state?.player.level).toBe(7);
  root.setItem(SLOT_KEY,'3');
  expect(selectedHero(root)).toBe(3);
  root.setItem(SLOT_KEY,'45');
  expect(selectedHero(root)).toBe(1);
});

it('a new hero cannot inherit a sealed room or kills from a reused gate ID',()=>{
  const raw=memoryStore();
  const old=Session.fresh(raw,7);
  const run=old.gateRun('gate1');
  run.sealed=true;
  run.killed.push('r1m2');
  old.save();
  expect(raw.getItem(GATE_RUN_KEY)).toContain('r1m2');
  const fresh=Session.fresh(raw,22);
  expect(fresh.gateRun('gate1').sealed).toBeUndefined();
  expect(fresh.gateRun('gate1').killed).toEqual([]);
});
