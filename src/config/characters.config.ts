import type { CharacterId } from '../types/game';

export type SkillKind =
  | 'heavy' // panda: mass up + knockback resistance
  | 'turboCharge' // bunny: empowers next dash
  | 'shell' // turtle: short defence
  | 'grip' // penguin: ignore ice / extra traction
  | 'blink' // fox: short quick dodge
  | 'hop' // frog: jump over ground hazards
  | 'magnet' // robocat: pull nearby fighters
  | 'phase'; // ghost: pass through fighters

export interface CharacterDef {
  id: CharacterId;
  /** i18n key prefix: `char.<id>.name` / `char.<id>.desc` / `char.<id>.skill` */
  skill: SkillKind;
  /** Max running speed (units/s). */
  baseSpeed: number;
  acceleration: number;
  mass: number;
  /** 0..1 – fraction of incoming knockback ignored. */
  knockbackResistance: number;
  /** Multiplier on dash speed & dash knockback. */
  dashPower: number;
  skillCooldown: number;
  skillDuration: number;
  /** Passive: how strongly ice affects this character (1 = fully). */
  iceSensitivity: number;
  colors: { main: string; accent: string; alt: string; altAccent: string };
  animation: {
    idleBobSpeed: number;
    idleBobAmount: number;
    squash: number;
  };
}

/**
 * Stat budget: every character trades something away. Heavier = slower,
 * faster = lighter & easier to launch. See docs/GAME_BALANCE.md.
 */
export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  panda: {
    id: 'panda',
    skill: 'heavy',
    baseSpeed: 238,
    acceleration: 1250,
    mass: 1.3,
    knockbackResistance: 0.12,
    dashPower: 1.0,
    skillCooldown: 9,
    skillDuration: 3,
    iceSensitivity: 1,
    colors: { main: '#f7f7f2', accent: '#2b2b2b', alt: '#ffd6e8', altAccent: '#7a3b5c' },
    animation: { idleBobSpeed: 2.2, idleBobAmount: 0.03, squash: 0.1 },
  },
  bunny: {
    id: 'bunny',
    skill: 'turboCharge',
    baseSpeed: 290,
    acceleration: 1650,
    mass: 0.85,
    knockbackResistance: 0,
    dashPower: 1.1,
    skillCooldown: 7,
    skillDuration: 4,
    iceSensitivity: 1,
    colors: { main: '#ffe3ec', accent: '#ff7aa2', alt: '#d9f2ff', altAccent: '#3d8fd1' },
    animation: { idleBobSpeed: 3.5, idleBobAmount: 0.05, squash: 0.16 },
  },
  turtle: {
    id: 'turtle',
    skill: 'shell',
    baseSpeed: 222,
    acceleration: 1150,
    mass: 1.25,
    knockbackResistance: 0.22,
    dashPower: 0.92,
    skillCooldown: 10,
    skillDuration: 2.5,
    iceSensitivity: 1,
    colors: { main: '#7fd18b', accent: '#3a7d44', alt: '#f6d365', altAccent: '#a0522d' },
    animation: { idleBobSpeed: 1.6, idleBobAmount: 0.025, squash: 0.08 },
  },
  penguin: {
    id: 'penguin',
    skill: 'grip',
    baseSpeed: 255,
    acceleration: 1350,
    mass: 1.05,
    knockbackResistance: 0.08,
    dashPower: 1.0,
    skillCooldown: 8,
    skillDuration: 4,
    iceSensitivity: 0.55,
    colors: { main: '#2f3e66', accent: '#ffffff', alt: '#5a2d82', altAccent: '#ffe066' },
    animation: { idleBobSpeed: 2.8, idleBobAmount: 0.04, squash: 0.12 },
  },
  fox: {
    id: 'fox',
    skill: 'blink',
    baseSpeed: 285,
    acceleration: 1700,
    mass: 0.85,
    knockbackResistance: 0,
    dashPower: 1.0,
    skillCooldown: 6,
    skillDuration: 0.25,
    iceSensitivity: 1,
    colors: { main: '#ff9a3c', accent: '#ffffff', alt: '#b8c0cc', altAccent: '#3b4252' },
    animation: { idleBobSpeed: 3.2, idleBobAmount: 0.04, squash: 0.14 },
  },
  frog: {
    id: 'frog',
    skill: 'hop',
    baseSpeed: 265,
    acceleration: 1450,
    mass: 0.95,
    knockbackResistance: 0.04,
    dashPower: 1.0,
    skillCooldown: 7,
    skillDuration: 0.7,
    iceSensitivity: 1,
    colors: { main: '#8bd450', accent: '#3d7a1f', alt: '#7ad3e0', altAccent: '#1f5f7a' },
    animation: { idleBobSpeed: 3.0, idleBobAmount: 0.05, squash: 0.18 },
  },
  robocat: {
    id: 'robocat',
    skill: 'magnet',
    baseSpeed: 250,
    acceleration: 1350,
    mass: 1.1,
    knockbackResistance: 0.08,
    dashPower: 1.0,
    skillCooldown: 9,
    skillDuration: 1.2,
    iceSensitivity: 1,
    colors: { main: '#b9c6d6', accent: '#46d6ff', alt: '#ffcf5c', altAccent: '#ff5c8a' },
    animation: { idleBobSpeed: 2.0, idleBobAmount: 0.02, squash: 0.06 },
  },
  ghost: {
    id: 'ghost',
    skill: 'phase',
    baseSpeed: 262,
    acceleration: 1400,
    mass: 1.0,
    knockbackResistance: 0.04,
    dashPower: 0.95,
    skillCooldown: 9,
    skillDuration: 2,
    iceSensitivity: 1,
    colors: { main: '#e3dcff', accent: '#7b68c9', alt: '#d4fff0', altAccent: '#2f8f6f' },
    animation: { idleBobSpeed: 1.8, idleBobAmount: 0.06, squash: 0.1 },
  },
};

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];

/** Skill tuning (all in GameConfig so balance can be adjusted in one place). */
export const SKILLS = {
  heavy: { massMultiplier: 1.8, resistanceBonus: 0.35, speedMultiplier: 0.85 },
  turboCharge: { dashSpeedMultiplier: 1.45, dashKnockMultiplier: 1.5 },
  shell: { resistance: 0.8, reflect: 0.5, speedMultiplier: 0.6 },
  grip: { dampingBonus: 2.0, accelBonus: 1.15 },
  blink: { distance: 115, intangible: 0.25 },
  hop: { height: 1 },
  magnet: { radius: 240, pull: 950 },
  phase: { speedMultiplier: 1.05 },
} as const;

/** Display stats (0..5) for the character select screen, derived from real numbers. */
export function displayStats(def: CharacterDef): {
  speed: number;
  weight: number;
  power: number;
  defense: number;
} {
  const r = (v: number) => Math.max(1, Math.min(5, Math.round(v)));
  return {
    speed: r(((def.baseSpeed - 200) / 100) * 5 + 0.5),
    weight: r(((def.mass - 0.75) / 0.6) * 5 + 0.5),
    power: r(def.mass * def.dashPower * 3.2),
    defense: r(def.knockbackResistance * 14 + def.mass * 1.6),
  };
}
