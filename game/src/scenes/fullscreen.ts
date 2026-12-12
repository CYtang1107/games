import type Phaser from 'phaser';
import { display, setDisplay } from '../game/prefs';

type Store = { setItem(key: string, value: string): void };

/**
 * Fullscreen on or off. The choice is stored even when the browser refuses (it needs a click or key
 * press first): the next page load then tries again on the first one.
 */
export function setFullscreen(game: Phaser.Game, on: boolean, store: Store): void {
  setDisplay({ ...display(), fullscreen: on }, store);
  if (on) {
    if (game.scale.isFullscreen) return;
    const target = game.scale.getFullscreenTarget() as HTMLElement;
    // A refusal (no user gesture, or an iframe without permission) is not an error worth showing.
    void target.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => undefined);
  } else if (game.scale.isFullscreen) {
    game.scale.stopFullscreen();
  }
}

/**
 * F11 and Alt+Enter toggle fullscreen (on the page's own key event, so the browser counts it as the
 * player's gesture). Leaving with Esc updates the stored choice. A stored "on" is applied on the
 * first click or key press of the page.
 */
export function installFullscreen(game: Phaser.Game, store: Store): void {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F11' && !(e.key === 'Enter' && e.altKey)) return;
    e.preventDefault();
    setFullscreen(game, !game.scale.isFullscreen, store);
  });
  game.scale.on('leavefullscreen', () => { if (display().fullscreen) setDisplay({ ...display(), fullscreen: false }, store); });
  if (display().fullscreen) {
    const once = () => {
      window.removeEventListener('pointerup', once, true);
      window.removeEventListener('keyup', once, true);
      if (display().fullscreen) setFullscreen(game, true, store);
    };
    window.addEventListener('pointerup', once, true);
    window.addEventListener('keyup', once, true);
  }
}
