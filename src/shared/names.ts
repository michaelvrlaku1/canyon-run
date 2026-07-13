// src/shared/names.ts — Sector & Route name banks (SPEC v2 §2)
// Deterministic selection: index = seededInt % bank.length, with 30-day
// no-repeat rotation handled by offsetting with dayNumber (see pickSectorName).

export const SECTOR_NAMES: string[] = [
  "THE WIDOWMAKER", "BROKEN TOOTH PASS", "STATIC HOLLOW", "VULTURE'S THROAT",
  "DEAD RECKONING", "THE GAUNTLET", "IRON VEIN", "SILENT SCREAM RIDGE",
  "THE MARROW", "GHOSTLIGHT CHANNEL", "RAZORBACK RUN", "THE LONG DROP",
  "HOLLOW POINT", "CINDER THROAT", "THE NARROWS", "BLACKOUT ALLEY",
  "SEVERANCE PASS", "THE JACKAL'S JAW", "COLD IGNITION", "TEMPEST SPINE",
  "THE UNDERTOW", "GRAVITY'S TEETH", "LAST LIGHT CANYON", "THE FLINCH",
  "HALF-LIFE HOLLOW", "THE STITCH", "REDLINE RAVINE", "PHANTOM LIMB",
  "THE CHOKE", "SOLSTICE SCAR", "MERIDIAN DEEP", "THE ANVIL",
  "WHISPER FAULT", "KNIFE'S EDGE", "THE ORPHAN", "STARVATION REACH",
  "THE PENDULUM", "HOWLING VERGE", "TERMINAL DRIFT", "THE FURNACE",
  "QUIET RUIN", "SPLINTER GORGE", "THE VERDICT", "PALE HORSE PASS",
  "ECHO FRACTURE", "THE TURNSTILE", "MIDNIGHT CALIBER", "SHATTER POINT",
  "THE LONG DARK", "CROOKED SPINE", "VELVET GRAVE", "THE APERTURE",
  "RUST HALO", "THE CRUCIBLE", "FEVER CHANNEL", "THE MISSTEP",
  "GALLOWS REACH", "THE THRESHOLD", "COMET'S WAKE", "THE RECKONING",
  "SIREN SHALLOWS", "THE BONEYARD", "ZERO HOUR TRENCH", "THE PAROLE",
];

export const ROUTE_NAMES: string[] = [
  "SIDEWINDER", "THE CHUTE", "LONG DARK", "NEEDLE",
  "WIDOW'S WALK", "THE BYPASS", "HANGMAN", "SOFT SHOULDER",
  "THE SQUEEZE", "SCENIC ROUTE", "DEVIL'S ELBOW", "THE SHORTCUT",
  "COWARD'S CORRIDOR", "THE PLUNGE", "GLASS RIBBON", "THE DETOUR",
  "KNUCKLE PASS", "EASY MONEY", "THE THREAD", "BLIND FAITH",
  "SLIPSTREAM", "THE TOLL", "QUICKSILVER", "THE LULL",
];

// SECTOR CODE: 1 letter + 1 digit, seeded (e.g. "7G", "3K") — cosmetic only.
export const CODE_LETTERS = "ABCDEFGHJKLMNPRSTVWXZ"; // no ambiguous I/O/Q/U/Y

/**
 * No-repeat-in-30-days selection:
 * pickSectorName(dayNumber) = SECTOR_NAMES[(dayNumber * 7 + seededOffset) % 64]
 * With 64 names and stride 7 (coprime with 64), the cycle length is 64 days —
 * no repeats inside any 30-day window. Route names: pick 2 distinct per fork
 * via seeded shuffle of ROUTE_NAMES, consumed in order per diamond.
 */
export function pickSectorName(dayNumber: number, seededOffset: number): string {
  return SECTOR_NAMES[(dayNumber * 7 + seededOffset) % SECTOR_NAMES.length]!;
}

export function pickSectorCode(rand: () => number): string {
  const letter = CODE_LETTERS[Math.floor(rand() * CODE_LETTERS.length)];
  const digit = 1 + Math.floor(rand() * 9);
  return `${digit}${letter}`;
}
