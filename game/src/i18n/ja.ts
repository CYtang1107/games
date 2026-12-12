import type { MsgKey } from './en';

/** 日本語. Names of monsters, gear, tomes, fish, ores and skills stay English. */
export const ja: Record<MsgKey, string> = {
  'hud.status': 'Lv {level}  ランク {rank}  HP {hp}/{maxHp}  {where}{points}',
  'hud.day': '{day}日目',
  'hud.inGate': 'ゲート内',
  'hud.points': '  +{n} ポイント ({key})',
  'hud.clock': '{day}日目 · {time}',
  'log.system': '[システム] {line}',
};
