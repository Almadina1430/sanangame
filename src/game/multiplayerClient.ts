import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import {
  MiniGameId,
  MultiplayerChatMessage,
  MultiplayerSnapshot,
  PlayerAccessory,
  RemotePlayerState,
} from './types';

export interface MultiplayerClientCallbacks {
  onSnapshot: (snapshot: MultiplayerSnapshot) => void;
  onCrystalCollectedRemote: (crystalId: string, byName: string) => void;
  onBeaconLitRemote: (beaconId: number, byName: string) => void;
  onMiniGameStartedRemote: (miniGameId: MiniGameId, byName: string) => void;
  onRoomResetRemote: () => void;
  onInitSync: (payload: {
    collectedCrystals: string[];
    litBeacons: number[];
  }) => void;
}

type PresencePayload = {
  player?: RemotePlayerState;
  collectedCrystals?: string[];
  litBeacons?: number[];
};

const PLAYER_PALETTE = [
  { colorHex: 0x0284c7, accentColor: '#38bdf8' },
  { colorHex: 0x10b981, accentColor: '#34d399' },
  { colorHex: 0xf59e0b, accentColor: '#fbbf24' },
  { colorHex: 0xec4899, accentColor: '#f472b6' },
  { colorHex: 0x8b5cf6, accentColor: '#a78bfa' },
  { colorHex: 0xef4444, accentColor: '#f87171' },
];

let cachedSupabase: ReturnType<typeof createClient> | null = null;

function getSupabaseClient(): ReturnType<typeof createClient> | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = (
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!url || !key) return null;
  if (cachedSupabase) return cachedSupabase;

  try {
    cachedSupabase = createClient(url, key, {
      realtime: { params: { eventsPerSecond: 30 } },
    });
    return cachedSupabase;
  } catch (error) {
    console.error('Supabase multiplayer could not start:', error);
    return null;
  }
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function paletteFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return PLAYER_PALETTE[Math.abs(hash) % PLAYER_PALETTE.length];
}

export class MultiplayerClient {
  private callbacks: MultiplayerClientCallbacks;
  private channel: RealtimeChannel | null = null;
  private status: MultiplayerSnapshot['status'] = 'offline';
  private roomCode = 'SUN01';
  private localPlayerId: string | null = null;
  private localPlayerName = 'Explorer';
  private localAccessory: PlayerAccessory = 'heroPack';
  private localPlayer: RemotePlayerState | null = null;
  private players: Map<string, RemotePlayerState> = new Map();
  private chatMessages: MultiplayerChatMessage[] = [];
  private collectedCrystals = new Set<string>();
  private litBeacons = new Set<number>();
  private intentionalClose = false;
  private lastSendTime = 0;
  private lastPresenceTime = 0;

  constructor(callbacks: MultiplayerClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(options: {
    roomCode: string;
    playerName: string;
    accessory: PlayerAccessory;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }): void {
    this.disconnect();
    this.intentionalClose = false;
    this.roomCode =
      options.roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'SUN01';
    this.localPlayerName = options.playerName.trim().slice(0, 18) || 'Explorer';
    this.localAccessory = options.accessory;
    this.localPlayerId = createId();

    const palette = paletteFor(this.localPlayerId);
    this.localPlayer = {
      id: this.localPlayerId,
      name: this.localPlayerName,
      colorHex: palette.colorHex,
      accentColor: palette.accentColor,
      accessory: this.localAccessory,
      x: options.x,
      y: options.y,
      z: options.z,
      yaw: options.yaw,
      speed: 0,
      jumping: false,
      score: 0,
      crystals: 0,
    };

    const client = getSupabaseClient();
    if (!client) {
      this.status = 'offline';
      this.emitSnapshot();
      return;
    }

    this.status = 'connecting';
    this.emitSnapshot();

    const channel = client.channel(`suncrown:room:${this.roomCode}`, {
      config: {
        private: false,
        broadcast: { self: false },
        presence: { key: this.localPlayerId },
      },
    });
    this.channel = channel;

    channel.on('broadcast', { event: 'game' }, ({ payload }) => {
      this.handleMessage(payload);
    });

    channel.on('presence', { event: 'sync' }, () => {
      this.syncPresence();
    });

    channel.subscribe(async (state) => {
      if (this.channel !== channel || this.intentionalClose) return;

      if (state === 'SUBSCRIBED') {
        this.status = 'connected';
        await this.trackPresence();
        this.syncPresence();
        this.emitSnapshot();
      } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
        this.status = 'reconnecting';
        this.emitSnapshot();
      } else if (state === 'CLOSED') {
        this.status = this.intentionalClose ? 'offline' : 'reconnecting';
        this.emitSnapshot();
      }
    });
  }

