import {
  addMemoryTag,
  clampFriendship,
  createInitialCompanions,
  getMostHelpedCompanion,
} from './companions';
import {
  BeaconState,
  CompanionId,
  CompanionRuntime,
  GameMode,
  GamePhase,
  MemoryTag,
  MiniGameCatalogEntry,
  MiniGameId,
  MiniGameState,
  RaceState,
} from './types';
import { BEACON_DEFS, CRYSTAL_DEFS, RACE_RINGS } from './worldMath';

export const CRYSTAL_TARGET = 10;
export const TIMED_DURATION_SECONDS = 300; // generous 5 minutes

export const MINI_GAME_CATALOG: MiniGameCatalogEntry[] = [
  {
    id: 'expedition',
    title: 'Crystal & Beacon Quest',
    host: 'Sanan',
    tagline: 'Collect 10 Golden Crystals & ignite all 3 Summit Beacons across the valley.',
    durationSec: 300,
    multiplayerFriendly: true,
    accentColor: '#F59E0B',
  },
  {
    id: 'ring_race',
    title: 'Sky-Ring Dash',
    host: 'Khyam',
    tagline: 'Sprint through 4 glowing meadow rings before the 45s clock expires.',
    durationSec: 45,
    multiplayerFriendly: true,
    accentColor: '#EA580C',
  },
  {
    id: 'target_blaster',
    title: 'Starlight Target Range',
    host: 'Talha',
    tagline: 'Press F or Throw Orb to shatter floating targets for streak combos!',
    durationSec: 45,
    multiplayerFriendly: true,
    accentColor: '#0D9488',
  },
  {
    id: 'coin_rush',
    title: 'River Coin Frenzy',
    host: 'Hassan',
    tagline: 'Grab waves of golden & ruby bonus coins across the bridges & meadows!',
    durationSec: 45,
    multiplayerFriendly: true,
    accentColor: '#D97706',
  },
  {
    id: 'summit_crown',
    title: 'Summit Crown Hold',
    host: 'Sangeen',
    tagline: 'Stand inside the radiant Summit Crown zone while dodging stone drones!',
    durationSec: 40,
    multiplayerFriendly: true,
    accentColor: '#38BDF8',
  },
];

export interface MysteryOutcome {
  kind: 'speed' | 'coins' | 'prank';
  label: string;
}

export interface CoreGameState {
  phase: GamePhase;
  mode: GameMode;
  outcome: 'victory' | 'timeout' | null;
  score: number;
  crystals: number;
  crystalTarget: number;
  collectedCrystalIds: Set<string>;
  unlockedBonusCrystalIds: Set<string>;
  coins: number;
  beacons: BeaconState[];
  timeRemaining: number;
  elapsedTime: number;
  superGadgetUnlocked: boolean;
  magnetTimeLeft: number;
  speedBoostTimeLeft: number;
  markersRevealed: boolean;
  gateOpened: boolean;
  hasRuinKey: boolean;
  firstTalkedId: CompanionId | null;
  companions: CompanionRuntime[];
  race: RaceState;
  miniGame: MiniGameState;
  mysteryBoxCounter: number;
  bannerMessage: string | null;
  bannerTimer: number;
}

