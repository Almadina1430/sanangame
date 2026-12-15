export interface Vec2 {
  x: number;
  z: number;
}

export interface BeaconDef {
  id: number;
  name: string;
  x: number;
  z: number;
  summitRadius: number;
  summitHeight: number;
}

export interface CrystalDef {
  id: string;
  x: number;
  z: number;
  hoverOffset: number;
  hint: string;
  hidden?: boolean;
  rewardSource?: 'world' | 'race' | 'ruins';
}

export interface PadDef {
  id: string;
  type: 'speed' | 'jump';
  x: number;
  z: number;
  dirX?: number;
  dirZ?: number;
}

export interface HazardDef {
  id: string;
  centerX: number;
  centerZ: number;
  radius: number;
  speed: number;
  phase: number;
}

export const WORLD_RADIUS = 72;
export const PLAYABLE_RADIUS = 58;
export const WATER_LEVEL = -1.2;

export const BEACON_DEFS: BeaconDef[] = [
  {
    id: 0,
    name: 'West Watchtower Beacon',
    x: -33,
    z: -12,
    summitRadius: 6.2,
    summitHeight: 4.6,
  },
  {
    id: 1,
    name: 'North Ruin Peak Beacon',
    x: 4,
    z: -42,
    summitRadius: 6.8,
    summitHeight: 5.4,
  },
  {
    id: 2,
    name: 'East Sun Summit Beacon',
    x: 34,
    z: 8,
    summitRadius: 6.4,
    summitHeight: 4.8,
  },
];

// River channel winds gently from north-west to south-east around x = -12 + sin(z * 0.08) * 6
export function riverCenterX(z: number): number {
  return -13 + Math.sin(z * 0.075) * 5.5;
}

