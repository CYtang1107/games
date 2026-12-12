/** Touch-control state, written by UIScene's on-screen controls and read by Controls. */
export const touch = {
  active: false,
  soulPressed: false,
  moveX: 0,
  moveY: 0,
  interactHeld: false,
  guardHeld: false,
  attackHeld: false,
  attackPressed: false,
  dodgePressed: false,
  interactPressed: false,
  systemPressed: false,
  mapPressed: false,
  /** Hotkey slot tapped this frame (0–3), or null. */
  skillPressed: null as number | null,
};
