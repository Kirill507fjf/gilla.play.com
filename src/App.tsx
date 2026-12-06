import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ComputerModal } from './components/ComputerModal';
import { CrusherModal } from './components/CrusherModal';
import { EndModal } from './components/EndModal';
import { GameHUD } from './components/GameHUD';
import { ShopModal } from './components/ShopModal';
import { StorageModal } from './components/StorageModal';
import { MonkeyGameEngine } from './game/MonkeyGameEngine';
import { ActiveModal, EndStats, HudSnapshot, PersistentSave } from './types/game';
import { detectDeviceProfile, loadPersistentSave, savePersistentData } from './utils/storage';

class AppErrorBoundary extends Component<{ children: ReactNode }, { errorMsg: string | null }> {
  state = { errorMsg: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { errorMsg: error?.message || 'Ошибка запуска игры' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MONKEY VR render error:', error, info);
  }

  render() {
    if (this.state.errorMsg) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050911] text-[#eaf2ff] p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0a1322] border border-[#f43f5e]/50 p-6 text-center space-y-4">
            <h2 className="font-display text-xl font-bold text-[#f43f5e]">Ошибка запуска 3D-движка</h2>
            <p className="text-sm text-[#cbd5e1]">{this.state.errorMsg}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#38bdf8] text-[#050911] font-bold text-sm cursor-pointer"
            >
              Перезагрузить игру
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  battery: 100,
  noiseLevel: 0,
  score: 0,
  totalCores: 20,
  zoneName: 'ГЛАВНЫЙ ВХОД',
  threatState: 'SAFE',
  monsterDistance: 99,
  inSafeZone: true,
  flashlightOn: false,
  hasFlashlight: true,
  flashlightInBackpack: false,
  flashlightHand: 'left',
  interactTarget: null,
  interactLabel: null,
  backpack: {},
  backpackCount: 0,
  backpackCapacity: 12,
  crusherBusy: false,
  crusherProgress: 0,
  fps: 60,
  leftArmAttached: true,
  rightArmAttached: true,
  leftArmColorCss: '#3b2f2c',
  rightArmColorCss: '#3b2f2c',
  heldPart: null,
  detectedDevice: detectDeviceProfile('auto'),
  nearbyInjuredMonkeyName: null,
  screamerActive: false,
  reactorValvesDone: 0,
  reactorValvesTotal: 10,
  reactorCooldownSec: 0,
  vrSupported: false,
  vrActive: false,
  cheats: {
    fly: false,
    longArms: false,
    speedBoost: false,
    onePunch: false,
    godMode: false,
  },
  multiplayer: {
    connected: false,
    roomCode: null,
    selfId: null,
    playerCount: 1,
    voiceActive: false,
    voiceMuted: false,
    error: null,
    players: [],
  },
};

function MonkeyGameView() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MonkeyGameEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dmgTimerRef = useRef<number | null>(null);

  const [save, setSave] = useState<PersistentSave>(() => loadPersistentSave());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [cheatPanelOpen, setCheatPanelOpen] = useState(false);
  const [endStats, setEndStats] = useState<EndStats | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [damageFlash, setDamageFlash] = useState(false);
  const [mobileSprint, setMobileSprint] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const showToast = useCallback((msg: string, dur = 2200) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), dur);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let engine: MonkeyGameEngine | null = null;
    try {
      engine = new MonkeyGameEngine(el, loadPersistentSave(), {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onToast: showToast,
        onOpenModal: (modal) => {
          setActiveModal(modal);
          if (!modal) engineRef.current?.setPaused(false);
        },
        onSaveChanged: (nextSave) => setSave(nextSave),
        onGameEnd: (stats) => setEndStats(stats),
        onDamageFlash: () => {
          setDamageFlash(true);
          if (dmgTimerRef.current) clearTimeout(dmgTimerRef.current);
          dmgTimerRef.current = window.setTimeout(() => setDamageFlash(false), 180);
        },
        onToggleCheatPanel: () => {
          setCheatPanelOpen((prev) => !prev);
        },
      });
      engineRef.current = engine;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось запустить WebGL 3D-сцену';
      console.error('MONKEY VR boot error:', err);
      setBootError(msg);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (dmgTimerRef.current) clearTimeout(dmgTimerRef.current);
    };
  }, [showToast]);

  const handleCloseModal = () => {
    setActiveModal(null);
    engineRef.current?.setPaused(false);
  };

  const handleToggleMute = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const muted = eng.sfx.toggleMute();
    const next: PersistentSave = {
      ...save,
      settings: { ...save.settings, muted },
    };
    savePersistentData(next);
    eng.updateSaveObject(next);
  };

  if (bootError) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#050911] text-[#eaf2ff] p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#0a1322] border border-[#f43f5e]/50 p-6 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-[#f43f5e]">WebGL не запустился</h2>
          <p className="text-sm text-[#cbd5e1]">{bootError}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-[#38bdf8] text-[#050911] font-bold text-sm cursor-pointer"
          >
            Попробовать снова
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#050810]">
      <div ref={mountRef} className="fixed inset-0 z-0" />

      <GameHUD
        hud={hud}
        save={save}
        toastMsg={toastMsg}
        damageFlash={damageFlash}
        cheatPanelOpen={cheatPanelOpen}
        onToggleCheatPanel={() => setCheatPanelOpen((prev) => !prev)}
        onToggleCheat={(key) => engineRef.current?.toggleCheat(key)}
        onResetCheats={() => engineRef.current?.resetCheats()}
        onRespawnBots={() => engineRef.current?.respawnAllBots()}
        onToggleMute={handleToggleMute}
        onToggleVoiceMute={() => engineRef.current?.toggleVoiceMute()}
        onEnterVR={() => void engineRef.current?.enterVR()}
        onInteract={() => engineRef.current?.tryInteract()}
        onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
        onToggleFlashlightBackpack={() => engineRef.current?.toggleFlashlightBackpack()}
        onGorillaSwing={() => engineRef.current?.gorillaSwing()}
        onSeverOwnArm={() => engineRef.current?.severOwnArmWithOtherHand()}
        onGraftArm={() => engineRef.current?.graftHeldArmToSelf()}
        onMobileJump={() => engineRef.current?.triggerMobileJump()}
        onMobileJoy={(x, y) => {
          if (engineRef.current) engineRef.current.joyVec = { x, y };
        }}
        onMobileLook={(dx, dy) => engineRef.current?.lookDelta(dx, dy)}
        onMobileSprint={(s) => {
          setMobileSprint(s);
          if (engineRef.current) engineRef.current.mobileSprint = s;
        }}
        mobileSprint={mobileSprint}
      />

      {activeModal === 'crusher' && (
        <CrusherModal
          hud={hud}
          save={save}
          onCrushItem={(id, count) => {
            engineRef.current?.crushItem(id, count);
          }}
          onCrushAll={() => {
            engineRef.current?.crushAll();
          }}
          onClose={handleCloseModal}
        />
      )}

      {activeModal === 'shop' && (
        <ShopModal
          save={save}
          onBuy={(id) => engineRef.current?.buyShopItem(id) ?? { ok: false, msg: 'Ошибка' }}
          onToggleCosmetic={(id) => engineRef.current?.toggleCosmetic(id)}
          onClose={handleCloseModal}
        />
      )}

      {activeModal === 'storage' && (
        <StorageModal
          hud={hud}
          save={save}
          onDeposit={(id, count) => {
            engineRef.current?.depositToVault(id, count);
          }}
          onDepositAll={() => {
            engineRef.current?.depositAllToVault();
          }}
          onWithdraw={(id, count) => {
            engineRef.current?.withdrawFromVault(id, count);
          }}
          onClose={handleCloseModal}
        />
      )}

      {activeModal === 'computer' && (
        <ComputerModal
          hud={hud}
          save={save}
          onUpdateSave={(next) => engineRef.current?.updateSaveObject(next)}
          onSelectBodyColor={(hex) => engineRef.current?.setGorillaBodyColor(hex)}
          onCreateRoom={() => engineRef.current?.createMultiplayerRoom()}
          onJoinRoom={(code) => engineRef.current?.joinMultiplayerRoom(code)}
          onJoinRandomServer={() => engineRef.current?.joinRandomServer()}
          onLeaveRoom={() => engineRef.current?.leaveMultiplayerRoom()}
          onToggleVoiceMute={() => engineRef.current?.toggleVoiceMute()}
          onEnterVR={() => {
            setActiveModal(null);
            engineRef.current?.setPaused(false);
            void engineRef.current?.enterVR();
          }}
          onEvacuate={() => {
            setActiveModal(null);
            engineRef.current?.triggerEvacuation();
          }}
          onToggleCheat={(key) => engineRef.current?.toggleCheat(key)}
          onResetCheats={() => engineRef.current?.resetCheats()}
          onRespawnBots={() => engineRef.current?.respawnAllBots()}
          onClose={handleCloseModal}
        />
      )}

      {endStats && (
        <EndModal
          stats={endStats}
          onRestart={() => {
            setEndStats(null);
            setActiveModal(null);
            engineRef.current?.restartRun();
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MonkeyGameView />
    </AppErrorBoundary>
  );
}
