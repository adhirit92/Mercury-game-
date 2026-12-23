import { useEffect, useRef, useState } from 'react';
import { CreditsModal } from './components/CreditsModal';
import { HudOverlay } from './components/HudOverlay';
import { MissionLogModal } from './components/MissionLogModal';
import { SettingsModal } from './components/SettingsModal';
import { EndRunModal, PauseModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { MercuryEngine3D } from './game/engine3d';
import { MAX_HULL, MAX_ICE, MERCURY_SOLAR_DAY_DAYS } from './game/mercuryMath';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type GameSettings } from './game/settings';
import { loadRecords } from './game/storage';
import { STORY_BEACONS, type StoryTransmission } from './game/story';
import { EndRunSummary, HudSnapshot } from './game/types';

const INITIAL_RECORDS = typeof window !== 'undefined' ? loadRecords() : { bestDay: 0, bestScore: 0 };

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  endReason: null,
  solarDay: 0,
  yearDay: 1,
  orbitNumber: 1,
  targetSolarDays: MERCURY_SOLAR_DAY_DAYS,
  endless: false,
  phaseLabel: 'Dawn Terminator',
  ambientTempC: 22,
  suitTempC: 18,
  thermalState: 'optimal',
  hull: MAX_HULL,
  maxHull: MAX_HULL,
  power: 90,
  ice: 55,
  maxIce: MAX_ICE,
  shieldCharge: 100,
  shieldActive: false,
  inShadow: false,
  shadowKind: 'none',
  stormWarning: false,
  stormActive: false,
  solarCharging: true,
  harvestingIce: false,
  cryoCooldown: 0,
  distanceM: 0,
  iceCollected: 0,
  scarpsCrossed: 0,
  score: 0,
  bestDay: INITIAL_RECORDS.bestDay,
  bestScore: INITIAL_RECORDS.bestScore,
  muted: false,
  eventBanner: null,
  eventTone: 'slate',
  beaconsActivated: 0,
  totalBeacons: STORY_BEACONS.length,
  objectiveCode: 'Relay 01',
  objectiveHint: 'Reach Relay 01 across the basalt plain',
  objectiveDistM: 34,
  objectiveBearingRad: 0,
  activeTransmission: null,
  missionLogCount: 0,
  roverX: 0,
  roverZ: 8,
  roverYaw: -0.22,
  worldRadius: 185,
  ventAlert: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MercuryEngine3D | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [endSummary, setEndSummary] = useState<EndRunSummary | null>(null);
  const [missionLog, setMissionLog] = useState<StoryTransmission[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() =>
    typeof window !== 'undefined' ? loadSettings() : { ...DEFAULT_SETTINGS }
  );

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new MercuryEngine3D(mount, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onEndRun: (summary) => setEndSummary(summary),
      onLogUpdate: (log) => setMissionLog(log),
    });
    engine.applySettings(loadSettings());
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(false);
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyL' && !e.repeat && document.body.dataset.state === 'playing') {
        setLogOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setLogOpen(false);
        setSettingsOpen(false);
        setCreditsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#050608]">
      {/* Isolated full-bleed 3D WebGL mount container */}
      <div
        ref={mountRef}
        data-testid="mercury-3d-canvas"
        className="w-full h-full"
        aria-label="Perihelion 3D Mercury expedition viewport"
      />

      {hud.mode === 'title' && (
        <TitleOverlay
          bestDay={hud.bestDay}
          bestScore={hud.bestScore}
          onStart={() => {
            setEndSummary(null);
            setLogOpen(false);
            setSettingsOpen(false);
            setCreditsOpen(false);
            engineRef.current?.startGame(false);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCredits={() => setCreditsOpen(true)}
        />
      )}

      {(hud.mode === 'playing' || hud.mode === 'paused') && (
        <HudOverlay
          hud={hud}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => {
            setLogOpen(false);
            engineRef.current?.togglePause();
          }}
          onRestart={() => {
            setEndSummary(null);
            setLogOpen(false);
            engineRef.current?.restartGame();
          }}
          onCryoVent={() => engineRef.current?.triggerCryoVent()}
          onToggleLog={() => setLogOpen((prev) => !prev)}
          onOpenSettings={() => setSettingsOpen(true)}
          onDismissTransmission={() => engineRef.current?.dismissTransmission()}
          onTouchControl={(move, turn, jump, shield) =>
            engineRef.current?.setTouchControls(move, turn, jump, shield)
          }
        />
      )}

      {logOpen && hud.mode === 'playing' && (
        <MissionLogModal entries={missionLog} onClose={() => setLogOpen(false)} />
      )}

      {hud.mode === 'paused' && (
        <PauseModal
          solarDay={hud.solarDay}
          score={hud.score}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => {
            setEndSummary(null);
            setLogOpen(false);
            engineRef.current?.restartGame();
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCredits={() => setCreditsOpen(true)}
          onTitle={() => {
            setEndSummary(null);
            setLogOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {creditsOpen && <CreditsModal onClose={() => setCreditsOpen(false)} />}

      {hud.mode === 'gameover' && endSummary && (
        <EndRunModal
          summary={endSummary}
          onRetry={() => {
            setEndSummary(null);
            setLogOpen(false);
            engineRef.current?.restartGame();
          }}
          onContinueEndless={() => {
            setEndSummary(null);
            engineRef.current?.continueEndless();
          }}
          onTitle={() => {
            setEndSummary(null);
            setLogOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}
    </main>
  );
}
