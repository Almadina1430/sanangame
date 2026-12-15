import React from 'react';
import { Gamepad2, X } from 'lucide-react';
import { MINI_GAME_CATALOG } from '../game/gameState';
import { HudSnapshot, MiniGameId, PlayerAccessory } from '../game/types';

interface GamesHubModalProps {
  hud: HudSnapshot;
  accessory: PlayerAccessory;
  onLaunchGame: (id: MiniGameId) => void;
  onChangeAccessory: (acc: PlayerAccessory) => void;
  onClose: () => void;
}

const STYLE_LABELS: Array<{ id: PlayerAccessory; label: string }> = [
  { id: 'heroPack', label: 'Explorer Pack' },
  { id: 'cape', label: 'Commander Cape' },
  { id: 'headband', label: 'Runner Band' },
  { id: 'goggles', label: 'Tech Goggles' },
  { id: 'hood', label: 'Ranger Hood' },
  { id: 'satchel', label: 'Ruin Hat' },
  { id: 'scarf', label: 'Cozy Scarf' },
];

export const GamesHubModal: React.FC<GamesHubModalProps> = ({
  hud,
  accessory,
  onLaunchGame,
  onChangeAccessory,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1520]/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Valley Games Hub"
        className="w-full max-w-2xl rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-[#162534]/25 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#162534] text-white">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold">Valley Games & Challenges</h2>
              <p className="text-xs text-slate-300">
                Launch any mini-game instantly solo or with teammates in your room.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Games Hub"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {MINI_GAME_CATALOG.map((g) => {
              const isActive =
                (hud.miniGame.active && hud.miniGame.activeId === g.id) ||
                (!hud.miniGame.active && g.id === 'expedition');
              const best = hud.miniGame.bestScores[g.id] ?? 0;

              return (
                <div
                  key={g.id}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-base text-[#162534]">
                        {g.title}
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-slate-600">
                        Best: {best}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                      Host: {g.host} · {g.id === 'expedition' ? 'Open Quest' : `${g.durationSec}s`}
                    </div>
                    <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{g.tagline}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onLaunchGame(g.id);
                      onClose();
                    }}
                    className={`w-full py-2 px-3 rounded-lg font-display font-bold text-xs sm:text-sm cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#10B981] text-[#0D211B]'
                        : 'bg-[#162534] hover:bg-[#23394E] text-white'
                    }`}
                  >
                    {isActive ? 'Active Now — Restart' : `Play ${g.title}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label htmlFor="hub-avatar-select" className="text-xs font-bold text-[#162534] block">
                Your 3D Hero Outfit
              </label>
              <span className="text-[11px] text-slate-500">
                Swap your sculpted 3D gear anytime
              </span>
            </div>
            <select
              id="hub-avatar-select"
              value={accessory}
              onChange={(e) => onChangeAccessory(e.target.value as PlayerAccessory)}
              className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#162534]"
            >
              {STYLE_LABELS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
