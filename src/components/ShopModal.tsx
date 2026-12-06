import React, { useState } from 'react';
import { Check, Coins, ShoppingBag, Sparkles, X } from 'lucide-react';
import { PersistentSave, SHOP_CATALOG, ShopItemDef, ShopItemId } from '../types/game';

interface ShopModalProps {
  save: PersistentSave;
  onBuy: (id: ShopItemId) => { ok: boolean; msg: string };
  onToggleCosmetic: (id: ShopItemId) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  save,
  onBuy,
  onToggleCosmetic,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | ShopItemDef['category']>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  const visible = SHOP_CATALOG.filter((item) => filter === 'all' || item.category === filter);

  const handleBuy = (id: ShopItemId) => {
    const res = onBuy(id);
    setFeedback(res.msg);
    setTimeout(() => setFeedback(null), 2200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0a1322] border border-[#34d399]/40 p-6 space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#34d399] font-display text-lg font-bold">
              <ShoppingBag className="w-5 h-5" />
              Магазин Гориллы и Снаряжения
            </div>
            <p className="text-xs text-[#94a3b8]">
              Улучшения и косметика сохраняются навсегда. Золотые лапы, кирки и браслеты сразу
              видны на ваших 3D-руках!
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101c30]">
            {(
              [
                ['all', 'Все'],
                ['upgrade', 'Инструменты'],
                ['cosmetic', 'Косметика VR'],
                ['consumable', 'Припасы'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setFilter(val)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  filter === val
                    ? 'bg-[#34d399] text-[#050911]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#101c30] border border-[#fbbf24]/30 text-sm font-bold text-[#fbbf24] font-mono-num">
            <Coins className="w-4 h-4" />
            {save.coins} монет
          </div>
        </div>

        {feedback && (
          <div className="px-4 py-2 rounded-lg bg-[#10263a] border border-[#38bdf8]/40 text-xs font-semibold text-[#38bdf8]">
            {feedback}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3 overflow-y-auto pr-1 flex-1">
          {visible.map((item) => {
            const owned =
              item.category !== 'consumable' && save.ownedShopItems.includes(item.id);
            const equipped = save.equippedCosmetics.includes(item.id);
            const canAfford = save.coins >= item.price;

            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-[#101c30] border border-white/10 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-white">{item.name}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: item.accentColor }}
                    />
                  </div>
                  <p className="text-xs text-[#94a3b8] leading-relaxed">{item.description}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-xs font-bold text-[#fbbf24] font-mono-num">
                    {owned ? 'В наличии' : `${item.price} монет`}
                  </span>

                  {owned ? (
                    item.category === 'cosmetic' ? (
                      <button
                        onClick={() => onToggleCosmetic(item.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          equipped
                            ? 'bg-[#34d399] text-[#050911]'
                            : 'bg-[#1c2f4d] text-white hover:bg-[#27416b]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {equipped ? 'Надето' : 'Надеть'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#34d399]">
                        <Check className="w-3.5 h-3.5" />
                        Активно
                      </span>
                    )
                  ) : (
                    <button
                      disabled={!canAfford}
                      onClick={() => handleBuy(item.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#34d399] disabled:bg-white/10 disabled:text-[#64748b] text-[#050911] text-xs font-bold hover:bg-[#6ee7b7] transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      Купить
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2 border-t border-white/10">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#132036] hover:bg-[#1a2c4a] text-sm font-semibold text-[#cbd5e1] cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
