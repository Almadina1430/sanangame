import React from 'react';
import { GameMode, PlayerAccessory } from '../game/types';

interface TitleOverlayProps {
  mode: GameMode;
  playerName: string;
  roomCode: string;
  accessory: PlayerAccessory;
  onSelectMode: (mode: GameMode) => void;
  onChangePlayerName: (name: string) => void;
  onChangeRoomCode: (code: string) => void;
  onChangeAccessory: (acc: PlayerAccessory) => void;
  onStart: () => void;
  onOpenSettings: () => void;
}

const ACCESSORY_OPTIONS: Array<{ id: PlayerAccessory; label: string }> = [
  { id: 'heroPack', label: 'Explorer Pack' },
  { id: 'cape', label: 'Commander Cape' },
  { id: 'headband', label: 'Runner Band' },
  { id: 'goggles', label: 'Tech Goggles' },
  { id: 'hood', label: 'Ranger Hood' },
  { id: 'satchel', label: 'Ruin Hat' },
  { id: 'scarf', label: 'Cozy Scarf' },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  playerName,
  roomCode,
  accessory,
  onSelectMode,
  onChangePlayerName,
  onChangeRoomCode,
  onChangeAccessory,
  onStart,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 sm:px-6 py-6 sm:py-8 pointer-events-none">
      {/* Upper Negative-Space Title Lockup */}
      <div className="flex flex-col items-center text-center mt-1 pointer-events-auto">
        <svg
          viewBox="0 0 360 96"
          className="w-[290px] sm:w-[380px] h-auto drop-shadow-[0_6px_18px_rgba(15,23,42,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="crestGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <path
            d="M180 6 L195 28 L180 46 L165 28 Z"
            fill="url(#crestGold)"
            stroke="#1E293B"
            strokeWidth="3"
          />
          <path
            d="M132 42 L156 18 L170 36 M228 42 L204 18 L190 36"
            fill="none"
            stroke="#FFFBEB"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="180"
            y="84"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="#162534"
            strokeWidth="6"
            paintOrder="stroke fill"
            style={{
              fontFamily: '"Outfit", sans-serif',
              fontWeight: 800,
              fontSize: '36px',
              letterSpacing: '0.03em',
            }}
          >
            SUNCROWN VALLEY
          </text>
        </svg>

        <h1 className="sr-only">Suncrown Valley</h1>
        <p className="mt-1.5 px-3.5 py-1 rounded-lg bg-[#162534]/75 border border-white/15 text-xs sm:text-sm font-semibold text-white shadow-md max-w-lg">
          Explore solo or together in live multiplayer rooms, play 5 valley games, and light the Summit Beacons.
        </p>
      </div>

      {/* Bottom Action Cluster leaving center 3D island clear */}
      <div className="flex flex-col items-center gap-2.5 mb-1 pointer-events-auto max-w-xl w-full">
        <div
          className="inline-flex flex-wrap justify-center items-center p-1 rounded-xl bg-[#162534]/92 border border-white/15 shadow-lg gap-1"
          role="group"
          aria-label="Game Mode"
        >
          <button
            type="button"
            onClick={() => onSelectMode('timed')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'timed'
                ? 'bg-[#F59E0B] text-[#162534]'
                : 'text-slate-200 hover:text-white'
            }`}
          >
            Timed Quest (5:00)
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('chill')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'chill'
                ? 'bg-[#10B981] text-[#0D211B]'
                : 'text-slate-200 hover:text-white'
            }`}
          >
            Chill / No Timer
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('multiplayer')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'multiplayer'
                ? 'bg-[#38BDF8] text-[#0B1B2B]'
                : 'text-slate-200 hover:text-white'
            }`}
          >
            Multiplayer Room
          </button>
        </div>

        {/* Optional Player Style & Live Room Setup */}
        {mode === 'multiplayer' && (
          <div className="w-full max-w-md px-3.5 py-2.5 rounded-xl bg-[#162534]/94 border border-sky-300/30 shadow-xl grid grid-cols-1 sm:grid-cols-3 gap-2 text-white">
            <div>
              <label htmlFor="title-player-name" className="block text-[10px] font-semibold text-sky-200 mb-0.5">
                Player Name
              </label>
              <input
                id="title-player-name"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Explorer"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0E1A26] border border-white/20 text-xs font-medium text-white"
              />
            </div>
            <div>
              <label htmlFor="title-room-code" className="block text-[10px] font-semibold text-sky-200 mb-0.5">
                Room Code
              </label>
              <input
                id="title-room-code"
                type="text"
                maxLength={12}
                value={roomCode}
                onChange={(e) => onChangeRoomCode(e.target.value.toUpperCase())}
                placeholder="SUN01"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0E1A26] border border-white/20 text-xs font-mono-num font-bold text-amber-300 uppercase"
              />
            </div>
            <div>
              <label htmlFor="title-avatar-style" className="block text-[10px] font-semibold text-sky-200 mb-0.5">
                3D Style
              </label>
              <select
                id="title-avatar-style"
                value={accessory}
                onChange={(e) => onChangeAccessory(e.target.value as PlayerAccessory)}
                className="w-full px-2 py-1.5 rounded-lg bg-[#0E1A26] border border-white/20 text-xs font-medium text-white"
              >
                {ACCESSORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="font-display px-7 sm:px-8 py-3 sm:py-3.5 text-base sm:text-lg font-bold rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#162534] border-2 border-[#FEF3C7] shadow-[0_8px_24px_rgba(15,23,42,0.45)] transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            {mode === 'multiplayer' ? 'Join & Play' : 'Start Adventure'}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-5 py-3 sm:py-3.5 text-sm font-semibold rounded-xl bg-[#162534]/92 hover:bg-[#1E3246] text-white border border-white/20 shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Settings
          </button>
        </div>

        <p className="mt-0.5 text-[11px] sm:text-sm font-medium text-white/95 hud-text-stroke text-center">
          WASD Move · Space Jump · E Talk/Beacon · F Throw Orb · G Games Hub
        </p>
      </div>
    </div>
  );
};
