import React, { useState } from 'react';
import {
  Feather,
  Gauge,
  Globe,
  Hand,
  Headset,
  Mic,
  MicOff,
  Monitor,
  Palette,
  PlusCircle,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  CheatState,
  DeviceMode,
  GORILLA_COLORS,
  GraphicsQuality,
  HudSnapshot,
  PersistentSave,
} from '../types/game';
import { resetPersistentData, savePersistentData } from '../utils/storage';

interface ComputerModalProps {
  hud: HudSnapshot;
  save: PersistentSave;
  onUpdateSave: (save: PersistentSave) => void;
  onSelectBodyColor: (hex: number) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onJoinRandomServer: () => void;
  onLeaveRoom: () => void;
  onToggleVoiceMute: () => void;
  onEnterVR: () => void;
  onEvacuate: () => void;
  onToggleCheat: (key: keyof CheatState) => void;
  onResetCheats: () => void;
  onRespawnBots: () => void;
  onClose: () => void;
}

export const ComputerModal: React.FC<ComputerModalProps> = ({
  hud,
  save,
  onUpdateSave,
  onSelectBodyColor,
  onCreateRoom,
  onJoinRoom,
  onJoinRandomServer,
  onLeaveRoom,
  onToggleVoiceMute,
  onEnterVR,
  onEvacuate,
  onToggleCheat,
  onResetCheats,
  onRespawnBots,
  onClose,
}) => {
  const [tab, setTab] = useState<'rooms' | 'cheats' | 'settings' | 'main'>('rooms');
  const [joinCode, setJoinCode] = useState('');
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  const canEvac = hud.score >= hud.totalCores;
  const mp = hud.multiplayer;

  const updateSetting = <K extends keyof PersistentSave['settings']>(
    key: K,
    val: PersistentSave['settings'][K]
  ) => {
    const next: PersistentSave = {
      ...save,
      settings: {
        ...save.settings,
        [key]: val,
      },
    };
    savePersistentData(next);
    onUpdateSave(next);
  };

  const handleResetSave = () => {
    const fresh = resetPersistentData();
    onUpdateSave(fresh);
    setLocalMsg('Сохранение сброшено.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0a1322] border border-[#38bdf8]/40 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#38bdf8] font-display text-lg font-bold">
              <Monitor className="w-5 h-5" />
              Терминал Сектора 09
            </div>
            <div className="text-xs text-[#94a3b8] font-mono-num">
              Ядра: {hud.score}/{hud.totalCores} · Устройство: {hud.detectedDevice.toUpperCase()}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101c30]">
          <button
            onClick={() => setTab('rooms')}
            className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'rooms' ? 'bg-[#38bdf8] text-[#050911]' : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            Серверы
          </button>
          <button
            onClick={() => setTab('cheats')}
            className={`flex-1 py-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'cheats' ? 'bg-[#a855f7] text-white' : 'text-[#c084fc] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Читы
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'settings' ? 'bg-[#38bdf8] text-[#050911]' : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            Настройки
          </button>
          <button
            onClick={() => setTab('main')}
            className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'main' ? 'bg-[#38bdf8] text-[#050911]' : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            Эвакуация
          </button>
        </div>

        {tab === 'cheats' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#101c30] border border-[#a855f7]/35">
              <div>
                <div className="text-sm font-bold text-[#e9d5ff]">Выбор читов в ноутбуке</div>
                <div className="text-xs text-[#94a3b8]">Бесплатно для любого устройства и VR</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#06291e] border border-[#34d399]/50 text-[11px] font-bold text-[#34d399]">
                БЕСПЛАТНО
              </span>
            </div>

            <div className="space-y-2">
              {(
                [
                  {
                    key: 'fly',
                    label: 'Fly · Полёт',
                    desc: 'Свободный полёт над картой и вокруг Новогодней ёлки',
                    icon: <Feather className="w-4 h-4 text-[#38bdf8]" />,
                  },
                  {
                    key: 'longArms',
                    label: 'Long Arms · Длинные руки',
                    desc: 'Удлиняет руки гориллы в 2.6 раза и увеличивает дальность удара',
                    icon: <Hand className="w-4 h-4 text-[#c084fc]" />,
                  },
                  {
                    key: 'speedBoost',
                    label: 'Speed · Ускорение x2.15',
                    desc: 'Высокая скорость передвижения и усиленный прыжок',
                    icon: <Gauge className="w-4 h-4 text-[#34d399]" />,
                  },
                  {
                    key: 'onePunch',
                    label: 'Убойный удар (1-Hit KO)',
                    desc: 'Сбивает ботов и игроков с одного удара, отбрасывает монстров',
                    icon: <Swords className="w-4 h-4 text-[#fb7185]" />,
                  },
                  {
                    key: 'godMode',
                    label: 'Бессмертие (God Mode)',
                    desc: 'Полная защита от монстров, железных дверей, ботов и PvP',
                    icon: <Shield className="w-4 h-4 text-[#facc15]" />,
                  },
                ] as Array<{ key: keyof CheatState; label: string; desc: string; icon: React.ReactNode }>
              ).map((item) => {
                const active = hud.cheats[item.key];
                return (
                  <button
                    key={item.key}
                    onClick={() => onToggleCheat(item.key)}
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#211138] border-[#a855f7] text-white'
                        : 'bg-[#101c30] border-white/10 text-[#cbd5e1] hover:bg-[#162742]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {item.icon}
                      <div>
                        <div className="text-sm font-bold">{item.label}</div>
                        <div className="text-xs text-[#94a3b8]">{item.desc}</div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                        active ? 'bg-[#a855f7] text-white' : 'bg-black/40 text-[#94a3b8]'
                      }`}
                    >
                      {active ? 'ВКЛ' : 'ВЫКЛ'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={onRespawnBots}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#06291e] hover:bg-[#0a3d2d] border border-[#34d399]/45 text-xs font-bold text-[#34d399] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Возродить всех ботов
              </button>
              <button
                onClick={onResetCheats}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-[#cbd5e1] cursor-pointer"
              >
                Сбросить все читы
              </button>
            </div>
          </div>
        )}

        {tab === 'rooms' && (
          <div className="space-y-3.5">
            {/* Random Public Server */}
            <button
              onClick={onJoinRandomServer}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#34d399] hover:bg-[#6ee7b7] text-[#050911] font-bold text-sm cursor-pointer"
            >
              <Globe className="w-4 h-4" />
              Присоединиться к случайному серверу
            </button>

            {/* Create Room + Active Room Display */}
            <div className="p-4 rounded-xl bg-[#101c30] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white">Создать комнату с кодом</div>
                  <div className="text-xs text-[#94a3b8]">
                    Объединяет Quest VR, телефон, планшет и ноутбук
                  </div>
                </div>
                <button
                  onClick={onCreateRoom}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#050911] text-xs font-bold cursor-pointer shrink-0"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Создать
                </button>
              </div>

              {mp.roomCode && (
                <div className="p-3 rounded-lg bg-[#070f1d] border border-[#34d399]/40 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                    <span>Код комнаты (дайте другу):</span>
                    <button
                      onClick={onLeaveRoom}
                      className="text-[#fb7185] hover:underline cursor-pointer"
                    >
                      Выйти из комнаты
                    </button>
                  </div>
                  <div className="text-center font-display text-3xl font-black tracking-[0.35em] text-[#fbbf24]">
                    {mp.roomCode}
                  </div>
                </div>
              )}
            </div>

            {/* Join Room by 4-digit code */}
            <div className="p-4 rounded-xl bg-[#101c30] border border-white/10 flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Код комнаты (4 цифры)"
                className="flex-1 px-3 py-2 rounded-lg bg-[#070f1d] border border-white/15 text-sm text-white font-mono-num outline-none focus:border-[#38bdf8]"
              />
              <button
                onClick={() => {
                  if (joinCode.length === 4) {
                    onJoinRoom(joinCode);
                    setLocalMsg(null);
                  } else {
                    setLocalMsg('Введите 4-значный код комнаты.');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#192b47] hover:bg-[#233c63] text-xs font-bold text-white cursor-pointer"
              >
                Присоединиться
              </button>
            </div>

            {/* Voice Chat & Connected Players */}
            <div className="p-4 rounded-xl bg-[#101c30] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Users className="w-4 h-4 text-[#38bdf8]" />
                  Голосовой чат ({mp.roomCode ? `В комнате: ${mp.playerCount}` : 'Авто при входе'})
                </div>
                <button
                  onClick={onToggleVoiceMute}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    mp.voiceMuted
                      ? 'bg-[#3f1420] text-[#fb7185] border border-[#f43f5e]/40'
                      : 'bg-[#0d3324] text-[#34d399] border border-[#34d399]/40'
                  }`}
                >
                  {mp.voiceMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {mp.voiceMuted ? 'Микрофон выкл' : 'Микрофон вкл'}
                </button>
              </div>

              {mp.players.length > 0 && (
                <div className="space-y-1 text-xs text-[#cbd5e1]">
                  {mp.players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#070f1d]">
                      <span>{p.name}</span>
                      <span className="text-[#94a3b8] font-mono-num uppercase">{p.device}</span>
                    </div>
                  ))}
                </div>
              )}

              {mp.error && <div className="text-xs text-[#fbbf24]">{mp.error}</div>}
              {localMsg && <div className="text-xs text-[#fbbf24]">{localMsg}</div>}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#101c30] border border-white/10 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Palette className="w-4 h-4 text-[#f59e0b]" />
                Цвет гориллы
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GORILLA_COLORS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => onSelectBodyColor(c.hex)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      save.bodyColorHex === c.hex
                        ? 'border-white bg-white/15 text-white'
                        : 'border-white/10 bg-[#192b47] text-[#cbd5e1]'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.css }} />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#101c30] border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">Устройство управления</span>
                <button
                  onClick={onEnterVR}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#192b47] hover:bg-[#233c63] text-xs font-bold text-[#38bdf8] cursor-pointer"
                >
                  <Headset className="w-3.5 h-3.5" />
                  Запуск VR
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['auto', 'Авто'],
                    ['phone', 'Телефон'],
                    ['tablet', 'Планшет'],
                    ['laptop', 'Ноутбук'],
                    ['desktop', 'ПК'],
                    ['vr_quest', 'Quest 2/3/3S'],
                  ] as Array<[DeviceMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    onClick={() => updateSetting('deviceMode', mode)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      save.settings.deviceMode === mode
                        ? 'bg-[#38bdf8] text-[#050911]'
                        : 'bg-[#192b47] text-[#cbd5e1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#101c30] border border-white/10 flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-white">Качество графики</span>
              <div className="flex gap-1">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => updateSetting('quality', q)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      save.settings.quality === q
                        ? 'bg-[#38bdf8] text-[#050911]'
                        : 'bg-[#192b47] text-[#cbd5e1]'
                    }`}
                  >
                    {q === 'low' ? 'Низк' : q === 'medium' ? 'Сред' : 'Выс'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#101c30] border border-white/10 flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-white font-mono-num">
                Чувствительность: {save.settings.sensitivity.toFixed(1)}
              </span>
              <input
                type="range"
                min="1"
                max="10"
                step="0.5"
                value={save.settings.sensitivity}
                onChange={(e) => updateSetting('sensitivity', parseFloat(e.target.value))}
                className="w-36 accent-[#38bdf8]"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[#101c30] border border-white/10 flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-white font-mono-num">
                Громкость: {Math.round(save.settings.volume * 100)}%
              </span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={save.settings.volume}
                onChange={(e) => updateSetting('volume', parseFloat(e.target.value))}
                className="w-36 accent-[#38bdf8]"
              />
            </div>

            <div className="pt-1 flex items-center justify-between">
              <button
                onClick={handleResetSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2e121b] border border-[#f43f5e]/40 text-xs font-semibold text-[#fb7185] hover:bg-[#431926] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Сбросить сохранение
              </button>
              <span className="text-xs text-[#94a3b8]">Автосохранение активно</span>
            </div>
          </div>
        )}

        {tab === 'main' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#101c30] border border-white/10 space-y-2 text-sm text-[#cbd5e1]">
              <p>
                Соберите <strong>{hud.totalCores} энерго-ядер</strong> на базе для эвакуации.
              </p>
              <p className="text-xs text-[#94a3b8]">
                В глубокой <strong>Железной шахте</strong> добывается только железо. В{' '}
                <strong>Реакторе</strong> есть 10 клапанов (каждый крутится 5 раз) — после взрыва реактор
                восстанавливается 15 минут.
              </p>
            </div>

            <button
              disabled={!canEvac}
              onClick={onEvacuate}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#34d399] disabled:bg-white/10 disabled:text-[#64748b] text-[#050911] font-bold text-sm hover:bg-[#6ee7b7] transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Zap className="w-4 h-4" />
              {canEvac ? 'Запустить эвакуацию сейчас!' : `Соберите ещё ${hud.totalCores - hud.score} ядер`}
            </button>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-white/10">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#132036] hover:bg-[#1a2c4a] text-sm font-semibold text-[#cbd5e1] cursor-pointer"
          >
            Вернуться в игру
          </button>
        </div>
      </div>
    </div>
  );
};
