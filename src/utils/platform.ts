// src/utils/platform.ts
/** True on macOS (⌘ shortcuts); Ctrl elsewhere. */
export const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

/** Display name of the shortcut modifier: "⌘" or "Ctrl+". */
export const MOD = isMac ? "⌘" : "Ctrl+";
