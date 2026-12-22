import { materialName } from '../data';
import type { MsgKey } from './en';
import { nameText } from './names';
import { getLang, hasKey, t, type Lang } from './index';

/**
 * The rules core writes refusals in English. Each pattern turns one back into a key; named groups
 * become the key's {placeholders}. Anchored with ^ and $, so a pattern only matches its own message.
 */
export const REFUSALS: readonly (readonly [RegExp, MsgKey])[] = [
  [/^Encounter unavailable\.$/, 'refuse.event'],
  [/^Already at full health\.$/, 'refuse.fullHp'],
  [/^Not enough health\.$/, 'refuse.lowHp'],
  [/^No rift to close\.$/, 'refuse.noRift'],
  [/^The First Gate is sealed\.$/, 'refuse.finale'],
  [/^Unknown ending\.$/, 'refuse.ending'],
  [/^Chest unavailable\.$/, 'depth.empty'],
  [/^No descent available\.$/, 'depth.stop'],
  [/^No tower floor to clear\.$/, 'tower.noClear'],
  [/^Unknown class path\.$/, 'class.unknown'],
  [/^No fallen elite to bind\.$/, 'shade.noElite'],
  [/^The shade roster is full\.$/, 'shade.rosterFull'],
  [/^Unknown shade\.$/, 'shade.unknown'],
  [/^All shade slots are in use\.$/, 'shade.slotsFull'],
  [/^Class paths open at rank C\.$/, 'class.locked'],
  [/^The road east is sealed\. Reach rank C\.$/, 'road.sealed'],
  [/^The road to the coast is sealed\. Reach rank A\.$/, 'road.sealedCoast'],
  [/^Travel outside a gate\.$/, 'road.inGate'],
  [/^Unknown region\.$/, 'road.unknown'],
  [/^You already walk that path\.$/, 'class.same'],
  [/^Change your path outside a gate\.$/, 'class.inGate'],
  [/^No stat points to spend\.$/, 'refuse.noPoints'],
  [/^Only two identical tomes \(same affix and tier\) can be combined\.$/, 'refuse.combineSame'],
  [/^Pick two different tomes\.$/, 'refuse.pickTwo'],
  [/^Save file has no version\.$/, 'refuse.saveNoVersion'],
  [/^Save file is invalid\.$/, 'refuse.saveInvalid'],
  [/^Save file is invalid: (?<detail>.+)$/s, 'refuse.saveInvalidDetail'],
  [/^Save file is missing required fields\.$/, 'refuse.saveMissing'],
  [/^Save file is not valid JSON\.$/, 'refuse.saveJson'],
  [/^That gear is not in your inventory\.$/, 'refuse.noGear'],
  [/^That is not a shrine\.$/, 'refuse.notShrine'],
  [/^That tome is not in your inventory\.$/, 'refuse.noTome'],
  [/^Tier III is the highest tier\.$/, 'refuse.maxTier'],
  [/^Unknown skill\.$/, 'refuse.unknownSkill'],
  [/^That skill name is not allowed\.$/, 'refuse.namingBad'],
  [/^That skill keeps its name\.$/, 'refuse.namingKept'],
  [/^You are already attuned to that shrine\.$/, 'refuse.attuned'],
  [/^(?<affix>.+?) cannot be applied to (?<slot>.+?) gear\.$/, 'refuse.wrongSlot'],
  [/^(?<gear>.+?) already has (?<affix>.+?) at tier (?<tier>.+?) or higher\.$/, 'refuse.hasAffix'],
  [/^(?<gear>.+?) has no free affix slot\.$/, 'refuse.noSlot'],
  [/^Hotkey slot must be between 0 and (?<max>.+?)\.$/, 'refuse.hotkeySlot'],
  [/^Need (?<cost>.+?) Essence; you have (?<have>.+?)\.$/, 'refuse.essence'],
  [/^Not enough (?<item>.+?): need (?<need>.+?), have (?<have>.+?)\.$/, 'refuse.materials'],
  [/^Requires Smithing (?<level>.+?)\.$/, 'refuse.smithing'],
  [/^Unknown affix (?<id>.+?)\.$/, 'refuse.unknownAffix'],
  [/^Unknown gate (?<id>.+?)\.$/, 'refuse.unknownGate'],
  [/^Unknown recipe (?<id>.+?)\.$/, 'refuse.unknownRecipe'],
  [/^Unknown stat (?<id>.+?)\.$/, 'refuse.unknownStat'],
  [/^Already inside a gate\.$/, 'refuse.inGate'],
  [/^The gate boss is still alive\.$/, 'refuse.bossAlive'],
  [/^Not inside a gate\.$/, 'refuse.notInGate'],
  [/^No arrows: make some at the anvil\.$/, 'refuse.noArrows'],
  [/^Nothing is equipped there\.$/, 'refuse.nothingEquipped'],
  // Save loading (written by the core outside fail())
  [/^Save version (?<v>.+?) is newer than this game \((?<target>.+?)\)\.$/, 'refuse.saveNewerVersion'],
  [/^No migration from save version (?<v>.+?)\.$/, 'refuse.saveNoMigration'],
  [/^This save was made by a newer version of the game\. Update the game to open it\. The save was copied and left untouched\.$/, 'refuse.saveNewer'],
  [/^The latest save slot was missing, so the other save was loaded\.$/, 'refuse.saveSlotMissing'],
  [/^Your latest save was damaged, so the previous save was loaded\. The damaged copy was kept\.$/, 'refuse.saveDamaged'],
  [/^No readable save was found\. The damaged copy was kept; choose whether to start a new game\.$/, 'refuse.saveNoneReadable'],
  [/^No readable save was found\. The damaged copy was kept; choose whether to start a new game\. Problems found: (?<detail>.+)$/s, 'refuse.saveNoneReadableDetail'],
  [/^Added missing progress for (?<name>.+?)\.$/, 'refuse.progressAdded'],
];

/** A refusal in the current language, or the message unchanged if it is not a known refusal. */
export function translateRefusal(message: string, lang: Lang = getLang()): string {
  for (const [re, key] of REFUSALS) {
    const m = re.exec(message);
    if (!m) continue;
    const params: Record<string, string> = { ...m.groups };
    // A gear slot is a game word, so it follows the language.
    if (params.slot !== undefined && hasKey(`slot.${params.slot}`)) params.slot = t(`slot.${params.slot}` as MsgKey, {}, lang);
    // A material is named, not shown by its code ("Copper Ore", not "copper").
    if (params.item !== undefined) params.item = nameText(materialName(params.item), lang);
    if (params.gear !== undefined) params.gear = nameText(params.gear, lang);
    if (params.affix !== undefined) params.affix = nameText(params.affix, lang);
    return t(key, params, lang);
  }
  return message;
}
