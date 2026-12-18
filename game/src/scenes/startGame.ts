import type Phaser from 'phaser';
import { session, setSession } from '../game/runtime';
import { readAiOn, SkillNamer } from '../game/aiSkills';
import { Session } from '../game/session';
import { getLang, t } from '../i18n';
import { connectAi } from '../platform/claude';
import { activeSaver, setActiveSaver, type CloudSaver } from '../platform/cloudSave';

let hooked = false;
let namer: SkillNamer | null = null;

/** Names newly gained skills with Claude when the page can ask; null before the game starts. */
export function skillNamer(): SkillNamer | null {
  return namer;
}

function startNamer(): void {
  namer = new SkillNamer({
    connect: () => connectAi(),
    enabled: () => readAiOn(session().saveStore),
    lang: getLang,
    state: () => session().core.state,
    apply: (id, naming) => {
      const s = session();
      const r = s.core.nameSkill(id, naming);
      if (!r.ok) return false;
      s.run(r);
      s.save();
      return true;
    },
  });
  Session.onSkillGained = (skill) => void namer?.gained(skill);
  void connectAi();
}

/** Make `s` the running session and start the world and UI. `saver` mirrors saves to the cloud, or null offline. */
export function startGame(scene: Phaser.Scene, s: Session, persistent: boolean, saver: CloudSaver | null): void {
  if (!persistent) s.note(t('note.noStorage'));
  setSession(s);
  setActiveSaver(saver);
  if (!hooked) {
    hooked = true;
    startNamer();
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
  // A new game plays the story intro first; it starts the world when it ends or is skipped.
  if (s.core.state.world.introSeen === false) {
    scene.scene.start('intro');
    return;
  }
  scene.scene.start('world');
  scene.scene.launch('ui');
}
