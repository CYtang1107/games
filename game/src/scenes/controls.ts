import Phaser from 'phaser';
import { touch } from '../game/touch';

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  attack: boolean;
  dodge: boolean;
  interact: boolean;
  interactHeld: boolean;
  skill: number | null;
}

type KeyName = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'J' | 'SHIFT' | 'K' | 'E' | 'ONE' | 'TWO' | 'THREE' | 'FOUR';

/** Keyboard plus touch, read once per frame. Pressed flags are true on one frame only. */
export class Controls {
  private keys: Record<KeyName, Phaser.Input.Keyboard.Key>;

  constructor(scene: Phaser.Scene) {
    this.keys = scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,SHIFT,K,E,ONE,TWO,THREE,FOUR') as Record<KeyName, Phaser.Input.Keyboard.Key>;
  }

  read(): InputSnapshot {
    const k = this.keys;
    const just = Phaser.Input.Keyboard.JustDown;
    let moveX = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let moveY = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (moveX === 0 && moveY === 0) {
      moveX = touch.moveX;
      moveY = touch.moveY;
    }
    const slots = [k.ONE, k.TWO, k.THREE, k.FOUR];
    const keyed = slots.findIndex((key) => just(key));
    const snap: InputSnapshot = {
      moveX,
      moveY,
      attack: just(k.SPACE) || just(k.J) || touch.attackPressed,
      dodge: just(k.SHIFT) || just(k.K) || touch.dodgePressed,
      interact: just(k.E) || touch.interactPressed,
      interactHeld: k.E.isDown || touch.interactHeld,
      skill: keyed !== -1 ? keyed : touch.skillPressed,
    };
    touch.attackPressed = false;
    touch.dodgePressed = false;
    touch.interactPressed = false;
    touch.skillPressed = null;
    return snap;
  }
}
