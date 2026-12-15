import {
  ActiveDialogue,
  CompanionAIState,
  CompanionId,
  CompanionRuntime,
  DialogueChoice,
  MemoryTag,
} from './types';
import { distance2D } from './worldMath';

export interface CompanionBlueprint {
  id: CompanionId;
  name: string;
  role: string;
  personality: string;
  accentColor: string;
  shirtHex: number;
  trimHex: number;
  hatHex: number;
  skinHex: number;
  homeX: number;
  homeZ: number;
  wanderRadius: number;
  accessory: 'cape' | 'headband' | 'goggles' | 'hood' | 'apron' | 'satchel' | 'scarf';
}

export const COMPANION_BLUEPRINTS: CompanionBlueprint[] = [
  {
    id: 'sanan',
    name: 'Sanan',
    role: 'Camp Leader',
    personality: 'Calm, encouraging strategist who keeps everyone united and celebrates every milestone.',
    accentColor: '#2563EB',
    shirtHex: 0x2563eb,
    trimHex: 0xf59e0b,
    hatHex: 0x1e3a8a,
    skinHex: 0xf1c29b,
    homeX: 2.5,
    homeZ: 5.2,
    wanderRadius: 1.8,
    accessory: 'cape',
  },
  {
    id: 'khyam',
    name: 'Khyam',
    role: 'Speed Runner',
    personality: 'Energetic parkour sprinter who loves friendly races and cheering fast runs.',
    accentColor: '#EA580C',
    shirtHex: 0xea580c,
    trimHex: 0xfef08a,
    hatHex: 0xc2410c,
    skinHex: 0xe8b288,
    homeX: -6.5,
    homeZ: 8.5,
    wanderRadius: 4.5,
    accessory: 'headband',
  },
  {
    id: 'talha',
    name: 'Talha',
    role: 'Gadget Maker',
    personality: 'Witty inventor obsessed with spring-loaded boots, crystal resonance, and clever shortcuts.',
    accentColor: '#0D9488',
    shirtHex: 0x0d9488,
    trimHex: 0xfbbf24,
    hatHex: 0x115e59,
    skinHex: 0xf3c6a0,
    homeX: 12.5,
    homeZ: -4.5,
    wanderRadius: 2.5,
    accessory: 'goggles',
  },
  {
    id: 'sangeen',
    name: 'Sangeen',
    role: 'Bridge Watchman',
    personality: 'Steady, observant lookout who spots hidden crystals and keeps bridges safe.',
    accentColor: '#475569',
    shirtHex: 0x334155,
    trimHex: 0x38bdf8,
    hatHex: 0x1e293b,
    skinHex: 0xdca57d,
    homeX: -6.2,
    homeZ: 1.8,
    wanderRadius: 2.0,
    accessory: 'hood',
  },
  {
    id: 'hassan',
    name: 'Hassan',
    role: 'Valley Shopkeeper',
    personality: 'Warm, sharp-eyed merchant who always has a fair deal for glowing coins.',
    accentColor: '#D97706',
    shirtHex: 0xd97706,
    trimHex: 0x991b1b,
    hatHex: 0x78350f,
    skinHex: 0xe5b186,
    homeX: 11.2,
    homeZ: 10.5,
    wanderRadius: 2.2,
    accessory: 'apron',
  },
  {
    id: 'azan',
    name: 'Azan',
    role: 'Ruin Explorer',
    personality: 'Curious puzzle-hunter fascinated by ancient valley stonework and riddles.',
    accentColor: '#7C3AED',
    shirtHex: 0x6d28d9,
    trimHex: 0xfde68a,
    hatHex: 0x4c1d95,
    skinHex: 0xf0be96,
    homeX: 5.0,
    homeZ: -23.5,
    wanderRadius: 2.2,
    accessory: 'satchel',
  },
  {
    id: 'azlan',
    name: 'Azlan',
    role: 'Wildcard Friend',
    personality: 'Playful, unpredictable prankster-ally who drops mystery gift boxes and tracks crew gossip.',
    accentColor: '#DB2777',
    shirtHex: 0xdb2777,
    trimHex: 0x2dd4bf,
    hatHex: 0x9d174d,
    skinHex: 0xebba92,
    homeX: -2.5,
    homeZ: 18.0,
    wanderRadius: 6.5,
    accessory: 'scarf',
  },
];

