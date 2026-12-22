import { bakeWardens } from './wardenArt';
import { WINDUP_ROWS, STRIKE_ROWS, HERO_ROWS, HERO_COLORS } from './hero';
import Phaser from 'phaser';
import { TILE_KINDS } from '../world/map';
import { ICON_ART, ICON_OUTLINE, ICON_SHAPES } from './iconArt';

type G = Phaser.GameObjects.Graphics;

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Bake a texture from rows of palette letters, one pixel each ('.' is clear). */
export function pixels(scene: Phaser.Scene, key: string, rows: readonly string[], palette: Record<string, number>): void {
  const w = Math.max(...rows.map((r) => r.length));
  bake(scene, key, w, rows.length, (g) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = palette[row[x]!];
        if (c !== undefined) g.fillStyle(c).fillRect(x, y, 1, 1);
      }
    });
  });
}

/** Item icons (`icon_<id>`) from the pixel art in iconArt.ts. */
function makeIcons(scene: Phaser.Scene): void {
  for (const [id, art] of Object.entries(ICON_ART)) {
    pixels(scene, `icon_${id}`, ICON_SHAPES[art.shape]!, { o: ICON_OUTLINE, ...art.palette });
  }
}

/** Weapon effects, white or neutral so they can be tinted. */
function makeWeaponFx(scene: Phaser.Scene): void {
  // A curved slash, thick in the middle and thin at the tips, opening to the right.
  bake(scene, 'fx_crescent', 28, 28, (g) => {
    for (let i = 0; i <= 12; i++) {
      const a = -1.25 + (2.5 * i) / 12;
      const w = 1 + Math.round(2.5 * Math.cos(a));
      g.fillStyle(0xffffff, 0.55 + 0.45 * Math.cos(a)).fillCircle(14 + Math.cos(a) * 10, 14 + Math.sin(a) * 10, w);
    }
  });
  bake(scene, 'fx_streak', 20, 3, (g) => {
    g.fillStyle(0xffffff, 0.5).fillRect(0, 1, 6, 1);
    g.fillStyle(0xffffff, 0.8).fillRect(6, 1, 8, 1);
    g.fillStyle(0xffffff).fillRect(14, 0, 6, 3);
  });
  bake(scene, 'fx_ring', 32, 32, (g) => {
    g.lineStyle(2, 0xffffff).strokeCircle(16, 16, 15);
  });
  bake(scene, 'fx_crack', 32, 16, (g) => {
    g.lineStyle(1, 0x1a1418, 0.9);
    const lines: [number, number, number, number][] = [
      [16, 8, 9, 5], [9, 5, 3, 6], [9, 5, 6, 1], [16, 8, 24, 4], [24, 4, 30, 5], [24, 4, 26, 1],
      [16, 8, 12, 13], [12, 13, 7, 15], [16, 8, 21, 12], [21, 12, 27, 13], [21, 12, 22, 15],
    ];
    for (const [x1, y1, x2, y2] of lines) g.lineBetween(x1, y1, x2, y2);
  });
  bake(scene, 'fx_arrow', 8, 3, (g) => {
    g.fillStyle(0xe8e0d0).fillRect(0, 0, 2, 1).fillRect(0, 2, 2, 1);
    g.fillStyle(0xbd6c4a).fillRect(0, 1, 6, 1);
    g.fillStyle(0xffffff).fillRect(6, 0, 1, 3).fillRect(7, 1, 1, 1);
  });
  bake(scene, 'fx_knife', 6, 3, (g) => {
    g.fillStyle(0x763b36).fillRect(0, 1, 2, 1);
    g.fillStyle(0xffffff).fillRect(2, 0, 3, 3).fillRect(5, 1, 1, 1);
  });
  // A broken ring: four arcs with gaps, spun at runtime around the player.
  bake(scene, 'fx_whirl', 40, 40, (g) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.lineStyle(3 - (i % 2), 0xffffff, 0.9).beginPath().arc(20, 20, 17, a, a + 1.05).strokePath();
    }
  });
  bake(scene, 'fx_reticle', 13, 13, (g) => {
    g.fillStyle(0xffffff);
    for (const [x, y] of [[0, 0], [9, 0], [0, 9], [9, 9]] as const) {
      g.fillRect(x, y + (y === 0 ? 0 : 3), 4, 1).fillRect(x + (x === 0 ? 0 : 3), y, 1, 4);
    }
  });
  bake(scene, 'fx_spark', 3, 3, (g) => {
    g.fillStyle(0xffffff).fillRect(1, 0, 1, 3).fillRect(0, 1, 3, 1);
  });
  // A magic bolt: weapon skills shoot these when the matching weapon is not held.
  bake(scene, 'fx_bolt', 7, 5, (g) => {
    g.fillStyle(0xffffff, 0.45).fillRect(0, 1, 7, 3);
    g.fillStyle(0xffffff).fillRect(3, 0, 3, 5).fillRect(2, 1, 5, 3);
  });
  // A spinning thrown axe (Cleaver Throw with an axe in hand).
  bake(scene, 'fx_axe', 9, 9, (g) => {
    g.fillStyle(0x8a5a32).fillRect(4, 1, 1, 8);
    g.fillStyle(0xffffff).fillRect(1, 1, 3, 4).fillRect(0, 2, 1, 2).fillRect(5, 1, 2, 3);
  });
}

