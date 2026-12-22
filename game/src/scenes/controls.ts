import Phaser from 'phaser';
import { touch } from '../game/touch';
import { PAD_GUARD, PAD_SKILLS, PadEdges, type PadButton } from '../game/padMap';
import { readPad } from './pad';
import { KeyTaps } from './keyTaps';
import { bindings, bindingsVersion, keysFor, type Action } from '../game/bindings';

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

/** Keyboard (through the bindings), mouse, touch and game pad, read once per frame. Pressed flags are true on one frame only. */
export class Controls {
  private readonly keys = new Map<string, Phaser.Input.Keyboard.Key>();
  private keysVersion = -1;
  private clicked = false;
  /** The left button went down on the world (not on the HUD) and has not come up yet. */
  private worldPress = false;
  private readonly mouse: Phaser.Input.Pointer | undefined;
  private readonly padEdges = new PadEdges();
  private readonly taps: KeyTaps;
  /** Pad buttons that went down in a menu: they do nothing here until they come up. */
  private menuHeld = new Set<PadButton>();
  private wasMenu = false;

  constructor(private readonly scene: Phaser.Scene) {
    // A left click on the world attacks. Clicks on HUD controls never get here (the UI scene takes them),
    // and touch taps do not count: touch has the ATK pad.
    this.mouse = scene.input.mousePointer;
    this.taps = new KeyTaps(scene);
    const onDown = (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch && p.leftButtonDown()) {
        this.clicked = true;
        this.worldPress = true;
      }
    };
    scene.input.on('pointerdown', onDown);
    scene.events.once('shutdown', () => scene.input.off('pointerdown', onDown));
  }

  /** The keys bound to an action, added to the scene's keyboard (again after the bindings change). */
  private bound(a: Action): Phaser.Input.Keyboard.Key[] {
    if (this.keysVersion !== bindingsVersion()) {
      this.keysVersion = bindingsVersion();
      this.keys.clear();
    }
    return keysFor(bindings(), a).map((name) => {
      let key = this.keys.get(name);
      if (!key) {
        key = this.taps.watch(this.scene.input.keyboard!.addKey(name));
        this.keys.set(name, key);
      }
      return key;
    });
  }

  /** `menu`: a panel is open (or has just closed), so pad buttons held now belong to it. */
  read(menu = false): InputSnapshot {
    const isDown = (a: Action) => this.bound(a).some((key) => key.isDown);
    const just = (a: Action) => this.bound(a).some((key) => this.taps.take(key));
    let moveX = (isDown('right') ? 1 : 0) - (isDown('left') ? 1 : 0);
    let moveY = (isDown('down') ? 1 : 0) - (isDown('up') ? 1 : 0);
    const pad = readPad(this.scene);
    const rawHeld = pad?.held ?? new Set<PadButton>();
    // One read after the panel closed still counts: the press that closed it can arrive a frame late.
    const inMenu = menu || this.wasMenu;
    this.menuHeld = new Set([...rawHeld].filter((b) => inMenu || this.menuHeld.has(b)));
    this.wasMenu = menu;
    const padHeld = new Set([...rawHeld].filter((b) => !this.menuHeld.has(b)));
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
    const slots: Action[] = ['skill1', 'skill2', 'skill3', 'skill4'];
    let keyed = slots.findIndex((a) => just(a));
    if (keyed === -1) keyed = PAD_SKILLS.findIndex((b) => padJust.has(b));
    const snap: InputSnapshot = {
      moveX,
      moveY,
      attack: just('attack') || touch.attackPressed || this.clicked || padJust.has('A'),
      attackHeld: isDown('attack') || touch.attackHeld || this.worldPress || padHeld.has('A'),
      soul: just('soul') || touch.soulPressed || padJust.has('L3'),
      dodge: just('roll') || touch.dodgePressed || padJust.has('B'),
      interact: just('interact') || touch.interactPressed || padJust.has('X'),
      interactHeld: isDown('interact') || touch.interactHeld || padHeld.has('X'),
      guard: isDown('guard') || touch.guardHeld || (this.mouse !== undefined && !this.mouse.wasTouch && this.mouse.rightButtonDown()) || PAD_GUARD.some((b) => padHeld.has(b)),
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