export const BANTER_PAIRS: Array<{
  a: CompanionId;
  b: CompanionId;
  lineA: string;
  lineB: string;
}> = [
  {
    a: 'sanan',
    b: 'hassan',
    lineA: 'Hassan, are the camp supplies ready?',
    lineB: 'Stocked up! Coins for boosts anytime!',
  },
  {
    a: 'khyam',
    b: 'sangeen',
    lineA: 'Bet I can cross that bridge in two jumps!',
    lineB: 'Easy, Khyam—watch your footing!',
  },
  {
    a: 'talha',
    b: 'sanan',
    lineA: 'Wait till you test my Super Jump boots!',
    lineB: 'Keep the workshop sparks away from camp!',
  },
  {
    a: 'azlan',
    b: 'khyam',
    lineA: 'Dropped another mystery box on the meadow!',
    lineB: 'Is it speed boots or a bounce prank this time?!',
  },
  {
    a: 'azan',
    b: 'talha',
    lineA: 'The northern gate runes match crystal tones.',
    lineB: 'Ooh, save a shard for my workbench!',
  },
];

export function createInitialCompanions(): CompanionRuntime[] {
  return COMPANION_BLUEPRINTS.map((bp, idx) => ({
    id: bp.id,
    name: bp.name,
    role: bp.role,
    accentColor: bp.accentColor,
    shirtHex: bp.shirtHex,
    trimHex: bp.trimHex,
    hatHex: bp.hatHex,
    skinHex: bp.skinHex,
    friendship: 20,
    helpCount: 0,
    talkCount: 0,
    aiState: 'idle',
    stateTimer: 1.5 + idx * 0.6,
    x: bp.homeX,
    z: bp.homeZ,
    homeX: bp.homeX,
    homeZ: bp.homeZ,
    targetX: bp.homeX,
    targetZ: bp.homeZ,
    facing: idx % 2 === 0 ? 0.3 : -0.4,
    speechText: '',
    speechTimer: 0,
    memory: [],
  }));
}

export function clampFriendship(val: number): number {
  return Math.max(-50, Math.min(100, Math.round(val)));
}

export function addMemoryTag(companion: CompanionRuntime, tag: MemoryTag): void {
  if (!companion.memory.includes(tag)) {
    companion.memory.push(tag);
  }
}

export function getMostHelpedCompanion(
  companions: CompanionRuntime[],
): CompanionId | null {
  let best: CompanionRuntime | null = null;
  for (const c of companions) {
    if (c.helpCount > 0 && (!best || c.helpCount > best.helpCount)) {
      best = c;
    }
  }
  return best ? best.id : null;
}