export function createInitialGameState(
  mode: GameMode = 'timed',
  prevBestScores?: Record<MiniGameId, number>,
): CoreGameState {
  return {
    phase: 'title',
    mode,
    outcome: null,
    score: 0,
    crystals: 0,
    crystalTarget: CRYSTAL_TARGET,
    collectedCrystalIds: new Set<string>(),
    unlockedBonusCrystalIds: new Set<string>(),
    coins: 5,
    beacons: BEACON_DEFS.map((b) => ({
      id: b.id,
      name: b.name,
      x: b.x,
      z: b.z,
      lit: false,
    })),
    timeRemaining: TIMED_DURATION_SECONDS,
    elapsedTime: 0,
    superGadgetUnlocked: false,
    magnetTimeLeft: 0,
    speedBoostTimeLeft: 0,
    markersRevealed: false,
    gateOpened: false,
    hasRuinKey: false,
    firstTalkedId: null,
    companions: createInitialCompanions(),
    race: {
      active: false,
      ringsCollected: 0,
      totalRings: RACE_RINGS.length,
      timeLeft: 45,
      completed: false,
    },
    miniGame: {
      activeId: 'expedition',
      active: false,
      score: 0,
      timeLeft: 0,
      combo: 0,
      hits: 0,
      bestScores: prevBestScores ?? {
        expedition: 0,
        ring_race: 0,
        target_blaster: 0,
        coin_rush: 0,
        summit_crown: 0,
      },
    },
    mysteryBoxCounter: 0,
    bannerMessage: null,
    bannerTimer: 0,
  };
}

export function setBanner(state: CoreGameState, message: string, duration = 3.5): void {
  state.bannerMessage = message;
  state.bannerTimer = duration;
}

export function checkVictoryOrTimeout(state: CoreGameState): void {
  if (state.phase !== 'playing') return;

  const beaconsLit = state.beacons.filter((b) => b.lit).length;
  if (state.crystals >= state.crystalTarget && beaconsLit >= state.beacons.length) {
    state.phase = 'gameover';
    state.outcome = 'victory';
    state.score += state.mode === 'timed' ? Math.round(state.timeRemaining * 5) : 300;
    state.miniGame.bestScores.expedition = Math.max(
      state.miniGame.bestScores.expedition,
      state.score,
    );
    for (const c of state.companions) {
      c.aiState = 'cheer';
      c.stateTimer = 999;
    }
    return;
  }

  if (state.mode === 'timed' && state.timeRemaining <= 0) {
    state.timeRemaining = 0;
    state.phase = 'gameover';
    state.outcome = 'timeout';
  }
}

export function startMiniGame(state: CoreGameState, miniGameId: MiniGameId): void {
  if (miniGameId === 'expedition') {
    state.miniGame.activeId = 'expedition';
    state.miniGame.active = false;
    state.miniGame.timeLeft = 0;
    setBanner(state, 'Main Expedition active: collect 10 Crystals & light 3 Beacons!', 3.2);
    return;
  }

  if (miniGameId === 'ring_race') {
    state.race.active = true;
    state.race.completed = false;
    state.race.ringsCollected = 0;
    state.race.timeLeft = 45;
    state.miniGame.activeId = 'ring_race';
    state.miniGame.active = true;
    state.miniGame.score = 0;
    state.miniGame.timeLeft = 45;
    state.miniGame.combo = 0;
    state.miniGame.hits = 0;
    setBanner(state, 'Sky-Ring Dash started! Fly through all 4 glowing rings!', 3.2);
    return;
  }

  const entry = MINI_GAME_CATALOG.find((m) => m.id === miniGameId);
  const duration = entry?.durationSec ?? 45;
  state.race.active = false;
  state.miniGame.activeId = miniGameId;
  state.miniGame.active = true;
  state.miniGame.score = 0;
  state.miniGame.timeLeft = duration;
  state.miniGame.combo = 0;
  state.miniGame.hits = 0;

  if (miniGameId === 'target_blaster') {
    setBanner(state, 'Starlight Target Range! Press F or Throw Orb at targets!', 3.5);
  } else if (miniGameId === 'coin_rush') {
    setBanner(state, 'River Coin Frenzy! Grab golden & ruby bonus coins for 45s!', 3.5);
  } else if (miniGameId === 'summit_crown') {
    setBanner(state, 'Summit Crown Hold! Stand inside the glowing crown ring!', 3.5);
  }
}

