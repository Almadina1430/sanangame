import React, { useEffect, useState } from 'react';
import { Send, Users, X } from 'lucide-react';
import { HudSnapshot, PlayerAccessory } from '../game/types';

interface MultiplayerModalProps {
  hud: HudSnapshot;
  playerName: string;
  roomCode: string;
  accessory: PlayerAccessory;
  onChangePlayerName: (name: string) => void;
  onChangeRoomCode: (code: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (emote: string) => void;
  onClose: () => void;
}

interface PublicRoomInfo {
  code: string;
  playerCount: number;
  crystalsCollected: number;
  beaconsLit: number;
}

const QUICK_EMOTES = ['Wave!', 'Follow me!', 'Let’s race!', 'Nice!'];

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  hud,
  playerName,
  roomCode,
  onChangePlayerName,
  onChangeRoomCode,
  onJoinRoom,
  onLeaveRoom,
  onSendChat,
  onSendEmote,
  onClose,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [publicRooms, setPublicRooms] = useState<PublicRoomInfo[]>([]);
  const mp = hud.multiplayer;

  useEffect(() => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.rooms)) {
          setPublicRooms(data.rooms);
        }
      })
      .catch(() => {
        // ignore
      });
  }, [mp.connected, mp.players.length]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    onSendChat(text);
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1520]/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Multiplayer Room"
        className="w-full max-w-xl rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-[#162534]/25 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#162534] text-white">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-display text-xl font-bold">
                {mp.connected ? `Live Room: ${mp.roomCode}` : 'Multiplayer Valley Rooms'}
              </h2>
              <p className="text-xs text-slate-300">
                {mp.connected
                  ? `${mp.players.length} explorer${mp.players.length === 1 ? '' : 's'} connected in real time`
                  : 'Join or share a room code so friends can explore and compete together.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Multiplayer Room"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto text-sm">
          {/* Connection Form or Active Room Actions */}
          <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="mp-name-input" className="text-xs font-semibold text-slate-600 block mb-1">
                  Your Name
                </label>
                <input
                  id="mp-name-input"
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF6EE] border border-slate-300 text-sm font-medium"
                />
              </div>
              <div>
                <label htmlFor="mp-room-input" className="text-xs font-semibold text-slate-600 block mb-1">
                  Room Code
                </label>
                <input
                  id="mp-room-input"
                  type="text"
                  maxLength={12}
                  value={roomCode}
                  onChange={(e) => onChangeRoomCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF6EE] border border-slate-300 text-sm font-mono-num font-bold uppercase"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onJoinRoom(roomCode || 'SUN01', playerName || 'Explorer')}
                className="px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs sm:text-sm cursor-pointer"
              >
                {mp.connected ? 'Switch / Rejoin Room' : 'Connect to Room'}
              </button>
              {mp.connected && (
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs sm:text-sm cursor-pointer"
                >
                  Leave Room
                </button>
              )}
            </div>

            {publicRooms.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                  Active Rooms:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {publicRooms.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => {
                        onChangeRoomCode(r.code);
                        onJoinRoom(r.code, playerName || 'Explorer');
                      }}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-sky-100 text-xs font-mono-num font-semibold text-slate-800 cursor-pointer"
                    >
                      {r.code} ({r.playerCount} online)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Connected Players Scoreboard & Emotes */}
          {mp.connected && (
            <>
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
                <div className="text-xs font-bold text-slate-700">
                  Players in {mp.roomCode}
                </div>
                <div className="divide-y divide-slate-100">
                  {mp.players.map((p) => (
                    <div key={p.id} className="py-1.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm inline-block shrink-0"
                          style={{ backgroundColor: p.accentColor }}
                          aria-hidden="true"
                        />
                        <span className="font-bold">
                          {p.name}
                          {p.id === mp.localPlayerId ? ' (You)' : ''}
                        </span>
                      </div>
                      <div className="font-mono-num text-slate-600">
                        {p.crystals} crystals · {p.score} pts
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">Quick Emote Overhead</div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_EMOTES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        onSendEmote(em);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#EFE8D8] hover:bg-amber-200 text-xs font-semibold text-[#162534] cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Room Chat */}
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5">
                <div className="text-xs font-bold text-slate-700">Room Chat</div>
                <div className="max-h-32 overflow-y-auto space-y-1.5 text-xs bg-[#FAF6EE] p-2.5 rounded-lg">
                  {mp.chatMessages.length === 0 ? (
                    <p className="text-slate-500">No messages yet—say hello to your crew!</p>
                  ) : (
                    mp.chatMessages.map((m) => (
                      <div key={m.id}>
                        <strong style={{ color: m.accentColor }}>{m.senderName}:</strong>{' '}
                        <span>{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={140}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Send a message to the room..."
                    aria-label="Room chat message"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FAF6EE] border border-slate-300 text-xs"
                  />
                  <button
                    type="submit"
                    aria-label="Send Chat Message"
                    className="px-3.5 py-2 rounded-lg bg-[#162534] text-white font-semibold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