/** Draw every placeholder texture once. Tile order matches TILE_KINDS. */
export function makeTextures(scene: Phaser.Scene): void {
  for (const kind of ['locked','cache','vault','open']) {
    bake(scene,'chest_'+kind,16,16,g=>{
      const rim = kind==='locked' ? 0xa39abc : kind==='cache' ? 0x7bead9 : 0xffca55;
      const lid = kind==='open' ? 0 : 3;
      g.fillStyle(0x21182d).fillRect(0,7,16,8).fillRect(1,lid,14,6);
      g.fillStyle(0x934337).fillRect(1,10,14,4).fillRect(2,lid+1,12,4);
      g.fillStyle(rim).fillRect(1,9,14,1).fillRect(3,lid+1,2,4).fillRect(11,lid+1,2,4)
        .fillRect(3,10,2,4).fillRect(11,10,2,4).fillRect(6,8,4,4);
      g.fillStyle(0xfff1ba).fillRect(3,lid+1,10,1);
      if(kind==='open') g.fillStyle(0x21182d).fillRect(1,5,14,4);
      else if(kind==='locked') {
        g.fillStyle(0x292338).fillRect(5,6,6,6);
        g.fillStyle(0xff555f).fillRect(6,6,4,4).fillRect(7,10,2,1);
      } else g.fillStyle(0x583036).fillRect(7,9,2,2);
    });
  }
  makeIcons(scene);
  for (const [metal,P,Q,S] of [['iron',0x92b8dd,0xe9fcff,0x465382],['copper',0xe07834,0xffdc84,0x93412c],['mythril',0x3fc8c8,0xd8fff6,0x1c6478]] as const) {
    const palette={...HERO_COLORS, P, Q, S};
    for (const [frame,rows] of [['hero',HERO_ROWS],['hero_windup',WINDUP_ROWS],['hero_strike',STRIKE_ROWS]] as const) {
      const plates=rows.map((row,y)=>{
        if(y<10||y>13)return row;
        if(y===10)return row.replace('ADCT','AQPT').replace('TDA','TPQ');
        if(y===11)return row.slice(0,5)+'QPSGSP'+row.slice(11);
        if(y===12)return row.slice(0,5)+'SPQQPS'+row.slice(11);
        return row.slice(0,5)+'SSGGSS'+row.slice(11);
      });
      pixels(scene,frame+'_'+metal+'_armor',plates,palette);
    }
  }
  bakeWardens(scene);
  // The First Climber: the hunter's own shape, ten winters later (white hair, violet coat, System-blue eyes).
  pixels(scene, 'first_climber', HERO_ROWS, { ...HERO_COLORS, A: 0x17101f, B: 0xd4d6e8, C: 0x8f90b0, H: 0xffffff, D: 0xe6cdbb, F: 0xb99a92, E: 0x37d8ff, T: 0x3d2a66, J: 0x7a58b8 });
  pixels(scene, 'hero', HERO_ROWS, HERO_COLORS);
  pixels(scene, 'hero_windup', WINDUP_ROWS, HERO_COLORS);
  pixels(scene, 'hero_strike', STRIKE_ROWS, HERO_COLORS);
  makeWeaponFx(scene);
  bake(scene, 'shield', 7, 9, (g) => {
    g.fillStyle(0x5a6a80).fillRect(0, 0, 7, 6).fillTriangle(0, 6, 7, 6, 3.5, 9);
    g.fillStyle(0xc8d4e4).fillRect(1, 1, 5, 4);
    g.fillStyle(0x7fd0ff).fillRect(3, 1, 1, 6);
  });
  // The hidden collision layer needs a tileset; its pictures are never shown.
  if (!scene.textures.exists('kinds')) scene.textures.createCanvas('kinds', 16 * TILE_KINDS.length, 16);
  // A stone waystone, base at the bottom. The rune is a separate white layer, tinted when attuned.
  bake(scene, 'shrine', 12, 22, (g) => {
    g.fillStyle(0x3c4250).fillRect(0, 18, 12, 4);
    g.fillStyle(0x6a7284).fillRect(2, 4, 8, 15).fillTriangle(2, 4, 10, 4, 6, 0);
    g.fillStyle(0x8a94a8).fillRect(2, 4, 3, 15);
    g.fillStyle(0x2a2e38).fillRect(4, 7, 4, 9).fillRect(0, 21, 12, 1);
    g.fillStyle(0xc4dbe2).fillRect(2, 4, 8, 1).fillRect(1, 18, 10, 1);
    g.fillStyle(0xe9b463).fillRect(1, 5, 10, 1).fillRect(2, 16, 8, 1);
    g.fillStyle(0x42405d).fillRect(9, 6, 1, 10);
  });
  bake(scene, 'shrine_rune', 12, 22, (g) => {
    g.fillStyle(0xffffff).fillRect(5, 8, 2, 7).fillRect(4, 10, 4, 1);
  });
  bake(scene, 'shadow', 12, 5, (g) => {
    g.fillStyle(0x000000, 0.35).fillEllipse(6, 2.5, 12, 5);
  });
  bake(scene, 'crown', 9, 6, (g) => {
    g.fillStyle(0xffd040).fillRect(0, 2, 9, 4).fillRect(0, 0, 1, 2).fillRect(4, 0, 1, 2).fillRect(8, 0, 1, 2);
    g.fillStyle(0xd04040).fillRect(4, 3, 1, 1);
  });
  // A soft white disc. Lighting erases it from the darkness; torches also add it in orange as a glow.
  if (!scene.textures.exists('light')) {
    const tex = scene.textures.createCanvas('light', 64, 64)!;
    const ctx = tex.getContext();
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    tex.refresh();
    // Smooth when scaled up: with the game's pixel-art (nearest) filtering, light pools look blocky.
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  bake(scene, 'spark', 2, 2, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
  });
  bake(scene, 'swing', 20, 20, (g) => {
    g.lineStyle(2, 0xffffff, 0.9).beginPath().arc(10, 10, 8, -1.2, 1.2).strokePath();
  });
  bake(scene, 'bobber', 4, 4, (g) => {
    g.fillStyle(0xffffff).fillRect(0, 0, 4, 2);
    g.fillStyle(0xe04040).fillRect(0, 2, 4, 2);
  });
  // Inlaid arches with a bright inner rim and floating diamond.
  const portal = (key: string, rim: number, core: number) => bake(scene, key, 16, 16, (g) => {
    g.fillStyle(0x18182e).fillRect(2, 5, 12, 11).fillRect(4, 2, 8, 12).fillRect(6, 0, 4, 4);
    g.fillStyle(core).fillRect(4, 5, 8, 10).fillRect(6, 3, 4, 3);
    g.fillStyle(rim).fillRect(6, 2, 4, 1).fillRect(4, 3, 2, 2).fillRect(10, 3, 2, 2);
    for (const x of [3, 12]) {
      g.fillRect(x, 5, 1, 9).fillRect(x - 1, 7, 3, 1).fillRect(x - 1, 13, 3, 2);
    }
    g.fillRect(7, 6, 2, 6).fillRect(6, 8, 4, 2);
    g.fillStyle(0xfff6df).fillRect(7, 8, 2, 2).fillRect(7, 1, 2, 2);
  });
  portal('gate', 0xcb91ff, 0x522685);
  portal('gate_trial', 0xffac54, 0x922e42);
  portal('portal_home', 0x77efed, 0x1b5779);
  portal('portal_clear', 0xffdf75, 0xa45726);
  bake(scene, 'trap', 12, 12, (g) => {
    g.lineStyle(1, 0xe8e8e8).strokeCircle(6, 6, 5);
    g.fillStyle(0xc0c0c0).fillTriangle(6, 1, 4, 6, 8, 6).fillTriangle(6, 11, 4, 6, 8, 6);
  });
}
