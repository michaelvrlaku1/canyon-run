// src/shared/constants.ts — Single source of truth for game constants (SPEC v2 §1)
// Shared by client (physics/feel) and server (validation). Both lanes read from here.

export const GAME = {
  VIEWPORT: { WIDTH: 380, HEIGHT: 600 },
  DAY_BOUNDARY: "00:00 UTC",
  RUN_MAX_SCORE: 1000,
  FIRST_WAVE: { CAI_THRESHOLD: 2500, STREAK_REQUIRED: 3 },
  GHOST_TTL_DAYS: 30,
} as const;

// PHYSICS: Day 1 tunes these ON A REAL PHONE, then they freeze.
// Client owns the tuning; server reads MAXS/etc. only for sanity bounds.
export const PHYSICS = {
  ROT: 3.1,       // rad/s bank rate
  ACC: 175,       // forward accel px/s^2 (engine always on)
  MAXS: 255,      // base speed cap px/s
  BOOST_V: 150,   // additive cap during boost
  BOOST_T: 2.0,   // boost duration s
  GRIP: 3.2,      // velocity-to-facing alignment rate (drift feel)
  SCRAPE_IFRAMES: 0.8,
  HULL: 3,
} as const;

export const LANDING = {
  WINDOW_S: 4,
  STICK_MAX_SPEED: 20,
  STICK_BONUS_S: 2.5,
  CRASH_MIN_SPEED: 40,
  CRASH_PENALTY_S: 3,
  BAY_MOUTH_OFFSET: 45,
  BAY_LENGTH: 210,
  BAY_HALF_WIDTH: 54,
  SETTLE_HOLD_S: 0.22,
  CAPTURE_DRAG: 3.2,
} as const;

// Ship multipliers on PHYSICS (SPEC-Sauce ship select). Applied at IGNITION.
export const SHIPS = {
  VANGUARD: { maxs: 1.0,  grip: 1.0,  rot: 1.0,  boost: 1.0,  hull: 3, unlockCAI: 0 },
  DART:     { maxs: 1.12, grip: 0.85, rot: 1.15, boost: 1.15, hull: 2, unlockCAI: 1000 },
  BULWARK:  { maxs: 0.92, grip: 1.25, rot: 0.9,  boost: 0.9,  hull: 4, unlockCAI: 2500 },
} as const;

export const RANKS = [
  { name: "Recruit",         minCAI: 0 },
  { name: "Cadet",           minCAI: 400 },
  { name: "Ensign",          minCAI: 1000 },
  { name: "Lieutenant",      minCAI: 2500 },   // First Wave eligible w/ streak
  { name: "Commander",       minCAI: 4800 },
  { name: "Fleet Commander", minCAI: 8500 },
] as const;

export type ShipId = keyof typeof SHIPS;
