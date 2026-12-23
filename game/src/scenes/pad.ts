import type Phaser from 'phaser';
import { markPadSeen, setLastInput } from '../game/inputMode';
import { padFrame, type PadFrame } from '../game/padMap';

/**
 * The first connected pad, read through the scene's gamepad plugin, or null when there is none.
 * Any button or stick use marks the pad as the last input (for the keys help glyphs).
 */
export function readPad(scene: Phaser.Scene): PadFrame | null {
  const gp = scene.input.gamepad;
  if (!gp || gp.total === 0) return null;
  // Phaser keeps an unplugged pad with its last buttons and sticks held, so ask the browser too.
  const live = navigator.getGamepads();
  const pad = gp.getAll().find((p) => p?.connected && live[p.index]?.connected);
  if (!pad) return null;
  markPadSeen();
  const f = padFrame(pad.buttons.map((b) => b.value), pad.axes.map((a) => a.getValue()));
  if (f.held.size > 0 || f.moveX !== 0 || f.moveY !== 0 || f.aim) setLastInput('pad');
  return f;
}
