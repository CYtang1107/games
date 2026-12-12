/** English text, and the list of keys every language must have. {name} marks a value filled in by t(). */
export const en = {
  // HUD
  'hud.status': 'Lv {level}  Rank {rank}  HP {hp}/{maxHp}  {where}{points}',
  'hud.day': 'Day {day}',
  'hud.inGate': 'In a gate',
  'hud.points': '  +{n} points ({key})',
  'hud.clock': 'Day {day} · {time}',
  'log.system': '[SYSTEM] {line}',
} as const;

export type MsgKey = keyof typeof en;
