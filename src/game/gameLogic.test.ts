import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEACON_DEFS,
  CRYSTAL_DEFS,
  PLAYABLE_RADIUS,
  clampToPlayableIsland,
  groundHeightAt,
  isOnBridge,
} from './worldMath';
import {
  buildCompanionDialogue,
  generateLocalCompanionReply,
  updateCompanionAI,
} from './companions';
import {
  CRYSTAL_TARGET,
  MINI_GAME_CATALOG,
  advanceRaceRing,
  applyDialogueChoiceOutcome,
  applyHazardBump,
  collectCrystal,
  createInitialGameState,
  finishMiniGame,
  lightBeacon,
  registerTalkedTo,
  scoreMiniGameHit,
  startMiniGame,
  stepTimers,
  triggerMysteryGift,
} from './gameState';
import { RoomRegistry } from './roomLogic';

test('terrain heightfield keeps bridges above water and clamps island perimeter', () => {
  const bridgeY = groundHeightAt(-13, 0);
  const riverBedY = groundHeightAt(-13, -12);
  assert.ok(isOnBridge(-13, 0));
  assert.ok(bridgeY > 0.7, `expected bridge deck above water, got ${bridgeY}`);
  assert.ok(riverBedY < bridgeY, 'expected river bed below bridge deck');

  const clamped = clampToPlayableIsland(200, 0);
  assert.equal(Math.round(Math.hypot(clamped.x, clamped.z)), PLAYABLE_RADIUS);

  for (const beacon of BEACON_DEFS) {
    const summitY = groundHeightAt(beacon.x, beacon.z);
    assert.ok(
      summitY >= beacon.summitHeight - 0.5,
      `beacon ${beacon.name} summit height should match plateau`,
    );
  }
});

test('all 7 companions exist, record first-talked memory, and wave when player nears', () => {
  const state = createInitialGameState('timed');
  assert.equal(state.companions.length, 7);

  registerTalkedTo(state, 'sanan');
  registerTalkedTo(state, 'khyam');
  assert.equal(state.firstTalkedId, 'sanan');

  const sanan = state.companions.find((c) => c.id === 'sanan')!;
  const khyam = state.companions.find((c) => c.id === 'khyam')!;
  assert.ok(sanan.memory.includes('talkedFirst'));
  assert.ok(!khyam.memory.includes('talkedFirst'));

  const talha = state.companions.find((c) => c.id === 'talha')!;
  updateCompanionAI(state.companions, talha.x + 2, talha.z, 0.1, 1.0, 0);
  assert.equal(talha.aiState, 'wave');
});

test('mini-challenges: Talha gadget, Khyam race, Hassan shop, Azan gate, Azlan mystery', () => {
  const state = createInitialGameState('timed');
  state.phase = 'playing';

  const earlyUpgrade = applyDialogueChoiceOutcome(state, 'talha', 10, 'unlock_gadget');
  assert.equal(earlyUpgrade.succeeded, false);
  assert.equal(state.superGadgetUnlocked, false);

  collectCrystal(state, 'c1');
  collectCrystal(state, 'c2');
  const unlocked = applyDialogueChoiceOutcome(
    state,
    'talha',
    18,
    'unlock_gadget',
    'gadgetUnlocked',
  );
  assert.equal(unlocked.succeeded, true);
  assert.equal(state.superGadgetUnlocked, true);
  assert.equal(state.crystals, 2);

  applyDialogueChoiceOutcome(state, 'khyam', 12, 'start_race', 'raceStarted');
  assert.equal(state.race.active, true);
  for (let i = 0; i < state.race.totalRings; i++) {
    advanceRaceRing(state);
  }
  assert.equal(state.race.completed, true);
  assert.equal(collectCrystal(state, 'c_race'), true);

  state.coins = 25;
  const boughtTime = applyDialogueChoiceOutcome(state, 'hassan', 10, 'buy_time', 'tradedTime');
  assert.equal(boughtTime.succeeded, true);
  assert.equal(state.coins, 15);
  assert.equal(state.timeRemaining, 360);

  const boughtMagnet = applyDialogueChoiceOutcome(state, 'hassan', 12, 'buy_magnet', 'tradedMagnet');
  assert.equal(boughtMagnet.succeeded, true);
  assert.equal(state.coins, 0);
  assert.equal(state.magnetTimeLeft, 45);

  assert.equal(collectCrystal(state, 'c_ruins'), false);
  applyDialogueChoiceOutcome(state, 'azan', 16, 'answer_riddle_correct', 'riddleSolved');
  assert.equal(state.gateOpened, true);
  assert.equal(collectCrystal(state, 'c_ruins'), true);

  const m1 = triggerMysteryGift(state);
  const m2 = triggerMysteryGift(state);
  const m3 = triggerMysteryGift(state);
  assert.equal(m1.kind, 'speed');
  assert.equal(m2.kind, 'coins');
  assert.equal(m3.kind, 'prank');
});

