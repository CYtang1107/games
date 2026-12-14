import type { Voice } from './synth';

export type SfxId =
  | 'swing' | 'hit' | 'crit' | 'hurt' | 'roll' | 'block' | 'parry' | 'monsterDie' | 'bossDie'
  | 'mineTick' | 'oreBreak' | 'fishCast' | 'bite' | 'catch' | 'escape'
  | 'levelUp' | 'rankUp' | 'skillNew' | 'loot' | 'lootRare' | 'craft' | 'enchant' | 'attune'
  | 'gateOpen' | 'achievement' | 'portal' | 'death' | 'wake' | 'click' | 'panelOpen' | 'panelClose'
  | 'skillArc' | 'skillCircle' | 'skillLine' | 'skillAura' | 'skillTrap'
  | 'stab' | 'cleave' | 'whirl' | 'thrust' | 'smash' | 'slam' | 'bowDraw' | 'arrowShot' | 'arrowHit' | 'chargeReady'
  | 'skDashStrike' | 'skBladeStorm' | 'skShadowStep' | 'skKnives' | 'skWhirlwind' | 'skCleaver'
  | 'skLance' | 'skImpale' | 'skQuake' | 'skLeap' | 'skVolley' | 'skRain';

/** Notes played one after another: [frequency Hz, start ms, length ms]. */
const seq = (wave: Voice['wave'], vol: number, notes: [number, number, number][], duty?: number): Voice[] =>
  notes.map(([from, at, ms]) => ({ wave, from, at, ms, vol, duty }));

