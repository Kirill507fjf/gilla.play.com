import React from 'react';
import { Cog, Coins, X, Zap } from 'lucide-react';
import { HudSnapshot, ITEM_CATALOG, ItemId, PersistentSave } from '../types/game';

interface CrusherModalProps {
  hud: HudSnapshot;
  save: PersistentSave;
  onCrushItem: (id: ItemId, count: number) => void;
  onCrushAll: () => void;
  onClose: () => void;
}

export const CrusherModal: React.FC<CrusherModalProps> = ({
  hud,
  save,
  onCrushItem,
  onCrushAll,
  onClose,
}) => {
  const crushableIds = (Object.keys(hud.backpack) as ItemId[]).filter(
    (id) => (hud.backpack[id] || 0) > 0 && ITEM_CATALOG[id].crushable
  );

  const potentialCoins = crushableIds.reduce(
    (sum, id) => sum + (hud.backpack[id] || 0) * ITEM_CATALOG[id].crushCoins,
    0
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0a1322] border border-[#f59e0b]/40 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#f59e0b] font-display text-lg font-bold">
              <Cog className={`w-5 h-5 ${hud.crusherBusy ? 'animate-spin' : ''}`} />
              Дробилка руды
            </div>
            <p className="text-xs text-[#94a3b8]">
              Загружайте добытую руду и кристаллы. Монеты начисляются и сохраняются автоматически, а
              осколки отправляются в Сейф.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#0f1b2e] border border-white/10 text-sm font-mono-num">
          <span className="text-[#cbd5e1]">
            Ваш баланс: <strong className="text-[#fbbf24]">{save.coins} монет</strong>
          </span>
          <span className="text-[#94a3b8]">Всего переработано: {save.totalCrushed}</span>
        </div>

        {hud.crusherBusy && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[#f59e0b] font-mono-num">
              <span>Идёт дробление породы...</span>
              <span>{Math.round(hud.crusherProgress * 100)}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#f59e0b] transition-all duration-100"
                style={{ width: `${Math.round(hud.crusherProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {crushableIds.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#94a3b8]">
              В рюкзаке нет руды для переработки. Спуститесь в шахту и бейте по кристальным жилам!
            </div>
          ) : (
            crushableIds.map((id) => {
              const def = ITEM_CATALOG[id];
              const count = hud.backpack[id] || 0;
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#101c30] border border-white/10"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ background: def.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {def.name} <span className="text-[#94a3b8] font-mono-num">×{count}</span>
                      </div>
                      <div className="text-xs text-[#94a3b8] font-mono-num">
                        +{def.crushCoins} монет за шт.
                        {def.crushShards > 0 ? ` · +${def.crushShards} осколок в Сейф` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onCrushItem(id, 1)}
                      className="px-3 py-1.5 rounded-lg bg-[#1c2f4d] hover:bg-[#27416b] text-xs font-semibold text-white cursor-pointer"
                    >
                      1 шт.
                    </button>
                    <button
                      onClick={() => onCrushItem(id, count)}
                      className="px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-xs font-bold text-[#050911] cursor-pointer"
                    >
                      Всё
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            disabled={crushableIds.length === 0}
            onClick={onCrushAll}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#f59e0b] disabled:opacity-40 text-[#050911] font-bold text-sm hover:bg-[#fbbf24] transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Zap className="w-4 h-4" />
            Раздробить всё (+{potentialCoins} <Coins className="w-3.5 h-3.5 inline" />)
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#132036] hover:bg-[#1a2c4a] text-sm font-semibold text-[#cbd5e1] cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
