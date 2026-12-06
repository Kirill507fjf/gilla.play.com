import React from 'react';
import { ArrowDownToLine, ArrowUpFromLine, ShieldCheck, Vault, X } from 'lucide-react';
import { HudSnapshot, ITEM_CATALOG, ItemId, PersistentSave } from '../types/game';

interface StorageModalProps {
  hud: HudSnapshot;
  save: PersistentSave;
  onDeposit: (id: ItemId, count: number) => void;
  onDepositAll: () => void;
  onWithdraw: (id: ItemId, count: number) => void;
  onClose: () => void;
}

export const StorageModal: React.FC<StorageModalProps> = ({
  hud,
  save,
  onDeposit,
  onDepositAll,
  onWithdraw,
  onClose,
}) => {
  const backpackIds = (Object.keys(hud.backpack) as ItemId[]).filter(
    (k) => (hud.backpack[k] || 0) > 0
  );
  const vaultIds = (Object.keys(save.vault) as ItemId[]).filter(
    (k) => (save.vault[k] || 0) > 0
  );

  const totalVaultItems = vaultIds.reduce((sum, id) => sum + (save.vault[id] || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[#0a1322] border border-[#38bdf8]/40 p-6 space-y-5 shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#38bdf8] font-display text-lg font-bold">
              <Vault className="w-5 h-5" />
              Сейф-хранилище (Постоянное сохранение)
            </div>
            <p className="text-xs text-[#94a3b8]">
              Все вещи, сложенные в сейф, автоматически сохраняются в памяти устройства. Они не
              пропадут даже при гибели или перезагрузке страницы!
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4 overflow-y-auto pr-1 flex-1">
          {/* Left: Backpack */}
          <div className="p-4 rounded-xl bg-[#0f1a2d] border border-white/10 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="text-sm font-bold text-white">
                Рюкзак ({hud.backpackCount}/{hud.backpackCapacity})
              </span>
              <button
                disabled={backpackIds.length === 0}
                onClick={onDepositAll}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#38bdf8] disabled:opacity-40 text-[#050911] text-xs font-bold hover:bg-[#7dd3fc] cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                Сложить всё
              </button>
            </div>

            <div className="space-y-2 flex-1">
              {backpackIds.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#94a3b8]">
                  Рюкзак пуст. Добудьте руду в шахте или соберите ядра.
                </div>
              ) : (
                backpackIds.map((id) => {
                  const def = ITEM_CATALOG[id];
                  const count = hud.backpack[id] || 0;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#15243d] border border-white/10"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ background: def.color }}
                        />
                        <span className="text-xs font-semibold text-white truncate">
                          {def.shortName}
                        </span>
                        <span className="text-xs text-[#94a3b8] font-mono-num">×{count}</span>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => onDeposit(id, 1)}
                          className="px-2 py-1 rounded bg-[#1f3458] hover:bg-[#2a4778] text-[11px] text-white font-semibold cursor-pointer"
                        >
                          +1
                        </button>
                        <button
                          onClick={() => onDeposit(id, count)}
                          className="px-2 py-1 rounded bg-[#38bdf8] hover:bg-[#7dd3fc] text-[11px] text-[#050911] font-bold cursor-pointer"
                        >
                          Все
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Persistent Vault */}
          <div className="p-4 rounded-xl bg-[#0f1a2d] border border-[#34d399]/30 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#34d399]">
                <ShieldCheck className="w-4 h-4" />
                В Сейфе ({totalVaultItems} шт.)
              </span>
              <span className="text-[11px] text-[#94a3b8]">Сохранено</span>
            </div>

            <div className="space-y-2 flex-1">
              {vaultIds.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#94a3b8]">
                  Сейф пока пуст. Сложите сюда руду, осколки или ядра.
                </div>
              ) : (
                vaultIds.map((id) => {
                  const def = ITEM_CATALOG[id];
                  const count = save.vault[id] || 0;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#15243d] border border-white/10"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ background: def.color }}
                        />
                        <span className="text-xs font-semibold text-white truncate">
                          {def.shortName}
                        </span>
                        <span className="text-xs text-[#34d399] font-mono-num">×{count}</span>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => onWithdraw(id, 1)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1f3458] hover:bg-[#2a4778] text-[11px] text-white font-semibold cursor-pointer"
                        >
                          <ArrowUpFromLine className="w-3 h-3" />
                          Взять 1
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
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
