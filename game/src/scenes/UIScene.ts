import { nameText } from '../i18n/names';
import { PATHS,type GatePath } from '../core/types';
import { drawPaths,pathName,choiceKey } from './paths';
import { reducedMotion } from './fx';
import { display, setDisplay } from '../game/prefs';
import { objective,journal } from './journey';
import { goal,bearing } from '../game/journey';
import { nextRoad } from '../world/regions';
import { drawRuneLock } from './runePanel';
import { awakeningPanel,loc } from './awakeningPanel';
import { GEMS } from './stone';
import { castPlan } from '../game/skillCast';
import { drawTown, type SmithState } from './town';
import { floorLabel, isBossFloor, towerDepth } from '../core/tower';
import { CALLINGS, CALLING_COLORS, type Calling } from '../core/classes';
import { RANK_COLORS } from '../core/progression';
import { callingName, drawCallingIcon, drawCallingPanel } from './classPanel';
import { REVEAL_MS } from './drawReveal';
import { drawMarket, type MarketTab, type MarketState } from './market';
import Phaser from 'phaser';
import { noticeSound, pickTrack } from '../audio/choose';
import { sfx, setAudioSettings, setMusic } from '../audio/player';
import { readAudio, stepVolume, writeAudio, type AudioSettings } from '../audio/settings';
import { freeSlots } from '../core/items/gear';
import { xpToNext } from '../core/progression';
import { exportSave, importSave } from '../core/save';
import { trait } from './passive';
import { PASSIVES, STATS, type StatId } from '../core/types';
import { BALANCE } from '../data/balance';
import { clockText, dayFraction, isNight } from '../game/daylight';
import { activityName, rarityWord, gearTypeWord, materialName, noticeText, tomeLabel } from '../game/noticeText';
import { playScene, session, type DeathInfo, type MapMarker, type PlayScene } from '../game/runtime';
import { openSaveDialog } from '../game/saveDialog';
import { touch } from '../game/touch';
import { VIEW_H, VIEW_W } from '../game/tuning';
import { readZoom, stepZoom, writeZoom } from '../game/zoom';
import { getLang, LANG_NAMES, measureString, monsterName, nextLang, textRes, px, setLang, shrineName, t, type MsgKey } from '../i18n';
import { translateRefusal } from '../i18n/refusals';
import { GearTab, type GearTabState, type PanelKit } from './gearTab';
import { materialIcon, recipeIcon, type Icon } from './itemIcons';
import { drawMarkers, MARKER_COLORS, paintMap } from './mapPainter';
import { restartWith } from './restart';
import { cloudOn } from '../platform/cloudSave';
import { readAiOn, writeAiOn } from '../game/aiSkills';
import { SKILL_WEAPON } from '../data/skillParts';
import { gearIcon } from './itemIcons';
import { skillNamer } from './startGame';
import type { Skill } from '../core/types';
import type { RecipeDef } from '../data/recipes';
import { BOSS_SETS } from '../data/bossSets';
import { AchievementToast } from './achievementToast';
import { drawAchievementsTab } from './achievementsTab';
import { drawShadesTab, type ShadesTabState } from './shadesTab';
import { drawCodexTab, type CodexTabState } from './codexTab';
import { BOSS_IDS, bossName, formatFightTime, trophyId } from '../core/bosses';
import { NavRepeat, navDir, PadEdges, type PadButton, stickDir } from '../game/padMap';
import { nextTab } from '../game/tabs';
import { firstPadSighting, lastInput, setLastInput } from '../game/inputMode';
import { PanelFocus } from './panelFocus';
import { readPad } from './pad';
import { SettingsScene } from './SettingsScene';
import { questLine, questShort, promptKey } from './quests';
import { activeQuest, tutorialOff } from '../core/tutorial';
import { actionForKey, bindings, bindingsVersion, keyLabel, keyNameFromCode, keysFor, moveLabel, type Action } from '../game/bindings';
import { drawFinaleChoice } from './finalePanel';
import { ENDINGS, type Ending } from '../core/finale';
import { drawClimbBoard, drawTowerChoice, type ClimbBoardState, type TowerMode } from './climbPanel';
import type { ClimbResult } from '../core/GameCore';
import { weekId, weekNumber } from '../core/weekly';
import { readBoardName } from '../game/prefs';
import { connectBoard } from '../platform/claude';
import { loadBoard, submitClimb, type BoardView } from '../platform/leaderboard';

const FONT = { fontFamily: 'Consolas, monospace', fontSize: '9px', color: '#e8f5e0', resolution: 2 };
/** Text style at a base size; Chinese and Japanese are drawn one pixel larger. */
const font = (base = 9) => ({ ...FONT, fontSize: px(base), testString: measureString(), resolution: 1 });
const LOG_LINES = 6;
const LOG_LIFE_MS = 9000;
const HK_W = 40;
const HK_H = 14;
const HK_Y = VIEW_H - 20;
const hkX = (i: number) => VIEW_W / 2 - 2 * HK_W - 6 + i * (HK_W + 4);
const MM_W = 96;
const MM_H = 64;
const MM_X = VIEW_W - MM_W - 6;
const MM_Y = 6;

/** The controls list at the side. Kept in the browser (like zoom), not in the save. */
const KEYS_HIDDEN_KEY = 'ascent.keysHidden';
/** Pad glyphs (Xbox names; PlayStation buttons sit in the same places). */
const PAD_LINES: readonly [string, MsgKey][] = [
  ['LS/D-pad', 'keys.move'], ['A', 'keys.attack'], ['LB/LT', 'keys.guard'], ['B', 'keys.roll'], ['X', 'keys.interact'],
  ['Y/RB/RT/R3', 'keys.skills'], ['L3', 'keys.soul'], ['RS', 'keys.aim'], ['Start', 'keys.system'], ['Back', 'keys.map'],
];

/** The keys help lines: pad glyphs when the pad was used last, else the keys as bound now. */
function keyLines(): readonly [string, MsgKey][] {
  if (lastInput() === 'pad') return PAD_LINES;
  const b = bindings();
  const main = (a: Action) => keyLabel(b[a][0]);
  const skills = (['skill1', 'skill2', 'skill3', 'skill4'] as const).map(main);
  return [
    [moveLabel(b), 'keys.move'], [`LMB/${main('attack')}`, 'keys.attack'], [`RMB/${main('guard')}`, 'keys.guard'], [main('roll'), 'keys.roll'],
    [main('interact'), 'keys.interact'], [skills.join('') === '1234' ? '1-4' : skills.join('/'), 'keys.skills'], [main('system'), 'keys.system'],
    [main('map'), 'keys.map'], ['Wheel', 'keys.zoom'], ['N', 'keys.mute'], ['H', 'keys.hide'],
  ];
}

type Panel ='class' | 'path' | 'pause' | 'runes' | 'choice' | 'none' | 'system' | 'anvil' | 'merchant' | 'board' | 'draw' | 'map' | 'death' | 'tower' | 'climb' | 'finale';
type AnvilTab = 'craft' | 'sets' | 'tomes' | 'upgrade' | Exclude<MarketTab,'prayer'>;
/** Tabs in the order they are drawn, for LB and RB. */
const SYSTEM_TABS: readonly SystemTab[] = ['status', 'gear', 'souls', 'shades', 'fusion', 'passive', 'achievements', 'codex'];
const ANVIL_TABS: readonly AnvilTab[] = ['craft', 'tomes', 'equipment', 'shop', 'upgrade', 'sets'];
/** Panels that open with a control focused for the pad. Not the ones where a stray A would spend or decide something. */
const FOCUS_ON_OPEN: ReadonlySet<string> = new Set(['system', 'anvil', 'merchant', 'board', 'map', 'pause', 'climb']);
export type SystemTab = 'status' | 'gear' | 'souls' | 'shades' | 'fusion' | 'passive' | 'achievements' | 'codex';

export class UIScene extends Phaser.Scene {
  /** The class path panel is changing an existing path (paid, can be cancelled), not the first choice. */
  private callingChange=false;
  /** The weekly board while it is open (public for the e2e test), and a counter so a late answer for a closed board is dropped. */
  climb: ClimbBoardState | null = null;
  private climbToken = 0;
  private enterPath?: (path:GatePath)=>void;
  private pickPath(path:GatePath){
    if(this.panel!=='path'||!this.enterPath)return;
    const enter=this.enterPath;
    this.toggle('path');
    enter(path);
  }
  private guide!:Phaser.GameObjects.Text;
  /** The first-steps "[QUEST]" card: it takes the goal line's place while a quest step is active. */
  private questCard!:Phaser.GameObjects.Text;
  private guideArrow!:Phaser.GameObjects.Triangle;
  private guideOn=true;
  private saving='';
  private bars!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private soulText!: Phaser.GameObjects.Text;
  private bossText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private hotkeyText: Phaser.GameObjects.Text[] = [];
  /** Arrow icon and count beside the hotkeys while a bow is equipped. */
  private arrowIcon!: Phaser.GameObjects.Image;
  private arrowText!: Phaser.GameObjects.Text;
  private towerText!: Phaser.GameObjects.Text;
  /** System lines; `inPanel` marks lines that arrived while a panel was open. */
  private log: { text: string; at: number; inPanel?: boolean }[] = [];
  private logTick = 0;
  private runeHint=false;
  private skillPage = 0;
  /** Status tab, right column: skills or the boss record. */
  private statusList: 'skills' | 'bosses' = 'skills';
  private choiceReady = 0;
  private panel: Panel = 'none';
  private toast!: AchievementToast;
  /** The Achievements tab's selected entry, kept between redraws. */
  private achState: { selected: string | null } = { selected: null };
  private codexState: CodexTabState = { section: 'monsters', selected: null };
  private market: MarketState = { index: 0 };
  private smith: SmithState = {};
  private recipeIndex = 0;
  /** Boss sets tab: the piece shown on the right. */
  private setRecipe: string | null = null;
  private anvilTab: AnvilTab = 'craft';
  /** The System panel's tab. Not reset in create(), so it is remembered while the game runs. */
  private systemTab: SystemTab = 'status';
  private shadesState: ShadesTabState = { confirm: null };
  private gearState: GearTabState = { page: 0, selected: null };
  private selectedTome: string | null = null;
  private death: DeathInfo | null = null;
  private deathPick = 0;
  private panelLayer!: Phaser.GameObjects.Container;
  private panelDirty = false;
  private lastPlay: PlayScene | null = null;
  /** On-screen touch pads. They sit above the panels, so they stop taking taps while a panel is open. */
  private pads: Phaser.GameObjects.Arc[] = [];
  private keysText!: Phaser.GameObjects.Container;
  private clock!: Phaser.GameObjects.Text;
  private keysHidden = false;
  /** The device the keys help was drawn for. */
  private keysDevice: 'keys' | 'pad' = 'keys';
  private audio: AudioSettings = readAudio({ getItem: () => null });
  /** The page can ask Claude, so the AI names toggle shows. */
  private aiAvailable = false;
  private minimap!: Phaser.GameObjects.Image;
  private minimapBox!: Phaser.GameObjects.Rectangle;
  private mapMarks!: Phaser.GameObjects.Graphics;
  private bigMarks!: Phaser.GameObjects.Graphics;
  private mapVersion = -1;
  private mapPlay: PlayScene | null = null;
  private mapGrid: unknown = null;
  private bigMap: { x: number; y: number; scale: number } | null = null;
  private readonly padEdges = new PadEdges();
  /** A pad was connected on the last frame. */
  private padHere = false;
  private readonly navRepeat = new NavRepeat();
  /** Pad focus over the open panel's buttons. */
  private focus!: PanelFocus;
  private focusPanel: Panel = 'none';

