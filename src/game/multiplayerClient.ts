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

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerClientCallbacks;
  private status: MultiplayerSnapshot['status'] = 'offline';
  private roomCode = 'SUN01';
  private localPlayerId: string | null = null;
  private localPlayerName = 'Explorer';
  private localAccessory: PlayerAccessory = 'heroPack';
  private players: Map<string, RemotePlayerState> = new Map();
  private chatMessages: MultiplayerChatMessage[] = [];
  private reconnectTimer = 0;
  private intentionalClose = false;
  private lastSendTime = 0;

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
    this.intentionalClose = false;
    this.roomCode = options.roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'SUN01';
    this.localPlayerName = options.playerName.trim().slice(0, 18) || 'Explorer';
    this.localAccessory = options.accessory;
    this.openSocket(options.x, options.y, options.z, options.yaw);
  }

  private openSocket(x: number, y: number, z: number, yaw: number): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }

    this.status = 'connecting';
    this.emitSnapshot();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.sendRaw({
        type: 'join',
        roomCode: this.roomCode,
        name: this.localPlayerName,
        accessory: this.localAccessory,
        x,
        y,
        z,
        yaw,
      });
    };

    ws.onmessage = (evt) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(evt.data));
      } catch {
        return;
      }

      if (msg.type === 'init') {
        this.status = 'connected';
        this.localPlayerId = String(msg.playerId ?? '');
        this.roomCode = String(msg.roomCode ?? this.roomCode);
        this.players.clear();
        const incoming = Array.isArray(msg.players) ? (msg.players as RemotePlayerState[]) : [];
        for (const p of incoming) {
          this.players.set(p.id, p);
        }
        this.chatMessages = Array.isArray(msg.chatHistory)
          ? (msg.chatHistory as MultiplayerChatMessage[])
          : [];

        this.callbacks.onInitSync({
          collectedCrystals: Array.isArray(msg.collectedCrystals)
            ? (msg.collectedCrystals as string[])
            : [],
          litBeacons: Array.isArray(msg.litBeacons)
            ? (msg.litBeacons as number[])
            : [],
        });
        this.emitSnapshot();
        return;
      }

      if (msg.type === 'player:joined') {
        const p = msg.player as RemotePlayerState | undefined;
        if (p && !this.players.has(p.id)) {
          this.players.set(p.id, p);
          this.emitSnapshot();
        }
        return;
      }

      if (msg.type === 'player:left') {
        const id = String(msg.playerId ?? '');
        if (this.players.delete(id)) {
          this.emitSnapshot();
        }
        return;
      }

      if (msg.type === 'player:moved') {
        const id = String(msg.playerId ?? '');
        if (!id || id === this.localPlayerId) return;
        const p = this.players.get(id);
        if (p) {
          p.x = Number(msg.x ?? p.x);
          p.y = Number(msg.y ?? p.y);
          p.z = Number(msg.z ?? p.z);
          p.yaw = Number(msg.yaw ?? p.yaw);
          p.speed = Number(msg.speed ?? 0);
          p.jumping = Boolean(msg.jumping);
          if (typeof msg.score === 'number') p.score = msg.score;
          if (typeof msg.crystals === 'number') p.crystals = msg.crystals;
        }
        return;
      }

      if (msg.type === 'player:emote') {
        const id = String(msg.playerId ?? '');
        const p = this.players.get(id);
        if (p) {
          p.emote = String(msg.emote ?? 'Wave!');
          p.emoteTimer = 3.2;
          this.emitSnapshot();
        }
        return;
      }

      if (msg.type === 'crystal:collected') {
        const crystalId = String(msg.crystalId ?? '');
        const playerId = String(msg.playerId ?? '');
        const p = this.players.get(playerId);
        if (p) {
          if (typeof msg.crystals === 'number') p.crystals = msg.crystals;
          if (typeof msg.score === 'number') p.score = msg.score;
        }
        if (crystalId && playerId !== this.localPlayerId) {
          this.callbacks.onCrystalCollectedRemote(crystalId, p?.name ?? 'Teammate');
        }
        this.emitSnapshot();
        return;
      }

      if (msg.type === 'beacon:lit') {
        const beaconId = Number(msg.beaconId);
        const playerId = String(msg.playerId ?? '');
        const p = this.players.get(playerId);
        if (p && typeof msg.score === 'number') {
          p.score = msg.score;
        }
        if (Number.isInteger(beaconId) && playerId !== this.localPlayerId) {
          this.callbacks.onBeaconLitRemote(beaconId, p?.name ?? 'Teammate');
        }
        this.emitSnapshot();
        return;
      }

      if (msg.type === 'chat:message') {
        const m = msg.message as MultiplayerChatMessage | undefined;
        if (m && !this.chatMessages.some((existing) => existing.id === m.id)) {
          this.chatMessages = [...this.chatMessages.slice(-24), m];
          this.emitSnapshot();
        }
        return;
      }

      if (msg.type === 'minigame:started') {
        const miniGameId = msg.miniGameId as MiniGameId | undefined;
        const startedBy = String(msg.startedBy ?? 'Teammate');
        const starterId = String(msg.starterId ?? '');
        if (miniGameId && starterId !== this.localPlayerId) {
          this.callbacks.onMiniGameStartedRemote(miniGameId, startedBy);
        }
        return;
      }

      if (msg.type === 'room:reset') {
        for (const p of this.players.values()) {
          p.score = 0;
          p.crystals = 0;
        }
        this.callbacks.onRoomResetRemote();
        this.emitSnapshot();
      }
    };

    ws.onclose = () => {
      if (this.intentionalClose) {
        this.status = 'offline';
        this.localPlayerId = null;
        this.players.clear();
        this.emitSnapshot();
        return;
      }
      this.status = 'reconnecting';
      this.emitSnapshot();
      this.reconnectTimer = window.setTimeout(() => {
        if (!this.intentionalClose) {
          this.openSocket(x, y, z, yaw);
        }
      }, 2000);
    };

    ws.onerror = () => {
      // handled via onclose reconnect
    };
  }

  public disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.status = 'offline';
    this.localPlayerId = null;
    this.players.clear();
    this.chatMessages = [];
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
    if (!this.isConnected()) return;
    const now = performance.now();
    if (now - this.lastSendTime < 65) return;
    this.lastSendTime = now;

    // Keep local player entry in sync for UI roster
    if (this.localPlayerId) {
      const local = this.players.get(this.localPlayerId);
      if (local) {
        local.x = payload.x;
        local.y = payload.y;
        local.z = payload.z;
        local.yaw = payload.yaw;
        local.score = payload.score;
        local.crystals = payload.crystals;
      }
    }

    this.sendRaw({ type: 'move', ...payload });
  }

  public sendCrystalCollect(crystalId: string): void {
    this.sendRaw({ type: 'crystal:collect', crystalId });
  }

  public sendBeaconLight(beaconId: number): void {
    this.sendRaw({ type: 'beacon:light', beaconId });
  }

  public sendChat(text: string): void {
    const cleaned = text.trim();
    if (cleaned) {
      this.sendRaw({ type: 'chat', text: cleaned });
    }
  }

  public sendEmote(emote: string): void {
    this.sendRaw({ type: 'emote', emote });
  }

  public sendMiniGameStart(miniGameId: MiniGameId): void {
    this.sendRaw({ type: 'minigame:start', miniGameId });
  }

  public sendRoomReset(): void {
    this.sendRaw({ type: 'room:reset' });
  }

  public getRemotePlayers(): RemotePlayerState[] {
    const out: RemotePlayerState[] = [];
    for (const p of this.players.values()) {
      if (p.id !== this.localPlayerId) {
        out.push(p);
      }
    }
    return out;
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
    return this.status === 'connected' && this.ws?.readyState === WebSocket.OPEN;
  }

  private sendRaw(data: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot(this.getSnapshot());
  }
}
