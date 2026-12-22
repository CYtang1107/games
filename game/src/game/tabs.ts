/** The tab `step` places along from `current`, going round at the ends (LB and RB in a panel with tabs). */
export function nextTab<T>(tabs: readonly T[], current: T, step: 1 | -1): T {
  const i = tabs.indexOf(current);
  return tabs[(i + step + tabs.length) % tabs.length] ?? current;
}