export function scoreMiniGameHit(
  state: CoreGameState,
  basePoints: number,
  incrementCombo = true,
): number {
  if (!state.miniGame.active) return 0;
  if (incrementCombo) {
    state.miniGame.combo += 1;
  }
  state.miniGame.hits += 1;
  const multiplier = Math.min(4, 1 + Math.floor(state.miniGame.combo / 3));
  const gained = basePoints * multiplier;
  state.miniGame.score += gained;
  state.score += gained;
  return gained;
}

export function finishMiniGame(state: CoreGameState): number {
  if (!state.miniGame.active) return 0;
  const id = state.miniGame.activeId;
  const finalScore = Math.round(state.miniGame.score);
  state.miniGame.bestScores[id] = Math.max(state.miniGame.bestScores[id] ?? 0, finalScore);
  state.miniGame.active = false;
  state.miniGame.timeLeft = 0;
  state.miniGame.activeId = 'expedition';

  const bonusCoins = Math.max(2, Math.floor(finalScore / 50));
  state.coins += bonusCoins;
  setBanner(
    state,
    `Mini-Game Complete! Score ${finalScore} (+${bonusCoins} Coins)!`,
    3.6,
  );
  return finalScore;
}

export function collectCrystal(
  state: CoreGameState,
  crystalId: string,
  fromRemote = false,
): boolean {
  if (state.collectedCrystalIds.has(crystalId)) return false;
  const def = CRYSTAL_DEFS.find((c) => c.id === crystalId);
  if (!def) return false;
  if (!fromRemote && def.rewardSource && !state.unlockedBonusCrystalIds.has(crystalId)) {
    return false;
  }

  state.collectedCrystalIds.add(crystalId);
  state.crystals += 1;
  if (!fromRemote) {
    state.score += 100;
  }
  setBanner(
    state,
    fromRemote
      ? `Teammate collected a Golden Crystal (${state.crystals}/${state.crystalTarget})!`
      : `Collected Golden Crystal (${state.crystals}/${state.crystalTarget})!`,
    2.6,
  );
  checkVictoryOrTimeout(state);
  return true;
}

export function lightBeacon(
  state: CoreGameState,
  beaconId: number,
  fromRemote = false,
): boolean {
  const beacon = state.beacons.find((b) => b.id === beaconId);
  if (!beacon || beacon.lit) return false;

  beacon.lit = true;
  if (!fromRemote) {
    state.score += 250;
  }
  const litCount = state.beacons.filter((b) => b.lit).length;

  const sanan = state.companions.find((c) => c.id === 'sanan');
  if (sanan) {
    sanan.friendship = clampFriendship(sanan.friendship + 10);
    addMemoryTag(sanan, 'beaconLit');
    sanan.speechText = `Beacon ${litCount} lit! Amazing!`;
    sanan.speechTimer = 3.5;
    sanan.aiState = 'cheer';
    sanan.stateTimer = 3.0;
  }

  setBanner(
    state,
    fromRemote
      ? `Teammate ignited ${beacon.name} (${litCount}/${state.beacons.length})!`
      : `${beacon.name} Ignited (${litCount}/${state.beacons.length})!`,
    3.4,
  );
  checkVictoryOrTimeout(state);
  return true;
}

export function registerTalkedTo(state: CoreGameState, id: CompanionId): void {
  const companion = state.companions.find((c) => c.id === id);
  if (!companion) return;

  if (!state.firstTalkedId) {
    state.firstTalkedId = id;
    addMemoryTag(companion, 'talkedFirst');
  }
  companion.talkCount += 1;
}