  constructor() {
    super('ui');
  }

  create(): void {
    this.log = [];
    this.panel = 'none';
    this.anvilTab = 'craft';
    this.market = { index: 0 };
    this.selectedTome = null;
    this.death = null;
    this.deathPick = 0;
    this.lastPlay = null;
    this.pads = [];
    this.mapVersion = -1;
    this.mapPlay = null;
    this.bigMap = null;
    this.audio = readAudio(session().saveStore);
    void skillNamer()?.available().then((on) => {
      if (on === this.aiAvailable) return;
      this.aiAvailable = on;
      this.panelDirty = true;
    });
    this.guideOn=session().saveStore.getItem('ascent.guide')!=='0';
    this.guide=this.add.text(5,38,'',{...font(),color:'#ffdc96',backgroundColor:'#102137',padding:{left:17,right:5,top:2,bottom:2}}).setInteractive({useHandCursor:true});
    this.guide.on('pointerdown',()=>{if(this.panel==='none')this.toggle('pause');});
    this.guideArrow=this.add.triangle(13,44,0,0,9,4,0,8,0x6de2cb).setOrigin(.5);
    this.questCard=this.add.text(5,38,'',{...font(),color:'#d8f6ff',backgroundColor:'#0b2a4a',padding:{left:5,right:5,top:2,bottom:2}}).setVisible(false);
    this.bars = this.add.graphics();
    this.status = this.add.text(8, 22, '', font());
    this.bossText = this.add.text(VIEW_W / 2, 4, '', { ...font(), color: '#ffb0b0', backgroundColor: '#10192e' }).setOrigin(0.5, 0);
    this.promptText = this.add.text(VIEW_W / 2, VIEW_H - 40, '', { ...font(10), color: '#ffe08a' }).setOrigin(0.5);
    this.toast = new AchievementToast(this);
    this.logText = this.add.text(8, VIEW_H - 50, '', { ...font(), fontFamily: 'monospace', resolution: textRes(), wordWrap: { width: 300, useAdvancedWrap: true } }).setOrigin(0, 1).setDepth(15);
    this.hotkeyText = [0, 1, 2, 3].map((i) => {
      const t = this.add.text(hkX(i) + 3, HK_Y + 2, '', font()).setDepth(1);
      // Clicking or tapping a hotkey box casts it.
      this.add.zone(hkX(i), HK_Y, HK_W, HK_H).setOrigin(0).setInteractive({ useHandCursor: true })
        .on('pointerdown', () => { if (this.panel === 'none') touch.skillPressed = i; });
      return t;
    });
    this.soulText=this.add.text(hkX(0)-43,HK_Y+2,'',font()).setDepth(1);
    this.add.zone(hkX(0)-46,HK_Y-3,42,20).setOrigin(0).setInteractive({useHandCursor:true})
      .on('pointerdown',()=>{if(this.panel==='none' && session().core.state.equippedSoul)touch.soulPressed=true;});
    const ax = hkX(3) + HK_W + 6;
    this.arrowIcon = this.add.image(ax, HK_Y + HK_H / 2, 'icon_arrow').setOrigin(0, 0.5).setVisible(false);
    this.arrowText = this.add.text(ax + 17, HK_Y + 2, '', font()).setVisible(false);
    this.towerText = this.add.text(8, HK_Y - 14, '', font()).setColor('#ffd98a').setVisible(false);
    this.panelLayer = this.add.container(0, 0).setDepth(10);
    this.focus = new PanelFocus(this, this.panelLayer);
    this.focusPanel = 'none';
    // Minimap, top right. Clicking or tapping it opens the full map.
    this.minimapBox = this.add.rectangle(MM_X - 1, MM_Y - 1, MM_W + 2, MM_H + 2, 0x05080f, 0.75).setOrigin(0).setStrokeStyle(1, 0x7fd0ff, 0.6);
    this.minimap = this.add.image(MM_X, MM_Y, '__DEFAULT').setOrigin(0).setVisible(false);
    this.mapMarks = this.add.graphics();
    this.bigMarks = this.add.graphics().setDepth(12);
    this.add.zone(MM_X, MM_Y, MM_W, MM_H).setOrigin(0).setInteractive({ useHandCursor: true })
      // Hidden under other panels, so only open the map from play (or close it from the map).
      .on('pointerdown', () => { if (this.panel === 'none' || this.panel === 'map') this.toggle('map'); });

    const kb = this.input.keyboard!;
    // Any key or mouse press switches the keys help back to keyboard labels.
    kb.on('keydown', () => setLastInput('keys'));
    this.input.on('pointerdown', () => setLastInput('keys'));
    // The System and map keys, and the death screen's, follow the bindings.
    kb.on('keydown', (e: KeyboardEvent) => this.boundKey(e));
    this.captureBoundKeys();
    // N mutes and unmutes, even with a panel open.
    kb.addKey('N').on('down', () => this.settingsOpen() || this.changeAudio({ ...this.audio, muted: !this.audio.muted }, this.audio.muted ? 'note.unmuted' : 'note.muted'));

    // The in-game clock, at the edge under the minimap.
    this.clock = this.add.text(VIEW_W - 6, MM_Y + MM_H + 3, '', font()).setOrigin(1, 0).setDepth(5);
    // Right-click guards, so the browser's menu stays shut over the game.
    this.input.mouse?.disableContextMenu();

    // The controls list, under the minimap. Keyboard players only: touch has labelled buttons.
    this.keysHidden = session().saveStore.getItem(KEYS_HIDDEN_KEY) === '1';
    this.promptText.setBackgroundColor('#10192e');
    this.clock.setBackgroundColor('#10192e');
    this.buildKeysList();
    kb.addKey('H').on('down', () => {
      if (this.panel !== 'none' || this.settingsOpen()) return;
      this.keysHidden = !this.keysHidden;
      try {
        session().saveStore.setItem(KEYS_HIDDEN_KEY, this.keysHidden ? '1' : '');
      } catch {
        // Storage is full or blocked: the choice just is not remembered.
      }
    });
    // Esc closes the open panel, or opens the pause journal from play. Settings handles its own Esc.
    kb.addKey('ESC').on('down', () => { if (!this.settingsOpen()) this.toggle(this.panel==='none'?'pause':this.panel); });
    const pauseOnBlur=()=>{
      if(location.protocol==='ascent:' && this.scene.isActive() && this.panel==='none' && !playScene()?.dead)this.toggle('pause');
    };
    this.game.events.on('blur',pauseOnBlur);
    this.events.once('shutdown',()=>this.game.events.off('blur',pauseOnBlur));
    // Zoom the world (not the HUD): + / - (with or without the numpad) or the mouse wheel, only during play.
    const zoomBy = (dir: 1 | -1) => {
      if (playScene()?.introducingBoss) return;
      if (this.panel !== 'none') return;
      const s = session();
      const next = stepZoom(readZoom(s.saveStore), dir);
      writeZoom(s.saveStore, next);
      playScene()?.applyZoom(next);
    };
    for (const k of ['PLUS', 'NUMPAD_ADD']) kb.addKey(k).on('down', () => zoomBy(1));
    for (const k of ['MINUS', 'NUMPAD_SUBTRACT']) kb.addKey(k).on('down', () => zoomBy(-1));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { if (dy !== 0) zoomBy(dy < 0 ? 1 : -1); });
    // Settings may have changed the sound or the language.
    const onSettings = () => {
      this.audio = readAudio(session().saveStore);
      this.captureBoundKeys();
      this.refreshLang();
    };
    this.game.events.on('settingsClosed', onSettings);
    this.events.once('shutdown', () => this.game.events.off('settingsClosed', onSettings));
    const choosePath=(enter:(path:GatePath)=>void)=>{
      if(this.panel!=='none')return;
      this.enterPath=enter;
      this.toggle('path');
    };
    this.game.events.on('choosePath',choosePath);
    this.events.once('shutdown',()=>this.game.events.off('choosePath',choosePath));
    // The skill choice and the descent paths take the skill 1-3 keys (see boundKey).
    const openTown = (which:'merchant'|'board') => this.toggle(which);
    this.game.events.on('openTown',openTown);
    this.events.once('shutdown',()=>this.game.events.off('openTown',openTown));
    // The tower door: Endless or the Weekly Climb.
    const openTower = () => { if (this.panel === 'none') this.toggle('tower'); };
    this.game.events.on('openTower', openTower);
    // The First Climber kneels and waits for the player's answer.
    const finaleChoice = () => { if (this.panel === 'none') this.toggle('finale'); };
    this.game.events.on('finaleChoice', finaleChoice);
    this.events.once('shutdown', () => this.game.events.off('finaleChoice', finaleChoice));
    this.events.once('shutdown', () => this.game.events.off('openTower', openTower));
    const openRunes=()=>{if(this.panel==='none')this.toggle('runes');};
    this.game.events.on('openRunes',openRunes);
    this.events.once('shutdown',()=>this.game.events.off('openRunes',openRunes));
    const openDraw = () => this.toggle('draw');
    const openAnvil = () => this.toggle('anvil');
    const onDied = (info: DeathInfo) => this.openDeath(info);
    this.game.events.on('openDraw', openDraw);
    this.game.events.on('openAnvil', openAnvil);
    this.game.events.on('playerDied', onDied);
    this.events.once('shutdown', () => {
      this.game.events.off('openDraw', openDraw);
      this.game.events.off('openAnvil', openAnvil);
      this.game.events.off('playerDied', onDied);
    });

    // The death screen: 1-9 picks a shrine; the arrows or the up/down keys move; Enter, attack or interact wakes there.
    ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE']
      .forEach((k, i) => kb.addKey(k).on('down', () => this.chooseShrine(i)));

