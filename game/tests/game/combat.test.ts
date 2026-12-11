import { describe, expect, it } from 'vitest';
import { alert, damage, newBrain, stagger, stepBrain } from '../../src/game/combat';
import { MONSTER_AGGRO, MONSTER_REACH, REACT_MS, RECOVER_MS, STRIKE_MS, TELEGRAPH_MS } from '../../src/game/tuning';

describe('damage', () => {
  it('subtracts half the defense, multiplies crits and never goes below 1', () => {
    expect(damage(20, 10, false)).toBe(15);
    expect(damage(20, 10, true)).toBe(25);
    expect(damage(5, 100, false)).toBe(1);
  });
});

describe('stepBrain', () => {
  it('notices the player inside aggro range, reacts, then chases', () => {
    const b = newBrain();
    stepBrain(b, MONSTER_AGGRO + 1, 16);
    expect(b.state).toBe('idle');
    stepBrain(b, MONSTER_AGGRO, 16);
    expect(b).toMatchObject({ state: 'alert', noticed: false });
    stepBrain(b, MONSTER_AGGRO, REACT_MS - 100);
    expect(b).toMatchObject({ state: 'alert', noticed: false });
    stepBrain(b, MONSTER_AGGRO, 100);
    expect(b).toMatchObject({ state: 'chase', noticed: true });
  });

  it('goes back to idle if the player leaves during the reaction', () => {
    const b = newBrain();
    stepBrain(b, MONSTER_AGGRO, 16);
    stepBrain(b, MONSTER_AGGRO * 1.5 + 1, 16);
    expect(b).toMatchObject({ state: 'idle', noticed: false });
  });

  it('telegraphs, strikes once, then recovers and chases again', () => {
    const b = newBrain();
    stepBrain(b, MONSTER_REACH, 16); // idle -> alert
    stepBrain(b, MONSTER_REACH, REACT_MS); // alert -> chase
    stepBrain(b, MONSTER_REACH, 16); // chase -> telegraph
    expect(b.state).toBe('telegraph');
    expect(stepBrain(b, MONSTER_REACH, TELEGRAPH_MS - 1).strikes).toBe(false);
    expect(stepBrain(b, MONSTER_REACH, 1).strikes).toBe(true);
    expect(b.state).toBe('strike');
    expect(stepBrain(b, MONSTER_REACH, STRIKE_MS).strikes).toBe(false);
    expect(b.state).toBe('recover');
    stepBrain(b, MONSTER_REACH, RECOVER_MS);
    expect(b.state).toBe('chase');
  });

  it('gives up the chase when the player gets far away', () => {
    const b = newBrain();
    stepBrain(b, 10, 16);
    stepBrain(b, 10, REACT_MS);
    stepBrain(b, MONSTER_AGGRO * 2, 16);
    expect(b.state).toBe('idle');
    expect(b.noticed).toBe(true);
  });

  it('uses a longer reach for big monsters', () => {
    const b = newBrain();
    stepBrain(b, 35, 16, 40);                // idle -> alert
    stepBrain(b, 35, REACT_MS, 40);          // alert -> chase
    stepBrain(b, 35, 16, 40);                // chase -> telegraph at 35 px
    expect(b.state).toBe('telegraph');
  });
});

describe('alert', () => {
  it('reports whether the monster was unaware, and makes it chase', () => {
    const b = newBrain();
    expect(alert(b)).toBe(true);
    expect(b).toMatchObject({ state: 'chase', noticed: true });
    expect(alert(b)).toBe(false);
  });

  it('counts a hit during the reaction as unaware and chases at once', () => {
    const b = newBrain();
    stepBrain(b, MONSTER_AGGRO, 16);
    expect(b.state).toBe('alert');
    expect(alert(b)).toBe(true);
    expect(b).toMatchObject({ state: 'chase', noticed: true });
  });

  it('stagger holds a monster in recover, so it does not strike', () => {
    const b = newBrain();
    b.state = 'telegraph';
    b.timer = 10;
    stagger(b, 1000);
    expect(b.state).toBe('recover');
    expect(stepBrain(b, 5, 500).strikes).toBe(false);
    expect(b.state).toBe('recover');
    stepBrain(b, 5, 600);
    expect(b.state).toBe('chase');
  });
});