  private createPresence(): PresencePayload {
    return {
      player: this.localPlayer ? { ...this.localPlayer } : undefined,
      collectedCrystals: Array.from(this.collectedCrystals),
      litBeacons: Array.from(this.litBeacons),
    };
  }

  private async trackPresence(): Promise<void> {
    if (!this.channel || !this.localPlayer || this.status !== 'connected') return;

    this.lastPresenceTime = performance.now();
    try {
      await this.channel.track(this.createPresence());
    } catch (error) {
      console.warn('Could not update multiplayer presence:', error);
    }
  }

  private syncPresence(): void {
    if (!this.channel) return;

    const nextPlayers = new Map<string, RemotePlayerState>();
    const collected = new Set<string>();
    const beacons = new Set<number>();
    const state = this.channel.presenceState<PresencePayload>();

    for (const entries of Object.values(state)) {
      for (const entry of entries) {
        const player = entry.player;
        if (player && typeof player.id === 'string') {
          nextPlayers.set(player.id, { ...player });
        }
        for (const crystalId of entry.collectedCrystals ?? []) {
          if (typeof crystalId === 'string') collected.add(crystalId);
        }
        for (const beaconId of entry.litBeacons ?? []) {
          if (Number.isInteger(beaconId)) beacons.add(beaconId);
        }
      }
    }

    this.players = nextPlayers;
    this.collectedCrystals = collected;
    this.litBeacons = beacons;
    this.callbacks.onInitSync({
      collectedCrystals: Array.from(collected),
      litBeacons: Array.from(beacons),
    });
    this.emitSnapshot();
  }