export function updateCompanionAI(
  companions: CompanionRuntime[],
  playerX: number,
  playerZ: number,
  dt: number,
  elapsed: number,
  beaconsLit: number,
): void {
  // Update speech timers first
  for (const c of companions) {
    if (c.speechTimer > 0) {
      c.speechTimer = Math.max(0, c.speechTimer - dt);
      if (c.speechTimer === 0) {
        c.speechText = '';
      }
    }
  }

  // Trigger occasional ambient pair banter when two companions are nearby
  for (let i = 0; i < BANTER_PAIRS.length; i++) {
    const pair = BANTER_PAIRS[i];
    const ca = companions.find((c) => c.id === pair.a);
    const cb = companions.find((c) => c.id === pair.b);
    if (!ca || !cb) continue;
    const dist = distance2D(ca.x, ca.z, cb.x, cb.z);
    if (
      dist < 14 &&
      ca.speechTimer <= 0 &&
      cb.speechTimer <= 0 &&
      Math.floor((elapsed + i * 7) * 10) % 190 === 0
    ) {
      ca.speechText = pair.lineA;
      ca.speechTimer = 3.6;
      cb.speechText = pair.lineB;
      cb.speechTimer = 3.8;
      ca.aiState = 'converse';
      cb.aiState = 'converse';
      ca.stateTimer = 3.2;
      cb.stateTimer = 3.2;
    }
  }

  for (let i = 0; i < companions.length; i++) {
    const c = companions[i];
    const bp = COMPANION_BLUEPRINTS[i];
    const distToPlayer = distance2D(c.x, c.z, playerX, playerZ);

    // Wave warmly when player gets close
    if (distToPlayer < 7.5 && c.aiState !== 'follow' && c.aiState !== 'cheer') {
      c.aiState = 'wave';
      c.facing = Math.atan2(playerX - c.x, playerZ - c.z);
      c.stateTimer = 1.4;
      continue;
    }

    c.stateTimer -= dt;

    if (c.aiState === 'follow') {
      if (distToPlayer > 16 || c.stateTimer <= 0) {
        c.aiState = 'idle';
        c.stateTimer = 2.0;
      } else if (distToPlayer > 3.2) {
        const dx = playerX - c.x;
        const dz = playerZ - c.z;
        const len = Math.hypot(dx, dz) || 1;
        const speed = 3.6;
        c.x += (dx / len) * speed * dt;
        c.z += (dz / len) * speed * dt;
        c.facing = Math.atan2(dx, dz);
      }
      continue;
    }

    if (c.aiState === 'cheer') {
      c.facing = Math.atan2(playerX - c.x, playerZ - c.z);
      if (c.stateTimer <= 0) {
        c.aiState = 'idle';
        c.stateTimer = 2.0;
      }
      continue;
    }

    if (c.aiState === 'wander') {
      const dx = c.targetX - c.x;
      const dz = c.targetZ - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35 || c.stateTimer <= 0) {
        c.aiState = 'idle';
        c.stateTimer = 2.2 + ((i * 0.7) % 2.0);
      } else {
        const speed = c.id === 'khyam' ? 3.4 : 1.75;
        c.x += (dx / dist) * speed * dt;
        c.z += (dz / dist) * speed * dt;
        c.facing = Math.atan2(dx, dz);
      }
      continue;
    }

    // idle or converse or wave expiring
    if (c.stateTimer <= 0) {
      if (beaconsLit === 3) {
        c.aiState = 'cheer';
        c.stateTimer = 4.0;
      } else {
        const angle = (elapsed * 1.37 + i * 2.1) % (Math.PI * 2);
        const r = bp.wanderRadius * (0.4 + ((i * 0.23) % 0.6));
        c.targetX = c.homeX + Math.cos(angle) * r;
        c.targetZ = c.homeZ + Math.sin(angle) * r;
        c.aiState = 'wander';
        c.stateTimer = 3.5;
      }
    }
  }
}

export interface DialogueContext {
  crystals: number;
  crystalTarget: number;
  coins: number;
  beaconsLit: number;
  totalBeacons: number;
  firstTalkedId: CompanionId | null;
  mostHelpedId: CompanionId | null;
  superGadgetUnlocked: boolean;
  markersRevealed: boolean;
  gateOpened: boolean;
  hasRuinKey: boolean;
  raceActive: boolean;
  raceCompleted: boolean;
  companionsHelpedCount: number;
}

