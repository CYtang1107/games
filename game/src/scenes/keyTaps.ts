import Phaser from 'phaser';

/**
 * Key presses, read once per frame. Phaser's JustDown forgets a press when the key comes up again before
 * the frame that reads it, so on a slow machine a quick tap was lost. This remembers the press until the
 * end of the scene's next frame. A pause or sleep drops it, as Phaser drops its own key state.
 */
export class KeyTaps {
  private readonly tapped = new Set<Phaser.Input.Keyboard.Key>();
  private readonly watched = new WeakSet<Phaser.Input.Keyboard.Key>();

  constructor(scene: Phaser.Scene) {
    const forget = () => this.tapped.clear();
    const { events } = scene;
    events.on('postupdate', forget).on('pause', forget).on('sleep', forget);
    events.once('shutdown', () => events.off('postupdate', forget).off('pause', forget).off('sleep', forget));
  }

  /** Start remembering a key's presses. Watching the same key again changes nothing. */
  watch(key: Phaser.Input.Keyboard.Key): Phaser.Input.Keyboard.Key {
    if (!this.watched.has(key)) {
      this.watched.add(key);
      key.on('down', () => this.tapped.add(key));
    }
    return key;
  }

  /** Whether the key went down since the last frame. True once per press. */
  take(key: Phaser.Input.Keyboard.Key): boolean {
    const tapped = this.tapped.delete(key);
    return Phaser.Input.Keyboard.JustDown(key) || tapped;
  }
}