test('victory requires 10 crystals + 3 beacons, and chill mode never times out', () => {
  const timed = createInitialGameState('timed');
  timed.phase = 'playing';

  const worldCrystals = CRYSTAL_DEFS.filter((c) => !c.rewardSource).slice(0, CRYSTAL_TARGET);
  for (const c of worldCrystals) {
    assert.equal(collectCrystal(timed, c.id), true);
  }
  assert.equal(timed.crystals, CRYSTAL_TARGET);
  assert.equal(timed.phase, 'playing');

  lightBeacon(timed, 0);
  lightBeacon(timed, 1);
  assert.equal(timed.phase, 'playing');
  lightBeacon(timed, 2);
  assert.equal(timed.phase, 'gameover');
  assert.equal(timed.outcome, 'victory');

  const chill = createInitialGameState('chill');
  chill.phase = 'playing';
  stepTimers(chill, 5000);
  assert.equal(chill.phase, 'playing');
  assert.equal(chill.outcome, null);

  const timeoutRun = createInitialGameState('timed');
  timeoutRun.phase = 'playing';
  stepTimers(timeoutRun, 305);
  assert.equal(timeoutRun.phase, 'gameover');
  assert.equal(timeoutRun.outcome, 'timeout');
});

test('hazard bumps are forgiving and dialogue local AI responds with context', () => {
  const state = createInitialGameState('timed');
  state.coins = 5;
  state.speedBoostTimeLeft = 8;
  const lost = applyHazardBump(state);
  assert.equal(lost, 2);
  assert.equal(state.coins, 3);
  assert.equal(state.speedBoostTimeLeft, 0);

  const sanan = state.companions.find((c) => c.id === 'sanan')!;
  const ctx = {
    crystals: 4,
    crystalTarget: 10,
    coins: 10,
    beaconsLit: 1,
    totalBeacons: 3,
    firstTalkedId: 'sanan' as const,
    mostHelpedId: 'sanan' as const,
    superGadgetUnlocked: false,
    markersRevealed: false,
    gateOpened: false,
    hasRuinKey: false,
    raceActive: false,
    raceCompleted: false,
    companionsHelpedCount: 1,
  };
  const dlg = buildCompanionDialogue(sanan, ctx);
  assert.ok(dlg.choices.length >= 2);
  const reply = generateLocalCompanionReply(sanan, 'Where is the beacon?', ctx);
  assert.ok(reply.includes('Summit Beacons'));
});

test('multiplayer RoomRegistry syncs joins, positions, idempotent collectibles, and chat', () => {
  const registry = new RoomRegistry();
  const p1 = registry.joinRoom({ roomCode: 'sun 99!', name: 'Alice', accessory: 'cape' });
  const p2 = registry.joinRoom({ roomCode: 'SUN99', name: 'Bob', accessory: 'goggles' });

  assert.equal(p1.room.code, 'SUN99');
  assert.equal(p2.room.code, 'SUN99');
  assert.equal(p1.room.players.size, 2);

  // Position sync
  const moved = registry.updatePlayerState('SUN99', p1.player.id, { x: 12.5, z: -8.2, yaw: 1.4 });
  assert.equal(moved?.x, 12.5);
  assert.equal(moved?.z, -8.2);

  // Idempotent crystal & beacon collection
  const firstCrystal = registry.collectCrystal('SUN99', p1.player.id, 'c1');
  const dupCrystal = registry.collectCrystal('SUN99', p2.player.id, 'c1');
  assert.equal(firstCrystal.accepted, true);
  assert.equal(dupCrystal.accepted, false);
  assert.equal(firstCrystal.player?.score, 100);

  const firstBeacon = registry.lightBeacon('SUN99', p2.player.id, 0);
  const dupBeacon = registry.lightBeacon('SUN99', p1.player.id, 0);
  assert.equal(firstBeacon.accepted, true);
  assert.equal(dupBeacon.accepted, false);
  assert.equal(firstBeacon.player?.score, 250);

  // Chat & leave
  const chatMsg = registry.addChatMessage('SUN99', p1.player.id, 'Meet at West Watchtower!');
  assert.equal(chatMsg?.senderName, 'Alice');
  assert.equal(p1.room.chatHistory.length, 1);

  registry.leaveRoom('SUN99', p1.player.id);
  assert.equal(p2.room.players.size, 1);
  registry.leaveRoom('SUN99', p2.player.id);
  assert.equal(registry.rooms.has('SUN99'), false);
});

test('5 game options catalog, mini-game combo scoring, best scores, and timer completion', () => {
  assert.equal(MINI_GAME_CATALOG.length, 5);
  const state = createInitialGameState('chill');
  state.phase = 'playing';

  startMiniGame(state, 'target_blaster');
  assert.equal(state.miniGame.active, true);
  assert.equal(state.miniGame.activeId, 'target_blaster');

  // 4 consecutive hits build combo multiplier (x1, x1, x2, x2)
  assert.equal(scoreMiniGameHit(state, 25, true), 25);
  assert.equal(scoreMiniGameHit(state, 25, true), 25);
  assert.equal(scoreMiniGameHit(state, 25, true), 50);
  assert.equal(scoreMiniGameHit(state, 25, true), 50);
  assert.equal(state.miniGame.score, 150);

  // Timer expiration finishes mini-game, records bestScore, and grants coin bonus
  stepTimers(state, 46);
  assert.equal(state.miniGame.active, false);
  assert.equal(state.miniGame.bestScores.target_blaster, 150);
  assert.ok(state.coins > 5);

  // Explicit finishMiniGame works cleanly when idle
  assert.equal(finishMiniGame(state), 0);
});