export function buildCompanionDialogue(
  companion: CompanionRuntime,
  ctx: DialogueContext,
): ActiveDialogue {
  const firstNote =
    ctx.firstTalkedId === companion.id
      ? ' (You came to me first—I never forget that!)'
      : '';
  const choices: DialogueChoice[] = [];
  let greeting = '';

  switch (companion.id) {
    case 'sanan': {
      if (ctx.beaconsLit === 0) {
        greeting = `Welcome to Suncrown Valley! Collect ${ctx.crystalTarget} Golden Crystals and light all ${ctx.totalBeacons} Summit Beacons to wake the valley.${firstNote}`;
      } else if (ctx.beaconsLit < ctx.totalBeacons) {
        greeting = `Awesome work—${ctx.beaconsLit} of ${ctx.totalBeacons} Beacons are blazing! Keep gathering crystals (${ctx.crystals}/${ctx.crystalTarget}) and light the remaining summits.${firstNote}`;
      } else {
        greeting = `All ${ctx.totalBeacons} Summit Beacons are lit! Once you hold ${ctx.crystalTarget} crystals, the Valley Celebration begins!${firstNote}`;
      }
      choices.push(
        {
          id: 'sanan_plan',
          label: 'Who should I visit first?',
          friendshipDelta: 10,
          grantMemory: 'briefedBySanan',
          replyText:
            'Khyam by the path has a quick ring race, Talha upgrades your jump after 2 crystals, and Sangeen at the bridge marks hidden shards!',
        },
        {
          id: 'sanan_status',
          label: 'Check our valley progress',
          friendshipDelta: 8,
          grantMemory: 'briefedBySanan',
          replyText: `You have ${ctx.crystals}/${ctx.crystalTarget} crystals and ${ctx.beaconsLit}/${ctx.totalBeacons} beacons lit. The whole crew is rooting for you!`,
        },
        {
          id: 'sanan_cheer',
          label: 'Count on me, Leader!',
          friendshipDelta: 12,
          action: 'close',
          replyText: 'That spirit lights up the whole camp. Go shine out there!',
        },
      );
      break;
    }
    case 'khyam': {
      if (ctx.raceCompleted) {
        greeting = `Still catching my breath from that sprint! You tore through those rings like lightning.${firstNote}`;
        choices.push({
          id: 'khyam_rematch',
          label: 'Let’s sprint together later!',
          friendshipDelta: 10,
          action: 'close',
          replyText: 'Anytime! Keep using those glowing Speed Pads!',
        });
      } else if (ctx.raceActive) {
        greeting = 'The ring course is live right now! Dash through all 4 glowing rings before the clock ticks down!';
        choices.push({
          id: 'khyam_go',
          label: 'Back to the course!',
          friendshipDelta: 5,
          action: 'close',
          replyText: 'Go, go, go!',
        });
      } else {
        greeting = `Ready to move? I set up an easy 4-ring path race right along this meadow. Beat it and that bonus Golden Crystal is yours!${firstNote}`;
        choices.push(
          {
            id: 'khyam_start',
            label: 'Start the Ring Race!',
            friendshipDelta: 12,
            action: 'start_race',
            grantMemory: 'raceStarted',
            replyText: '3, 2, 1—go! Follow the glowing golden rings!',
          },
          {
            id: 'khyam_tips',
            label: 'Any parkour tips?',
            friendshipDelta: 6,
            replyText:
              'Hit the turquoise Speed Pads and cyan Jump Pads—they launch you effortlessly across ridges!',
          },
        );
      }
      break;
    }
    case 'talha': {
      if (ctx.superGadgetUnlocked) {
        greeting = `How are the Sky-Spring Boots treating you? Want to test your aim in my Starlight Target Range?${firstNote}`;
        choices.push(
          {
            id: 'talha_blaster',
            label: 'Play Starlight Target Range!',
            friendshipDelta: 12,
            action: 'start_target_blaster',
            replyText: 'Targets launched! Press F or Throw Orb to blast them for combo points!',
          },
          {
            id: 'talha_love',
            label: 'Best gadget in the valley!',
            friendshipDelta: 10,
            action: 'close',
            replyText: 'Haha, tell Sanan my workshop actually pays off!',
          },
        );
      } else if (ctx.crystals >= 2) {
        greeting = `Whoa, you’ve already gathered ${ctx.crystals} Golden Crystals! Let me tune your boots with them—you’ll keep your crystals AND gain permanent Super Jump + Speed!${firstNote}`;
        choices.push(
          {
            id: 'talha_craft',
            label: 'Upgrade my boots! (Free)',
            friendshipDelta: 18,
            action: 'unlock_gadget',
            grantMemory: 'gadgetUnlocked',
            replyText:
              'ZAP! Calibration complete—Super Jump and Speed Boost are permanently online!',
          },
          {
            id: 'talha_blaster',
            label: 'Play Starlight Target Range!',
            friendshipDelta: 10,
            action: 'start_target_blaster',
            replyText: 'Targets launched! Press F or Throw Orb to blast them for combo points!',
          },
        );
      } else {
        greeting = `Welcome to my workshop! Collect 2 Golden Crystals for Sky-Spring Boots—or try my Starlight Target Range right now!${firstNote}`;
        choices.push(
          {
            id: 'talha_blaster',
            label: 'Play Starlight Target Range!',
            friendshipDelta: 10,
            action: 'start_target_blaster',
            replyText: 'Targets launched! Press F or Throw Orb to blast them for combo points!',
          },
          {
            id: 'talha_ok',
            label: `I’ll find ${2 - ctx.crystals} more and come right back!`,
            friendshipDelta: 8,
            action: 'close',
            replyText: 'Deal! My wrench is warmed up and waiting.',
          },
        );
      }
      break;
    }
    case 'sangeen': {
      if (ctx.markersRevealed) {
        greeting = `Look toward the treeline and eastern ridge—my sky-flare beacons are marking every hidden Golden Crystal.${firstNote}`;
        choices.push(
          {
            id: 'sangeen_crown',
            label: 'Play Summit Crown Hold!',
            friendshipDelta: 12,
            action: 'start_summit_crown',
            replyText: 'Crown beacon active in the plaza! Hold your ground inside the glowing ring!',
          },
          {
            id: 'sangeen_thanks',
            label: 'Those sky markers help a ton!',
            friendshipDelta: 10,
            action: 'close',
            replyText: 'Watch the rolling hazards near the ruins—they bump coins loose, though they cannot hurt you badly.',
          },
        );
      } else {
        greeting = `Bridge is clear and sturdy. Want me to fire up glowing sky markers above the hidden Golden Crystals?${firstNote}`;
        choices.push(
          {
            id: 'sangeen_mark',
            label: 'Yes, mark hidden crystals!',
            friendshipDelta: 15,
            action: 'reveal_markers',
            grantMemory: 'markersRevealed',
            replyText:
              'Flares launched! Look for tall golden light pillars rising above hidden crystals.',
          },
          {
            id: 'sangeen_crown',
            label: 'Play Summit Crown Hold!',
            friendshipDelta: 10,
            action: 'start_summit_crown',
            replyText: 'Crown beacon active in the plaza! Hold your ground inside the glowing ring!',
          },
          {
            id: 'sangeen_warn',
            label: 'Any hazards ahead?',
            friendshipDelta: 8,
            replyText:
              'A few spinning stone drones patrol the outer trails. Hop over them or dash wide—no stress!',
          },
        );
      }
      break;
    }
    case 'hassan': {
      greeting = `Step right up! You’ve got ${ctx.coins} glowing coins. Need extra beacon time, a Crystal Magnet, or a Coin Frenzy challenge?${firstNote}`;
      choices.push(
        {
          id: 'hassan_frenzy',
          label: 'Play River Coin Frenzy!',
          friendshipDelta: 12,
          action: 'start_coin_rush',
          replyText: 'Scatter the treasure! Grab the wave of golden & ruby coins across the bridges!',
        },
        {
          id: 'hassan_time',
          label: 'Buy +60s Extra Time (10 Coins)',
          friendshipDelta: 10,
          action: 'buy_time',
          grantMemory: 'tradedTime',
          replyText:
            ctx.coins >= 10
              ? 'Pleasure doing business! Added 60 calm seconds to the valley sundial!'
              : 'Ah, you need 10 coins for the sundial charm—grab a few along the bridge path!',
        },
        {
          id: 'hassan_magnet',
          label: 'Buy Crystal Magnet 45s (15 Coins)',
          friendshipDelta: 12,
          action: 'buy_magnet',
          grantMemory: 'tradedMagnet',
          replyText:
            ctx.coins >= 15
              ? 'Magnet aura active! Coins and crystals will glide straight to you!'
              : 'You need 15 coins for the Magnet Charm—check Azlan’s gift boxes or the meadows!',
        },
      );
      break;
    }
    case 'azan': {
      if (ctx.gateOpened) {
        greeting = `The ancient gate stands wide open! Enjoy the shortcut up to the North Ruin Peak Beacon.${firstNote}`;
        choices.push({
          id: 'azan_done',
          label: 'See you at the summit!',
          friendshipDelta: 10,
          action: 'close',
          replyText: 'May the old stones guide your steps!',
        });
      } else {
        greeting = `This ancient stone gate seals a shortcut and a bonus Golden Crystal! Unlock it by solving my riddle—or bring me the glowing Ruin Key west of the river.${firstNote}`;
        if (ctx.hasRuinKey) {
          choices.push({
            id: 'azan_key',
            label: 'Use the Ruin Key I found!',
            friendshipDelta: 18,
            action: 'open_gate_with_key',
            grantMemory: 'gateOpened',
            replyText:
              'You found the lost Ruin Key! The ancient gate rises—claim the crystal inside!',
          });
        }
        choices.push(
          {
            id: 'azan_riddle_ok',
            label: 'Riddle: "A Golden Crystal!"',
            friendshipDelta: 16,
            action: 'answer_riddle_correct',
            grantMemory: 'riddleSolved',
            replyText:
              'Spot on! "What shines without flame and wakes the ancient stones?" A Golden Crystal! Gate unlocked!',
          },
          {
            id: 'azan_riddle_no',
            label: 'Riddle: "A sleepy pinecone?"',
            friendshipDelta: 4,
            action: 'answer_riddle_wrong',
            replyText:
              'Haha, close in spirit! Hint: you’re collecting 10 of them across the valley—try again or grab the key west of the river!',
          },
        );
      }
      break;
    }
    case 'azlan': {
      const friendComment =
        ctx.companionsHelpedCount >= 3
          ? `Word around camp is you’ve already helped ${ctx.companionsHelpedCount} friends—even Sangeen is smiling!`
          : 'Try helping a few more crew members—I love watching the camp gossip spread!';
      greeting = `Surprise! ${friendComment} Want me to toss down a fresh Mystery Gift Box right now?${firstNote}`;
      choices.push(
        {
          id: 'azlan_box',
          label: 'Drop a Mystery Gift Box!',
          friendshipDelta: 14,
          action: 'drop_mystery',
          grantMemory: 'mysteryOpened',
          replyText:
            'Boom! Fresh Mystery Box right beside me—walk into it to see if you get coins, speed, or a bouncy surprise!',
        },
        {
          id: 'azlan_gossip',
          label: 'What’s the camp gossip?',
          friendshipDelta: 8,
          replyText: ctx.mostHelpedId
            ? `Everyone noticed how much you’ve teamed up with ${ctx.mostHelpedId.toUpperCase()}! Sanan says we’re ahead of schedule.`
            : 'Talk to Sanan, Khyam, or Talha—the crew always shares tips about whoever helps them!',
        },
      );
      break;
    }
  }

  return {
    companionId: companion.id,
    greeting,
    choices,
    chatHistory: [{ sender: 'npc', text: greeting }],
  };
}