  private handleMessage(payload: unknown): void {
    if (!payload || typeof payload !== 'object') return;
    const msg = payload as Record<string, unknown>;
    const type = String(msg.type ?? '');

    if (type === 'player:moved') {
      const id = String(msg.playerId ?? '');
      if (!id || id === this.localPlayerId) return;
      const player = this.players.get(id);
      if (!player) return;

      player.x = typeof msg.x === 'number' ? msg.x : player.x;
      player.y = typeof msg.y === 'number' ? msg.y : player.y;
      player.z = typeof msg.z === 'number' ? msg.z : player.z;
      player.yaw = typeof msg.yaw === 'number' ? msg.yaw : player.yaw;
      player.speed = typeof msg.speed === 'number' ? msg.speed : 0;
      player.jumping = Boolean(msg.jumping);
      player.score = typeof msg.score === 'number' ? msg.score : player.score;
      player.crystals = typeof msg.crystals === 'number' ? msg.crystals : player.crystals;
      return;
    }

    if (type === 'player:emote') {
      const id = String(msg.playerId ?? '');
      const player = this.players.get(id);
      if (player) {
        player.emote = String(msg.emote ?? 'Wave!');
        player.emoteTimer = 3.2;
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'crystal:collected') {
      const crystalId = String(msg.crystalId ?? '');
      const playerId = String(msg.playerId ?? '');
      if (!crystalId) return;

      this.collectedCrystals.add(crystalId);
      const player = this.players.get(playerId);
      if (player) {
        player.crystals = typeof msg.crystals === 'number' ? msg.crystals : player.crystals + 1;
        player.score = typeof msg.score === 'number' ? msg.score : player.score + 100;
      }
      if (playerId !== this.localPlayerId) {
        this.callbacks.onCrystalCollectedRemote(crystalId, player?.name ?? 'Teammate');
      }
      void this.trackPresence();
      this.emitSnapshot();
      return;
    }

    if (type === 'beacon:lit') {
      const beaconId = Number(msg.beaconId);
      const playerId = String(msg.playerId ?? '');
      if (!Number.isInteger(beaconId)) return;

      this.litBeacons.add(beaconId);
      const player = this.players.get(playerId);
      if (player && typeof msg.score === 'number') player.score = msg.score;
      if (playerId !== this.localPlayerId) {
        this.callbacks.onBeaconLitRemote(beaconId, player?.name ?? 'Teammate');
      }
      void this.trackPresence();
      this.emitSnapshot();
      return;
    }

    if (type === 'chat:message') {
      const message = msg.message as MultiplayerChatMessage | undefined;
      if (message && !this.chatMessages.some((item) => item.id === message.id)) {
        this.chatMessages = [...this.chatMessages.slice(-24), message];
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'minigame:started') {
      const miniGameId = msg.miniGameId as MiniGameId | undefined;
      const starterId = String(msg.starterId ?? '');
      if (miniGameId && starterId !== this.localPlayerId) {
        const starter = this.players.get(starterId);
        this.callbacks.onMiniGameStartedRemote(miniGameId, starter?.name ?? 'Teammate');
      }
      return;
    }

    if (type === 'room:reset') {
      this.collectedCrystals.clear();
      this.litBeacons.clear();
      void this.trackPresence();
      this.callbacks.onRoomResetRemote();
      this.emitSnapshot();
    }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    const channel = this.channel;
    this.channel = null;
    if (channel) {
      void channel.untrack().catch(() => undefined);
      void channel.unsubscribe();
    }

    this.status = 'offline';
    this.localPlayerId = null;
    this.localPlayer = null;
    this.players.clear();
    this.chatMessages = [];
    this.collectedCrystals.clear();
    this.litBeacons.clear();
    this.lastSendTime = 0;
    this.lastPresenceTime = 0;
    this.emitSnapshot();
  }

  public sendMove(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    jumping: boolean;
    score: number;
    crystals: number;
  }): void {
    if (!this.isConnected() || !this.localPlayerId || !this.localPlayer) return;

    const now = performance.now();
    if (now - this.lastSendTime < 65) return;
    this.lastSendTime = now;

    Object.assign(this.localPlayer, payload);
    this.players.set(this.localPlayerId, { ...this.localPlayer });
    this.sendRaw({ type: 'player:moved', playerId: this.localPlayerId, ...payload });

    if (now - this.lastPresenceTime > 2500) {
      void this.trackPresence();
    }
  }

  public sendCrystalCollect(crystalId: string): void {
    if (!crystalId || !this.localPlayerId) return;
    this.collectedCrystals.add(crystalId);
    if (this.localPlayer) {
      this.localPlayer.crystals += 1;
      this.localPlayer.score += 100;
      this.players.set(this.localPlayerId, { ...this.localPlayer });
    }
    void this.trackPresence();
    this.sendRaw({
      type: 'crystal:collected',
      crystalId,
      playerId: this.localPlayerId,
      crystals: this.localPlayer?.crystals ?? 0,
      score: this.localPlayer?.score ?? 0,
    });
  }

  public sendBeaconLight(beaconId: number): void {
    if (!Number.isInteger(beaconId) || !this.localPlayerId) return;
    this.litBeacons.add(beaconId);
    void this.trackPresence();
    this.sendRaw({
      type: 'beacon:lit',
      beaconId,
      playerId: this.localPlayerId,
      score: this.localPlayer?.score ?? 0,
    });
  }

  public sendChat(text: string): void {
    const cleaned = text.trim().slice(0, 140);
    if (!cleaned || !this.localPlayerId || !this.localPlayer) return;

    const message: MultiplayerChatMessage = {
      id: createId(),
      senderId: this.localPlayerId,
      senderName: this.localPlayer.name,
      accentColor: this.localPlayer.accentColor,
      text: cleaned,
      timestamp: Date.now(),
    };
    this.chatMessages = [...this.chatMessages.slice(-24), message];
    this.emitSnapshot();
    this.sendRaw({ type: 'chat:message', message });
  }

  public sendEmote(emote: string): void {
    if (!this.localPlayerId) return;
    this.sendRaw({
      type: 'player:emote',
      playerId: this.localPlayerId,
      emote: emote.slice(0, 24),
    });
  }

  public sendMiniGameStart(miniGameId: MiniGameId): void {
    if (!this.localPlayerId) return;
    this.sendRaw({
      type: 'minigame:started',
      miniGameId,
      starterId: this.localPlayerId,
      startedBy: this.localPlayerName,
    });
  }

  public sendRoomReset(): void {
    this.collectedCrystals.clear();
    this.litBeacons.clear();
    void this.trackPresence();
    this.sendRaw({ type: 'room:reset' });
  }

  public getRemotePlayers(): RemotePlayerState[] {
    return Array.from(this.players.values()).filter(
      (player) => player.id !== this.localPlayerId,
    );
  }

  public getSnapshot(): MultiplayerSnapshot {
    return {
      connected: this.isConnected(),
      status: this.status,
      roomCode: this.roomCode,
      localPlayerId: this.localPlayerId,
      localPlayerName: this.localPlayerName,
      players: Array.from(this.players.values()),
      chatMessages: this.chatMessages,
    };
  }

  public isConnected(): boolean {
    return this.status === 'connected' && this.channel !== null;
  }

  private sendRaw(data: Record<string, unknown>): void {
    if (!this.channel || !this.isConnected()) return;
    const channel = this.channel;
    void channel
      .send({ type: 'broadcast', event: 'game', payload: data })
      .then((result) => {
        if (result === 'error' && this.channel === channel) {
          this.status = 'reconnecting';
          this.emitSnapshot();
        }
      })
      .catch((error) => {
        console.warn('Multiplayer message failed:', error);
      });
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot(this.getSnapshot());
  }
}
