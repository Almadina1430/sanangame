import React, { useRef } from 'react';
import { Gamepad2, Globe, Pause, Settings, Users, Volume2, VolumeX } from 'lucide-react';
import { GameSettings, HudSnapshot } from '../game/types';
import { PLAYABLE_RADIUS } from '../game/worldMath';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onToggleMute: () => void;
  onOpenGames: () => void;
  onOpenMultiplayer: () => void;
  onOpenCrew: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onInteract: () => void;
  onJump: () => void;
  onThrowOrb: () => void;
  onTouchMove: (dx: number, dy: number) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  onToggleMute,
  onOpenGames,
  onOpenMultiplayer,
  onOpenCrew,
  onOpenSettings,
  onPause,
  onInteract,
  onJump,
  onThrowOrb,
  onTouchMove,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activeTouchId = useRef<number | null>(null);
  const [isNarrow, setIsNarrow] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  React.useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isTouchCapable =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0 || isNarrow);
  const showTouchControls =
    settings.touchControlsMode === 'on' ||
    (settings.touchControlsMode === 'auto' && isTouchCapable);

  let arrowDeg = 0;
  if (hud.nextCrystalPos) {
    const dx = hud.nextCrystalPos.x - hud.playerPos.x;
    const dz = hud.nextCrystalPos.z - hud.playerPos.z;
    arrowDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  }

  const handleStickStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activeTouchId.current = e.pointerId;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTouchId.current !== e.pointerId) return;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTouchId.current !== e.pointerId) return;
    activeTouchId.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
    onTouchMove(0, 0);
  };

  const updateStick = (clientX: number, clientY: number) => {
    if (!stickRef.current) return;
    const rect = stickRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    onTouchMove(dx / maxR, dy / maxR);
  };

  const remoteCount = hud.multiplayer.players.length;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Row: Left Counters, Right Utility Icons */}
      <div className="flex flex-wrap items-center sm:items-start justify-between gap-1.5 sm:gap-3">
        {/* Top-Left Adventure Readout */}
        <div className="pointer-events-auto flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-3.5 px-2 sm:px-4 py-1 sm:py-2.5 rounded-xl bg-[#162534]/92 border border-white/15 shadow-lg text-white">
            {/* Crystals */}
            <div className="flex items-center gap-1 sm:gap-2" aria-label={`Crystals ${hud.crystals} of ${hud.crystalTarget}`}>
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true">
                <path
                  d="M12 2L19 9.5L12 22L5 9.5L12 2Z"
                  fill="#FBBF24"
                  stroke="#1E293B"
                  strokeWidth="1.8"
                />
                <path d="M12 2L15 9.5L12 22" fill="#FEF08A" opacity="0.65" />
              </svg>
              <div>
                <div className="text-[7px] sm:text-[10px] font-semibold text-amber-200 leading-none">Crystals</div>
                <div className="font-mono-num text-[11px] sm:text-lg font-bold leading-tight">
                  {hud.crystals}/{hud.crystalTarget}
                </div>
              </div>
            </div>

            <div className="hidden sm:block w-px h-7 bg-white/15" aria-hidden="true" />

            {/* Beacons */}
            <div className="flex items-center gap-1 sm:gap-2" aria-label={`Beacons ${hud.beaconsLit} of ${hud.totalBeacons}`}>
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true">
                <path d="M12 2C14.5 6 16 8.5 16 11C16 13.5 14.2 15.5 12 15.5C9.8 15.5 8 13.5 8 11C8 8.5 9.5 6 12 2Z" fill="#FB923C" stroke="#1E293B" strokeWidth="1.6" />
                <rect x="6" y="16.5" width="12" height="4" rx="1" fill="#94A3B8" stroke="#1E293B" strokeWidth="1.5" />
              </svg>
              <div>
                <div className="text-[7px] sm:text-[10px] font-semibold text-orange-200 leading-none">Beacons</div>
                <div className="font-mono-num text-[11px] sm:text-lg font-bold leading-tight">
                  {hud.beaconsLit}/{hud.totalBeacons}
                </div>
              </div>
            </div>

            <div className="hidden sm:block w-px h-7 bg-white/15" aria-hidden="true" />

            {/* Coins */}
            <div className="flex items-center gap-1 sm:gap-1.5" aria-label={`Coins ${hud.coins}`}>
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="#FDE047" stroke="#1E293B" strokeWidth="1.8" />
                <circle cx="12" cy="12" r="5" fill="none" stroke="#CA8A04" strokeWidth="1.5" />
              </svg>
              <div>
                <div className="text-[7px] sm:text-[10px] font-semibold text-yellow-200 leading-none">Coins</div>
                <div className="font-mono-num text-[11px] sm:text-base font-bold leading-tight">{hud.coins}</div>
              </div>
            </div>

            <div className="hidden md:block w-px h-7 bg-white/15" aria-hidden="true" />

            {/* Score (desktop/tablet) */}
            <div className="hidden md:block" aria-label={`Score ${hud.score}`}>
              <div className="text-[10px] font-semibold text-emerald-200 leading-none">Score</div>
              <div className="font-mono-num text-base font-bold leading-tight">{hud.score}</div>
            </div>

            <div className="hidden sm:block w-px h-7 bg-white/15" aria-hidden="true" />

            {/* Timer / Chill / Room */}
            <div>
              <div className="text-[7px] sm:text-[10px] font-semibold text-sky-200 leading-none">
                {hud.mode === 'multiplayer'
                  ? 'Room'
                  : hud.mode === 'chill'
                    ? 'Mode'
                    : 'Time'}
              </div>
              <div
                className={`font-mono-num text-[11px] sm:text-base font-bold leading-tight ${
                  hud.mode === 'timed' && hud.timeRemaining <= 45 ? 'text-rose-300' : 'text-white'
                }`}
              >
                {hud.mode === 'multiplayer'
                  ? hud.multiplayer.roomCode
                  : hud.mode === 'chill'
                    ? 'Chill'
                    : formatClock(hud.timeRemaining)}
              </div>
            </div>
          </div>

          {/* Active Mini-Game or Power-Up Strip */}
          {(hud.miniGame.active ||
            hud.superGadgetUnlocked ||
            hud.magnetTimeLeft > 0 ||
            hud.speedBoostTimeLeft > 0 ||
            hud.hasRuinKey ||
            hud.race.active) && (
            <div className="px-3 py-1 rounded-lg bg-[#162534]/90 border border-white/15 text-xs font-semibold text-amber-100 flex flex-wrap gap-x-3 gap-y-1">
              {hud.miniGame.active && hud.miniGame.activeId !== 'ring_race' && (
                <span className="text-sky-300 font-mono-num">
                  {hud.miniGame.activeId.replace('_', ' ').toUpperCase()}: {hud.miniGame.score} pts ({Math.ceil(hud.miniGame.timeLeft)}s)
                </span>
              )}
              {hud.superGadgetUnlocked && <span>Super Jump + Speed Active</span>}
              {hud.magnetTimeLeft > 0 && (
                <span className="font-mono-num">Magnet {Math.ceil(hud.magnetTimeLeft)}s</span>
              )}
              {hud.speedBoostTimeLeft > 0 && (
                <span className="font-mono-num">Speed {Math.ceil(hud.speedBoostTimeLeft)}s</span>
              )}
              {hud.hasRuinKey && <span>Ruin Key Held</span>}
              {hud.race.active && (
                <span className="text-amber-300 font-mono-num">
                  Ring Race: {hud.race.ringsCollected}/{hud.race.totalRings} ({Math.ceil(hud.race.timeLeft)}s)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGames();
            }}
            aria-label="Open Games Hub"
            title="Mini-Games (G)"
            className="flex items-center justify-center gap-1.5 w-6 h-6 sm:w-auto sm:h-10 sm:px-3 rounded-lg sm:rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#162534] border border-[#FEF3C7] shadow-md text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">Games</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMultiplayer();
            }}
            aria-label="Open Multiplayer Room"
            title="Multiplayer Room & Chat"
            className={`flex items-center justify-center gap-1.5 w-6 h-6 sm:w-auto sm:h-10 sm:px-3 rounded-lg sm:rounded-xl border shadow-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              hud.multiplayer.connected
                ? 'bg-[#0284C7] hover:bg-[#0369A1] text-white border-sky-200/40'
                : 'bg-[#162534]/92 hover:bg-[#1E3246] text-white border-white/15'
            }`}
          >
            <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">
              {hud.multiplayer.connected ? `Room (${remoteCount})` : 'Multiplayer'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCrew();
            }}
            aria-label="Open Crew Relationships"
            title="Crew Relationships"
            className="flex items-center justify-center gap-1.5 w-6 h-6 sm:w-auto sm:h-10 sm:px-3 rounded-lg sm:rounded-xl bg-[#162534]/92 hover:bg-[#1E3246] text-white border border-white/15 shadow-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">Crew</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={settings.soundEnabled ? 'Mute Sound' : 'Unmute Sound'}
            title={settings.soundEnabled ? 'Mute Sound' : 'Unmute Sound'}
            className="w-6 h-6 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg sm:rounded-xl bg-[#162534]/92 hover:bg-[#1E3246] text-white border border-white/15 shadow-md cursor-pointer"
          >
            {settings.soundEnabled ? <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            aria-label="Open Settings"
            title="Settings"
            className="w-6 h-6 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg sm:rounded-xl bg-[#162534]/92 hover:bg-[#1E3246] text-white border border-white/15 shadow-md cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            title="Pause (Esc)"
            className="w-6 h-6 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg sm:rounded-xl bg-[#162534]/92 hover:bg-[#1E3246] text-white border border-white/15 shadow-md cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>

      {/* Top-Center Banner Toast */}
      {hud.bannerMessage && (
        <div className="fixed top-14 sm:top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 w-full max-w-md flex justify-center">
          <div className="px-4 py-1.5 rounded-xl bg-[#162534]/92 border border-amber-300/40 text-white text-xs sm:text-sm font-semibold shadow-lg text-center">
            {hud.bannerMessage}
          </div>
        </div>
      )}

      {/* Bottom Row */}
      <div className="flex items-end justify-between gap-4">
        {/* Left: Virtual Joystick */}
        <div className="pointer-events-auto">
          {showTouchControls && (
            <div
              ref={stickRef}
              onPointerDown={handleStickStart}
              onPointerMove={handleStickMove}
              onPointerUp={handleStickEnd}
              onPointerCancel={handleStickEnd}
              className="relative w-28 h-28 rounded-full bg-[#162534]/75 border-2 border-white/25 flex items-center justify-center touch-none"
              aria-label="Move Joystick"
            >
              <div
                ref={knobRef}
                className="w-12 h-12 rounded-full bg-amber-400 border-2 border-white shadow-md pointer-events-none"
              />
            </div>
          )}
        </div>

        {/* Center Bottom: Interact & Orb Prompts */}
        <div className="pointer-events-auto mb-1 flex items-center gap-2">
          {hud.interactPrompt && !showTouchControls && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onInteract();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#162534] font-display font-bold text-sm sm:text-base border-2 border-[#FEF3C7] shadow-xl cursor-pointer whitespace-nowrap"
            >
              [E] {hud.interactPrompt.label}
            </button>
          )}
          {hud.miniGame.active && hud.miniGame.activeId === 'target_blaster' && !showTouchControls && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onThrowOrb();
              }}
              className="px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] text-white font-display font-bold text-sm border-2 border-teal-200 shadow-xl cursor-pointer whitespace-nowrap"
            >
              [F] Throw Orb
            </button>
          )}
        </div>

        {/* Right: Touch Action Buttons + Minimap */}
        <div className="pointer-events-auto flex items-end gap-2 sm:gap-3">
          {showTouchControls && (
            <div className="flex flex-col items-end gap-2">
              {hud.interactPrompt && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onInteract();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 text-[#162534] font-bold text-xs border-2 border-white shadow-lg whitespace-nowrap"
                >
                  {hud.interactPrompt.label}
                </button>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onThrowOrb();
                  }}
                  className="w-12 h-12 rounded-full bg-teal-600 text-white font-bold text-xs border-2 border-white shadow-lg"
                >
                  Orb
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onJump();
                  }}
                  className="w-16 h-16 rounded-full bg-sky-500 text-white font-bold text-sm border-2 border-white shadow-lg"
                >
                  Jump
                </button>
              </div>
            </div>
          )}

          {/* Compact Valley Minimap */}
          <div className="hidden sm:flex flex-col items-center gap-1">
            <div
              className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#162534]/90 border-2 border-white/20 shadow-xl overflow-hidden"
              aria-label="Valley Minimap"
            >
              <svg viewBox="-64 -64 128 128" className="w-full h-full">
                <circle cx="0" cy="0" r={PLAYABLE_RADIUS} fill="#3a6b49" stroke="#86efac" strokeWidth="1.5" opacity="0.85" />
                <path
                  d="M -13 -54 Q -8 -25 -16 0 T -13 54"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="6"
                  opacity="0.7"
                />
                {hud.beacons.map((b) => (
                  <rect
                    key={b.id}
                    x={b.x - 3.5}
                    y={b.z - 3.5}
                    width="7"
                    height="7"
                    rx="1.5"
                    fill={b.lit ? '#fbbf24' : '#94a3b8'}
                    stroke="#0f172a"
                    strokeWidth="1.2"
                  />
                ))}
                {hud.companions.map((c) => (
                  <circle
                    key={c.id}
                    cx={c.x}
                    cy={c.z}
                    r="2.4"
                    fill={c.accentColor}
                    stroke="#ffffff"
                    strokeWidth="0.9"
                  />
                ))}
                {/* Remote Multiplayer Players */}
                {hud.multiplayer.players
                  .filter((p) => p.id !== hud.multiplayer.localPlayerId)
                  .map((rp) => (
                    <rect
                      key={rp.id}
                      x={rp.x - 3}
                      y={rp.z - 3}
                      width="6"
                      height="6"
                      transform={`rotate(45 ${rp.x} ${rp.z})`}
                      fill={rp.accentColor}
                      stroke="#ffffff"
                      strokeWidth="1.1"
                    />
                  ))}
                {hud.nextCrystalPos && (
                  <circle
                    cx={hud.nextCrystalPos.x}
                    cy={hud.nextCrystalPos.z}
                    r="3.2"
                    fill="#fde047"
                    stroke="#162534"
                    strokeWidth="1.2"
                  />
                )}
                <g
                  transform={`translate(${hud.playerPos.x}, ${hud.playerPos.z}) rotate(${
                    (-hud.playerPos.yaw * 180) / Math.PI + 180
                  })`}
                >
                  <polygon points="0,-5 3.6,4 0,2 -3.6,4" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
                </g>
              </svg>
            </div>
            {hud.nextCrystalPos && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#162534]/90 text-[11px] font-semibold text-amber-200 border border-white/10">
                <span
                  className="inline-block"
                  style={{ transform: `rotate(${arrowDeg}deg)` }}
                  aria-hidden="true"
                >
                  ↑
                </span>
                <span>Next Crystal</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
