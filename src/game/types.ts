export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'timed' | 'chill' | 'multiplayer';

export type PlayerAccessory =
  | 'heroPack'
  | 'cape'
  | 'headband'
  | 'goggles'
  | 'hood'
  | 'satchel'
  | 'scarf';

export type MiniGameId =
  | 'expedition'
  | 'ring_race'
  | 'target_blaster'
  | 'coin_rush'
  | 'summit_crown';

export interface MiniGameCatalogEntry {
  id: MiniGameId;
  title: string;
  host: string;
  tagline: string;
  durationSec: number;
  multiplayerFriendly: boolean;
  accentColor: string;
}

export interface MiniGameState {
  activeId: MiniGameId;
  active: boolean;
  score: number;
  timeLeft: number;
  combo: number;
  hits: number;
  bestScores: Record<MiniGameId, number>;
}

export type CompanionId =
  | 'sanan'
  | 'khyam'
  | 'talha'
  | 'sangeen'
  | 'hassan'
  | 'azan'
  | 'azlan';

export type CompanionAIState =
  | 'idle'
  | 'wander'
  | 'wave'
  | 'converse'
  | 'follow'
  | 'cheer';

export type MemoryTag =
  | 'talkedFirst'
  | 'helpedMost'
  | 'briefedBySanan'
  | 'raceStarted'
  | 'raceWon'
  | 'gadgetUnlocked'
  | 'markersRevealed'
  | 'tradedTime'
  | 'tradedMagnet'
  | 'riddleSolved'
  | 'keyFound'
  | 'gateOpened'
  | 'mysteryOpened'
  | 'beaconLit';

export interface CompanionRuntime {
  id: CompanionId;
  name: string;
  role: string;
  accentColor: string;
  shirtHex: number;
  trimHex: number;
  hatHex: number;
  skinHex: number;
  friendship: number; // -50 to 100
  helpCount: number;
  talkCount: number;
  aiState: CompanionAIState;
  stateTimer: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  facing: number;
  speechText: string;
  speechTimer: number;
  memory: MemoryTag[];
}

export interface DialogueChoice {
  id: string;
  label: string;
  friendshipDelta: number;
  action?:
    | 'close'
    | 'start_race'
    | 'start_target_blaster'
    | 'start_coin_rush'
    | 'start_summit_crown'
    | 'unlock_gadget'
    | 'reveal_markers'
    | 'buy_time'
    | 'buy_magnet'
    | 'answer_riddle_correct'
    | 'answer_riddle_wrong'
    | 'open_gate_with_key'
    | 'drop_mystery';
  replyText: string;
  grantMemory?: MemoryTag;
}

export interface ActiveDialogue {
  companionId: CompanionId;
  greeting: string;
  choices: DialogueChoice[];
  chatHistory: Array<{ sender: 'player' | 'npc'; text: string }>;
  liveAiNotice?: string;
}

export interface GameSettings {
  soundEnabled: boolean;
  autoFollowCamera: boolean;
  aiChatMode: boolean;
  touchControlsMode: 'auto' | 'on' | 'off';
}

export interface BeaconState {
  id: number;
  name: string;
  x: number;
  z: number;
  lit: boolean;
}

export interface InteractPrompt {
  label: string;
  targetType: 'companion' | 'beacon' | 'gift' | 'key';
  targetId: string;
}

export interface RaceState {
  active: boolean;
  ringsCollected: number;
  totalRings: number;
  timeLeft: number;
  completed: boolean;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  colorHex: number;
  accentColor: string;
  accessory: PlayerAccessory;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  jumping: boolean;
  score: number;
  crystals: number;
  emote?: string;
  emoteTimer?: number;
}

export interface MultiplayerChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  accentColor: string;
  text: string;
  timestamp: number;
}

export interface MultiplayerSnapshot {
  connected: boolean;
  status: 'offline' | 'connecting' | 'connected' | 'reconnecting';
  roomCode: string;
  localPlayerId: string | null;
  localPlayerName: string;
  players: RemotePlayerState[];
  chatMessages: MultiplayerChatMessage[];
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  outcome: 'victory' | 'timeout' | null;
  score: number;
  crystals: number;
  crystalTarget: number;
  totalWorldCrystals: number;
  coins: number;
  beaconsLit: number;
  totalBeacons: number;
  timeRemaining: number;
  elapsedTime: number;
  superGadgetUnlocked: boolean;
  magnetTimeLeft: number;
  speedBoostTimeLeft: number;
  markersRevealed: boolean;
  gateOpened: boolean;
  hasRuinKey: boolean;
  firstTalkedId: CompanionId | null;
  mostHelpedId: CompanionId | null;
  race: RaceState;
  miniGame: MiniGameState;
  multiplayer: MultiplayerSnapshot;
  beacons: BeaconState[];
  companions: Array<{
    id: CompanionId;
    name: string;
    role: string;
    accentColor: string;
    friendship: number;
    helpCount: number;
    aiState: CompanionAIState;
    memory: MemoryTag[];
    x: number;
    z: number;
  }>;
  playerPos: { x: number; y: number; z: number; yaw: number };
  nextCrystalPos: { x: number; z: number } | null;
  interactPrompt: InteractPrompt | null;
  bannerMessage: string | null;
}
