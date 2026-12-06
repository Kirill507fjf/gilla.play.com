import React from 'react';
import { RotateCcw, Trophy, Skull, Vault } from 'lucide-react';
import { EndStats } from '../types/game';

interface EndModalProps {
  stats: EndStats;
  onRestart: () => void;
}

export const EndModal: React.FC<EndModalProps> = ({ stats, onRestart }) => {
  const mm = String(Math.floor(stats.timeSec / 60)).padStart(2, '0');
  const ss = String(stats.timeSec % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div
        className={`w-full max-w-md rounded-2xl bg-[#0a1322] border-2 p-7 text-center space-y-5 shadow-2xl ${
          stats.won ? 'border-[#34d399]' : 'border-[#f43f5e]'
        }`}
      >
        <div className="flex justify-center">
          {stats.won ? (
            <Trophy className="w-12 h-12 text-[#34d399]" />
          ) : (
            <Skull className="w-12 h-12 text-[#f43f5e]" />
          )}
        </div>

        <div className="space-y-1.5">
          <h2
            className={`font-display text-2xl font-black tracking-wide ${
              stats.won ? 'text-[#34d399]' : 'text-[#f43f5e]'
            }`}
          >
            {stats.won ? 'ЭВАКУАЦИЯ УСПЕШНА' : 'ВЫ ПОГИБЛИ'}
          </h2>
          <p className="text-xs text-[#94a3b8]">
            {stats.won
              ? 'Все энерго-ядра собраны, база пройдена!'
              : stats.deathReason || 'Существа Сектора 09 перехватили вас.'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#101c30] border border-white/10 space-y-2 text-sm text-[#cbd5e1] font-mono-num">
          <div className="flex justify-between">
            <span className="text-[#94a3b8]">Энерго-ядра:</span>
            <strong>
              {stats.score} / {stats.totalCores}
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#94a3b8]">Время:</span>
            <strong>
              {mm}:{ss}
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#94a3b8]">Добыто железа:</span>
            <strong>{stats.minedThisRun}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#94a3b8]">Отпугнуто монстров:</span>
            <strong>{stats.flees}</strong>
          </div>
          <div className="flex justify-between pt-2 border-t border-white/10 text-[#34d399]">
            <span className="inline-flex items-center gap-1">
              <Vault className="w-4 h-4" /> Сохранено в Сейфе:
            </span>
            <strong>{stats.savedInVaultCount} шт.</strong>
          </div>
        </div>

        <button
          onClick={onRestart}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050911] font-bold text-sm cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Играть снова
        </button>
      </div>
    </div>
  );
};