    this.addTouchControls();
  }

  /** A key went down: System, map, or a move on the death screen, by the bindings. */
  private boundKey(e: KeyboardEvent): void {
    if (e.repeat || this.settingsOpen()) return;
    const name = keyNameFromCode(e.keyCode, Phaser.Input.Keyboard.KeyCodes);
    if (!name) return;
    const a = actionForKey(bindings(), name);
    if (this.panel === 'death') {
      if (name === 'UP' || a === 'up') this.moveDeathPick(-1);
      else if (name === 'DOWN' || a === 'down') this.moveDeathPick(1);
      else if (name === 'ENTER' || a === 'attack' || a === 'interact') this.chooseShrine(this.deathPick);
      return;
    }
    if (this.panel === 'finale' && (a === 'skill1' || a === 'skill2')) {
      this.pickEnding(ENDINGS[a === 'skill1' ? 0 : 1]);
      return;
    }
    if (this.panel === 'tower' && (a === 'skill1' || a === 'skill2')) {
      this.pickTower(a === 'skill1' ? 'endless' : 'weekly');
      return;
    }
    if (this.panel === 'choice' || this.panel === 'path' || this.panel === 'class') {
      const i: number = a === 'skill1' ? 0 : a === 'skill2' ? 1 : a === 'skill3' ? 2 : -1;
      if (i >= 0 && this.panel === 'choice') this.pickSkill(i);
      else if (i >= 0 && this.panel === 'class') { if (!this.callingChange) this.pickCalling(CALLINGS[i]!); }
      else if (i >= 0) this.pickPath(PATHS[i]!);
      else if (this.panel === 'class' && this.callingChange && a === 'system') this.closeCalling();
      return;
    }
    if (a === 'system') this.toggle('system');
    else if (a === 'map') this.toggle('map');
  }

  private capturedVersion = -1;
  /** Bound keys stay in the game (Tab would otherwise move the browser's focus off the canvas). */
  private captureBoundKeys(): void {
    if (this.capturedVersion === bindingsVersion()) return;
    this.capturedVersion = bindingsVersion();
    const b = bindings();
    for (const a of ['system', 'map', 'up', 'down', 'attack', 'interact'] as const) for (const k of keysFor(b, a)) this.input.keyboard!.addKey(k);
  }

  /** The controls list under the minimap. Rebuilt when the language changes, since its width changes. */
  private buildKeysList(): void {
    this.keysText?.destroy();
    this.keysDevice = lastInput();
    const lines = keyLines();
    const keyCol = this.add.text(4, 3, lines.map(([k]) => k).join('\n'), { ...font(), color: '#ffe08a' });
    const whatCol = this.add.text(keyCol.width + 10, 3, lines.map(([, what]) => t(what)).join('\n'), { ...font(), color: '#c8d8e0' });
    const boxW = keyCol.width + 10 + whatCol.width + 4;
    const boxH = Math.max(keyCol.height, whatCol.height) + 6;
    const backing = this.add.rectangle(0, 0, boxW, boxH, 0x10192e, 0.88).setOrigin(0).setStrokeStyle(1, 0x4d7282);
    this.keysText = this.add.container(VIEW_W - 6 - boxW, MM_Y + MM_H + 18, [backing, keyCol, whatCol]).setDepth(5);
  }

  /** Switch to the next language and redraw everything that shows text. Public for the e2e test. */
  cycleLang(): void {
    setLang(nextLang(getLang()), session().saveStore);
    this.refreshLang();
  }

  /** Redraw everything that shows text in the current language. */
  private refreshLang(): void {
    for (const txt of [this.status, this.bossText, this.logText, this.clock, this.promptText, this.arrowText, ...this.hotkeyText]) {
      txt.style.testString = measureString();
      txt.setResolution(txt === this.logText ? textRes() : 1);
      txt.setFontSize(px(txt === this.promptText ? 10 : 9));
    }
    this.buildKeysList();
    this.drawPanel();
  }

  update(time: number): void {
    const play = playScene();
    if (!play?.player) return;
    if (play !== this.lastPlay) {
      // Moving between home and a gate closes any open panel.
      this.lastPlay = play;
      if (this.panel !== 'none' && this.panel !== 'death') this.toggle(this.panel);
    }
    const s = session();
    if (this.panel === 'none' && !play.introducingBoss && !play.dead && s.core.state.player.pendingSkills) {
      s.save();
      play.pauseForChoice(true);
      this.choiceReady = time + 300;
      this.toggle('choice');
    }
    // Rank C with no class path yet: the choice opens once any skill pick is done.
    if (this.panel === 'none' && !play.introducingBoss && !play.dead && !s.core.state.player.pendingSkills && s.core.needsCalling()) {
      this.openCalling(false);
    }
    // Back home after a Weekly Climb (and past the death screen): the board, with the run's result.
    if (this.panel === 'none' && !s.core.state.world.activeGate && !play.dead && !play.introducingBoss) {
      const climb = s.core.takeClimbResult();
      if (climb) this.openClimbBoard(climb);
    }
    if (this.market.reveal && this.time.now-this.market.reveal.start >= REVEAL_MS) {
      this.market.reveal = undefined;
      if (this.panel === 'draw') this.panelDirty = true;
    }
    const open = this.panel !== 'none';
    // Lines do not age while a panel is open, so the notes are still there to read once it closes.
    for (const l of this.log) {
      if (open) l.at += time - this.logTick;
      else l.inPanel = false;
    }
    this.logTick = time;
    for (const n of s.drain()) {
      const snd = noticeSound(n);
      const drawNotice = n.type === 'gearGained' && this.market.reveal && (n.gear.id === this.market.reward?.id || this.market.batch?.includes(n.gear.id));
      if (snd && !drawNotice) sfx(snd);
      const line = noticeText(n);
      if (line) this.log.push({ text: t('log.system', { line }), at: time, inPanel: open });
      if (n.type !== 'xp') this.panelDirty = true;
    }
    this.toast.push(s.takeUnlocks());
    // Never over the map, the death screen, another panel or a boss entrance: the toast waits until they close.
    this.toast.update(this.game.loop.delta, open || !!play.introducingBoss);
    this.log = this.log.filter((l) => time - l.at < LOG_LIFE_MS).slice(-LOG_LINES);
    // Over a panel only the newest line from that panel shows, on one line in the strip below the frame,
    // so refusals stay readable without covering the panel. Older lines wait for the panel to close.
    const shown = open ? this.log.filter((l) => l.inPanel).slice(-1) : this.log;
    // Anchored at its bottom edge so long lines grow upward, never over the prompt or hotkeys.
    // In play the newest three lines show on a soft backing.
    this.logText.setPosition(8, open ? VIEW_H - 3 : VIEW_H - 50);
    this.logText.setBackgroundColor(shown.length ? (open ? '#0c1424' : 'rgba(7,15,33,0.7)') : '');
    this.logText.setWordWrapWidth(open ? VIEW_W - 16 : 300, true).setMaxLines(open ? 1 : 0);
    this.logText.setText(shown.slice(-3).map((l) => l.text).join('\n'));
    // Nothing happens while the map is open, and the log would cover its legend.
    this.logText.setVisible(!play.speaking && this.panel!=='path' && this.panel!=='finale' && this.panel!=='tower' && this.panel!=='climb' && this.panel!=='pause' && this.panel!=='runes' && this.panel!=='merchant' && this.panel!=='draw' && !(this.panel==='system' && (this.systemTab==='souls'||this.systemTab==='shades'||this.systemTab==='fusion'||this.systemTab==='codex')) && !play.introducingBoss && this.panel !== 'map' && this.panel !== 'death');

    const st = s.core.state;
    const p = st.player;
    const hud = play.hud();
    this.bars.clear().setVisible(!open);
    this.hotkeyText.forEach((key) => key.setVisible(!open));
    this.bars.fillStyle(0x10192e, 0.94).fillRect(4, 4, Math.max(128, this.status.width + 8), 31);
    this.bar(8, 8, 120, 6, hud.hp / hud.maxHp, 0xf05d70);
    this.bar(8, 16, 120, 3, p.xp / xpToNext(p.level), 0x59dfca);
    // A tower run counts floors without end (F12); a gate shows its depth (B2/5).
    const inTower = s.core.towerRun() !== null;
    const finale = play.place === 'finale';
    const where = finale ? t('finale.name') : st.world.activeGate ? floorLabel(st.world.activeGate.floor ?? 1, inTower)
      : st.world.region !== 'home' ? t('hud.dayIn', { region: t(`region.${st.world.region}`), day: st.world.day })
      : t('hud.day', { day: st.world.day });
    const points = p.statPoints > 0 ? t('hud.points', { n: p.statPoints, key: touch.active ? 'SYS' : lastInput() === 'pad' ? 'Start' : keyLabel(bindings().system[0]) }) : '';
    this.status.setText(t('hud.status', { level: p.level, rank: p.rank, hp: Math.ceil(hud.hp), maxHp: hud.maxHp, where, points }));
    // The panel's header row sits over this line, so it hides while a panel is open.
    this.status.setVisible(!open);

    this.bossText.setVisible(!open);
    if (hud.boss) {
      this.bar(VIEW_W / 2 - 80, 16, 160, 5, hud.boss.hp / hud.boss.maxHp, 0xc03030);
      this.bossText.setText(hud.boss.name);
    } else {
      this.bossText.setText('');
    }

    hud.hotkeys.forEach((h, i) => {
      this.bars.lineStyle(1, h.empty ? 0x557486 : 0xe8be71).strokeRect(hkX(i) - 1, HK_Y - 1, HK_W + 2, HK_H + 2);
      this.bars.fillStyle(0x10192e, 0.94).fillRect(hkX(i), HK_Y, HK_W, HK_H);
      if (!h.empty) this.bars.fillStyle(0x7fd0ff, h.ready >= 1 ? 0.45 : 0.2).fillRect(hkX(i), HK_Y, HK_W * Phaser.Math.Clamp(h.ready, 0, 1), HK_H);
      this.hotkeyText[i]!.setText(h.label).setColor(h.empty ? '#a5bed1' : '#e8f5e0');
      // A gold dot: the equipped weapon matches this signature move (+30% power).
      if (h.match) this.bars.fillStyle(0xffd75a).fillRect(hkX(i) + HK_W - 4, HK_Y + 1, 3, 3);
    });
    const soul=st.equippedSoul;
    this.soulText.setVisible(!!soul && !open);
    if(soul){
      const secs=Math.ceil(s.cooldowns.remaining('soul',s.time)/1000), col=GEMS[soul-1]!;
      this.bars.fillStyle(0x132136).fillRect(hkX(0)-46,HK_Y,40,14).lineStyle(1,col).strokeRect(hkX(0)-46,HK_Y,40,14);
      this.soulText.setText('R '+(secs?secs+'s':'B'+soul)).setColor(secs?'#b1bdca':'#'+col.toString(16));
    }
    this.towerText.setVisible(!!hud.tower && !open);
    if (hud.tower && this.towerText.text !== hud.tower) this.towerText.setText(hud.tower);
    const showArrows = hud.arrows !== null;
    this.arrowIcon.setVisible(showArrows);
    this.arrowText.setVisible(showArrows);
    if (showArrows) this.arrowText.setText(String(hud.arrows)).setColor(hud.arrows === 0 ? '#ff8080' : '#e8f5e0');

    // The guide steps aside for a boss fight and in the tower, which has its own HUD line.
    this.updateMap(play, time, !!hud.boss || !!hud.tower || finale);
    if (this.keysDevice !== lastInput()) this.buildKeysList();
    this.keysText.setVisible(!play.introducingBoss && !touch.active && !this.keysHidden && this.panel === 'none');
    const f = dayFraction(s.nextDayInMs);
    const floorKeys = ['depth.b1','depth.b2','depth.b3','depth.b4','depth.b5'] as const;
    const depth = st.world.activeGate ? (inTower ? towerDepth(st.world.activeGate.floor ?? 1) : st.world.activeGate.floor ?? 1) : 1;
    this.clock.setText(finale ? t('finale.name') : st.world.activeGate ? t(floorKeys[depth-1]!) : t('hud.clock', { day: st.world.day, time: clockText(f) })).setColor(isNight(f) ? '#9ab8ff' : '#ffe08a')
      .setVisible(!play.introducingBoss && this.panel === 'none');
    setMusic(pickTrack({
      inGate: !!st.world.activeGate, bossNear: !!hud.boss, night: isNight(f), dead: this.panel === 'death' || play.dead === true,
      finale, region: st.world.region, tower: inTower, bossFloor: inTower && isBossFloor(st.world.activeGate?.floor ?? 1),
    }));
    this.promptText.setText(open || play.introducingBoss ? '' : hud.prompt);
    if (this.panelDirty && open) this.drawPanel();
    this.panelDirty = false;
    if (touch.systemPressed) {
      touch.systemPressed = false;
      this.toggle('system');
    }
    if (touch.mapPressed) {
      touch.mapPressed = false;
      this.toggle('map');
    }
    this.updatePad();
  }

  /**
   * Start opens the System panel, Back the map. In a panel the d-pad or stick moves the focus, A presses
   * the focused button and B closes the panel; on the death screen they pick and take a shrine.
   */
  private updatePad(): void {
    // The intro replay has the pad to itself.
    if (this.scene.isActive('intro')) return;
    const pad = readPad(this);
    const just = this.padEdges.update(pad?.held ?? new Set<PadButton>());
    if (this.panel !== this.focusPanel) {
      this.focusPanel = this.panel;
      this.focus.reset();
      if (lastInput() === 'pad' && FOCUS_ON_OPEN.has(this.panel)) this.focus.start();
    }
    const settings = this.settingsOpen();
    if (pad) this.padHere = true;
    else if (this.padHere) {
      // Unplugged or out of battery: pause rather than leave the player standing in a fight.
      this.padHere = false;
      if (lastInput() === 'pad' && !settings && this.panel === 'none') this.toggle('pause');
      if (this.panel === 'pause') session().note(t('note.padOff'));
    }
    this.focus.update(lastInput() === 'pad' && this.panel !== 'none' && this.panel !== 'death' && !settings);
    const dir = this.navRepeat.step(pad && !settings ? navDir(pad) : null, this.time.now);
    if (!pad || settings) return;
    if (firstPadSighting()) session().note(t('note.padOn'));
    if (this.panel === 'death') {
      if (dir === 'up' || dir === 'down') this.moveDeathPick(dir === 'up' ? -1 : 1);
      if (just.has('A')) this.chooseShrine(this.deathPick);
      return;
    }
    if (just.has('Start')) this.toggle('system');
    else if (just.has('Back')) this.toggle('map');
    else if (this.panel === 'none') return;
    else if (just.has('B')) this.toggle(this.panel);
    else if ((just.has('LB') || just.has('RB')) && (this.panel === 'system' || this.panel === 'anvil')) {
      const step = just.has('RB') ? 1 : -1;
      if (this.panel === 'system') this.showSystemTab(nextTab(SYSTEM_TABS, this.systemTab, step));
      else this.openAnvilTab(nextTab(ANVIL_TABS, this.anvilTab, step));
      this.focus.reset();
      this.focus.start();
    }
    else if (just.has('A')) this.focus.confirm();
    else if (dir) this.focus.move(dir);
  }

  /** The control the pad focus is on, for the e2e test. */
  padFocusText(): string | null {
    const f = this.focus.focused();
    return f instanceof Phaser.GameObjects.Text ? f.text : f ? f.type : null;
  }

  private bar(x: number, y: number, w: number, h: number, frac: number, color: number): void {
    this.bars.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    const length = Math.round(w * Phaser.Math.Clamp(frac, 0, 1));
    this.bars.fillStyle(color).fillRect(x, y, length, h);
    this.bars.fillStyle(0xffffff, 0.36).fillRect(x, y, length, 1);
  }

  private updateMap(play: PlayScene, time: number, hideGuide:boolean): void {
    const view = play.mapView();
    // A region change restarts the same scene with a new grid, so the grid is compared too.
    if (play !== this.mapPlay || view.version !== this.mapVersion || view.grid !== this.mapGrid) {
      this.mapPlay = play;
      this.mapGrid = view.grid;
      this.mapVersion = view.version;
      const key = paintMap(this, view);
      const sc = Math.min(MM_W / view.grid.width, MM_H / view.grid.height);
      this.minimap.setTexture(key).setScale(sc).setVisible(true)
        .setPosition(MM_X + (MM_W - view.grid.width * sc) / 2, MM_Y + (MM_H - view.grid.height * sc) / 2);
      if (this.panel === 'map') this.drawPanel();
    }
    // Panels cover the middle of the screen; the minimap hides under them instead of poking over a corner.
    const s=session();
    const quest=!play.introducingBoss && this.panel==='none' && !hideGuide ? questLine(s.core.state,s.core.questProgress) : null;
    this.questCard.setVisible(quest!==null);
    const guide=this.guideOn && !touch.active && !play.introducingBoss && this.panel==='none' && !hideGuide && quest===null;
    this.guide.setVisible(guide);
    this.guideArrow.setVisible(false);
    if(quest!==null){
      // The draw and gate steps point the way, like the goal line does.
      const step=activeQuest(s.core.state);
      const target=step==='draw'||step==='gate'?bearing(view,step):null;
      const line=quest+(target?'   '+target.tiles:'');
      if(this.questCard.text!==line)this.questCard.setPadding(target?17:5,2,5,2).setText(line);
      if(target)this.guideArrow.setVisible(true).setRotation(target.angle);
    }
    if(guide){
      const id=goal(session().core.state);
      // A road goal points at the road that leads toward it: east to the Highlands, west home, on to the coast.
      const here=session().core.state.world.region??'home';
      const dest=id==='east'?'ash':id==='west'||id==='finaleHome'?'home':id==='coast'?'coast':null;
      const road=dest&&dest!==here?nextRoad(here,dest):null;
      const target=id==='gate'||id==='trial'||id==='draw'||id==='finale'?bearing(view,id):road?bearing(view,'road',road):null;
      const path=session().core.state.world.activeGate?.path;
      this.guide.setText((path?pathName(path)+' • ':'')+objective(id)+(target?'   '+target.tiles:'')+'    [Esc]');
      if(target)this.guideArrow.setVisible(true).setRotation(target.angle);
    }
    const shown = !play.introducingBoss && this.panel === 'none';
    this.minimapBox.setVisible(shown);
    this.minimap.setVisible(shown);
    this.mapMarks.clear();
    if (shown) drawMarkers(this.mapMarks, view, this.minimap.x, this.minimap.y, this.minimap.scaleX, time, 2);
    this.bigMarks.clear();
    if (this.panel === 'map' && this.bigMap) drawMarkers(this.bigMarks, view, this.bigMap.x, this.bigMap.y, this.bigMap.scale, time, 4);
  }

  /** The full map: the same painted terrain, large, with a legend. */
  private drawMapPanel(): void {
    const play = playScene();
    if (!play?.player) return;
    const view = play.mapView();
    const key = paintMap(this, view);
    const w = view.grid.width;
    const h = view.grid.height;
    const scale = Math.min((VIEW_W - 60) / w, (VIEW_H - 92) / h);
    const x = Math.round(VIEW_W / 2 - (w * scale) / 2);
    const y = 38;
    this.text(28, 24, view.title, '#ffe08a'); // text() adds itself to panelLayer
    this.panelLayer.add(this.add.image(x, y, key).setOrigin(0).setScale(scale));
    this.bigMap = { x, y, scale };

    const legend: [MapMarker['kind'] | 'you', string][] = [
      ['you', t('map.you')], ['gate', t('map.gate')], ['trial', t('map.trial')], ['anvil', t('map.anvil')], ['draw', t('shop.pray')], ['rift', t('map.rift')], ['finale', t('map.finale')], ['shrine', t('map.shrine')],
      ['shrine_off', t('map.shrineOff')], ['ore', t('map.ore')], ['spent', t('map.spent')], ['portal', t('map.portal')],
      ['clear', t('map.clearPortal')], ['boss', t('map.boss')], ['chest', t('depth.chest')], ['deeper', t('depth.next')],
    ];
    const g = this.add.graphics();
    this.panelLayer.add(g);
    let lx = 28;
    let ly = VIEW_H - 52;
    for (const [kind, label] of legend) {
      const t = this.text(0, ly, label);
      if (lx + 8 + t.width > VIEW_W - 28) {
        lx = 28;
        ly += 10; // three rows fit above the frame
        t.setY(ly);
      }
      g.fillStyle(kind === 'you' ? 0xffffff : MARKER_COLORS[kind]).fillRect(lx, ly + 2, 5, 5);
      t.setX(lx + 8);
      lx += t.width + 18;
    }
  }

  /** The Settings menu is open over this scene: its keys and buttons are its own. */
  private settingsOpen(): boolean {
    return this.scene.isActive('settings');
  }

  /** Open Settings over the System panel. Public for the e2e test. */
  openSettings(): void {
    SettingsScene.open(this, session().saveStore);
  }

  private toggle(p: Panel): void {
    if (this.settingsOpen() || playScene()?.introducingBoss || this.panel === 'death' || this.panel === 'choice') return;
    // The first path choice must be made; a change can be backed out of (B, or the same key again).
    if (this.panel === 'class') {
      if (this.callingChange && p === 'class') this.closeCalling();
      return;
    }
    if(this.panel==='path' && p!=='path')return;
    if(p==='path'){
      if(this.panel==='path')this.enterPath=undefined;
      playScene()?.pauseForChoice(this.panel!=='path');
    }
    if(this.panel==='finale' && p!=='finale')return;
    if(p==='finale')playScene()?.pauseForChoice(this.panel!=='finale');
    if(this.panel==='pause' && p!=='pause')return;
    if(p==='pause'){
      if(playScene()?.dead)return;
      this.saving='';
      playScene()?.pauseForChoice(this.panel!=='pause');
    }
    if(this.panel==='runes' && p!=='runes')return;
    if(p==='runes'){
      this.runeHint=false;
      playScene()?.pauseForChoice(this.panel!=='runes');
    }
    this.panel = this.panel === p ? 'none' : p;
    if (p === 'system') this.skillPage = 0;
    this.smith.confirm=undefined;this.smith.sell=undefined;
    if (this.panel !== 'anvil') this.selectedTome = null;
    this.gearState.selected = null;
    // Pads would cover panel buttons (the panel's own [ Close ] closes it).
    for (const c of this.pads) if (c.input) c.input.enabled = this.panel === 'none';
    const play = playScene();
    if (play) play.uiOpen = this.panel !== 'none';
    this.drawPanel();
    sfx(this.panel === 'none' ? 'panelClose' : 'panelOpen');
  }

  /** Store new sound settings (in the browser, not the save), apply them, and redraw the System panel. */
  private changeAudio(a: AudioSettings, note?: MsgKey): void {
    this.audio = a;
    writeAudio(session().saveStore, a);
    setAudioSettings(a);
    if (note) session().note(t(note));
    if (this.panel === 'system' || this.panel==='pause') this.drawPanel();
  }

  private drawPause():void {
    const k=this.panelKit(),s=session(),st=s.core.state;
    const pref=(name:string,value:boolean)=>{
      try{s.saveStore.setItem('ascent.'+name,value?'1':'0');}catch{ /* session only */ }
      this.drawPanel();
    };
    const on=(v:boolean)=>v?loc('On','开','オン'):loc('Off','关','オフ');
    k.text(29,25,loc('PAUSED   /   JOURNEY','暂停   /   冒险记录','一時停止   /   冒険記録'),'#8ae7d9',10);
    k.text(34,50,questShort(st,s.core.questProgress)??objective(goal(st)),'#ffda87',9);
    k.layer.add(this.add.rectangle(208,141,1,186,0x375169));
    k.button(34,69,`[ ${loc('Resume','继续','再開')} • ${lastInput()==='pad'?'B':'Esc'} ]`,()=>this.toggle('pause'));
    // Keys, display and the rest live in the Settings menu.
    k.button(128,69,t('opt.open'),()=>this.openSettings());
    k.button(34,87,loc('[ Save ]','[ 保存 ]','[ セーブ ]'),()=>{
      this.saving=s.save()?loc('Saved','已保存','保存済み'):loc('Save failed','保存失败','保存失敗');
      this.drawPanel();
    });
    k.text(110,87,this.saving,'#9dc7de');
    for(const [i,key] of (['music','sfx'] as const).entries()){
      const y=108+i*16;
      k.text(34,y,t(key==='music'?'sys.music':'sys.sfx',{v:Math.round(this.audio[key]*100)}));
      for(const d of [-1,1] as const)k.button(158+d*13,y,d===1?'[+]':'[-]',()=>this.changeAudio({...this.audio,[key]:stepVolume(this.audio[key],d)}));
    }
    k.button(34,141,loc('Mute','静音','消音')+'  '+on(this.audio.muted),()=>this.changeAudio({...this.audio,muted:!this.audio.muted}));
    const calm=reducedMotion();
    // The same choice as Settings > Reduce motion.
    k.button(34,157,loc('Reduce motion','减少动态效果','動きを抑える')+'  '+on(calm),()=>{
      setDisplay({...display(),reduceMotion:!calm},s.saveStore);
      this.drawPanel();
    });
    k.button(34,173,loc('Guide','引导','ガイド')+'  '+on(this.guideOn),()=>{this.guideOn=!this.guideOn;pref('guide',this.guideOn);});
    k.button(34,189,t('ui.language',{name:LANG_NAMES[getLang()]}),()=>this.cycleLang());
    k.button(34,207,loc('[ Save & title ]','[ 保存并回主菜单 ]','[ 保存してタイトルへ ]'),()=>{
      if(s.save())location.reload();
      else{this.saving=loc('Save failed','保存失败','保存失敗');this.drawPanel();}
    });
    if(location.protocol==='ascent:')k.button(34,224,loc('[ Save & quit ]','[ 保存并退出 ]','[ 保存して終了 ]'),()=>{
      if(s.save())window.close();
      else{this.saving=loc('Save failed','保存失败','保存失敗');this.drawPanel();}
    });
    journal(k,st);
    k.button(222,236,t('intro.replay'),()=>this.replayIntro());
  }

  /** Play the story intro again over the pause journal; the journal's keys wait until it closes. */
  private replayIntro():void {
    if(this.scene.isActive('intro'))return;
    this.input.keyboard!.enabled=false;
    this.game.events.once('introClosed',()=>{
      this.input.keyboard!.enabled=true;
      this.drawPanel();
    });
    this.scene.launch('intro',{replay:true});
    this.scene.bringToTop('intro');
  }

  private drawPanel(): void {
    this.panelLayer.removeAll(true);
    this.bigMap = null;
    if (this.panel === 'none') return;
    if (this.panel === 'choice') {
      this.drawChoice();
      return;
    }
    if (this.panel === 'class') {
      drawCallingPanel(this.panelKit(), { change: this.callingChange, pick: (c) => this.pickCalling(c), cancel: () => this.closeCalling() });
      return;
    }
    if (this.panel === 'death') {
      this.drawDeath();
      return;
    }
    const frame = this.add.graphics();
    frame.fillStyle(0x080b1b, 0.69).fillRect(0, 0, VIEW_W, VIEW_H);
    frame.fillStyle(0x10192e).fillRect(20, 20, 440, 230);
    frame.lineStyle(1, 0x60869a).strokeRect(20, 20, 440, 230);
    frame.fillStyle(0x1d3047).fillRect(21, 21, 438, 16);
    for (const x of [20, 460]) for (const y of [20, 250]) {
      frame.fillStyle(0xf4c37b).fillRect(x - 1, y - 1, 3, 3);
      frame.fillRect(x, y, x === 20 ? 10 : -10, 1).fillRect(x, y, 1, y === 20 ? 10 : -10);
    }
    this.panelLayer.add(frame);
    if(this.panel==='path')drawPaths(this.panelKit(),path=>this.pickPath(path));
    else if(this.panel==='pause')this.drawPause();
    else if(this.panel==='runes')drawRuneLock(this.panelKit(),this.runeHint,v=>{this.runeHint=v;this.drawPanel();});
    else if (this.panel === 'system') this.drawSystem();
    else if (this.panel === 'map') this.drawMapPanel();
    else if (this.panel === 'draw') {
      this.text(28,26,t('shop.pray')+'    '+t('shop.ess',{n:session().core.state.loot.essence}),'#ffda8b',10);
      const loot=session().core.state.loot;
      this.text(28,43,loc('Guaranteed within','保底剩余','確定まで')+'    '+rarityWord('epic')+'+  '+(10-(loot.epicMisses??0))+' / 10    '+rarityWord('legendary')+'  '+(50-(loot.legendMisses??0))+' / 50','#ffda8b');
      drawMarket(this.panelKit(),'prayer',this.market);
    } else if (this.panel==='merchant' || this.panel==='board') drawTown(this.panelKit(),this.panel,this.smith);
    else if (this.panel === 'finale') drawFinaleChoice(this.panelKit(), (e) => this.pickEnding(e));
    else if (this.panel === 'tower') drawTowerChoice(this.panelKit(), (m) => this.pickTower(m), () => this.openClimbBoard(null));
    else if (this.panel === 'climb' && this.climb) drawClimbBoard(this.panelKit(), this.climb);
    else this.drawAnvil();
    const close = this.button(VIEW_W - 60, 26, t('ui.close'), () => this.toggle(this.panel));
    // The longer Chinese and Japanese label slides left so it stays on the screen.
    if (close.x + close.width > VIEW_W - 28) close.setX(VIEW_W - 28 - close.width);
    this.panelLayer.add(close);
  }

  /** The tower door's choice: close the panel and start that climb. */
  private pickEnding(ending: Ending): void {
    if (this.panel !== 'finale') return;
    this.toggle('finale');
    (this.scene.get('finale') as unknown as { chooseEnding(e: Ending): void }).chooseEnding(ending);
  }

  private pickTower(mode: TowerMode): void {
    if (this.panel !== 'tower') return;
    this.toggle('tower');
    const world = this.scene.get('world') as unknown as { enterTower(): void; enterWeekly(): void };
    if (mode === 'weekly') {
      const week = weekId(Date.now());
      session().note(t('weekly.start', { n: weekNumber(week) }));
      world.enterWeekly();
    } else world.enterTower();
  }

  /**
   * Open the weekly board: from the tower door (no result) or after a Weekly Climb (posting it first
   * when it is a new week best). Reads once; "Loading…" falls back to the offline line after 10 s.
   * Public for the e2e test.
   */
  openClimbBoard(result: ClimbResult | null): void {
    if (this.panel === 'tower') this.toggle('tower');
    if (this.panel !== 'none') return;
    // A run that began before the Monday reset is not scored: show this week's board instead.
    const week = result && !result.stale ? result.week : weekId(Date.now());
    const token = ++this.climbToken;
    this.climb = { week, status: 'loading', view: null, result, posted: null };
    this.toggle('climb');
    const update = (patch: Partial<ClimbBoardState>) => {
      if (token !== this.climbToken || !this.climb) return;
      Object.assign(this.climb, patch);
      if (this.panel === 'climb') this.drawPanel();
    };
    const showName = readBoardName(session().saveStore);
    const work = (async (): Promise<BoardView> => {
      const host = await connectBoard();
      if (result?.improved) update({ posted: await submitClimb(host, result, showName) });
      return loadBoard(host, week);
    })();
    const limit = new Promise<BoardView>((r) => setTimeout(() => r({ status: 'offline' }), 10_000));
    void Promise.race([work, limit]).catch((): BoardView => ({ status: 'offline' }))
      .then((view) => update({ status: view.status, view }));
  }

  /** Open the class path panel: the first choice (from the update loop) or a paid change (from Status). Public for the e2e test. */
  openCalling(change: boolean): void {
    if (this.panel !== 'none' && !(change && this.panel === 'system')) return;
    const play = playScene();
    if (!play) return;
    this.callingChange = change;
    this.panel = 'class';
    this.choiceReady = this.time.now + 300;
    for (const c of this.pads) if (c.input) c.input.enabled = false;
    play.uiOpen = true;
    play.pauseForChoice(true);
    this.drawPanel();
    sfx('panelOpen');
  }

  private closeCalling(): void {
    if (this.panel !== 'class') return;
    this.panel = 'none';
    this.callingChange = false;
    for (const c of this.pads) if (c.input) c.input.enabled = true;
    const play = playScene();
    if (play) {
      play.uiOpen = false;
      play.pauseForChoice(false);
    }
    this.drawPanel();
    sfx('panelClose');
  }

  private pickCalling(c: Calling): void {
    if (this.panel !== 'class' || this.time.now < this.choiceReady) return;
    const s = session();
    if (!s.run(s.core.chooseCalling(c)).ok) {
      this.drawPanel();
      return;
    }
    s.note(t('class.chosen', { name: callingName(c) }));
    sfx('skillNew');
    s.save();
    this.closeCalling();
  }

  private pickSkill(index: number): void {
    if (this.panel !== 'choice' || this.time.now < this.choiceReady) return;
    const s = session();
    const selected=s.core.skillOffers()[index];
    if (!s.run(s.core.chooseSkill(index)).ok) return;
    if(selected?.action==='Passive'){
      const [name,bonus]=trait(selected.name,selected.level);
      s.note(name+' Lv '+selected.level+' • '+bonus);
      sfx('skillNew');
    }
    s.save();
    if (s.core.state.player.pendingSkills) {
      this.choiceReady = this.time.now + 350;
      this.drawPanel();
      return;
    }
    this.panel = 'none';
    for (const c of this.pads) if (c.input) c.input.enabled = true;
    const play = playScene();
    if (play) {
      play.uiOpen = false;
      play.pauseForChoice(false);
    }
    this.drawPanel();
  }

  private drawChoice(): void {
    const core = session().core;
    const p = core.state.player;
    const level = p.level - (p.pendingSkills ?? 1) + 1;
    const local = (en:string, zh:string, ja:string) => ({en,zh,ja})[getLang()];
    const label = (x:number,y:number,str:string,color:string,width=130,size=9) => {
      const txt = this.text(x,y,str,color,size).setOrigin(0.5);
      if (txt.width > width) txt.setScale(width/txt.width,1);
    };
    this.panelLayer.add(this.add.rectangle(240,135,480,270,0x070e20,0.91).setInteractive());
    label(240,35,'Lv '+level+'   /   '+local('Choose one skill','选择一个技能','スキルを１つ選択'),'#ffdc91',390,13);
    const attack = core.derivedStats().attack;
    core.skillOffers().forEach((sk,i) => {
      const x = 94 + i*146;
      const col = sk.action==='Passive'?0xffce7a:{Stone:0xffbf75,Frost:0x96eaff,Tide:0x62e8bb,Shadow:0xc9a0ff,none:0xffffff}[sk.element];
      const ink = '#' + col.toString(16);
      const card = this.add.rectangle(x,136,138,164,0x14253c).setStrokeStyle(1,col)
        .setInteractive({useHandCursor:true})
        .on('pointerover',()=>card.setFillStyle(0x243b54))
        .on('pointerout',()=>card.setFillStyle(0x14253c))
        .on('pointerdown',()=>this.pickSkill(i));
      this.panelLayer.add(card);
      if(!touch.active)label(x-56,66,choiceKey(i),ink,20,9);
      const g = this.add.graphics();
      this.panelLayer.add(g);
      g.fillStyle(col,0.13).fillCircle(x,79,19).lineStyle(1,col).strokeCircle(x,79,16);
      g.lineStyle(2,col);
      if(sk.action==='Passive'){
        g.strokeTriangle(x,67,x-10,84,x+10,84).fillStyle(col).fillCircle(x,78,3);
        const [name,effect]=trait(sk.name,sk.level);
        label(x,108,name!,ink);
        label(x,124,local('PASSIVE','被动技能','パッシブ'),'#95e8cd');
        label(x,138,local('Always active','自动生效','常時発動'),'#ecf4ff');
        label(x,155,effect!,ink);
        label(x,173,'Lv '+sk.level+' / 5','#aee7c6');
        g.fillStyle(col,.18).fillRect(x-61,188,122,22);
        label(x,199,sk.level===1?local('Learn','学习','習得'):local('Upgrade','升级','強化'),ink,110,10);
        return;
      }
      switch (sk.action) {
        case 'Strike': g.lineBetween(x-8,87,x+8,71).lineBetween(x-8,79,x,87); break;
        case 'Dash': for(const dx of [-7,0]) g.lineBetween(x+dx,72,x+dx+7,79).lineBetween(x+dx+7,79,x+dx,86); break;
        case 'Aura': g.strokeCircle(x,79,9).fillStyle(col).fillCircle(x,79,3); break;
        case 'Trap': g.strokeTriangle(x-9,86,x,70,x+9,86).lineBetween(x,78,x,83); break;
        case 'Burst': for(let j=0;j<8;j++) g.lineBetween(x,79,x+10*Math.cos(j*Math.PI/4),79+10*Math.sin(j*Math.PI/4)); break;
        default: {
          const weapon = SKILL_WEAPON[sk.action];
          if (weapon) this.panelLayer.add(this.icon(x, 79, gearIcon(`copper_${weapon}`)));
        }
      }
      const plan = castPlan(sk,attack);
      const description = t(`move.${sk.action}` as MsgKey);
      const effect = {Stone:local('Power +25%','威力 +25%','威力 +25%'),Frost:local('Slow 2s','减速 2秒','減速 2秒'),
        Tide:local('Knockback','击退','ノックバック'),Shadow:local('Ambush ×1.5','偷袭 ×1.5','奇襲 ×1.5'),none:''}[sk.element];
      label(x,108,nameText(sk.name),ink);
      label(x,123,description,'#ecf4ff');
      label(x,137,effect+(plan.durationMs ? '  /  '+plan.durationMs/1000+'s' : plan.chain ? local(' + Chain',' + 连锁',' + 連鎖') : ''),ink);
      label(x,155,local('DMG ','伤害 ','威力 ')+plan.damage+'   '+local('CD ','冷却 ','再使用 ')+Number((plan.cooldownMs/1000).toFixed(2))+'s','#ffdf98');
      label(x,173,sk.id ? 'Lv '+(sk.level-1)+' → '+sk.level : local('NEW','新技能','新規')+'  Lv 1','#aee7c6');
      g.fillStyle(col,0.18).fillRect(x-61,188,122,22);
      label(x,199,sk.id ? local('Upgrade','升级','強化') : local('Learn','学习','習得'),ink,110,10);
    });
    label(240,232,local(`Free slots fill automatically. Change keys in ${promptKey('system')} > Status.`,`自动装备到空位，可在 ${promptKey('system')} > 状态 中更换。`,`空き枠に自動装備。${promptKey('system')} で付け替え可能。`),'#bfcee0',430);
  }

  private openDeath(info: DeathInfo): void {
    this.death = info;
    this.deathPick = 0;
    this.panel = 'death';
    this.selectedTome = null;
    for (const c of this.pads) if (c.input) c.input.enabled = false;
    const play = playScene();
    if (play) play.uiOpen = true;
    this.drawPanel();
  }

  private moveDeathPick(dir: number): void {
    if (this.panel !== 'death' || !this.death) return;
    const n = Math.max(1, this.death.choices.length);
    this.deathPick = (this.deathPick + dir + n) % n;
    this.drawPanel();
  }

  private chooseShrine(i: number): void {
    if (this.panel !== 'death' || !this.death) return;
    const choice = this.death.choices[i];
    if (!choice && i > 0) return; // that number is not on the list
    this.death = null;
    this.panel = 'none';
    for (const c of this.pads) if (c.input) c.input.enabled = true;
    const play = playScene();
    if (play) {
      play.uiOpen = false;
      play.respawn(choice?.id ?? '');
    }
    this.drawPanel();
  }

  /** YOU DIED, what did it, and the shrines to wake at. Only a choice closes it. */
  private drawDeath(): void {
    const info = this.death;
    if (!info) return;
    // Covers the screen and swallows taps meant for what is underneath.
    this.panelLayer.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x05040a, 0.82).setOrigin(0).setInteractive());
    this.panelLayer.add(this.add.text(VIEW_W / 2, 50, t('death.title'), { ...font(24), color: '#d04040' }).setOrigin(0.5));
    const lines = [info.cause ? t('death.by', { cause: info.cause }) : t('death.fell')];
    if (info.lootLost) lines.push(t('death.lootLost'));
    this.panelLayer.add(this.add.text(VIEW_W / 2, 74, lines.join('\n'), { ...font(), color: '#c8b8b8', align: 'center' }).setOrigin(0.5, 0));
    this.panelLayer.add(this.add.text(VIEW_W / 2, 108, t('death.wake'), { ...font(), color: '#7de5da' }).setOrigin(0.5, 0));
    const choices = info.choices.length > 0 ? info.choices : [{ id: '', name: t('death.wakeUp') }];
    choices.slice(0, 9).forEach((c, i) => {
      const sel = i === this.deathPick;
      const nearest = i === 0 && choices.length > 1 ? t('death.nearest') : '';
      const row = this.add.text(VIEW_W / 2 - 70, 124 + i * 14, `${sel ? '>' : ' '} [${i + 1}] ${shrineName(c.id, c.name)}${nearest}`,
        { ...font(10), color: sel ? '#ffe08a' : '#e8f5e0' })
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.chooseShrine(i));
      this.panelLayer.add(row);
    });
    const hint = t(lastInput() === 'pad' ? 'death.hintPad' : touch.active ? 'death.hintTouch' : 'death.hintKeys');
    this.panelLayer.add(this.add.text(VIEW_W / 2, VIEW_H - 28, hint, { ...font(), color: '#a3b7cb' }).setOrigin(0.5));
  }

  private text(x: number, y: number, s: string, color = '#e8f5e0', size = 9): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, s, { ...font(size), color });
    this.panelLayer.add(t);
    return t;
  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, label, { ...font(), color: '#ffe08a' }).setInteractive({ useHandCursor: true });
    t.on('pointerover', () => t.setColor('#ffffff')).on('pointerout', () => t.setColor('#ffe08a'));
    t.on('pointerdown', () => {
      sfx('click');
      onClick();
    });
    return t;
  }

  /** Show a System panel tab. Public for the e2e test. */
  showSystemTab(tab: SystemTab): void {
    this.systemTab = tab;
    this.gearState.selected = null;
    this.shadesState.confirm = null;
    if (this.panel === 'system') this.drawPanel();
  }

  private drawSystem(): void {
    const title = this.text(28, 26, t('sys.title'), '#7de5da');
    const tabs: [SystemTab, string][] = [['status', t('sys.tabStatus')], ['gear', t('sys.tabGear')],['souls',loc('Souls','灵魂','魂')],['shades',t('sys.tabShades')],['fusion',loc('Fusion','融合','合成')],['passive',loc('Passive','被动','パッシブ')],['achievements',loc('Achievements','成就','実績')],['codex',t('sys.tabCodex')]];
    // Spaced by measured width (Chinese and Japanese characters are wider than Latin ones), closer
    // together when the row would run into [ Close ].
    const measure = (s: string): number => { const p = this.add.text(0, 0, s, font()); const w = p.width; p.destroy(); return w; };
    const closeLeft = Math.min(VIEW_W - 60, VIEW_W - 28 - measure(t('ui.close')));
    const start = 28 + title.width + 14, room = closeLeft - 6 - start;
    // With eight tabs the bracketed labels can be too wide: then the others drop their brackets (the open tab keeps <>).
    const label = (id: SystemTab, l: string, bare: boolean): string => (id === this.systemTab ? `<${l}>` : bare ? l : `[${l}]`);
    const bare = tabs.reduce((sum, [id, l]) => sum + measure(label(id, l, false)), 0) + 3 * (tabs.length - 1) > room;
    const buttons = tabs.map(([id, l]) => this.button(0, 26, label(id, l, bare), () => this.showSystemTab(id)));
    const used = buttons.reduce((sum, b) => sum + b.width, 0);
    const gap = Math.max(3, Math.min(11, (room - used) / (buttons.length - 1)));
    let tx = start;
    tabs.forEach(([id], i) => {
      const tab = buttons[i]!.setX(Math.round(tx));
      if (id === this.systemTab) this.panelLayer.add(this.add.rectangle(tab.x, 36, tab.width, 1, 0xffcf77).setOrigin(0));
      this.panelLayer.add(tab);
      tx += tab.width + gap;
    });
    if (this.systemTab === 'gear') new GearTab(this.panelKit(), session(), this.gearState).draw();
    else if (this.systemTab === 'achievements') drawAchievementsTab(this.panelKit(), this.achState);
    else if (this.systemTab === 'codex') drawCodexTab(this.panelKit(), this.codexState);
    else if (this.systemTab === 'shades') drawShadesTab(this.panelKit(), this.shadesState);
    else if(this.systemTab==='fusion' || this.systemTab==='souls')awakeningPanel(this.panelKit(),this.systemTab==='fusion');
    else if(this.systemTab==='passive'){
      this.text(34,48,loc('Always active • No hotkey required','自动生效 • 无需快捷键','常時発動 • キー設定不要'),'#8fe3ce');
      PASSIVES.forEach((id,i)=>{
        const rank=session().core.state.player.passives?.[id]??0;
        const [name,effect]=trait(id,rank||1);
        const y=68+i*36;
        this.panelLayer.add(this.add.rectangle(31,y,418,30,0x203350).setOrigin(0));
        this.text(42,y+9,name!,rank?'#ffce82':'#abc0d7',10);
        this.text(156,y+9,(rank?'':loc('Next ','下级 ','次 '))+effect,'#c9ebff');
        for(let j=0;j<5;j++)this.panelLayer.add(this.add.rectangle(356+j*18,y+15,12,7,j<rank?0xf6c674:0x10182d));
      });
    }
    else this.drawStatus();
  }

  /** Helpers the Gear tab draws with. */
  private panelKit(): PanelKit {
    return {
      scene: this,
      layer: this.panelLayer,
      text: (x, y, s, color, size) => this.text(x, y, s, color, size),
      button: (x, y, label, onClick) => {
        const b = this.button(x, y, label, onClick);
        this.panelLayer.add(b);
        return b;
      },
      style: (size = 9) => font(size),
      redraw: () => this.drawPanel(),
    };
  }

  private drawStatus(): void {
    const s = session();
    const st = s.core.state;
    const p = st.player;
    let y = 42;
    const header = this.text(28, y, t('sys.header', { level: p.level, rank: p.rank, points: p.statPoints }), '#7de5da');
    // A badge in the rank's colour.
    this.panelLayer.add(this.add.rectangle(header.x + header.width + 6, y + 1, 5, 9, RANK_COLORS[p.rank]).setOrigin(0));
    y += 14;
    for (const stat of STATS) {
      this.text(28, y, t(`stat.${stat}`));
      this.text(110, y, String(p.stats[stat]));
      if (p.statPoints > 0) this.panelLayer.add(this.button(140, y, '[+]', () => { s.run(s.core.allocateStat(stat)); this.drawPanel(); }));
      y += 12;
    }
    y += 4;
    this.text(28, y, t('sys.mastery'), '#7de5da');
    y += 12;
    for (const [act, m] of Object.entries(p.masteries)) {
      this.text(28, y, activityName(act));
      this.text(110, y, String(m.level));
      y += 11;
    }
    y += 3;
    // The class path: its icon and name, and a paid change.
    const calling = p.calling;
    if (calling) {
      const g = this.add.graphics();
      this.panelLayer.add(g);
      drawCallingIcon(g, calling, 34, y + 5, 0.55);
      const line = this.text(44, y, t('class.status', { name: callingName(calling) }), '#' + CALLING_COLORS[calling].toString(16).padStart(6, '0'));
      this.panelLayer.add(this.button(48 + line.width, y, t('class.change'), () => this.openCalling(true)));
    } else this.text(28, y, t('class.none'), '#a3b7cb', 8);
    y += 14;
    // Sound, display, language and keys live in Settings.
    this.panelLayer.add(this.button(28, y, t('opt.open'), () => this.openSettings()));
    if (tutorialOff(st)) this.text(28, y + 14, t('sys.tutorialOff'), '#a3b7cb', 8).setWordWrapWidth(165, true);

    const rx = 200;
    let ry = 56;
    const bosses = this.statusList === 'bosses';
    const listHead = this.text(rx, 42, bosses ? t('sys.bosses') : t('sys.skills'), '#7de5da');
    this.panelLayer.add(this.button(rx + listHead.width + 10, 42, `[${bosses ? t('sys.tabSkills') : t('sys.bosses')}]`, () => {
      this.statusList = bosses ? 'skills' : 'bosses';
      this.drawPanel();
    }));
    if (bosses) this.drawBossList(rx, ry);
    else this.drawSkillList(rx, ry);
    this.drawStatusFooter();
  }

  /** The Bosses list: kills and fastest time for each boss defeated. */
  private drawBossList(rx: number, ry: number): void {
    const record = session().core.state.bossRecord;
    const met = BOSS_IDS.filter(id => record[id]);
    const best = session().core.state.towerBest ?? 0;
    if (best > 0) {
      this.text(rx, ry, t('tower.best', { n: best }), '#ffe394');
      ry += 12;
    }
    if (!met.length) this.text(rx, ry, t('sys.noBosses'), '#a3b7cb');
    for (const id of met) {
      const e = record[id]!;
      this.panelLayer.add(this.icon(rx + 4, ry + 5, materialIcon(trophyId(id)), 0.6));
      this.text(rx + 12, ry, t('sys.bossRow', { name: monsterName(id, bossName(id)), kills: e.kills, time: formatFightTime(e.bestMs) }), '#e8f5e0');
      ry += 11;
    }
  }

  private drawSkillList(rx: number, y: number): void {
    const s = session();
    const st = s.core.state;
    let ry = y;
    if (st.skills.length === 0) {
      this.text(rx, ry, t('sys.noSkills'), '#a3b7cb');
      ry += 11;
    }
    const pages = Math.max(1, Math.ceil(st.skills.length/8));
    this.skillPage = Math.min(this.skillPage,pages-1);
    for (const sk of st.skills.slice(this.skillPage*8, this.skillPage*8+8)) {
      const slot = st.hotkeys.indexOf(sk.id);
      const weapon = SKILL_WEAPON[sk.action];
      if (weapon) this.panelLayer.add(this.icon(rx + 4, ry + 5, gearIcon(`copper_${weapon}`), 0.6));
      const row = this.text(rx + 10, ry, t('sys.skillRow', { name: [...nameText(sk.name)].slice(0, 22).join(''), level: sk.level }), slot >= 0 ? '#e8f5e0' : '#a8b8c8');
      this.skillTipOn(row, sk);
      for (let i = 0; i < BALANCE.hotkeySlots; i++) {
        this.panelLayer.add(this.button(rx + 172 + i * 16, ry, i === slot ? `(${i + 1})` : `[${i + 1}]`, () => {
          s.run(s.core.setHotkey(i, sk.id));
          this.drawPanel();
        }));
      }
      ry += 11;
    }
    if (st.skills.length > 8) {
      this.panelLayer.add(this.button(rx,ry,'[ < ]',()=>{this.skillPage=(this.skillPage+pages-1)%pages; this.drawPanel();}));
      this.text(rx+36,ry,(this.skillPage+1)+' / '+pages);
      this.panelLayer.add(this.button(rx+82,ry,'[ > ]',()=>{this.skillPage=(this.skillPage+1)%pages; this.drawPanel();}));
      ry += 11;
    }
    this.text(rx, Math.max(ry + 8, 160), t('sys.loot', { tomes: st.inventory.tomes.length, essence: st.loot.essence, pity: st.loot.pity, limit: BALANCE.pityLimit }), '#a3b7cb');
  }

  private drawStatusFooter(): void {
    const s = session();
    this.text(VIEW_W - 28, VIEW_H - 74, t(cloudOn() ? 'sys.cloudOn' : 'sys.cloudOff'), '#a3b7cb', 8).setOrigin(1, 0);
    this.panelLayer.add(this.button(VIEW_W - 28, VIEW_H - 62, t('sys.saveData'), () => this.openSaveData()).setOrigin(1, 0));
    if (this.aiAvailable) {
      const on = readAiOn(s.saveStore);
      this.panelLayer.add(this.button(VIEW_W - 28, VIEW_H - 86, t('sys.ai', { state: t(on ? 'sys.aiOn' : 'sys.aiOff') }), () => {
        writeAiOn(s.saveStore, !on);
        this.drawPanel();
      }).setOrigin(1, 0));
    }
    this.panelLayer.add(this.button(VIEW_W - 28, VIEW_H - 50, t('ui.language', { name: LANG_NAMES[getLang()] }), () => this.cycleLang()).setOrigin(1, 0));
  }

  /** Hover (or tap) a skill row to see what it does and, for an AI-named skill, why it was earned. */
  private skillTipOn(row: Phaser.GameObjects.Text, sk: Skill): void {
    let tip: Phaser.GameObjects.Text | null = null;
    const hide = () => { tip?.destroy(); tip = null; };
    const show = () => {
      if (tip) return;
      const lines = [sk.description ?? t(`move.${sk.action}` as MsgKey)];
      if (sk.why) lines.push(t('sys.skillWhy', { why: sk.why }));
      // Claude's text is plain Phaser text: never markup.
      tip = this.add.text(row.x, row.y + 11, lines.join('\n'), {
        ...font(8), color: '#e8f5e0', backgroundColor: '#0c1424', padding: { x: 3, y: 2 },
        wordWrap: { width: 230, useAdvancedWrap: true },
      }).setDepth(30);
      this.panelLayer.add(tip);
    };
    row.setInteractive({ useHandCursor: true })
      .on('pointerover', show).on('pointerout', hide)
      .on('pointerdown', () => (tip ? hide() : show()));
  }

  /** Text of the skill tooltip shown now, or null. For the e2e test. */
  skillTipText(): string | null {
    const tip = this.panelLayer.list.find((o) => o instanceof Phaser.GameObjects.Text && o.depth === 30) as Phaser.GameObjects.Text | undefined;
    return tip?.text ?? null;
  }

  private openSaveData(): void {
    const s = session();
    const kb = this.game.input.keyboard;
    // Phaser captures game keys (WASD, E, Space...) on the page; let the dialog's text boxes have them.
    if (kb) kb.enabled = false;
    openSaveDialog({
      exportText: () => exportSave(s.core.snapshot()),
      importText: (text) => {
        if (s.core.state.world.activeGate) return t('save.leaveGate');
        const r = importSave(text);
        if (!r.ok) return translateRefusal(r.reason);
        restartWith(this.game, r.value, r.notices);
        return null;
      },
      onClose: () => { if (kb) kb.enabled = true; },
    });
  }

  private openAnvilTab(id: AnvilTab): void {
    this.market.index = 0;
    this.smith.confirm=undefined;
    this.anvilTab = id;
    this.selectedTome = null;
    this.drawPanel();
  }

  private drawAnvil(): void {
    const st = session().core.state;
    this.text(28, 28, t('anvil.header', { level: st.player.masteries.smithing.level, essence: st.loot.essence }), '#7de5da');
    const tabs: [AnvilTab, string][] = [['craft', t('anvil.tabCraft')], ['tomes', t('anvil.tabTomes')], ['equipment', t('shop.equipment')], ['shop', t('shop.tomes')], ['upgrade',t('v.upgrade')], ['sets', t('anvil.tabSets')]];
    let tx = 28;
    for (const [id, label] of tabs) {
      const tab = this.button(tx, 42, id === this.anvilTab ? `<${label}>` : `[${label}]`, () => this.openAnvilTab(id));
      this.panelLayer.add(tab);
      tx += tab.width + 11; // by measured width: Chinese and Japanese characters are wider than Latin ones
    }
    if (this.anvilTab === 'craft') this.drawCraft();
    else if (this.anvilTab === 'sets') this.drawSets();
    else if (this.anvilTab === 'tomes') this.drawTomes();
    else if (this.anvilTab==='upgrade') drawTown(this.panelKit(),'upgrade',this.smith);
    else drawMarket(this.panelKit(), this.anvilTab, this.market);
  }

  private drawCraft(): void {
    const s = session();
    const { gearBases } = s.core.data;
    // Boss set pieces have their own tab; they come last, so indices here do not move.
    const recipes = s.core.data.recipes.filter(r => !gearBases.find(b => b.id === r.gearBaseId)?.set);
    const { player } = s.core.state;
    const smithing = player.masteries.smithing.level;
    const selected = recipes[this.recipeIndex] ?? recipes[0]!;
    // One page per metal: everything together does not fit.
    const metalOf = (r: RecipeDef): 1 | 2 | 3 => gearBases.find(b => b.id === r.gearBaseId)?.tier ?? 1;
    const page = metalOf(selected);
    let mx = 28;
    for (const metal of [1, 2, 3] as const) {
      const label = t(`anvil.metal${metal}`);
      const b = this.button(mx, 59, metal === page ? `<${label}>` : `[${label}]`, () => {
        this.recipeIndex = recipes.findIndex(r => metalOf(r) === metal);
        this.drawPanel();
      });
      this.panelLayer.add(b);
      mx += b.width + 9;
    }
    const shown = recipes.filter(r => metalOf(r) === page);
    const rows = Math.ceil(shown.length / 2);
    shown.forEach((r, n) => {
      const i = recipes.indexOf(r);
      const x = 28 + Math.floor(n / rows) * 112;
      const y = 77 + (n % rows) * 19;
      const active = selected === r;
      const locked = smithing < r.masteryRequired;
      const base = gearBases.find(b => b.id === r.gearBaseId);
      const name = base ? nameText(base.name) : materialName(r.output!.material) + ' ×' + r.output!.qty;
      const row = this.add.rectangle(x, y, 109, 16, active ? 0x385269 : 0x192941)
        .setOrigin(0).setInteractive({ useHandCursor: true });
      if (active) row.setStrokeStyle(1, 0xf6c274);
      row.on('pointerdown', () => { this.recipeIndex = i; sfx('click'); this.drawPanel(); })
        .on('pointerover', () => row.setFillStyle(0x39546c))
        .on('pointerout', () => row.setFillStyle(active ? 0x385269 : 0x192941));
      this.panelLayer.add([row, this.icon(x+9, y+8, recipeIcon(r))]);
      const label = this.text(x+19, y+3, name, active ? '#ffdc90' : locked ? '#a3b7cb' : '#ecf6ff');
      if (label.width > 87) label.setScale(87/label.width, 1);
    });
    this.drawRecipe(selected);
  }

  /** The boss sets of bosses met so far: a row per set, with its four pieces to pick from. */
  private drawSets(): void {
    const s = session();
    const { gearBases, recipes } = s.core.data;
    const st = s.core.state;
    const known = BOSS_SETS.filter(set => st.bossRecord[set.id] || (st.inventory.materials[trophyId(set.id)] ?? 0) > 0);
    if (!known.length) {
      this.text(28, 62, t('anvil.noSets'), '#a3b7cb');
      return;
    }
    const all = recipes.filter(r => gearBases.find(b => b.id === r.gearBaseId)?.set);
    const selected = all.find(r => r.id === this.setRecipe && known.some(k => r.id.startsWith(k.id + '_')))
      ?? all.find(r => r.id.startsWith(known[0]!.id + '_'))!;
    known.forEach((set, i) => {
      const y = 58 + i * 15;
      const trophy = trophyId(set.id);
      this.panelLayer.add(this.add.rectangle(28, y, 222, 14, 0x192941).setOrigin(0));
      this.panelLayer.add(this.icon(36, y + 7, materialIcon(trophy), 0.8));
      const label = this.text(46, y + 2, `${nameText(set.name)}  ${st.inventory.materials[trophy] ?? 0}`, '#ecf6ff', 8);
      if (label.width > 100) label.setScale(100 / label.width, 1);
      gearBases.filter(b => b.set === set.id).forEach((b, j) => {
        const x = 160 + j * 22;
        const on = selected.gearBaseId === b.id;
        const cell = this.add.rectangle(x, y, 20, 14, on ? 0x385269 : 0x22344c).setOrigin(0)
          .setStrokeStyle(1, on ? 0xf6c274 : 0x3a4656).setInteractive({ useHandCursor: true });
        cell.on('pointerdown', () => { this.setRecipe = b.id; sfx('click'); this.drawPanel(); });
        this.panelLayer.add([cell, this.icon(x + 10, y + 7, gearIcon(b.id), 0.8)]);
      });
    });
    this.drawRecipe(selected);
  }

  /** The right side of the craft tabs: the chosen recipe, what it needs, and the craft button. */
  private drawRecipe(selected: RecipeDef): void {
    const s = session();
    const { gearBases } = s.core.data;
    const { player, inventory } = s.core.state;
    const smithing = player.masteries.smithing.level;
    const base = gearBases.find(b => b.id === selected.gearBaseId);
    const name = base ? nameText(base.name) : materialName(selected.output!.material) + ' ×' + selected.output!.qty;
    const locked = smithing < selected.masteryRequired;
    const ready = !locked && Object.entries(selected.materials).every(([id,n]) => (inventory.materials[id] ?? 0) >= n);
    const frame = this.add.graphics();
    this.panelLayer.add(frame);
    frame.fillStyle(0x192941).fillRect(256,58,196,152);
    frame.lineStyle(1,0x516d87).strokeRect(256,58,196,152);
    frame.fillStyle(0x233c56).fillRect(259,61,190,78);
    frame.fillStyle(0x15273d).fillCircle(299,100,37);
    frame.lineStyle(1,0x95764f).strokeCircle(299,100,36);
    this.panelLayer.add(this.icon(299,100,recipeIcon(selected),5));
    const title = this.text(340,68,name,'#ffda8b',10);
    if (title.width > 108) title.setScale(108/title.width, 1);
    if (base) {
      this.text(340,84,gearTypeWord(base.id)+' / '+t('shop.tier',{n:base.tier}),'#abc9dc');
      const stat = base.attack ? t('gear.atk',{n:base.attack}) : base.defense ? t('gear.def',{n:base.defense}) : t(`slot.${base.slot}`);
      this.text(340,99,stat,'#77e3cd',11);
    }
    this.text(340,119,t('anvil.needLevel',{level:selected.masteryRequired}),locked ? '#ff9b90' : '#bcd3df');
    const feature = base?.set ? t('anvil.setNeed') : base?.weapon ? t(`shop.${base.weapon}`) : base?.slot === 'armor' ? t('shop.armor')
      : base?.slot === 'tool' ? t('shop.tool') : t('craft.ammo');
    this.text(354,143,feature,'#e3f0ff').setOrigin(0.5,0);
    const needs = Object.entries(selected.materials);
    const step = needs.length > 2 ? 64 : 95;
    needs.forEach(([id,need],i)=>{
      const x = 262+i*step;
      const have = inventory.materials[id] ?? 0;
      this.panelLayer.add(this.icon(x+8,167,materialIcon(id)));
      const label = this.text(x+17,163,materialName(id)+' '+have+'/'+need,have>=need ? '#8ce5c4' : '#ffa69c',8);
      if (label.width > step-19) label.setScale((step-19)/label.width, 1);
    });
    const craft = this.add.rectangle(354,193,176,20,ready ? 0x24675e : 0x33374e)
      .setStrokeStyle(1,ready ? 0x7ae5c9 : 0x907879).setInteractive({useHandCursor:true});
    this.panelLayer.add(craft);
    this.text(354,188,t('anvil.tabCraft')+'  /  +'+selected.xp+' XP',ready ? '#ffe5a3' : '#e2bec0').setOrigin(0.5,0);
    craft.on('pointerdown',()=>{
      if (s.run(s.core.craft(selected.id)).ok) sfx('craft');
      this.drawPanel();
    });
  }

  private icon(x: number, y: number, icon: Icon, scale = 1): Phaser.GameObjects.Image {
    const img = this.add.image(x, y, icon.texture, icon.frame).setScale(scale);
    if (icon.tint !== undefined) img.setTint(icon.tint);
    return img;
  }

  private bookPage=0;
  private targetPage=0;
  private drawTomes(): void {
    const s = session();
    const st = s.core.state;
    const tomes = st.inventory.tomes;
    this.text(28, 60, t('anvil.yourTomes'), '#7de5da');
    if (tomes.length === 0) this.text(28, 72, t('anvil.noTomes'), '#a3b7cb');
    const pager=(x:number,page:number,total:number,set:(n:number)=>void)=>{
      if(total<=1)return;
      this.panelLayer.add(this.button(x,193,'[<]',()=>{set((page+total-1)%total);this.drawPanel();}));
      this.text(x+36,193,(page+1)+' / '+total,'#ffda87');
      this.panelLayer.add(this.button(x+104,193,'[>]',()=>{set((page+1)%total);this.drawPanel();}));
    };
    const pages=Math.ceil(tomes.length/10);
    this.bookPage=Math.max(0,Math.min(this.bookPage,pages-1));
    pager(28,this.bookPage,pages,n=>{this.bookPage=n;this.selectedTome=null;});
    tomes.slice(this.bookPage*10,this.bookPage*10+10).forEach((tome, i) => {
      const y = 72 + i * 11;
      const sel = tome.id === this.selectedTome;
      this.panelLayer.add(this.button(28, y, `${sel ? '>' : ' '} ${tomeLabel(tome)}`, () => {
        this.selectedTome = sel ? null : tome.id;
        this.drawPanel();
      }));
      this.panelLayer.add(this.button(130, y, t('anvil.salvage', { n: BALANCE.essencePerTier[tome.tier - 1]! }), () => {
        const r = s.run(s.core.salvageTome(tome.id));
        if (r.ok) s.note(t('note.salvaged', { tome: tomeLabel(tome), n: r.value }));
        if (this.selectedTome === tome.id) this.selectedTome = null;
        this.drawPanel();
      }));
    });


    const sel = tomes.find((x) => x.id === this.selectedTome);
    const rx = 240;
    if (!sel) {
      this.text(rx, 60, t('anvil.pickTome'), '#a3b7cb');
      return;
    }
    this.text(rx, 60, t('anvil.applyTo', { tome: tomeLabel(sel) }), '#7de5da');
    const targets=Math.ceil(st.inventory.gear.length/8);
    this.targetPage=Math.max(0,Math.min(this.targetPage,targets-1));
    pager(rx,this.targetPage,targets,n=>this.targetPage=n);
    const gear = st.inventory.gear.slice(this.targetPage*8,this.targetPage*8+8);
    if (gear.length === 0) this.text(rx, 72, t('anvil.noGear'), '#a3b7cb');
    gear.forEach((g, i) => {
      const used = g.affixes.length;
      this.panelLayer.add(this.button(rx, 72 + i * 11, t('anvil.apply', { name: nameText(g.name), used, total: used + freeSlots(g) }), () => {
        const r = s.run(s.core.applyTome(g.id, sel.id));
        if (r.ok) {
          sfx('enchant');
          s.note(t('note.applied', { tome: tomeLabel(sel), gear: nameText(g.name) }));
          this.selectedTome = null;
        }
        this.drawPanel();
      }));
    });
    const twin = tomes.find((x) => x.id !== sel.id && x.affixId === sel.affixId && x.tier === sel.tier);
    const cy = 72 + Math.max(1, gear.length) * 11 + 8;
    if (twin) {
      this.panelLayer.add(this.button(rx, cy, t('anvil.combine', { tome: tomeLabel(sel) }), () => {
        const r = s.run(s.core.combineTomes(sel.id, twin.id));
        if (r.ok) sfx('enchant');
        if (r.ok) s.note(t('note.combined', { tome: tomeLabel(r.value) }));
        this.selectedTome = r.ok ? r.value.id : null;
        this.drawPanel();
      }));
    } else {
      this.text(rx, cy, t('anvil.needTwin'), '#a3b7cb');
    }
  }

  /** On-screen stick and buttons, only on touch screens. Hotkey boxes are tappable too. */
  private addTouchControls(): void {
    if (!this.sys.game.device.input.touch) return;
    touch.active = true;
    const baseX = 60;
    const baseY = VIEW_H - 60;
    const base = this.add.circle(baseX, baseY, 34, 0xffffff, 0.12).setDepth(20);
    const knob = this.add.circle(baseX, baseY, 14, 0xffffff, 0.3).setDepth(21);
    let stickId: number | null = null;
    const moveStick = (ptr: Phaser.Input.Pointer) => {
      const v = new Phaser.Math.Vector2(ptr.x - baseX, ptr.y - baseY);
      if (v.length() > 30) v.setLength(30);
      knob.setPosition(baseX + v.x, baseY + v.y);
      const dir = stickDir(v.x / 23, v.y / 23); // 8 px from the middle is the dead zone
      touch.moveX = dir.x;
      touch.moveY = dir.y;
    };
    base.setInteractive().on('pointerdown', (ptr: Phaser.Input.Pointer) => { stickId = ptr.id; moveStick(ptr); });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => { if (ptr.id === stickId) moveStick(ptr); });
    this.input.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      if (ptr.id !== stickId) return;
      stickId = null;
      knob.setPosition(baseX, baseY);
      touch.moveX = 0;
      touch.moveY = 0;
    });

    const pad = (x: number, y: number, label: string, down: () => void, up?: () => void) => {
      const c = this.add.circle(x, y, 18, 0xffffff, 0.15).setDepth(20).setInteractive();
      this.pads.push(c);
      this.add.text(x, y, label, { ...FONT, fontSize: '10px' }).setOrigin(0.5).setDepth(21);
      c.on('pointerdown', down);
      if (up) {
        c.on('pointerup', up);
        c.on('pointerout', up);
      }
    };
    pad(VIEW_W - 40, VIEW_H - 40, 'ATK', () => { touch.attackPressed = true; touch.attackHeld = true; }, () => { touch.attackHeld = false; });
    pad(VIEW_W - 84, VIEW_H - 30, 'ROLL', () => { touch.dodgePressed = true; });
    pad(VIEW_W - 50, VIEW_H - 84, 'E', () => { touch.interactPressed = true; touch.interactHeld = true; }, () => { touch.interactHeld = false; });
    pad(VIEW_W - 94, VIEW_H - 72, 'GRD', () => { touch.guardHeld = true; }, () => { touch.guardHeld = false; });
    pad(VIEW_W - 30, 104, 'SYS', () => { touch.systemPressed = true; });
    pad(VIEW_W - 72, 104, 'MAP', () => { touch.mapPressed = true; });
  }
}