export function applyDialogueChoiceOutcome(
  state: CoreGameState,
  companionId: CompanionId,
  friendshipDelta: number,
  action?: string,
  grantMemory?: MemoryTag,
): { succeeded: boolean; message?: string } {
  const companion = state.companions.find((c) => c.id === companionId);
  if (!companion) return { succeeded: false };

  companion.friendship = clampFriendship(companion.friendship + friendshipDelta);
  if (grantMemory) {
    addMemoryTag(companion, grantMemory);
  }

  if (action === 'start_race') {
    if (!state.race.completed) {
      startMiniGame(state, 'ring_race');
      companion.helpCount += 1;
    }
    return { succeeded: true };
  }

  if (action === 'start_target_blaster') {
    startMiniGame(state, 'target_blaster');
    companion.helpCount += 1;
    return { succeeded: true };
  }

  if (action === 'start_coin_rush') {
    startMiniGame(state, 'coin_rush');
    companion.helpCount += 1;
    return { succeeded: true };
  }

  if (action === 'start_summit_crown') {
    startMiniGame(state, 'summit_crown');
    companion.helpCount += 1;
    return { succeeded: true };
  }

  if (action === 'unlock_gadget') {
    if (state.crystals >= 2 && !state.superGadgetUnlocked) {
      state.superGadgetUnlocked = true;
      state.score += 150;
      companion.helpCount += 1;
      companion.aiState = 'follow';
      companion.stateTimer = 5.0;
      setBanner(state, 'Talha’s Sky-Spring Boots unlocked! Super Jump + Speed!', 3.8);
      return { succeeded: true };
    }
    return { succeeded: false, message: 'Collect 2 Golden Crystals first!' };
  }

  if (action === 'reveal_markers') {
    state.markersRevealed = true;
    companion.helpCount += 1;
    setBanner(state, 'Sangeen launched glowing markers over hidden crystals!', 3.4);
    return { succeeded: true };
  }

  if (action === 'buy_time') {
    if (state.coins >= 10) {
      state.coins -= 10;
      state.timeRemaining += 60;
      companion.helpCount += 1;
      setBanner(state, 'Hassan added +60s Extra Time!', 3.0);
      return { succeeded: true };
    }
    return { succeeded: false, message: 'Need 10 coins!' };
  }

  if (action === 'buy_magnet') {
    if (state.coins >= 15) {
      state.coins -= 15;
      state.magnetTimeLeft = 45;
      companion.helpCount += 1;
      setBanner(state, 'Hassan activated Crystal Magnet for 45s!', 3.2);
      return { succeeded: true };
    }
    return { succeeded: false, message: 'Need 15 coins!' };
  }

  if (action === 'answer_riddle_correct' || action === 'open_gate_with_key') {
    if (!state.gateOpened) {
      state.gateOpened = true;
      state.unlockedBonusCrystalIds.add('c_ruins');
      state.score += 150;
      companion.helpCount += 1;
      companion.aiState = 'follow';
      companion.stateTimer = 5.0;
      setBanner(state, 'Azan opened the Secret Ruin Gate! Bonus Crystal revealed!', 3.6);
    }
    return { succeeded: true };
  }

  if (action === 'drop_mystery') {
    companion.helpCount += 1;
    return { succeeded: true };
  }

  if (friendshipDelta >= 10) {
    companion.helpCount += 1;
  }

  return { succeeded: true };
}

export function advanceRaceRing(state: CoreGameState): boolean {
  if (!state.race.active || state.race.completed) return false;
  state.race.ringsCollected += 1;
  state.score += 50;
  if (state.miniGame.active && state.miniGame.activeId === 'ring_race') {
    state.miniGame.score += 50 + Math.round(state.race.timeLeft * 3);
    state.miniGame.hits = state.race.ringsCollected;
  }

  if (state.race.ringsCollected >= state.race.totalRings) {
    state.race.active = false;
    state.race.completed = true;
    state.unlockedBonusCrystalIds.add('c_race');
    if (state.miniGame.active && state.miniGame.activeId === 'ring_race') {
      finishMiniGame(state);
    }
    const khyam = state.companions.find((c) => c.id === 'khyam');
    if (khyam) {
      khyam.friendship = clampFriendship(khyam.friendship + 20);
      khyam.helpCount += 1;
      addMemoryTag(khyam, 'raceWon');
      khyam.speechText = 'Lightning fast!! Grab your bonus crystal!';
      khyam.speechTimer = 4.0;
      khyam.aiState = 'cheer';
      khyam.stateTimer = 3.5;
    }
    setBanner(state, 'Khyam’s Ring Race Complete! Bonus Golden Crystal unlocked!', 3.8);
    return true;
  }
  return false;
}

