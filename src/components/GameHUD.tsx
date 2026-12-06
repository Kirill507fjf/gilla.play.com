import React, { useRef } from 'react';
import {
  Backpack,
  Coins,
  Feather,
  Flashlight,
  Gauge,
  Hand,
  Headset,
  Mic,
  MicOff,
  RotateCcw,
  Scissors,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { CheatState, HudSnapshot, PersistentSave } from '../types/game';

interface GameHUDProps {
  hud: HudSnapshot;
  save: PersistentSave;
  toastMsg: string | null;
  damageFlash: boolean;
  cheatPanelOpen: boolean;
  onToggleCheatPanel: () => void;
  onToggleCheat: (key: keyof CheatState) => void;
  onResetCheats: () => void;
  onRespawnBots: () => void;
  onToggleMute: () => void;
  onToggleVoiceMute: () => void;
  onEnterVR: () => void;
  onInteract: () => void;
  onToggleFlashlight: () => void;
  onToggleFlashlightBackpack: () => void;
  onGorillaSwing: () => void;
  onSeverOwnArm: () => void;
  onGraftArm: () => void;
  onMobileJump: () => void;
  onMobileJoy: (x: number, y: number) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onMobileSprint: (s: boolean) => void;
  mobileSprint: boolean;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  save,
  toastMsg,
  damageFlash,
  cheatPanelOpen,
  onToggleCheatPanel,
  onToggleCheat,
  onResetCheats,
  onRespawnBots,
  onToggleMute,
  onToggleVoiceMute,
  onEnterVR,
  onInteract,
  onToggleFlashlight,
  onToggleFlashlightBackpack,
  onGorillaSwing,
  onSeverOwnArm,
  onGraftArm,
  onMobileJump,
  onMobileJoy,
  onMobileLook,
  onMobileSprint,
  mobileSprint,
}) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const lookTouchRef = useRef<{ id: number | null; x: number; y: number }>({ id: null, x: 0, y: 0 });

  const isTouch = hud.detectedDevice === 'phone' || hud.detectedDevice === 'tablet';
  const isTablet = hud.detectedDevice === 'tablet';

  const threatStyles = {
    SAFE: { color: '#34d399', label: 'БЕЗОПАСНАЯ ЗОНА' },
    CLEAR: { color: '#94a3b8', label: 'ЧИСТО' },
    NEARBY: { color: '#fbbf24', label: `РЯДОМ (${hud.monsterDistance}м)` },
    CHASE: { color: '#f43f5e', label: `ПОГОНЯ! (${hud.monsterDistance}м)` },
    FLEE: { color: '#ffffff', label: 'ОТСТУПАЕТ' },
  }[hud.threatState];

  const horrorIntensity =
    !hud.inSafeZone && hud.monsterDistance < 18
      ? Math.min(0.88, (18 - hud.monsterDistance) / 18)
      : 0;

  const noArms = !hud.leftArmAttached && !hud.rightArmAttached;
  const cdMin = String(Math.floor(hud.reactorCooldownSec / 60)).padStart(2, '0');
  const cdSec = String(hud.reactorCooldownSec % 60).padStart(2, '0');
  const activeCheatsCount = Object.values(hud.cheats).filter(Boolean).length;

  const cheatItems: Array<{
    key: keyof CheatState;
    label: string;
    hint: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      key: 'fly',
      label: 'Fly · Полёт',
      hint: 'Space вверх / Ctrl вниз / взгляд',
      icon: <Feather className="w-3.5 h-3.5" />,
      accent: 'text-[#38bdf8] border-[#38bdf8]/60 bg-[#0b233d]',
    },
    {
      key: 'longArms',
      label: 'Long Arms · Длинные руки',
      hint: 'Руки x2.6 + дальний удар',
      icon: <Hand className="w-3.5 h-3.5" />,
      accent: 'text-[#a855f7] border-[#a855f7]/60 bg-[#23103a]',
    },
    {
      key: 'speedBoost',
      label: 'Speed · Ускорение',
      hint: 'Скорость и прыжок x2.15',
      icon: <Gauge className="w-3.5 h-3.5" />,
      accent: 'text-[#34d399] border-[#34d399]/60 bg-[#06291e]',
    },
    {
      key: 'onePunch',
      label: 'Убойный удар (1-Hit)',
      hint: 'Валит игроков и ботов с 1 удара',
      icon: <Swords className="w-3.5 h-3.5" />,
      accent: 'text-[#fb7185] border-[#f43f5e]/60 bg-[#320c18]',
    },
    {
      key: 'godMode',
      label: 'Бессмертие (God)',
      hint: 'Защита от монстров, дверей, PvP',
      icon: <Shield className="w-3.5 h-3.5" />,
      accent: 'text-[#facc15] border-[#facc15]/60 bg-[#2c2107]',
    },
  ];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Jumpscare Screamer Fullscreen Horror Face */}
      {hud.screamerActive && (
        <div className="fixed inset-0 z-50 bg-[#1a0004] flex items-center justify-center animate-pulse">
          <svg
            viewBox="0 0 400 400"
            className="w-[92vmin] h-[92vmin] drop-shadow-[0_0_45px_rgba(255,0,30,0.9)]"
          >
            {/* Twisted horned skull */}
            <path d="M90 140 L35 30 L130 95 Z" fill="#111" stroke="#7f1d1d" strokeWidth="4" />
            <path d="M310 140 L365 30 L270 95 Z" fill="#111" stroke="#7f1d1d" strokeWidth="4" />
            <ellipse cx="200" cy="185" rx="115" ry="140" fill="#d6cbb8" stroke="#450a0a" strokeWidth="8" />
            {/* Deep pitch-black hollow eye sockets */}
            <ellipse cx="145" cy="150" rx="34" ry="42" fill="#030102" />
            <ellipse cx="255" cy="150" rx="34" ry="42" fill="#030102" />
            {/* Tiny blazing red pinpoint eyes */}
            <circle cx="145" cy="150" r="8" fill="#ff0028" />
            <circle cx="255" cy="150" r="8" fill="#ff0028" />
            <circle cx="145" cy="150" r="3" fill="#ffffff" />
            <circle cx="255" cy="150" r="3" fill="#ffffff" />
            {/* Nasal cavity */}
            <path d="M185 205 L200 180 L215 205 Z" fill="#090203" />
            {/* Wide screaming fanged mouth */}
            <ellipse cx="200" cy="272" rx="76" ry="72" fill="#190003" stroke="#7f1d1d" strokeWidth="7" />
            {[140, 160, 180, 200, 220, 240, 260].map((tx, i) => (
              <polygon
                key={`top-${i}`}
                points={`${tx - 7},212 ${tx},246 ${tx + 7},212`}
                fill="#ede4d3"
              />
            ))}
            {[145, 165, 185, 205, 225, 245].map((tx, i) => (
              <polygon
                key={`bot-${i}`}
                points={`${tx - 7},330 ${tx},296 ${tx + 7},330`}
                fill="#ede4d3"
              />
            ))}
          </svg>
        </div>
      )}

      {/* Horror Proximity Vignette */}
      {horrorIntensity > 0.05 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: horrorIntensity,
            background: 'radial-gradient(circle at center, transparent 42%, rgba(120,0,22,0.75) 100%)',
          }}
        />
      )}

      {/* Damage Flash */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-150"
        style={{
          opacity: damageFlash ? 1 : 0,
          background: 'radial-gradient(circle at center, transparent 35%, rgba(244,63,94,0.75) 100%)',
        }}
      />

      {/* Compact Top-Left HUD */}
      <div className="absolute top-2.5 left-2.5 px-2.5 py-2 rounded-lg bg-[#070e1c]/88 border border-[#38bdf8]/25 w-[182px] space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold font-mono-num">
          <span className="text-[#fbbf24]">Ядра {hud.score}/{hud.totalCores}</span>
          <span className="inline-flex items-center gap-0.5 text-[#facc15]">
            <Coins className="w-3 h-3" />
            {save.coins}
          </span>
        </div>

        <div className="h-1.5 bg-white/10 rounded overflow-hidden">
          <div
            className="h-full transition-all duration-100"
            style={{ width: `${hud.hp}%`, background: hud.hp > 40 ? '#34d399' : '#f43f5e' }}
          />
        </div>

        <div className="flex items-center justify-between text-[10px] text-[#cbd5e1] font-mono-num">
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full inline-block border border-white/40"
              style={{ backgroundColor: hud.leftArmAttached ? hud.leftArmColorCss : '#ef4444' }}
            />
            Л
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full inline-block border border-white/40"
              style={{ backgroundColor: hud.rightArmAttached ? hud.rightArmColorCss : '#ef4444' }}
            />
            П
          </span>
          <span className="text-[#94a3b8]">Рюкзак {hud.backpackCount}/{hud.backpackCapacity}</span>
        </div>

        {/* Hand-held Flashlight & Backpack Stow Row */}
        <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-1 text-[10px]">
          <span
            className={
              !hud.hasFlashlight
                ? 'text-[#fb7185] font-semibold'
                : hud.flashlightInBackpack
                ? 'text-[#94a3b8]'
                : hud.flashlightOn
                ? 'text-[#fde047] font-semibold'
                : 'text-[#cbd5e1]'
            }
          >
            {!hud.hasFlashlight
              ? 'Фонарь упал!'
              : hud.flashlightInBackpack
              ? 'В портфеле'
              : `В ${hud.flashlightHand === 'left' ? 'лев.' : 'прав.'} руке`}
          </span>

          <div className="flex items-center gap-1">
            {hud.hasFlashlight && !hud.flashlightInBackpack && (
              <button
                onClick={onToggleFlashlight}
                title="Включить/выключить фонарик (F)"
                className={`pointer-events-auto px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                  hud.flashlightOn ? 'bg-[#facc15] text-[#050911]' : 'bg-white/10 text-[#facc15]'
                }`}
              >
                F
              </button>
            )}
            {hud.hasFlashlight && (
              <button
                onClick={onToggleFlashlightBackpack}
                title={hud.flashlightInBackpack ? 'Достать в руку (B)' : 'Убрать в портфель (B)'}
                className="pointer-events-auto inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#15243b] hover:bg-[#1e3352] border border-white/15 text-[#cbd5e1] cursor-pointer"
              >
                <Backpack className="w-2.5 h-2.5" />
                B
              </button>
            )}
          </div>
        </div>

        {hud.heldPart && (
          <div className="pt-1 border-t border-white/10 space-y-1">
            <div className="flex items-center gap-1 text-[10px] text-[#e0f2fe] truncate">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: hud.heldPart.colorCss }} />
              {hud.heldPart.kind === 'arm' ? `Рука (${hud.heldPart.ownerName})` : `Часть (${hud.heldPart.ownerName})`}
            </div>
            {hud.heldPart.kind === 'arm' && (
              <button
                onClick={onGraftArm}
                className="pointer-events-auto w-full py-0.5 rounded bg-[#22d3ee] text-[#050911] font-bold text-[10px] cursor-pointer"
              >
                [ G ] Пришить себе
              </button>
            )}
          </div>
        )}
      </div>

      {/* Top-Center: Safe Zone / No-Arms Warning / Reactor Cooldown */}
      <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        {hud.inSafeZone && (
          <div className="px-3 py-1 rounded-lg bg-[#06291e]/90 border border-[#34d399]/55 text-[11px] font-bold text-[#34d399] whitespace-nowrap">
            Безопасная зона
          </div>
        )}

        {noArms && (
          <div className="px-3.5 py-1.5 rounded-lg bg-[#450a0a]/95 border border-[#f43f5e] text-xs font-bold text-[#fda4af] whitespace-nowrap">
            Обе руки оторваны — вы не можете двигаться!
          </div>
        )}

        {hud.reactorCooldownSec > 0 && (
          <div className="px-3 py-1 rounded-lg bg-[#3b0a14]/90 border border-[#f43f5e]/60 text-[11px] font-bold text-[#fda4af] font-mono-num whitespace-nowrap">
            Реактор восстанавливается: {cdMin}:{cdSec}
          </div>
        )}
      </div>

      {/* Top-Right: Zone Location (kept per user request), Threat & Compact Controls */}
      <div className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1">
        <div className="px-3 py-1 rounded-lg bg-[#070e1c]/90 border border-[#38bdf8]/25 text-xs font-bold text-[#38bdf8] tracking-wide">
          {hud.zoneName}
        </div>

        <div
          className="px-2.5 py-0.5 rounded-md bg-[#070e1c]/90 border border-white/10 text-[11px] font-semibold font-mono-num"
          style={{ color: threatStyles.color }}
        >
          {threatStyles.label}
        </div>

        <div className="flex items-center gap-1">
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={onToggleCheatPanel}
            title="Бесплатная чит-панель (C)"
            className={`pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
              cheatPanelOpen || activeCheatsCount > 0
                ? 'bg-[#2a1045]/95 border-[#a855f7]/70 text-[#e9d5ff]'
                : 'bg-[#070e1c]/90 border-white/15 text-[#cbd5e1] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#c084fc]" />
            ЧИТЫ
            {activeCheatsCount > 0 && (
              <span className="px-1 rounded bg-[#a855f7] text-[#050911] text-[10px] font-mono-num">
                {activeCheatsCount}
              </span>
            )}
          </button>

          {hud.multiplayer.roomCode && (
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={onToggleVoiceMute}
              title="Голосовой чат (V)"
              className={`pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                hud.multiplayer.voiceMuted
                  ? 'bg-[#2a0f18]/90 border-[#f43f5e]/50 text-[#fb7185]'
                  : 'bg-[#07291c]/90 border-[#34d399]/50 text-[#34d399]'
              }`}
            >
              {hud.multiplayer.voiceMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <Users className="w-3 h-3" />
              {hud.multiplayer.playerCount}
            </button>
          )}

          {(hud.vrSupported || hud.detectedDevice === 'vr_quest') && (
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={onEnterVR}
              className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10203a]/90 border border-[#38bdf8]/50 text-[11px] font-bold text-[#38bdf8] cursor-pointer"
            >
              <Headset className="w-3.5 h-3.5" />
              VR 360°
            </button>
          )}

          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={onToggleMute}
            className="pointer-events-auto inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#070e1c]/90 border border-white/15 text-[11px] text-[#cbd5e1] hover:text-white cursor-pointer"
          >
            {save.settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Compact Free Cheat Panel */}
        {cheatPanelOpen && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto mt-1 w-[244px] rounded-xl bg-[#070e1c]/96 border border-[#a855f7]/45 p-2.5 shadow-2xl space-y-2"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold tracking-wide text-[#e9d5ff]">ЧИТ-ПАНЕЛЬ</span>
                <span className="px-1.5 py-0.5 rounded bg-[#06291e] border border-[#34d399]/50 text-[9px] font-bold text-[#34d399]">
                  БЕСПЛАТНО
                </span>
              </div>
              <button
                onClick={onToggleCheatPanel}
                className="p-0.5 rounded text-[#94a3b8] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              {cheatItems.map((item) => {
                const active = hud.cheats[item.key];
                return (
                  <button
                    key={item.key}
                    onClick={() => onToggleCheat(item.key)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? item.accent
                        : 'bg-white/5 border-white/10 text-[#cbd5e1] hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold leading-tight truncate">{item.label}</div>
                        <div className="text-[9px] text-[#94a3b8] truncate">{item.hint}</div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        active ? 'bg-white text-[#050911]' : 'bg-black/40 text-[#94a3b8]'
                      }`}
                    >
                      {active ? 'ВКЛ' : 'ВЫКЛ'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10">
              <button
                onClick={onRespawnBots}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#06291e] hover:bg-[#0a3d2d] border border-[#34d399]/40 text-[10px] font-bold text-[#34d399] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Ботов назад
              </button>
              <button
                onClick={onResetCheats}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[10px] font-bold text-[#cbd5e1] cursor-pointer"
              >
                Сбросить всё
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Center Crosshair */}
      <div
        className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform duration-100 ${
          hud.interactTarget ? 'w-4 h-4 border-[#34d399] scale-125' : 'w-2 h-2 border-white/80'
        }`}
      />

      {/* Contextual Interaction Prompt */}
      {hud.interactLabel && (
        <button
          onClick={onInteract}
          className="pointer-events-auto fixed bottom-[14%] left-1/2 -translate-x-1/2 px-5 py-2.5 rounded-xl bg-[#071324]/95 border border-[#38bdf8] text-xs sm:text-sm font-bold text-white shadow-lg cursor-pointer max-w-[90vw] text-center"
        >
          {hud.interactLabel}
        </button>
      )}

      {/* Toast Message */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#071324]/95 border border-[#34d399]/60 text-xs sm:text-sm font-semibold text-[#34d399] max-w-[90vw] text-center">
          {toastMsg}
        </div>
      )}

      {/* Phone & Tablet Multi-Touch Controls: Full-Screen Drag Look + Thumb-Friendly Cluster */}
      {isTouch && (
        <div className="fixed inset-0 pointer-events-none">
          {/* Full-screen invisible drag-to-look surface (press anywhere to turn!) */}
          <div
            onTouchStart={(e) => {
              if (lookTouchRef.current.id !== null) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier !== joyTouchIdRef.current) {
                  lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
                  break;
                }
              }
            }}
            onTouchMove={(e) => {
              const touch = Array.from(e.touches).find((t) => t.identifier === lookTouchRef.current.id);
              if (!touch) return;
              const touchSens = isTablet ? 3.2 : 3.8;
              onMobileLook(
                (touch.clientX - lookTouchRef.current.x) * touchSens,
                (touch.clientY - lookTouchRef.current.y) * touchSens
              );
              lookTouchRef.current.x = touch.clientX;
              lookTouchRef.current.y = touch.clientY;
            }}
            onTouchEnd={(e) => {
              if (Array.from(e.changedTouches).some((t) => t.identifier === lookTouchRef.current.id)) {
                lookTouchRef.current.id = null;
              }
            }}
            onTouchCancel={(e) => {
              if (Array.from(e.changedTouches).some((t) => t.identifier === lookTouchRef.current.id)) {
                lookTouchRef.current.id = null;
              }
            }}
            className="pointer-events-auto fixed inset-0 z-0 touch-none"
          />

          {/* Ergonomic Left Thumb Joystick positioned close to corner */}
          <div
            ref={joyRef}
            onTouchStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (joyTouchIdRef.current === null && e.changedTouches.length > 0) {
                joyTouchIdRef.current = e.changedTouches[0].identifier;
              }
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const el = joyRef.current;
              const knob = knobRef.current;
              if (!el || !knob) return;
              const touch = Array.from(e.touches).find((t) => t.identifier === joyTouchIdRef.current) || e.changedTouches[0];
              if (!touch) return;
              const r = el.getBoundingClientRect();
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              let dx = touch.clientX - cx;
              let dy = touch.clientY - cy;
              const max = r.width * 0.36;
              const len = Math.hypot(dx, dy);
              if (len > max) {
                dx = (dx / len) * max;
                dy = (dy / len) * max;
              }
              knob.style.transform = `translate(${dx}px, ${dy}px)`;
              onMobileJoy(dx / max, dy / max);
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              const ended = Array.from(e.changedTouches).some((t) => t.identifier === joyTouchIdRef.current);
              if (ended || e.touches.length === 0) {
                joyTouchIdRef.current = null;
                if (knobRef.current) knobRef.current.style.transform = '';
                onMobileJoy(0, 0);
              }
            }}
            className={`pointer-events-auto z-20 absolute bottom-3 left-3 ${
              isTablet ? 'w-32 h-32' : 'w-28 h-28'
            } rounded-full bg-white/10 border border-[#38bdf8]/55 flex items-center justify-center touch-none`}
          >
            <div ref={knobRef} className="w-11 h-11 rounded-full bg-[#38bdf8]/85 shadow-lg" />
          </div>

          {/* Ergonomic Right Thumb Action Cluster (right next to right thumb!) */}
          <div
            onTouchStart={(e) => e.stopPropagation()}
            className="z-20 absolute bottom-3 right-3 flex flex-col gap-2 items-end"
          >
            {/* Utility & Interaction Row */}
            <div className="flex gap-1.5 items-center">
              {hud.interactTarget && (
                <button
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onInteract();
                  }}
                  className="pointer-events-auto w-12 h-12 rounded-full bg-[#34d399] text-[#050911] font-bold flex items-center justify-center shadow-lg"
                >
                  <Zap className="w-5 h-5" />
                </button>
              )}
              {hud.heldPart?.kind === 'arm' && (
                <button
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onGraftArm();
                  }}
                  className="pointer-events-auto w-11 h-11 rounded-full bg-[#22d3ee] text-[#050911] font-bold flex items-center justify-center"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              )}
              <button
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSeverOwnArm();
                }}
                className="pointer-events-auto w-11 h-11 rounded-full bg-[#45121d] border border-[#f43f5e]/60 text-[#fb7185] flex items-center justify-center"
              >
                <Scissors className="w-4 h-4" />
              </button>
              {hud.hasFlashlight && (
                <button
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleFlashlightBackpack();
                  }}
                  className={`pointer-events-auto w-11 h-11 rounded-full border-2 flex items-center justify-center ${
                    hud.flashlightInBackpack
                      ? 'bg-[#38bdf8] border-white text-[#050911]'
                      : 'bg-[#070e1c]/85 border-white/30 text-[#cbd5e1]'
                  }`}
                >
                  <Backpack className="w-4 h-4" />
                </button>
              )}
              <button
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleFlashlight();
                }}
                className={`pointer-events-auto w-11 h-11 rounded-full border-2 flex items-center justify-center ${
                  hud.flashlightOn
                    ? 'bg-[#facc15] border-white text-[#050911]'
                    : 'bg-[#070e1c]/85 border-[#facc15]/70 text-[#facc15]'
                }`}
              >
                <Flashlight className="w-4 h-4" />
              </button>
            </div>

            {/* Primary Thumb Arc: Run, Attack/Swing, Jump right under thumb */}
            <div className="flex gap-2 items-end">
              <button
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onMobileSprint(!mobileSprint);
                }}
                className={`pointer-events-auto w-12 h-12 rounded-full border text-[11px] font-bold ${
                  mobileSprint ? 'bg-[#38bdf8] border-white text-[#050911]' : 'bg-[#070e1c]/85 border-white/30 text-white'
                }`}
              >
                RUN
              </button>
              <button
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onGorillaSwing();
                }}
                className="pointer-events-auto w-14 h-14 rounded-full bg-[#f59e0b] border-2 border-white/50 text-[#050911] font-bold flex items-center justify-center shadow-lg"
              >
                <Hand className="w-6 h-6" />
              </button>
              <button
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onMobileJump();
                }}
                className="pointer-events-auto w-14 h-14 rounded-full bg-[#38bdf8]/90 border-2 border-white/50 text-[#050911] text-xs font-black shadow-lg"
              >
                JUMP
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
