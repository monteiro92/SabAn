import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { formatBRL } from '../data/saboroData';
import { CartState, MenuItem, Restaurant } from '../types/saboro';
import { AcaiBowlVector, BurgerVector, PizzaVector, SteakPlateVector } from './FoodIllustrations';
import { IconeBurgerAnimado } from './IconeBurgerAnimado';
import { IconePizzaAnimada } from './IconePizzaAnimada';

interface RestaurantMenuSheetProps {
  restaurant: Restaurant | null;
  cart: CartState;
  onClose: () => void;
  onAddItem: (restaurant: Restaurant, item: MenuItem, replaceCart?: boolean) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onOpenCheckout: () => void;
}

export const RestaurantMenuSheet: React.FC<RestaurantMenuSheetProps> = ({
  restaurant,
  cart,
  onClose,
  onAddItem,
  onUpdateQty,
  onOpenCheckout,
}) => {
  const [pendingReplaceItem, setPendingReplaceItem] = useState<MenuItem | null>(null);

  if (!restaurant) return null;

  const isDifferentRestaurant =
    cart.restaurantId !== null && cart.restaurantId !== restaurant.id && cart.items.length > 0;

  const totalQty = cart.items.reduce((acc, i) => acc + i.qty, 0);
  const totalValue = cart.items.reduce((acc, i) => acc + i.price * i.qty, 0);

  const getItemQty = (itemId: string) => {
    if (cart.restaurantId !== restaurant.id) return 0;
    return cart.items.find((i) => i.id === itemId)?.qty || 0;
  };

  const handleAddClick = (item: MenuItem) => {
    if (isDifferentRestaurant) {
      setPendingReplaceItem(item);
      return;
    }
    onAddItem(restaurant, item, false);
  };

  const renderGraphic = () => {
    switch (restaurant.id) {
      case 'brasa':
        return <BurgerVector className="w-16 h-12 shrink-0" />;
      case 'top-sabor':
        return <PizzaVector className="w-16 h-12 shrink-0" />;
      case 'saboro-express':
        return <SteakPlateVector className="w-16 h-12 shrink-0" />;
      case 'acai-vale':
        return <AcaiBowlVector className="w-16 h-12 shrink-0" />;
      default:
        if (restaurant.category === 'Pizzas') return <PizzaVector className="w-16 h-12 shrink-0" />;
        if (restaurant.category === 'Bebidas') return <AcaiBowlVector className="w-16 h-12 shrink-0" />;
        if (restaurant.category === 'Restaurantes') return <SteakPlateVector className="w-16 h-12 shrink-0" />;
        return <BurgerVector className="w-16 h-12 shrink-0" />;
    }
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Cardápio de ${restaurant.name}`}
      className="fixed inset-0 z-50 bg-black/60 flex items-end md:items-center justify-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-slide-up w-full max-w-[480px] md:max-w-[540px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] border-t md:border border-[var(--saboro-border)] rounded-t-3xl md:rounded-3xl p-5 shadow-2xl max-h-[86dvh] flex flex-col overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-[var(--saboro-border)] rounded-full mx-auto mb-3 shrink-0 md:hidden" />

        {/* Cabeçalho do Restaurante */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--saboro-border)] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[22px] font-extrabold text-[var(--saboro-text)] leading-tight truncate">
                {restaurant.name}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--saboro-muted)] mt-1 tabular-nums">
              <span className="text-amber-500">★</span>
              <span className="font-bold text-[var(--saboro-text)]">{restaurant.rating.toFixed(1)}</span>
              <span aria-hidden="true">•</span>
              <span>
                Entrega {restaurant.deliveryFee === 0 ? 'Grátis' : formatBRL(restaurant.deliveryFee)}
              </span>
              <span aria-hidden="true">•</span>
              <span>{restaurant.eta}</span>
            </div>
          </div>
          {restaurant.name?.toLowerCase().includes('pizza') ? <IconePizzaAnimada /> : <IconeBurgerAnimado />}
        </div>

        {/* Aviso de troca de restaurante na sacola */}
        {pendingReplaceItem && (
          <div className="mt-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 shrink-0">
            <p className="text-xs font-extrabold text-[var(--saboro-text)]">
              Você já tem itens de outro restaurante na sacola.
            </p>
            <p className="text-[11px] text-[var(--saboro-muted)] mt-0.5">
              Deseja limpar a sacola atual e adicionar <strong>{pendingReplaceItem.name}</strong>?
            </p>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => setPendingReplaceItem(null)}
                className="flex-1 py-2 rounded-xl bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-text)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddItem(restaurant, pendingReplaceItem, true);
                  setPendingReplaceItem(null);
                }}
                className="flex-1 py-2 rounded-xl bg-[var(--saboro-red)] text-white text-xs font-extrabold"
              >
                Limpar e adicionar
              </button>
            </div>
          </div>
        )}

        {/* Aviso de loja fechada */}
        {!restaurant.isOpen && (
          <div className="mt-3 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-extrabold text-[var(--saboro-red)] shrink-0">
            Loja fechada no momento. Aguarde a reabertura para fazer novos pedidos.
          </div>
        )}

        {/* Lista de Pratos */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-3 pb-28 space-y-3">
          {restaurant.menu.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-[var(--saboro-muted)]">
              Esta loja ainda está montando o cardápio.
            </div>
          ) : (
            restaurant.menu.map((item) => {
              const qty = getItemQty(item.id);
              const isAvailable = item.available !== false;
              const canOrder = restaurant.isOpen && isAvailable;
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] flex items-center justify-between gap-3 ${
                    !isAvailable ? 'opacity-65' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[15px] font-bold text-[var(--saboro-text)] leading-snug">
                        {item.name}
                      </h3>
                      {!isAvailable && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--saboro-border)] text-[var(--saboro-muted)] text-[10px] font-extrabold">
                          Esgotado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--saboro-muted)] leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                    <p className="text-[15px] font-black text-[var(--saboro-text)] pt-1 tabular-nums">
                      {formatBRL(item.price)}
                    </p>
                  </div>

                  <div className="w-[92px] shrink-0 flex flex-col items-center gap-2">
                    {item.imageUrl && (
                      <div className="w-[92px] h-[72px] rounded-xl overflow-hidden bg-[var(--saboro-placeholder)] border border-[var(--saboro-border)] shadow-sm">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    {!canOrder ? (
                      <span className="w-full text-center px-2 py-2 rounded-lg bg-[var(--saboro-border)] text-[var(--saboro-muted)] text-[11px] font-extrabold">
                        {!restaurant.isOpen ? 'Fechada' : 'Esgotado'}
                      </span>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => handleAddClick(item)}
                        className="w-full min-h-[34px] bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-[11px] py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 shadow-sm active:scale-95 transition"
                      >
                        <Plus className="w-3 h-3" />
                        Adicionar
                      </button>
                    ) : (
                      <div className="w-full flex items-center justify-between gap-1 bg-[var(--saboro-surface)] border border-[var(--saboro-border)] rounded-lg p-1 shadow-xs">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, -1)}
                          aria-label={`Diminuir quantidade de ${item.name}`}
                          className="w-7 h-7 rounded-md bg-[var(--saboro-surface-alt)] hover:brightness-95 text-[var(--saboro-text)] font-extrabold flex items-center justify-center active:scale-90 transition"
                        >
                          -
                        </button>
                        <span className="text-xs font-extrabold text-[var(--saboro-text)] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, 1)}
                          aria-label={`Aumentar quantidade de ${item.name}`}
                          className="w-7 h-7 rounded-md bg-[#DC2626] text-white font-extrabold flex items-center justify-center active:scale-90 transition"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Rodapé rápido da Sacola */}
        {totalQty > 0 && (
          <div className="shrink-0 p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] bg-white/95 dark:bg-[var(--saboro-surface)]/95 backdrop-blur border-t border-[var(--saboro-border)]">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCheckout();
              }}
              className="w-full min-h-[52px] py-3 px-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm flex items-center justify-between active:scale-[0.98] transition shadow-lg"
            >
              <span className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#D92027] dark:bg-black/25 text-xs font-extrabold flex items-center justify-center tabular-nums">
                  {totalQty}
                </span>
                <span>Finalizar Pedido</span>
              </span>
              <span className="text-emerald-400 dark:text-white tabular-nums">{formatBRL(totalValue)}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