export function triggerMysteryGift(state: CoreGameState): MysteryOutcome {
  const index = state.mysteryBoxCounter % 3;
  state.mysteryBoxCounter += 1;

  const azlan = state.companions.find((c) => c.id === 'azlan');
  if (azlan) {
    azlan.friendship = clampFriendship(azlan.friendship + 8);
    addMemoryTag(azlan, 'mysteryOpened');
  }

  if (index === 0) {
    state.speedBoostTimeLeft = Math.max(state.speedBoostTimeLeft, 12);
    setBanner(state, 'Azlan’s Mystery Box: Turbo Speed Surge (12s)!', 3.0);
    return { kind: 'speed', label: 'Turbo Speed Surge!' };
  }
  if (index === 1) {
    state.coins += 12;
    state.score += 60;
    setBanner(state, 'Azlan’s Mystery Box: Coin Shower (+12 Coins)!', 3.0);
    return { kind: 'coins', label: 'Coin Shower (+12 Coins)!' };
  }
  state.coins += 3;
  state.score += 20;
  setBanner(state, 'Azlan’s Mystery Box: Springy Bounce Prank (+3 Coins)!', 3.0);
  return { kind: 'prank', label: 'Springy Bounce Prank!' };
}

export function applyHazardBump(state: CoreGameState): number {
  const lostCoins = Math.min(state.coins, 2);
  state.coins -= lostCoins;
  state.speedBoostTimeLeft = 0;
  if (state.miniGame.active) {
    state.miniGame.combo = 0;
  }
  setBanner(
    state,
    lostCoins > 0
      ? `Bumped a Stone Drone! Dropped ${lostCoins} coins.`
      : 'Bumped a Stone Drone! Hop back up!',
    2.2,
  );
  return lostCoins;
}

export function refreshMostHelpedMemory(state: CoreGameState): CompanionId | null {
  const mostId = getMostHelpedCompanion(state.companions);
  for (const c of state.companions) {
    const idx = c.memory.indexOf('helpedMost');
    if (c.id === mostId && idx === -1) {
      c.memory.push('helpedMost');
    } else if (c.id !== mostId && idx !== -1) {
      c.memory.splice(idx, 1);
    }
  }
  return mostId;
}

export function stepTimers(state: CoreGameState, dt: number): void {
  if (state.phase !== 'playing') return;

  state.elapsedTime += dt;
  if (state.mode === 'timed') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
  }
  if (state.magnetTimeLeft > 0) {
    state.magnetTimeLeft = Math.max(0, state.magnetTimeLeft - dt);
  }
  if (state.speedBoostTimeLeft > 0) {
    state.speedBoostTimeLeft = Math.max(0, state.speedBoostTimeLeft - dt);
  }
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer === 0) {
      state.bannerMessage = null;
    }
  }
  if (state.race.active) {
    state.race.timeLeft = Math.max(0, state.race.timeLeft - dt);
    if (state.race.timeLeft === 0) {
      state.race.active = false;
      state.race.ringsCollected = 0;
      if (state.miniGame.active && state.miniGame.activeId === 'ring_race') {
        finishMiniGame(state);
      } else {
        setBanner(state, 'Race timer ran out—talk to Khyam anytime to retry!', 3.0);
      }
    }
  }
  if (state.miniGame.active && state.miniGame.activeId !== 'ring_race') {
    state.miniGame.timeLeft = Math.max(0, state.miniGame.timeLeft - dt);
    if (state.miniGame.timeLeft === 0) {
      finishMiniGame(state);
    }
  }

  checkVictoryOrTimeout(state);
}