export function generateLocalCompanionReply(
  companion: CompanionRuntime,
  question: string,
  ctx: DialogueContext,
): string {
  const q = question.toLowerCase();
  const mood =
    companion.friendship >= 60
      ? 'My favorite trail partner! '
      : companion.friendship >= 35
        ? 'Good to chat with you! '
        : '';

  if (q.includes('beacon') || q.includes('win') || q.includes('goal')) {
    return `${mood}Light all ${ctx.totalBeacons} Summit Beacons (West Watchtower, North Ruin Peak, East Sun Summit) and gather ${ctx.crystalTarget} crystals! (${ctx.beaconsLit}/${ctx.totalBeacons} lit so far.)`;
  }
  if (q.includes('key') || q.includes('gate') || q.includes('azan')) {
    return `${mood}Azan guards the Ancient Ruin Gate to the north. Solve his crystal riddle or grab the glowing Ruin Key just west across the northern stepping stones!`;
  }
  if (q.includes('jump') || q.includes('fast') || q.includes('speed') || q.includes('talha')) {
    return `${mood}Talha at the eastern workshop upgrades your boots with permanent Super Jump and Speed once you’ve collected 2 Golden Crystals!`;
  }
  if (q.includes('coin') || q.includes('shop') || q.includes('hassan') || q.includes('time')) {
    return `${mood}Hassan at the camp market trades coins for +60s Extra Time or a 45s Crystal Magnet. Azlan’s mystery boxes often shower extra coins too!`;
  }
  if (q.includes('crystal') || q.includes('where') || q.includes('find')) {
    return `${mood}You have ${ctx.crystals} of ${ctx.crystalTarget} Golden Crystals. Check near the Wooden Bridge, Talha’s Workshop, or ask Sangeen to launch sky markers for hidden ones!`;
  }

  const bp = COMPANION_BLUEPRINTS.find((b) => b.id === companion.id);
  const firstRef =
    ctx.firstTalkedId === companion.id
      ? 'I still remember you chatting with me first when you arrived! '
      : '';

  return `${mood}${firstRef}As ${companion.role}, I’d say keep exploring the sunlit trails! ${bp?.personality ?? ''} Right now we’re at ${ctx.crystals}/${ctx.crystalTarget} crystals and ${ctx.beaconsLit}/${ctx.totalBeacons} beacons.`;
}
