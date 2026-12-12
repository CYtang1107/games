import type { MsgKey } from './en';

/** 简体中文. Names of monsters, gear, tomes, fish, ores and skills stay English. */
export const zh: Record<MsgKey, string> = {
  'hud.status': '等级 {level}  阶级 {rank}  生命 {hp}/{maxHp}  {where}{points}',
  'hud.day': '第{day}天',
  'hud.inGate': '传送门内',
  'hud.points': '  +{n} 属性点 ({key})',
  'hud.clock': '第{day}天 · {time}',
  'log.system': '[系统] {line}',
};
