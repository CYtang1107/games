import type Phaser from 'phaser';
import { GameCore } from '../core/GameCore';
import type { Notice } from '../core/notices';
import type { GameState } from '../core/types';
import { session, setSession } from '../game/runtime';
import { t } from '../i18n';
import { Session } from '../game/session';

/** Swap in a loaded save: a new session saved at once, then fresh world and UI scenes. */
export function restartWith(game: Phaser.Game, state: GameState, notices: Notice[]): void {
  const next = new Session(new GameCore(state), session().saveStore, notices);
  next.endGateRun(); // an imported save never picks up a stale gate run
  next.note(t('note.saveLoaded'));
  next.save();
  setSession(next);
  for (const key of ['dungeon', 'finale', 'ending', 'world', 'ui']) game.scene.stop(key);
  game.scene.start('world');
  game.scene.start('ui');
}
