import { nameText } from '../i18n/names';
import type Phaser from 'phaser';
import { bossName } from '../core/bosses';
import {
  CODEX_MILESTONES, CODEX_SECTIONS, codexEntries, codexPay, codexProgress, type CodexEntry, type CodexSection,
} from '../core/codex';
import { BOSS_SETS } from '../data/bossSets';
import { monsterFrame } from '../entities/Monster';
import { session } from '../game/runtime';
import { hasKey, monsterName, shrineName, t, type MsgKey } from '../i18n';
import { ASH_SHRINES, HOME_SHRINES } from '../world/shrines';
import type { PanelKit } from './gearTab';
import { SHADE_TINT } from './shades';

const COLS = 5;
const CARD_W = 80;
const CARD_H = 30;
const PITCH_X = CARD_W + 4;
const PITCH_Y = CARD_H + 4;
const GRID_X = 30;
const GRID_Y = 84;
const ROWS = 2;

/** What the Codex tab keeps between redraws: the section shown and the entry under the pointer or pad focus. */
export interface CodexTabState { section: CodexSection; selected: string | null }

const SHRINES = [...HOME_SHRINES, ...ASH_SHRINES];

/** An entry's name in the player's language. */
export function codexName(section: CodexSection, id: string): string {
  switch (section) {
    case 'monsters': case 'bosses': case 'shades': return monsterName(id, bossName(id));
    case 'sets': return t('codex.set', { name: nameText(BOSS_SETS.find((b) => b.id === id)?.name ?? id) });
    case 'regions': return hasKey(`region.${id}`) ? t(`region.${id}` as MsgKey) : id;
    case 'shrines': return shrineName(id, SHRINES.find((s) => s.id === id)?.name ?? id);
  }
}

function lore(section: CodexSection, id: string): string {
  if (section === 'shades') return t('codex.shadeLore');
  const key = `lore.${section}.${id}`;
  return hasKey(key) ? t(key) : '';
}

/** The icon texture (and frame) of an entry: monsters and shades use their sprite, the rest the item icons. */
function icon(section: CodexSection, id: string): [string, number | undefined] {
  switch (section) {
    case 'monsters': case 'shades': return ['dungeon', monsterFrame(id)];
    case 'bosses': return [`icon_trophy_${id}`, undefined];
    case 'sets': return [`icon_${id}_armor`, undefined];
    case 'regions': return [id === 'ash' ? 'icon_infernal_blacksmith_charm' : id === 'coast' ? 'icon_frost_queen_charm' : 'icon_tome_vigor', undefined];
    case 'shrines': return ['icon_tome_ascendant', undefined];
  }
}

/**
 * The System panel's Codex tab: how much of the world the player has found, the next milestone, a row of
 * section headers, and the section's entries as a grid (a found entry shows its icon and name, one not
 * found yet a dark silhouette and "???"). Headers and cards are clickable controls, so the panel's pad
 * focus walks them like any other tab: left and right over the headers, then down into the grid.
 */
