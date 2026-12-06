import { useCallback, useEffect, useRef, useState } from 'react';
import { ComputerModal } from './components/ComputerModal';
import { CrusherModal } from './components/CrusherModal';
import { EndModal } from './components/EndModal';
import { GameHUD } from './components/GameHUD';
import { ShopModal } from './components/ShopModal';
import { StorageModal } from './components/StorageModal';
import { MonkeyGameEngine } from './game/MonkeyGameEngine';
import { ActiveModal, EndStats, HudSnapshot, PersistentSave } from './types/game';
import { detectDeviceProfile, loadPersistentSave, savePersistentData } from './utils/storage';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  battery: 100,
  noiseLevel: 0,
  score: 0,
  totalCores: 18,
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

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MonkeyGameEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dmgTimerRef = useRef<number | null>(null);

  const [save, setSave] = useState<PersistentSave>(() => loadPersistentSave());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [endStats, setEndStats] = useState<EndStats | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [damageFlash, setDamageFlash] = useState(false);
  const [mobileSprint, setMobileSprint] = useState(false);

  const showToast = useCallback((msg: string, dur = 2200) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), dur);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new MonkeyGameEngine(el, loadPersistentSave(), {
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
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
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

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050810]">
      <div ref={mountRef} className="fixed inset-0 z-0" />

      <GameHUD
        hud={hud}
        save={save}
        toastMsg={toastMsg}
        damageFlash={damageFlash}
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
