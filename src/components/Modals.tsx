import React from 'react';
import { X } from 'lucide-react';
import { GameSettings, HudSnapshot } from '../game/types';

export const CrewModal: React.FC<{
  hud: HudSnapshot;
  onClose: () => void;
}> = ({ hud, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1520]/60">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Valley Companions"
        className="w-full max-w-2xl rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-[#162534]/20 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#162534] text-white">
          <div>
            <h2 className="font-display text-xl font-bold">Valley Crew & Friendship</h2>
            <p className="text-xs text-slate-300">
              All 7 companions react to who you greet first and help most.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Crew Roster"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto">
          {hud.companions.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-sm inline-block shrink-0"
                    style={{ backgroundColor: c.accentColor }}
                    aria-hidden="true"
                  />
                  <span className="font-display font-bold text-base">{c.name}</span>
                  <span className="text-xs text-slate-500">· {c.role}</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-slate-700">
                  {c.friendship}/100
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(0, Math.min(100, c.friendship))}%`,
                    backgroundColor: c.accentColor,
                  }}
                />
              </div>

              <div className="text-xs text-slate-600 flex items-center justify-between">
                <span>State: {c.aiState}</span>
                <span>Helped: {c.helpCount}×</span>
              </div>

              {c.memory.length > 0 && (
                <div className="text-[11px] font-medium text-amber-800">
                  {c.memory.map((m) => m.replace(/([A-Z])/g, ' $1').trim()).join(' · ')}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  liveAiAvailable: boolean | null;
  onUpdate: (next: Partial<GameSettings>) => void;
  onClose: () => void;
}> = ({ settings, liveAiAvailable, onUpdate, onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0b1520]/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Settings"
        className="w-full max-w-md rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-[#162534]/20 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#162534] text-white">
          <h2 className="font-display text-xl font-bold">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-semibold">Sound Effects</div>
              <div className="text-xs text-slate-500">Procedural Web Audio chimes and jumps</div>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdate({ soundEnabled: e.target.checked })}
              className="w-5 h-5 accent-amber-500"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-semibold">Auto-Follow Camera</div>
              <div className="text-xs text-slate-500">Gently steers camera behind your hero</div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoFollowCamera}
              onChange={(e) => onUpdate({ autoFollowCamera: e.target.checked })}
              className="w-5 h-5 accent-amber-500"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-semibold">AI Chat Mode</div>
              <div className="text-xs text-slate-500">
                {liveAiAvailable === false
                  ? 'Built-in Companion Brain active (server key not set)'
                  : 'Use live Gemini dialogue for typed companion questions'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.aiChatMode}
              onChange={(e) => onUpdate({ aiChatMode: e.target.checked })}
              className="w-5 h-5 accent-amber-500"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <div>
              <label htmlFor="touch-mode-select" className="font-semibold block">
                Mobile Touch Controls
              </label>
              <div className="text-xs text-slate-500">On-screen joystick & jump buttons</div>
            </div>
            <select
              id="touch-mode-select"
              value={settings.touchControlsMode}
              onChange={(e) =>
                onUpdate({
                  touchControlsMode: e.target.value as GameSettings['touchControlsMode'],
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-sm font-medium"
            >
              <option value="auto">Auto</option>
              <option value="on">Always On</option>
              <option value="off">Off</option>
            </select>
          </div>
        </div>

        <div className="px-5 py-3 bg-[#EFE8D8] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#162534] text-white font-semibold text-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export const PauseModal: React.FC<{
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}> = ({ onResume, onRestart, onTitle }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1520]/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="w-full max-w-sm rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-[#162534]/20 shadow-2xl p-6 text-center space-y-4"
      >
        <h2 className="font-display text-2xl font-bold">Adventure Paused</h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#162534] font-display font-bold text-base cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-xl bg-[#162534] hover:bg-[#24394E] text-white font-semibold text-sm cursor-pointer"
          >
            Restart Quest
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-sm cursor-pointer"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
};

export const GameOverModal: React.FC<{
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onTitle: () => void;
}> = ({ hud, onPlayAgain, onTitle }) => {
  const isVictory = hud.outcome === 'victory';
  const firstFriend = hud.companions.find((c) => c.id === hud.firstTalkedId);
  const topFriend = hud.companions.find((c) => c.id === hud.mostHelpedId);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1520]/55">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isVictory ? 'Victory Celebration' : 'Time Up'}
        className="w-full max-w-lg rounded-2xl bg-[#FAF6EE] text-[#1C2530] border-2 border-amber-400 shadow-2xl p-6 text-center space-y-4"
      >
        <h2 className="font-display text-3xl font-extrabold text-[#162534]">
          {isVictory ? 'Suncrown Valley Restored!' : 'Sundial Time Ended'}
        </h2>
        <p className="text-sm text-slate-700">
          {isVictory
            ? 'All 3 Summit Beacons blaze across the sky and the fireworks are flying!'
            : 'The valley sundial reached dusk—jump back in or try Chill Mode!'}
        </p>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <div className="text-xs text-slate-500">Crystals</div>
            <div className="font-mono-num text-xl font-bold">
              {hud.crystals}/{hud.crystalTarget}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <div className="text-xs text-slate-500">Beacons</div>
            <div className="font-mono-num text-xl font-bold">
              {hud.beaconsLit}/{hud.totalBeacons}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <div className="text-xs text-slate-500">Time</div>
            <div className="font-mono-num text-xl font-bold">
              {Math.round(hud.elapsedTime)}s
            </div>
          </div>
        </div>

        {(firstFriend || topFriend) && (
          <div className="p-3.5 rounded-xl bg-[#EFE8D8] text-xs sm:text-sm text-slate-800 space-y-1 text-left">
            {firstFriend && (
              <p>
                <strong>{firstFriend.name}:</strong> “I’ll always remember you greeting me first! What an unforgettable run!”
              </p>
            )}
            {topFriend && topFriend.id !== firstFriend?.id && (
              <p>
                <strong>{topFriend.name}:</strong> “You teamed up with me the most—couldn’t have lit those peaks without you!”
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="px-7 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#162534] font-display font-bold text-base shadow-md cursor-pointer"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="px-5 py-3 rounded-xl bg-[#162534] hover:bg-[#23384D] text-white font-semibold text-sm cursor-pointer"
          >
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
