import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomRegistry } from './src/game/roomLogic';
import { MiniGameId, PlayerAccessory } from './src/game/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

interface ChatRequestBody {
  companionId?: string;
  companionName?: string;
  role?: string;
  personality?: string;
  friendship?: number;
  memoryTags?: string[];
  crystals?: number;
  beacons?: number;
  message?: string;
  history?: Array<{ sender: 'player' | 'npc'; text: string }>;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const registry = new RoomRegistry();

  app.get('/api/health', (_req, res) => {
    const hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY',
    );
    const hasSupabaseConfig = Boolean(
      process.env.VITE_SUPABASE_URL?.trim() &&
        (process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
          process.env.VITE_SUPABASE_ANON_KEY?.trim()),
    );
    res.json({
      ok: true,
      liveAiAvailable: hasGeminiKey,
      multiplayer: hasSupabaseConfig,
      multiplayerAvailable: hasSupabaseConfig,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: registry.listRooms() });
  });

  app.post('/api/chat', async (req, res) => {
    const body = (req.body ?? {}) as ChatRequestBody;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const companionName =
      typeof body.companionName === 'string' ? body.companionName.trim() : '';

    if (!message || !companionName) {
      res.status(400).json({ error: 'companionName and message are required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_UNAVAILABLE',
        error: 'Live Gemini chat is not configured on the server.',
      });
      return;
    }

    const memoryList = Array.isArray(body.memoryTags)
      ? body.memoryTags.slice(0, 12).join(', ')
      : 'none yet';
    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.sender === 'player' ? 'Player' : companionName}: ${h.text}`)
          .join('\n')
      : '';

    const systemInstruction = [
      `You are ${companionName}, the ${body.role ?? 'Companion'} in the bright 3D adventure game "Suncrown Valley".`,
      `Personality: ${body.personality ?? 'Warm, upbeat, helpful adventurer.'}`,
      `Current Friendship with player: ${typeof body.friendship === 'number' ? body.friendship : 20}/100.`,
      `World progress: ${body.crystals ?? 0}/10 Golden Crystals collected, ${body.beacons ?? 0}/3 Summit Beacons lit.`,
      `Shared memories: ${memoryList}.`,
      'Stay warmly in character, reference the valley landmarks (Central Camp, Wooden Bridge, Ancient Ruins Gate, Workshop, Summit Beacons) or your shared memories naturally, and keep your reply concise (1-3 lively sentences, plain text without markdown).',
    ].join(' ');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: historyLines
          ? `Recent conversation:\n${historyLines}\nPlayer: ${message}`
          : `Player: ${message}`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Empty response from Gemini.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'Gemini request failed.';
      res.status(502).json({ error: errMessage });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  const socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();

  const broadcastToRoom = (
    roomCode: string,
    payload: Record<string, unknown>,
    exclude?: WebSocket,
  ) => {
    const raw = JSON.stringify(payload);
    for (const [client, meta] of socketMeta.entries()) {
      if (meta.roomCode === roomCode && client !== exclude && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  wss.on('connection', (ws) => {
    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString());
      } catch {
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'join') {
        const prev = socketMeta.get(ws);
        if (prev) {
          registry.leaveRoom(prev.roomCode, prev.playerId);
          broadcastToRoom(prev.roomCode, { type: 'player:left', playerId: prev.playerId }, ws);
          socketMeta.delete(ws);
        }

        const { room, player } = registry.joinRoom({
          roomCode: typeof msg.roomCode === 'string' ? msg.roomCode : undefined,
          name: typeof msg.name === 'string' ? msg.name : undefined,
          accessory: (typeof msg.accessory === 'string' ? msg.accessory : 'heroPack') as PlayerAccessory,
          x: typeof msg.x === 'number' ? msg.x : 0,
          y: typeof msg.y === 'number' ? msg.y : 0.35,
          z: typeof msg.z === 'number' ? msg.z : 7.5,
          yaw: typeof msg.yaw === 'number' ? msg.yaw : Math.PI,
        });

        socketMeta.set(ws, { roomCode: room.code, playerId: player.id });

        ws.send(
          JSON.stringify({
            type: 'init',
            playerId: player.id,
            roomCode: room.code,
            players: Array.from(room.players.values()),
            collectedCrystals: Array.from(room.collectedCrystals),
            litBeacons: Array.from(room.litBeacons),
            chatHistory: room.chatHistory,
          }),
        );

        broadcastToRoom(room.code, { type: 'player:joined', player }, ws);
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;

      if (type === 'move') {
        const updated = registry.updatePlayerState(meta.roomCode, meta.playerId, {
          x: typeof msg.x === 'number' ? msg.x : undefined,
          y: typeof msg.y === 'number' ? msg.y : undefined,
          z: typeof msg.z === 'number' ? msg.z : undefined,
          yaw: typeof msg.yaw === 'number' ? msg.yaw : undefined,
          speed: typeof msg.speed === 'number' ? msg.speed : undefined,
          jumping: typeof msg.jumping === 'boolean' ? msg.jumping : undefined,
          score: typeof msg.score === 'number' ? msg.score : undefined,
          crystals: typeof msg.crystals === 'number' ? msg.crystals : undefined,
        });
        if (updated) {
          broadcastToRoom(
            meta.roomCode,
            {
              type: 'player:moved',
              playerId: meta.playerId,
              x: updated.x,
              y: updated.y,
              z: updated.z,
              yaw: updated.yaw,
              speed: updated.speed,
              jumping: updated.jumping,
              score: updated.score,
              crystals: updated.crystals,
            },
            ws,
          );
        }
        return;
      }

      if (type === 'crystal:collect') {
        const crystalId = typeof msg.crystalId === 'string' ? msg.crystalId : '';
        const res = registry.collectCrystal(meta.roomCode, meta.playerId, crystalId);
        if (res.accepted) {
          broadcastToRoom(meta.roomCode, {
            type: 'crystal:collected',
            crystalId,
            playerId: meta.playerId,
            crystals: res.player?.crystals ?? 0,
            score: res.player?.score ?? 0,
          });
        }
        return;
      }

      if (type === 'beacon:light') {
        const beaconId = typeof msg.beaconId === 'number' ? msg.beaconId : -1;
        const res = registry.lightBeacon(meta.roomCode, meta.playerId, beaconId);
        if (res.accepted) {
          broadcastToRoom(meta.roomCode, {
            type: 'beacon:lit',
            beaconId,
            playerId: meta.playerId,
            score: res.player?.score ?? 0,
          });
        }
        return;
      }

      if (type === 'chat') {
        const rawText = typeof msg.text === 'string' ? msg.text : '';
        const chatMsg = registry.addChatMessage(meta.roomCode, meta.playerId, rawText);
        if (chatMsg) {
          broadcastToRoom(meta.roomCode, {
            type: 'chat:message',
            message: chatMsg,
          });
        }
        return;
      }

      if (type === 'emote') {
        const emote = typeof msg.emote === 'string' ? msg.emote.slice(0, 24) : 'Wave!';
        broadcastToRoom(meta.roomCode, {
          type: 'player:emote',
          playerId: meta.playerId,
          emote,
        });
        return;
      }

      if (type === 'minigame:start') {
        const miniGameId = typeof msg.miniGameId === 'string' ? (msg.miniGameId as MiniGameId) : 'target_blaster';
        const room = registry.getOrCreateRoom(meta.roomCode);
        const starter = room.players.get(meta.playerId);
        broadcastToRoom(meta.roomCode, {
          type: 'minigame:started',
          miniGameId,
          starterId: meta.playerId,
          startedBy: starter?.name ?? 'Teammate',
        });
        return;
      }

      if (type === 'room:reset') {
        const reset = registry.resetRoom(meta.roomCode);
        if (reset) {
          broadcastToRoom(meta.roomCode, { type: 'room:reset' });
        }
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (meta) {
        registry.leaveRoom(meta.roomCode, meta.playerId);
        broadcastToRoom(meta.roomCode, { type: 'player:left', playerId: meta.playerId }, ws);
        socketMeta.delete(ws);
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Suncrown Valley server + WS running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