const RAW: Record<SfxId, Voice[]> = {
  swing: [{ wave: 'noise', from: 3000, to: 1200, ms: 80, vol: 0.22 }, { wave: 'square', from: 600, to: 250, ms: 60, vol: 0.06 }],
  hit: [{ wave: 'square', from: 300, to: 110, ms: 80, vol: 0.28 }, { wave: 'noise', from: 1500, ms: 50, vol: 0.18 }],
  crit: [{ wave: 'square', from: 900, to: 260, ms: 110, vol: 0.28 }, { wave: 'noise', from: 2500, ms: 90, vol: 0.22 }, { wave: 'square', from: 1400, ms: 40, vol: 0.1, duty: 0.25 }],
  hurt: [{ wave: 'square', from: 220, to: 70, ms: 200, vol: 0.32, duty: 0.25 }, { wave: 'noise', from: 800, ms: 130, vol: 0.18 }],
  roll: [{ wave: 'noise', from: 500, to: 1400, ms: 170, vol: 0.16 }],
  block: [{ wave: 'square', from: 170, to: 140, ms: 100, vol: 0.28 }, { wave: 'noise', from: 900, ms: 70, vol: 0.22 }],
  parry: [
    { wave: 'square', from: 1320, ms: 260, vol: 0.16, curve: 0.8 },
    { wave: 'square', from: 1980, at: 10, ms: 240, vol: 0.09, duty: 0.25, curve: 0.8 },
    { wave: 'triangle', from: 2640, ms: 320, vol: 0.1, curve: 0.7 },
    { wave: 'noise', from: 6000, ms: 40, vol: 0.12 },
  ],
  monsterDie: [{ wave: 'square', from: 420, to: 60, ms: 280, vol: 0.24 }, { wave: 'noise', from: 500, ms: 220, vol: 0.14 }],
  bossDie: [
    { wave: 'noise', from: 300, ms: 1000, vol: 0.32, curve: 1.2 },
    { wave: 'square', from: 220, to: 40, ms: 900, vol: 0.24 },
    { wave: 'square', from: 330, to: 55, at: 150, ms: 750, vol: 0.16 },
  ],
  mineTick: [{ wave: 'noise', from: 2500, ms: 45, vol: 0.2 }, { wave: 'square', from: 1800, to: 1200, ms: 30, vol: 0.08 }],
  oreBreak: [{ wave: 'noise', from: 1200, ms: 220, vol: 0.26 }, { wave: 'square', from: 700, to: 200, ms: 160, vol: 0.12 }, { wave: 'triangle', from: 1046, at: 130, ms: 180, vol: 0.14 }],
  fishCast: [{ wave: 'noise', from: 2200, to: 600, ms: 230, vol: 0.1 }, { wave: 'sine', from: 650, to: 220, at: 230, ms: 90, vol: 0.22 }],
  bite: seq('square', 0.16, [[1046, 0, 70], [1046, 110, 70]], 0.25),
  catch: [...seq('triangle', 0.22, [[523, 0, 70], [659, 60, 70], [784, 120, 70], [1046, 180, 160]]), { wave: 'noise', from: 1000, ms: 200, vol: 0.1 }],
  escape: [{ wave: 'triangle', from: 523, to: 247, ms: 320, vol: 0.2 }],
  levelUp: [
    ...seq('square', 0.13, [[523, 0, 90], [659, 80, 90], [784, 160, 90], [1046, 240, 90]]),
    { wave: 'square', from: 1046, at: 320, ms: 450, vol: 0.13, curve: 0.9 },
    { wave: 'triangle', from: 1568, at: 320, ms: 450, vol: 0.09, curve: 0.9 },
  ],
  rankUp: [
    ...seq('square', 0.12, [[392, 0, 100], [523, 90, 100], [659, 180, 100], [784, 270, 100], [1046, 360, 100]]),
    ...seq('triangle', 0.1, [[1046, 460, 800], [1318, 460, 800], [1568, 460, 800]]).map((v) => ({ ...v, curve: 0.8 })),
  ],
  skillNew: [
    { wave: 'triangle', from: 784, to: 1568, ms: 260, vol: 0.18 },
    { wave: 'square', from: 1175, at: 120, ms: 320, vol: 0.08, duty: 0.25 },
    { wave: 'square', from: 1568, at: 240, ms: 420, vol: 0.08, duty: 0.25, curve: 0.9 },
  ],
  loot: seq('square', 0.12, [[988, 0, 60], [1318, 60, 130]], 0.25),
  lootRare: [
    ...seq('triangle', 0.18, [[784, 0, 100], [988, 70, 100], [1175, 140, 100], [1568, 210, 200]]),
    { wave: 'square', from: 2093, at: 280, ms: 420, vol: 0.06, duty: 0.125, curve: 0.8 },
  ],
  craft: [
    ...[0, 150, 300].map((at) => ({ wave: 'noise' as const, from: 2000, at, ms: 50, vol: 0.22 })),
    { wave: 'square', from: 1318, at: 420, ms: 260, vol: 0.1, duty: 0.25 },
  ],
  enchant: [{ wave: 'sine', from: 600, to: 1200, ms: 420, vol: 0.16 }, { wave: 'triangle', from: 1568, at: 300, ms: 320, vol: 0.1 }],
  attune: [
    ...seq('triangle', 0.14, [[523, 0, 650], [659, 100, 550], [784, 200, 500]]).map((v) => ({ ...v, curve: 0.9 })),
    { wave: 'sine', from: 1046, at: 300, ms: 650, vol: 0.1, curve: 0.9 },
  ],
  gateOpen: [
    { wave: 'square', from: 110, to: 220, ms: 520, vol: 0.13, duty: 0.125 },
    { wave: 'noise', from: 300, ms: 500, vol: 0.09 },
    { wave: 'triangle', from: 880, to: 440, at: 200, ms: 420, vol: 0.09 },
  ],
  portal: [{ wave: 'sine', from: 300, to: 900, ms: 360, vol: 0.2 }, { wave: 'triangle', from: 600, to: 1800, ms: 360, vol: 0.08 }],
  death: [
    ...seq('square', 0.16, [[392, 0, 260], [370, 250, 260], [349, 500, 260]]),
    { wave: 'square', from: 330, at: 750, ms: 800, vol: 0.16, curve: 1 },
    { wave: 'triangle', from: 98, at: 750, ms: 1000, vol: 0.26, curve: 1 },
  ],
  // A soft two-note chime with a glint on top, for an achievement.
  achievement: [...seq('sine', 0.18, [[784, 0, 160], [1175, 120, 420]]), { wave: 'triangle', from: 2349, at: 140, ms: 260, vol: 0.05 }],
  wake: seq('triangle', 0.15, [[392, 0, 400], [523, 150, 400], [784, 300, 500]]),
  click: [{ wave: 'square', from: 1500, ms: 25, vol: 0.08, duty: 0.25 }],
  panelOpen: [{ wave: 'triangle', from: 600, to: 900, ms: 70, vol: 0.12 }],
  panelClose: [{ wave: 'triangle', from: 900, to: 600, ms: 70, vol: 0.12 }],
  skillArc: [{ wave: 'noise', from: 4000, to: 1500, ms: 170, vol: 0.18 }, { wave: 'square', from: 700, to: 350, ms: 120, vol: 0.08 }],
  skillCircle: [{ wave: 'sine', from: 200, to: 70, ms: 320, vol: 0.34 }, { wave: 'noise', from: 800, ms: 260, vol: 0.18 }],
  skillLine: [{ wave: 'square', from: 400, to: 1600, ms: 190, vol: 0.12, duty: 0.25 }, { wave: 'noise', from: 3000, ms: 130, vol: 0.09 }],
  skillAura: [{ wave: 'triangle', from: 330, to: 660, ms: 420, vol: 0.15 }, { wave: 'triangle', from: 495, to: 990, ms: 420, vol: 0.09 }],
  skillTrap: [...seq('square', 0.11, [[1200, 0, 40], [900, 60, 40]], 0.25), { wave: 'noise', from: 2000, at: 100, ms: 60, vol: 0.09 }],
  // Weapons
  stab: [{ wave: 'noise', from: 5000, ms: 35, vol: 0.2 }, { wave: 'square', from: 1400, to: 1000, ms: 45, vol: 0.1, duty: 0.25 }],
  cleave: [{ wave: 'noise', from: 1800, to: 500, ms: 160, vol: 0.28 }, { wave: 'square', from: 300, to: 140, ms: 110, vol: 0.08 }],
  whirl: [{ wave: 'noise', from: 2600, to: 700, ms: 120, vol: 0.18 }],
  thrust: [{ wave: 'square', from: 300, to: 900, ms: 110, vol: 0.14, duty: 0.25 }, { wave: 'noise', from: 3500, ms: 50, vol: 0.12 }],
  smash: [{ wave: 'sine', from: 160, to: 55, ms: 200, vol: 0.35 }, { wave: 'noise', from: 900, ms: 120, vol: 0.2 }],
  slam: [
    { wave: 'sine', from: 120, to: 40, ms: 450, vol: 0.4, curve: 1.2 },
    { wave: 'noise', from: 600, ms: 260, vol: 0.26 },
    { wave: 'noise', from: 2000, ms: 60, vol: 0.12 },
  ],
  bowDraw: [{ wave: 'triangle', from: 180, to: 320, ms: 280, vol: 0.12, attack: 80, curve: 0.8 }],
  arrowShot: [{ wave: 'noise', from: 4000, to: 2000, ms: 60, vol: 0.16 }, { wave: 'triangle', from: 520, to: 380, ms: 110, vol: 0.2 }],
  arrowHit: [{ wave: 'noise', from: 3000, ms: 30, vol: 0.18 }, { wave: 'square', from: 700, ms: 25, vol: 0.08, duty: 0.25 }],
  chargeReady: seq('square', 0.13, [[1318, 0, 60], [1976, 70, 90]], 0.25),
  // Weapon skills: each signature move has its own voice.
  skDashStrike: [{ wave: 'noise', from: 5000, to: 1200, ms: 220, vol: 0.2 }, { wave: 'square', from: 500, to: 1500, ms: 140, vol: 0.1, duty: 0.25 }, { wave: 'noise', from: 2500, at: 170, ms: 90, vol: 0.16 }],
  skBladeStorm: [...seq('noise', 0.13, [[4200, 0, 50], [3800, 45, 50], [3400, 90, 50], [3000, 135, 50], [2600, 180, 50], [2200, 225, 50]]), { wave: 'square', from: 900, to: 450, ms: 260, vol: 0.07 }],
  skShadowStep: [{ wave: 'sine', from: 1600, to: 200, ms: 180, vol: 0.16 }, { wave: 'noise', from: 6000, at: 180, ms: 40, vol: 0.18 }, { wave: 'square', from: 1800, to: 1200, at: 185, ms: 60, vol: 0.1, duty: 0.25 }],
  skKnives: [...seq('noise', 0.12, [[6000, 0, 30], [5500, 25, 30], [6500, 50, 30], [5000, 75, 30]]), { wave: 'triangle', from: 1400, to: 900, ms: 140, vol: 0.12 }],
  skWhirlwind: [{ wave: 'noise', from: 900, to: 2600, ms: 500, vol: 0.18, curve: 0.8 }, { wave: 'triangle', from: 120, to: 240, ms: 500, vol: 0.14 }],
  skCleaver: [{ wave: 'noise', from: 1500, to: 3000, ms: 260, vol: 0.16 }, { wave: 'square', from: 220, to: 330, ms: 260, vol: 0.08, duty: 0.5 }],
  skLance: [{ wave: 'square', from: 250, to: 1400, ms: 200, vol: 0.13, duty: 0.25 }, { wave: 'noise', from: 4500, to: 2500, ms: 180, vol: 0.14 }],
  skImpale: [{ wave: 'square', from: 400, to: 1100, ms: 90, vol: 0.13, duty: 0.25 }, { wave: 'sine', from: 180, to: 60, at: 90, ms: 240, vol: 0.3 }, { wave: 'noise', from: 1200, at: 90, ms: 90, vol: 0.18 }],
  skQuake: [{ wave: 'sine', from: 90, to: 35, ms: 520, vol: 0.4, curve: 1.2 }, { wave: 'noise', from: 400, ms: 420, vol: 0.24 }, { wave: 'noise', from: 1500, at: 60, ms: 120, vol: 0.12 }],
  skLeap: [{ wave: 'triangle', from: 200, to: 600, ms: 220, vol: 0.12 }, { wave: 'sine', from: 140, to: 40, at: 230, ms: 380, vol: 0.4 }, { wave: 'noise', from: 700, at: 230, ms: 260, vol: 0.24 }],
  skVolley: [...seq('triangle', 0.14, [[560, 0, 80], [520, 40, 80], [600, 80, 80], [500, 120, 80], [640, 160, 80]]), { wave: 'noise', from: 4000, to: 2000, ms: 220, vol: 0.12 }],
  skRain: [{ wave: 'noise', from: 5000, to: 1500, ms: 400, vol: 0.14 }, ...seq('square', 0.06, [[1500, 80, 30], [1300, 180, 30], [1700, 280, 30], [1200, 380, 30]], 0.25)],
};

/**
 * Level trims in dB, from measuring every sound against the music at the default volumes
 * (music 50%, effects 75%): cues the player must notice over the music (a bite, a rank up, rare loot)
 * were 4-8 dB too quiet.
 */
const TRIM_DB: Partial<Record<SfxId, number>> = {
  bite: 6, rankUp: 5, skillNew: 5, lootRare: 5, loot: 4, roll: 4, skillTrap: 5,
  levelUp: 3, wake: 3, achievement: 4, craft: 3, enchant: 3, catch: 3, fishCast: 2, escape: 2,
};

export const SOUNDS: Record<SfxId, Voice[]> = Object.fromEntries(
  (Object.keys(RAW) as SfxId[]).map((id) => {
    const g = 10 ** ((TRIM_DB[id] ?? 0) / 20);
    return [id, RAW[id].map((v) => ({ ...v, vol: v.vol * g }))];
  }),
) as Record<SfxId, Voice[]>;
