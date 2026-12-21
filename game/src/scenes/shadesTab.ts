import { MAX_SHADE_LEVEL, ROSTER_CAP, shadeKind, shadeXpNeeded } from '../core/companions';
import type { Companion } from '../core/types';
import { monsterFrame } from '../entities/Monster';
import { session } from '../game/runtime';
import { monsterName, t, type MsgKey } from '../i18n';
import type { PanelKit } from './gearTab';
import { SHADE_GLOW, SHADE_TINT } from './shades';

const COLS = 3;
const CARD_W = 140;
const CARD_H = 42;
const X0 = 30;
const Y0 = 56;
const PITCH_X = CARD_W + 6;
const PITCH_Y = CARD_H + 4;

/** What the Shades tab keeps between redraws: the shade waiting for a release confirmation. */
export interface ShadesTabState { confirm: string | null }

/** The one-line perk of a shade's kind. */
export const perkText = (monsterId: string): string => t(`perk.${shadeKind(monsterId).perk}` as MsgKey);

/**
 * The System panel's Shades tab: the roster as cards (picture, name, level, XP bar, perk) with
 * Set active / Rest and Release. Every button is a panel control, so the pad focus walks the cards.
 */
export function drawShadesTab(kit: PanelKit, state: ShadesTabState): void {
  const s = session();
  const core = s.core;
  const list = core.state.companions ?? [];
  const active = core.state.activeShades ?? [];
  const head = kit.text(34, 40, t('shade.active', { n: active.length, max: core.shadeSlots() }), '#c9a8ff', 10);
  kit.text(34 + head.width + 14, 41, t('shade.roster', { n: list.length, max: ROSTER_CAP }), '#8fa3bb');
  if (!list.length) {
    kit.text(34, 70, t('shade.empty'), '#c9ebff').setWordWrapWidth(400);
    kit.text(34, 100, t('shade.hint'), '#87d6ca', 8).setWordWrapWidth(400);
    return;
  }
  if (state.confirm && !list.some((c) => c.id === state.confirm)) state.confirm = null;
  list.forEach((c, i) => card(kit, state, c, active.includes(c.id), X0 + (i % COLS) * PITCH_X, Y0 + Math.floor(i / COLS) * PITCH_Y));
  kit.text(34, Y0 + 4 * PITCH_Y - 1, t('shade.hint'), '#87d6ca', 8);
}

function card(kit: PanelKit, state: ShadesTabState, c: Companion, on: boolean, x: number, y: number): void {
  const { scene, layer } = kit;
  const s = session();
  const def = s.core.data.monsters.find((m) => m.id === c.monsterId);
  layer.add(scene.add.rectangle(x, y, CARD_W, CARD_H, on ? 0x2b2052 : 0x182a42).setOrigin(0).setStrokeStyle(1, on ? SHADE_GLOW : 0x30475e));
  layer.add(scene.add.image(x + 13, y + 13, 'light').setTint(SHADE_GLOW).setDisplaySize(30, 26).setAlpha(on ? 0.4 : 0.18));
  layer.add(scene.add.image(x + 13, y + 13, 'dungeon', monsterFrame(c.monsterId)).setScale(1.25).setTint(SHADE_TINT).setAlpha(0.9));
  kit.text(x + 27, y + 2, monsterName(c.monsterId, def?.name ?? c.monsterId), on ? '#e2ccff' : '#c9b8e8');
  const top = c.level >= MAX_SHADE_LEVEL;
  kit.text(x + CARD_W - 4, y + 2, t('shade.level', { n: c.level }), top ? '#ffd257' : '#ffe08a').setOrigin(1, 0);
  // XP to the next level.
  const share = top ? 1 : Math.min(1, c.xp / shadeXpNeeded(c.level));
  layer.add(scene.add.rectangle(x + 27, y + 15, CARD_W - 31, 3, 0x10182d).setOrigin(0));
  layer.add(scene.add.rectangle(x + 27, y + 15, Math.round((CARD_W - 31) * share), 3, top ? 0xffd257 : 0x9a70ff).setOrigin(0));
  kit.text(x + 27, y + 19, perkText(c.monsterId), '#a9c2da', 7);
  const redraw = () => { s.save(); kit.redraw(); };
  const by = y + CARD_H - 12;
  if (state.confirm === c.id) {
    kit.button(x + 4, by, `[${t('shade.confirm')}]`, () => {
      state.confirm = null;
      s.run(s.core.releaseShade(c.id));
      redraw();
    });
    kit.button(x + CARD_W - 4, by, `[${t('shade.keep')}]`, () => { state.confirm = null; kit.redraw(); }).setOrigin(1, 0);
    return;
  }
  kit.button(x + 4, by, `[${t(on ? 'shade.rest' : 'shade.setActive')}]`, () => {
    state.confirm = null;
    s.run(s.core.setShadeActive(c.id, !on));
    redraw();
  }).setName(`shade:${on ? 'rest' : 'active'}:${c.id}`);
  kit.button(x + CARD_W - 4, by, `[${t('shade.release')}]`, () => { state.confirm = c.id; kit.redraw(); })
    .setOrigin(1, 0).setName(`shade:release:${c.id}`);
}
