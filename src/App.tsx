import { useEffect, useRef, useState } from 'react';
import { DialogueModal } from './components/DialogueModal';
import { GameHud } from './components/GameHud';
import { GamesHubModal } from './components/GamesHubModal';
import {
  CrewModal,
  GameOverModal,
  PauseModal,
  SettingsModal,
} from './components/Modals';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleOverlay } from './components/TitleOverlay';
import { ValleyEngine } from './game/ValleyEngine';
import {
  ActiveDialogue,
  DialogueChoice,
  GameMode,
  GameSettings,
  HudSnapshot,
  MiniGameId,
  PlayerAccessory,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ValleyEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dialogue, setDialogue] = useState<ActiveDialogue | null>(null);
  const [showCrew, setShowCrew] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGamesHub, setShowGamesHub] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [liveAiAvailable, setLiveAiAvailable] = useState<boolean | null>(null);
  const [multiplayerAvailable, setMultiplayerAvailable] = useState<boolean | null>(null);

  const [playerName, setPlayerName] = useState(() => {
    if (typeof window === 'undefined') return 'Explorer';
    const paramName = new URLSearchParams(window.location.search).get('name');
    return paramName?.trim().slice(0, 18) || 'Explorer';
  });
  const [roomCode, setRoomCode] = useState(() => {
    if (typeof window === 'undefined') return 'SUN01';
    const paramRoom = new URLSearchParams(window.location.search).get('room');
    return paramRoom?.trim().toUpperCase().slice(0, 12) || 'SUN01';
  });
  const [accessory, setAccessory] = useState<PlayerAccessory>('heroPack');

  const [settings, setSettings] = useState<GameSettings>({
    soundEnabled: true,
    autoFollowCamera: true,
    aiChatMode: false,
    touchControlsMode: 'auto',
  });

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        setLiveAiAvailable(Boolean(d?.liveAiAvailable));
        setMultiplayerAvailable(Boolean(d?.multiplayerAvailable));
      })
      .catch(() => {
        setLiveAiAvailable(false);
        setMultiplayerAvailable(false);
      });
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new ValleyEngine(mount, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onDialogueOpen: (dlg) => setDialogue(dlg),
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const paramRoom = params.get('room');
    const paramName = params.get('name');
    if (params.get('autostart') === '1') {
      if (paramRoom) {
        engine.startGame('multiplayer', {
          roomCode: paramRoom,
          playerName: paramName ?? 'Explorer',
        });
      } else {
        engine.startGame('timed');
      }
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'KeyM') {
        setSettings((prev) => {
          const next = { ...prev, soundEnabled: !prev.soundEnabled };
          engineRef.current?.updateSettings(next);
          return next;
        });
      } else if (e.code === 'KeyC' && hud?.phase === 'playing' && !dialogue) {
        setShowGamesHub(false);
        setShowMultiplayer(false);
        setShowCrew((prev) => !prev);
      } else if (e.code === 'KeyG' && hud?.phase === 'playing' && !dialogue) {
        setShowCrew(false);
        setShowMultiplayer(false);
        setShowGamesHub((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [hud?.phase, dialogue]);

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  const handleSelectMode = (mode: GameMode) => {
    engineRef.current?.setMode(mode);
  };

  const handleChangeAccessory = (acc: PlayerAccessory) => {
    setAccessory(acc);
    engineRef.current?.setPlayerAccessory(acc);
  };

  const handleStart = () => {
    setShowCrew(false);
    setShowSettings(false);
    setShowGamesHub(false);
    setShowMultiplayer(false);
    engineRef.current?.startGame(hud?.mode ?? 'timed', {
      playerName,
      roomCode,
      accessory,
    });
  };

  const handleLaunchMiniGame = (id: MiniGameId) => {
    engineRef.current?.launchMiniGame(id);
  };

  const handleSelectDialogueChoice = (choice: DialogueChoice) => {
    if (!engineRef.current || !dialogue) {
      return { ok: false, reply: '' };
    }
    return engineRef.current.selectDialogueChoice(dialogue.companionId, choice);
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#162534]">
      <div
        ref={canvasMountRef}
        data-testid="valley-canvas"
        className="fixed inset-0 w-full h-full"
      />

      {hud?.phase === 'title' && (
        <TitleOverlay
          mode={hud.mode}
          playerName={playerName}
          roomCode={roomCode}
          accessory={accessory}
          onSelectMode={handleSelectMode}
          onChangePlayerName={setPlayerName}
          onChangeRoomCode={setRoomCode}
          onChangeAccessory={handleChangeAccessory}
          onStart={handleStart}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {hud?.phase === 'playing' && (
        <GameHud
          hud={hud}
          settings={settings}
          onToggleMute={() => handleUpdateSettings({ soundEnabled: !settings.soundEnabled })}
          onOpenGames={() => setShowGamesHub(true)}
          onOpenMultiplayer={() => setShowMultiplayer(true)}
          onOpenCrew={() => setShowCrew(true)}
          onOpenSettings={() => setShowSettings(true)}
          onPause={() => engineRef.current?.pauseGame()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onJump={() => engineRef.current?.triggerJump()}
          onThrowOrb={() => engineRef.current?.throwOrb()}
          onTouchMove={(dx, dy) => engineRef.current?.setTouchMove(dx, dy)}
        />
      )}

      {hud && dialogue && (
        <DialogueModal
          dialogue={dialogue}
          hud={hud}
          aiChatMode={settings.aiChatMode}
          onSelectChoice={handleSelectDialogueChoice}
          onClose={() => engineRef.current?.closeDialogue()}
        />
      )}

      {hud && showGamesHub && (
        <GamesHubModal
          hud={hud}
          accessory={accessory}
          onLaunchGame={handleLaunchMiniGame}
          onChangeAccessory={handleChangeAccessory}
          onClose={() => setShowGamesHub(false)}
        />
      )}

      {hud && showMultiplayer && (
        <MultiplayerModal
          hud={hud}
          playerName={playerName}
          roomCode={roomCode}
          multiplayerAvailable={multiplayerAvailable}
          accessory={accessory}
          onChangePlayerName={setPlayerName}
          onChangeRoomCode={setRoomCode}
          onJoinRoom={(code, name) => engineRef.current?.joinMultiplayerRoom(code, name, accessory)}
          onLeaveRoom={() => engineRef.current?.leaveMultiplayer()}
          onSendChat={(text) => engineRef.current?.sendChatMessage(text)}
          onSendEmote={(em) => engineRef.current?.sendEmote(em)}
          onClose={() => setShowMultiplayer(false)}
        />
      )}

      {hud && showCrew && (
        <CrewModal hud={hud} onClose={() => setShowCrew(false)} />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          liveAiAvailable={liveAiAvailable}
          onUpdate={handleUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {hud?.phase === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.startGame(hud.mode, { playerName, roomCode, accessory })}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud?.phase === 'gameover' && (
        <GameOverModal
          hud={hud}
          onPlayAgain={() => engineRef.current?.startGame(hud.mode, { playerName, roomCode, accessory })}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
