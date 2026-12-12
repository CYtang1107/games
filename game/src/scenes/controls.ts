import Phaser from 'phaser';
import { touch } from '../game/touch';
import { PAD_GUARD, PAD_SKILLS, PadEdges, type PadButton } from '../game/padMap';
import { readPad } from './pad';

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  /** Pressed this frame: Space, J, a left click on the world or the ATK pad. */
  attack: boolean;
  /** The attack input is still down (for charged attacks). */
  attackHeld: boolean;
  dodge: boolean;
  soul: boolean;
  interact: boolean;
  interactHeld: boolean;
  /** Held: right mouse button, Q or the GRD pad. */
  guard: boolean;
  skill: number | null;
  /** Right stick direction while it is pushed (pad aim), else null. */
  aim: { x: number; y: number } | null;
}

type KeyName = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'J' | 'SHIFT' | 'K' | 'E' | 'Q' | 'ONE' | 'TWO' | 'THREE' | 'FOUR' | 'R';

/** Keyboard, mouse, touch and game pad, read once per frame. Pressed flags are true on one frame only. */
export class Controls {
  private keys: Record<KeyName, Phaser.Input.Keyboard.Key>;
  private clicked = false;
  /** The left button went down on the world (not on the HUD) and has not come up yet. */
  private worldPress = false;
  private readonly mouse: Phaser.Input.Pointer | undefined;
  private readonly padEdges = new PadEdges();

  constructor(private readonly scene: Phaser.Scene) {
    this.keys = scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,SHIFT,K,E,Q,ONE,TWO,THREE,FOUR,R') as Record<KeyName, Phaser.Input.Keyboard.Key>;

    // A left click on the world attacks. Clicks on HUD controls never get here (the UI scene takes them),
    // and touch taps do not count: touch has the ATK pad.
    this.mouse = scene.input.mousePointer;
    const onDown = (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch && p.leftButtonDown()) {
        this.clicked = true;
        this.worldPress = true;
      }
    };
    scene.input.on('pointerdown', onDown);
    scene.events.once('shutdown', () => scene.input.off('pointerdown', onDown));
  }

  read(): InputSnapshot {
    const k = this.keys;
    const just = Phaser.Input.Keyboard.JustDown;
    let moveX = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let moveY = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    const pad = readPad(this.scene);
    const padHeld = pad?.held ?? new Set<PadButton>();
    const padJust = this.padEdges.update(padHeld);
    if (moveX === 0 && moveY === 0 && pad) {
      moveX = pad.moveX;
      moveY = pad.moveY;
    }
    if (moveX === 0 && moveY === 0) {
      moveX = touch.moveX;
      moveY = touch.moveY;
    }
    // A press on the world counts as held until the button comes up, wherever the pointer goes.
    if (this.worldPress && !(this.mouse?.leftButtonDown() ?? false)) this.worldPress = false;
    const slots = [k.ONE, k.TWO, k.THREE, k.FOUR];
    let keyed = slots.findIndex((key) => just(key));
    if (keyed === -1) keyed = PAD_SKILLS.findIndex((b) => padJust.has(b));
    const snap: InputSnapshot = {
      moveX,
      moveY,
      attack: just(k.SPACE) || just(k.J) || touch.attackPressed || this.clicked || padJust.has('A'),
      attackHeld: k.SPACE.isDown || k.J.isDown || touch.attackHeld || this.worldPress || padHeld.has('A'),
      soul: just(k.R) || touch.soulPressed || padJust.has('L3'),
      dodge: just(k.SHIFT) || just(k.K) || touch.dodgePressed || padJust.has('B'),
      interact: just(k.E) || touch.interactPressed || padJust.has('X'),
      interactHeld: k.E.isDown || touch.interactHeld || padHeld.has('X'),
      guard: k.Q.isDown || touch.guardHeld || (this.mouse !== undefined && !this.mouse.wasTouch && this.mouse.rightButtonDown()) || PAD_GUARD.some((b) => padHeld.has(b)),
      skill: keyed !== -1 ? keyed : touch.skillPressed,
      aim: pad?.aim ?? null,
    };
    this.clicked = false;
    touch.soulPressed = false;
    touch.attackPressed = false;
    touch.dodgePressed = false;
    touch.interactPressed = false;
    touch.skillPressed = null;
    return snap;
  }
}