export function isOnBridge(x: number, z: number): boolean {
  // Main central wooden bridge at z in [-3.4, 3.4], x in [-21, -5]
  if (z >= -3.4 && z <= 3.4 && x >= -21.5 && x <= -4.5) {
    return true;
  }
  // North stepping stone bridge at z in [-25.5, -20.5], x in [-20, -6]
  if (z >= -25.5 && z <= -20.5 && x >= -20 && x <= -6) {
    return true;
  }
  return false;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic terrain elevation at world (x, z).
 * Used identically by mesh generation, player/NPC grounding, and unit tests.
 */
export function groundHeightAt(x: number, z: number): number {
  // Base gentle valley meadow undulation
  let h =
    Math.sin(x * 0.06) * Math.cos(z * 0.06) * 0.45 +
    Math.sin((x + z) * 0.04) * 0.25;

  // Flatten Central Camp spawn plaza around (0, 6)
  const distCamp = Math.hypot(x - 0, z - 6);
  const campFlatten = 1 - smoothstep(4, 15, distCamp);
  h = h * (1 - campFlatten) + 0.35 * campFlatten;

  // River depression unless standing on one of the two bridges
  const rCenter = riverCenterX(z);
  const distRiver = Math.abs(x - rCenter);
  const riverMask = 1 - smoothstep(3.8, 8.2, distRiver);
  // River runs from z = -42 to z = 48
  const riverLenMask =
    smoothstep(-48, -36, z) * (1 - smoothstep(38, 50, z));
  const riverDip = riverMask * riverLenMask * 2.2;

  // Raise flat bridge decks cleanly over the water
  if (z >= -3.4 && z <= 3.4 && x >= -21.5 && x <= -4.5) {
    const arch = Math.cos(((x + 13) / 8.5) * (Math.PI * 0.45)) * 0.65;
    return 0.85 + arch;
  }
  if (z >= -25.5 && z <= -20.5 && x >= -20 && x <= -6) {
    return 0.72;
  }

  h -= riverDip;

  // 3 Beacon Summit hills with broad climbable ramps
  for (const beacon of BEACON_DEFS) {
    const d = Math.hypot(x - beacon.x, z - beacon.z);
    const plateau = 1 - smoothstep(beacon.summitRadius * 0.78, beacon.summitRadius * 2.25, d);
    h = Math.max(h, plateau * beacon.summitHeight);
  }

  // Gentle outer coastal dropoff beyond playable island edge
  const radial = Math.hypot(x, z);
  if (radial > PLAYABLE_RADIUS - 2) {
    const shore = smoothstep(PLAYABLE_RADIUS - 2, WORLD_RADIUS, radial);
    h -= shore * 4.5;
  }

  return h;
}

export const CRYSTAL_DEFS: CrystalDef[] = [
  { id: 'c1', x: 10, z: 16, hoverOffset: 0, hint: 'South meadow near the sunlit flowers' },
  { id: 'c2', x: -7, z: -10, hoverOffset: 0.5, hint: 'By the riverbank north of the main bridge' },
  { id: 'c3', x: -27, z: 14, hoverOffset: 1.0, hint: 'Western grove overlooking the shore' },
  { id: 'c4', x: -34, z: -2, hoverOffset: 1.6, hint: 'On the trail up to the West Watchtower' },
  { id: 'c5', x: 22, z: -12, hoverOffset: 2.1, hint: 'Beside Talha’s gadget workshop ridge' },
  { id: 'c6', x: 18, z: -28, hoverOffset: 2.7, hint: 'Along the stone path toward the Ancient Ruins' },
  { id: 'c7', x: -16, z: -34, hoverOffset: 3.3, hint: 'Hidden behind pine trees northwest of the river', hidden: true },
  { id: 'c8', x: 38, z: -16, hoverOffset: 3.9, hint: 'Eastern overlook ridge above the pines', hidden: true },
  { id: 'c9', x: 24, z: 24, hoverOffset: 4.5, hint: 'Southeast market overlook near crystal boulders' },
  { id: 'c10', x: -4, z: 32, hoverOffset: 5.1, hint: 'Southern coastal rock arch' },
  // 2 Bonus crystals from Khyam's race and Azan's Secret Ruin Gate!
  { id: 'c_race', x: -20, z: 18, hoverOffset: 0.8, hint: 'Bonus crystal from Khyam’s Ring Race', rewardSource: 'race' },
  { id: 'c_ruins', x: 5, z: -34, hoverOffset: 1.9, hint: 'Inside Azan’s Secret Ruin Gate', rewardSource: 'ruins', hidden: true },
];

export const PAD_DEFS: PadDef[] = [
  { id: 'sp1', type: 'speed', x: 4, z: -6, dirX: 0, dirZ: -1 },
  { id: 'sp2', type: 'speed', x: -24, z: 0, dirX: -1, dirZ: 0 },
  { id: 'sp3', type: 'speed', x: 18, z: 4, dirX: 1, dirZ: 0 },
  { id: 'jp1', type: 'jump', x: -26, z: -10 },
  { id: 'jp2', type: 'jump', x: 3, z: -30 },
  { id: 'jp3', type: 'jump', x: 24, z: 7 },
];

export const HAZARD_DEFS: HazardDef[] = [
  { id: 'hz1', centerX: -24, centerZ: -20, radius: 5.5, speed: 1.15, phase: 0 },
  { id: 'hz2', centerX: 19, centerZ: -20, radius: 6.0, speed: 1.05, phase: 2.1 },
  { id: 'hz3', centerX: 22, centerZ: 18, radius: 5.2, speed: 1.2, phase: 4.2 },
];

export const RUIN_GATE_POS = { x: 5, z: -27.5 };
export const RUIN_KEY_POS = { x: -12, z: -29 };

export const RACE_RINGS: Array<{ x: number; z: number; yOffset: number }> = [
  { x: -12, z: 14, yOffset: 1.5 },
  { x: -22, z: 16, yOffset: 1.6 },
  { x: -24, z: 6, yOffset: 1.6 },
  { x: -16, z: 0, yOffset: 2.0 },
];

export function clampToPlayableIsland(x: number, z: number): Vec2 {
  const dist = Math.hypot(x, z);
  if (dist <= PLAYABLE_RADIUS) {
    return { x, z };
  }
  const scale = PLAYABLE_RADIUS / dist;
  return { x: x * scale, z: z * scale };
}

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}
