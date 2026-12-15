import {
  MiniGameId,
  MultiplayerChatMessage,
  PlayerAccessory,
  RemotePlayerState,
} from './types';

export interface ServerRoomState {
  code: string;
  players: Map<string, RemotePlayerState>;
  collectedCrystals: Set<string>;
  litBeacons: Set<number>;
  chatHistory: MultiplayerChatMessage[];
  activeMiniGame: { id: MiniGameId; startedBy: string; endsAt: number } | null;
  createdAt: number;
}

export const PLAYER_PALETTE: Array<{ colorHex: number; accentColor: string }> = [
  { colorHex: 0x0284c7, accentColor: '#38bdf8' },
  { colorHex: 0x10b981, accentColor: '#34d399' },
  { colorHex: 0xf59e0b, accentColor: '#fbbf24' },
  { colorHex: 0xec4899, accentColor: '#f472b6' },
  { colorHex: 0x8b5cf6, accentColor: '#a78bfa' },
  { colorHex: 0xef4444, accentColor: '#f87171' },
];

export function normalizeRoomCode(raw?: string): string {
  const cleaned = (raw ?? 'SUN01')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
  return cleaned || 'SUN01';
}

export function sanitizePlayerName(raw?: string, fallbackIdx = 1): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 18);
  return trimmed || `Explorer ${fallbackIdx}`;
}

export class RoomRegistry {
  public rooms: Map<string, ServerRoomState> = new Map();
  private seq = 1;

  public getOrCreateRoom(rawCode?: string): ServerRoomState {
    const code = normalizeRoomCode(rawCode);
    let room = this.rooms.get(code);
    if (!room) {
      room = {
        code,
        players: new Map(),
        collectedCrystals: new Set(),
        litBeacons: new Set(),
        chatHistory: [],
        activeMiniGame: null,
        createdAt: Date.now(),
      };
      this.rooms.set(code, room);
    }
    return room;
  }

  public joinRoom(options: {
    roomCode?: string;
    name?: string;
    accessory?: PlayerAccessory;
    x?: number;
    y?: number;
    z?: number;
    yaw?: number;
  }): { room: ServerRoomState; player: RemotePlayerState } {
    const room = this.getOrCreateRoom(options.roomCode);
    const idx = this.seq++;
    const playerId = `p_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    const palette = PLAYER_PALETTE[(room.players.size + idx) % PLAYER_PALETTE.length];

    const player: RemotePlayerState = {
      id: playerId,
      name: sanitizePlayerName(options.name, room.players.size + 1),
      colorHex: palette.colorHex,
      accentColor: palette.accentColor,
      accessory: options.accessory ?? 'heroPack',
      x: typeof options.x === 'number' ? options.x : 0,
      y: typeof options.y === 'number' ? options.y : 0.35,
      z: typeof options.z === 'number' ? options.z : 7.5,
      yaw: typeof options.yaw === 'number' ? options.yaw : Math.PI,
      speed: 0,
      jumping: false,
      score: 0,
      crystals: 0,
    };

    room.players.set(playerId, player);
    return { room, player };
  }

  public leaveRoom(roomCode: string, playerId: string): boolean {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return false;
    const removed = room.players.delete(playerId);
    if (room.players.size === 0 && room.code !== 'SUN01') {
      this.rooms.delete(room.code);
    }
    return removed;
  }

  public updatePlayerState(
    roomCode: string,
    playerId: string,
    patch: Partial<
      Pick<
        RemotePlayerState,
        'x' | 'y' | 'z' | 'yaw' | 'speed' | 'jumping' | 'score' | 'crystals'
      >
    >,
  ): RemotePlayerState | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return null;
    const player = room.players.get(playerId);
    if (!player) return null;

    if (typeof patch.x === 'number' && Number.isFinite(patch.x)) player.x = patch.x;
    if (typeof patch.y === 'number' && Number.isFinite(patch.y)) player.y = patch.y;
    if (typeof patch.z === 'number' && Number.isFinite(patch.z)) player.z = patch.z;
    if (typeof patch.yaw === 'number' && Number.isFinite(patch.yaw)) player.yaw = patch.yaw;
    if (typeof patch.speed === 'number' && Number.isFinite(patch.speed)) player.speed = patch.speed;
    if (typeof patch.jumping === 'boolean') player.jumping = patch.jumping;
    if (typeof patch.score === 'number' && Number.isFinite(patch.score)) {
      player.score = Math.max(player.score, Math.round(patch.score));
    }
    if (typeof patch.crystals === 'number' && Number.isFinite(patch.crystals)) {
      player.crystals = Math.max(player.crystals, Math.round(patch.crystals));
    }
    return player;
  }

  public collectCrystal(
    roomCode: string,
    playerId: string,
    crystalId: string,
  ): { accepted: boolean; player: RemotePlayerState | null; totalCrystals: number } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !crystalId) {
      return { accepted: false, player: null, totalCrystals: 0 };
    }
    const player = room.players.get(playerId) ?? null;
    if (room.collectedCrystals.has(crystalId)) {
      return { accepted: false, player, totalCrystals: room.collectedCrystals.size };
    }
    room.collectedCrystals.add(crystalId);
    if (player) {
      player.crystals += 1;
      player.score += 100;
    }
    return { accepted: true, player, totalCrystals: room.collectedCrystals.size };
  }

  public lightBeacon(
    roomCode: string,
    playerId: string,
    beaconId: number,
  ): { accepted: boolean; player: RemotePlayerState | null; totalLit: number } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !Number.isInteger(beaconId) || beaconId < 0 || beaconId > 2) {
      return { accepted: false, player: null, totalLit: 0 };
    }
    const player = room.players.get(playerId) ?? null;
    if (room.litBeacons.has(beaconId)) {
      return { accepted: false, player, totalLit: room.litBeacons.size };
    }
    room.litBeacons.add(beaconId);
    if (player) {
      player.score += 250;
    }
    return { accepted: true, player, totalLit: room.litBeacons.size };
  }

  public addChatMessage(
    roomCode: string,
    playerId: string,
    rawText: string,
  ): MultiplayerChatMessage | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return null;
    const player = room.players.get(playerId);
    if (!player) return null;
    const text = rawText.trim().slice(0, 140);
    if (!text) return null;

    const msg: MultiplayerChatMessage = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: player.id,
      senderName: player.name,
      accentColor: player.accentColor,
      text,
      timestamp: Date.now(),
    };
    room.chatHistory.push(msg);
    if (room.chatHistory.length > 25) {
      room.chatHistory.shift();
    }
    return msg;
  }

  public resetRoom(roomCode: string): ServerRoomState | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return null;
    room.collectedCrystals.clear();
    room.litBeacons.clear();
    room.activeMiniGame = null;
    for (const p of room.players.values()) {
      p.score = 0;
      p.crystals = 0;
    }
    return room;
  }

  public listRooms(): Array<{
    code: string;
    playerCount: number;
    crystalsCollected: number;
    beaconsLit: number;
  }> {
    this.getOrCreateRoom('SUN01');
    return Array.from(this.rooms.values()).map((r) => ({
      code: r.code,
      playerCount: r.players.size,
      crystalsCollected: r.collectedCrystals.size,
      beaconsLit: r.litBeacons.size,
    }));
  }
}