export function drawCodexTab(kit: PanelKit, state: CodexTabState): void {
  const { scene, layer } = kit;
  const st = session().core.state;
  const p = codexProgress(st);
  kit.text(34, 40, t('codex.title', { n: p.found, total: p.total }), '#7de5da');
  const next = CODEX_MILESTONES.find((m) => !(st.codex?.paid ?? []).includes(m));
  kit.text(446, 40, next === undefined ? t('codex.done') : t('codex.next', { pct: next, e: codexPay(next) }), '#ffda87', 8).setOrigin(1, 0);
  const bar = 412;
  layer.add(scene.add.rectangle(34, 53, bar, 3, 0x2a3a58).setOrigin(0));
  layer.add(scene.add.rectangle(34, 53, Math.round((bar * p.found) / p.total), 3, 0xffd257).setOrigin(0));
  for (const m of CODEX_MILESTONES) layer.add(scene.add.rectangle(34 + Math.round((bar * m) / 100) - 1, 52, 1, 5, 0x8fa3bb).setOrigin(0));

  // Section headers, spaced by measured width (Chinese and Japanese labels are wider).
  const heads = CODEX_SECTIONS.map((sec) => {
    const label = t(`codex.sec.${sec}` as MsgKey);
    const b = kit.button(0, 60, sec === state.section ? `<${label}>` : `[${label}]`, () => {
      state.section = sec;
      state.selected = null;
      kit.redraw();
    }).setName(`codex:sec:${sec}`);
    return b;
  });
  const used = heads.reduce((n, b) => n + b.width, 0);
  const gap = Math.max(3, (412 - used) / (heads.length - 1));
  let hx = 34;
  heads.forEach((b, i) => {
    b.setX(Math.round(hx));
    if (CODEX_SECTIONS[i] === state.section) layer.add(scene.add.rectangle(b.x, 70, b.width, 1, 0xffcf77).setOrigin(0));
    hx += b.width + gap;
  });

  const entries = codexEntries(st)[state.section];
  const sp = p.sections[state.section];
  kit.text(34, 73, t('codex.section', { name: t(`codex.sec.${state.section}` as MsgKey), n: sp.found, total: sp.total }), '#c9ebff', 8);

  const infoY = GRID_Y + ROWS * PITCH_Y + 2;
  layer.add(scene.add.rectangle(GRID_X - 2, infoY, COLS * PITCH_X, 48, 0x162238).setOrigin(0));
  const name = kit.text(GRID_X + 4, infoY + 4, '', '#ffd257', 10);
  const desc = kit.text(GRID_X + 4, infoY + 19, '', '#c9ebff').setWordWrapWidth(COLS * PITCH_X - 12);
  const extra = kit.text(GRID_X + 4, infoY + 33, '', '#8fa3bb');
  // Only an entry the player pointed at is remembered; the default one is not.
  const show = (e: CodexEntry, picked = true): void => {
    if (picked) state.selected = e.id;
    name.setText(e.found ? codexName(state.section, e.id) : '???');
    desc.setText(e.found ? lore(state.section, e.id) : t('codex.unknown'));
    const kills = state.section === 'bosses' ? st.bossRecord?.[e.id]?.kills ?? 0 : e.kills;
    extra.setText(e.found && kills !== undefined ? t('codex.kills', { n: kills }) : '');
  };

  entries.forEach((e, i) => {
    const x = GRID_X + (i % COLS) * PITCH_X;
    const y = GRID_Y + Math.floor(i / COLS) * PITCH_Y;
    const cell = scene.add.rectangle(x, y, CARD_W, CARD_H, e.found ? 0x22324e : 0x121a2a).setOrigin(0)
      .setStrokeStyle(1, e.found ? 0x5f86b8 : 0x2e3a4c);
    cell.setInteractive({ useHandCursor: true }).setName(`codex:${state.section}:${e.id}`);
    const [tex, frame] = icon(state.section, e.id);
    const img: Phaser.GameObjects.Image = scene.add.image(x + 13, y + CARD_H / 2, tex, frame);
    if (state.section === 'monsters' || state.section === 'shades') img.setScale(1.1);
    if (!e.found) img.setTintFill(0x0a0e16).setAlpha(0.85);
    else if (state.section === 'shades') img.setTint(SHADE_TINT);
    cell.on('pointerover', () => show(e)).on('pointerdown', () => show(e));
    layer.add([cell, img]);
    // Added after the card, so the text sits above it.
    kit.text(x + 27, y + 4, e.found ? codexName(state.section, e.id) : '???', e.found ? '#e8f5e0' : '#5f6b7c', 7)
      .setWordWrapWidth(CARD_W - 30).setName(`codex:label:${e.id}`);
    if (e.found && e.kills !== undefined) kit.text(x + 27, y + CARD_H - 11, `×${e.kills}`, '#ffda87', 7).setName(`codex:kills:${e.id}`);
  });
  // The entry last looked at, else the first one found, so the details open on something to read.
  const sel = entries.find((e) => e.id === state.selected) ?? entries.find((e) => e.found) ?? entries[0];
  if (sel) show(sel, false);
}
