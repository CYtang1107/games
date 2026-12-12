import type Phaser from 'phaser';
import { session, setSession } from '../game/runtime';
import type { Session } from '../game/session';
import { t } from '../i18n';
import { activeSaver, setActiveSaver, type CloudSaver } from '../platform/cloudSave';

let hooked = false;

/** Make `s` the running session and start the world and UI. `saver` mirrors saves to the cloud, or null offline. */
export function startGame(scene: Phaser.Scene, s: Session, persistent: boolean, saver: CloudSaver | null): void {
  if (!persistent) s.note(t('note.noStorage'));
  setSession(s);
  setActiveSaver(saver);
  if (!hooked) {
    hooked = true;
    // Always the current session and saver: a loaded save replaces the session (see restart.ts).
    const saveNow = () => {
      session().save();
      void activeSaver()?.flush();
    };
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveNow();
    });
  }
  scene.scene.start('world');
  scene.scene.launch('ui');
}
