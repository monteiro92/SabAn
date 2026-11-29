import React, { useEffect, useMemo, useState } from 'react';
import { formatBRL } from '../data/saboroData';
import {
  CardSubType,
  CartState,
  Coupon,
  Neighborhood,
  OrderRecord,
  PaymentMethod,
  Restaurant,
} from '../types/saboro';

interface CheckoutOverlayProps {
  isOpen: boolean;
  cart: CartState;
  stores: Restaurant[];
  coupons: Coupon[];
  neighborhood: Neighborhood;
  activeCoupon: Coupon | null;
  onClose: () => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onOpenNeighborhoodModal: () => void;
  onOpenCouponsTab: () => void;
  onCopyText: (text: string, label: string) => void;
  onOrderConfirmed: (order: OrderRecord) => void;
  onGoToOrders: () => void;
  onToast: (msg: string) => void;
}

const CUSTOMER_STORAGE_KEY = 'saboro_dados_checkout_v1';
const PIX_KEY = 'pagamento@saboro.app';

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits ? '(' + digits : '';
  if (digits.length <= 6) return '(' + digits.slice(0, 2) + ') ' + digits.slice(2);
  if (digits.length <= 10) {
    return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 6) + '-' + digits.slice(6);
  }
  return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
}

function digits(value: string): string {
  return value.replace(/\D/g, '');
}

function parseMoney(value: string): number {
  const parsed = Number(value.replace(/[^\d,]/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function FieldError({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400">{children}</p>;
}

export const CheckoutOverlay: React.FC<CheckoutOverlayProps> = ({
  isOpen,
  cart,
  stores,
  coupons,
  neighborhood,
  activeCoupon,
  onClose,
  onUpdateQty,
  onOpenNeighborhoodModal,
  onOpenCouponsTab,
  onCopyText,
  onOrderConfirmed,
  onGoToOrders,
  onToast,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [street, setStreet] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [needChange, setNeedChange] = useState(false);
  const [changeFor, setChangeFor] = useState('');
  const [cardSubType, setCardSubType] = useState<CardSubType>('Crédito');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [errors, setErrors] = useState({ name: false, phone: false, street: false });

  const restaurant = useMemo(
    () => stores.find((store) => store.id === cart.restaurantId) || stores[0],
    [stores, cart.restaurantId]
  );

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY) || 'null');
      if (saved) {
        setCustomerName(saved.name || '');
        setCustomerPhone(saved.phone || '');
        setStreet(saved.street || '');
        setReference(saved.reference || '');
      }
    } catch {
      // Dados locais inválidos não devem bloquear o checkout.
    }
  }, [isOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CUSTOMER_STORAGE_KEY,
        JSON.stringify({
          name: customerName,
          phone: customerPhone,
          street,
          reference,
        })
      );
    } catch {
      // O checkout continua funcional mesmo sem armazenamento local.
    }
  }, [customerName, customerPhone, street, reference]);

  const subtotal = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart.items]
  );

  const deliveryFee = (restaurant?.deliveryFee || 0) + neighborhood.extraFee;

  const couponEligibility = useMemo(() => {
    if (!activeCoupon || cart.items.length === 0) {
      return { applied: false, discount: 0, reason: '' };
    }
    if (activeCoupon.restaurantId !== 'all' && activeCoupon.restaurantId !== restaurant?.id) {
      return {
        applied: false,
        discount: 0,
        reason: 'Este cupom não é válido para esta loja.',
      };
    }
    if (subtotal < activeCoupon.minOrder) {
      return {
        applied: false,
        discount: 0,
        reason: 'Pedido mínimo de ' + formatBRL(activeCoupon.minOrder) + ' para usar este cupom.',
      };
    }
    const discount =
      activeCoupon.type === 'percent'
        ? (subtotal * activeCoupon.value) / 100
        : Math.min(activeCoupon.value, subtotal);
    return { applied: true, discount, reason: '' };
  }, [activeCoupon, cart.items.length, restaurant?.id, subtotal]);

  const total = Math.max(0, subtotal - couponEligibility.discount + deliveryFee);
  const changeForValue = parseMoney(changeFor);
  const changeReturn = needChange ? Math.max(0, changeForValue - total) : 0;

  const paymentSummaryText = useMemo(() => {
    if (paymentMethod === 'PIX') return 'PIX (Chave: ' + PIX_KEY + ')';
    if (paymentMethod === 'Cartão') return 'Cartão na entrega (' + cardSubType + ')';
    if (!needChange) return 'Dinheiro (sem necessidade de troco)';
    return 'Dinheiro (troco para ' + formatBRL(changeForValue) + ')';
  }, [paymentMethod, cardSubType, needChange, changeForValue]);

  const whatsappMessage = useMemo(() => {
    const itemLines = cart.items
      .map((item) => '• ' + item.qty + 'x ' + item.name + ' (' + formatBRL(item.price * item.qty) + ')')
      .join('\n');
    const lines = [
      '*NOVO PEDIDO – SABORÔ*',
      '🏪 *Loja:* ' + (restaurant?.name || 'Saborô'),
      '',
      '📋 *Itens do Pedido:*',
      itemLines || '• Sacola vazia',
      '',
      '💰 *Subtotal:* ' + formatBRL(subtotal),
    ];

    if (couponEligibility.applied && activeCoupon) {
      lines.push('🏷️ *Desconto (' + activeCoupon.code + '):* −' + formatBRL(couponEligibility.discount));
    }

    lines.push(
      '🛵 *Entrega (' + neighborhood.label + '):* ' + (deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)),
      '✅ *Total a Pagar:* ' + formatBRL(total),
      '',
      '👤 *Cliente:* ' + (customerName.trim() || '—'),
      '📱 *WhatsApp:* ' + (customerPhone.trim() || '—'),
      '📍 *Endereço:* ' + (street.trim() || '—') + ' (' + neighborhood.label + ', ' + neighborhood.cityState + ')'
    );

    if (reference.trim()) lines.push('🧭 *Referência:* ' + reference.trim());
    if (notes.trim()) lines.push('📝 *Observações:* ' + notes.trim());
    lines.push('💳 *Pagamento:* ' + paymentSummaryText);
    return lines.join('\n');
  }, [
    cart.items,
    restaurant?.name,
    subtotal,
    couponEligibility,
    activeCoupon,
    neighborhood,
    deliveryFee,
    total,
    customerName,
    customerPhone,
    street,
    reference,
    notes,
    paymentSummaryText,
  ]);

  const whatsappUrl = useMemo(
    () => 'https://wa.me/' + (restaurant?.whatsappNumber || '') + '?text=' + encodeURIComponent(whatsappMessage),
    [restaurant?.whatsappNumber, whatsappMessage]
  );

  if (!isOpen && !confirmedOrder) return null;
  if (!restaurant) return null;

  const handleOpenCoupons = () => {
    onClose();
    onOpenCouponsTab();
  };

  const handleConfirmOrder = () => {
    const nextErrors = {
      name: customerName.trim().length < 2,
      phone: digits(customerPhone).length !== 10 && digits(customerPhone).length !== 11,
      street: street.trim().length < 3,
    };
    setErrors(nextErrors);

    if (cart.items.length === 0) {
      onToast('Adicione pelo menos um item à sacola.');
      return;
    }
    if (nextErrors.name || nextErrors.phone || nextErrors.street) {
      onToast('Confira os campos obrigatórios para continuar.');
      return;
    }
    if (paymentMethod === 'Dinheiro' && needChange && changeForValue <= total) {
      onToast('Informe um valor de troco maior que o total do pedido.');
      return;
    }

    const orderId = 'SB-' + Math.floor(1000 + Math.random() * 9000);
    const completeAddress = [street.trim(), reference.trim()].filter(Boolean).join(' — ');
    const order: OrderRecord = {
      id: orderId,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      items: [...cart.items],
      subtotal,
      discount: couponEligibility.discount,
      deliveryFee,
      total,
      neighborhood: neighborhood.label + ', ' + neighborhood.cityState,
      address: completeAddress,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      paymentLabel: paymentSummaryText,
      whatsappMessage,
      whatsappUrl,
      createdAt: 'Agora mesmo',
      status: 'recebido',
      couponCode: couponEligibility.applied ? activeCoupon?.code : undefined,
    };

    onOrderConfirmed(order);
    setConfirmedOrder(order);
  };

  if (confirmedOrder) {
    return (
      <div className="fixed inset-0 z-[60] mx-auto flex w-full max-w-[600px] flex-col items-center overflow-y-auto border border-[var(--saboro-border)] bg-[var(--saboro-bg)] px-5 pb-8 pt-[calc(2rem+env(safe-area-inset-top,0px))] text-[var(--saboro-text)] shadow-2xl md:my-4 md:rounded-3xl">
        <div className="mt-8 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-4xl font-black text-white">✓</div>
        <span className="mt-4 rounded-xl bg-emerald-500/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
          Pedido #{confirmedOrder.id} registrado
        </span>
        <h1 className="mt-3 text-center text-2xl font-black">Pedido pronto!</h1>
        <p className="mt-2 max-w-xs text-center text-sm font-semibold text-[var(--saboro-muted)]">
          Seu pedido foi registrado em Meus Pedidos. Agora abra o WhatsApp para enviar os detalhes à loja.
        </p>
        <div className="mt-6 w-full rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-4">
          <div className="flex items-center justify-between text-sm font-bold text-[var(--saboro-muted)]">
            <span>Total do pedido</span>
            <strong className="text-lg text-[var(--saboro-text)]">{formatBRL(confirmedOrder.total)}</strong>
          </div>
          <div className="mt-3 flex items-start justify-between gap-3 border-t border-[var(--saboro-border)] pt-3 text-xs">
            <span className="text-[var(--saboro-muted)]">Pagamento</span>
            <strong className="text-right">{confirmedOrder.paymentLabel}</strong>
          </div>
          <div className="mt-2 flex items-start justify-between gap-3 text-xs">
            <span className="text-[var(--saboro-muted)]">Entrega</span>
            <strong className="max-w-[65%] text-right">{confirmedOrder.address}</strong>
          </div>
        </div>
        <pre className="mt-4 w-full whitespace-pre-wrap rounded-2xl bg-[#DCF8C6] p-4 text-xs font-semibold leading-relaxed text-[#17351F] dark:bg-[#174D3E] dark:text-white">{confirmedOrder.whatsappMessage}</pre>
        <div className="mt-5 w-full space-y-2.5">
          <a
            href={confirmedOrder.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#22B455] px-4 text-sm font-black text-white shadow-lg shadow-emerald-500/20 active:scale-[0.99]"
          >
            Enviar pedido no WhatsApp
          </a>
          <button
            type="button"
            onClick={() => onCopyText(confirmedOrder.whatsappMessage, 'Mensagem do pedido copiada!')}
            className="min-h-11 w-full rounded-2xl bg-[var(--saboro-surface-alt)] px-4 text-xs font-extrabold"
          >
            Copiar mensagem do pedido
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
              onGoToOrders();
            }}
            className="min-h-12 w-full rounded-2xl bg-[var(--saboro-red)] px-4 text-sm font-extrabold text-white"
          >
            Ver em Meus Pedidos
          </button>
          <button
            type="button"
            onClick={() => setConfirmedOrder(null)}
            className="w-full py-2 text-xs font-bold text-[var(--saboro-muted)]"
          >
            Voltar ao checkout
          </button>
        </div>
      </div>
    );
  }

  const cardClass = 'rounded-[20px] border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-4 shadow-sm';
  const fieldClass = 'h-12 w-full rounded-[14px] border-2 border-transparent bg-[var(--saboro-surface-alt)] px-3.5 text-sm font-semibold text-[var(--saboro-text)] outline-none transition placeholder:text-[var(--saboro-muted)]/70 focus:border-[var(--saboro-red)]';
  const labelClass = 'mb-1.5 block text-[11px] font-extrabold text-[var(--saboro-muted)]';

  return (
    <div className="fixed inset-0 z-50 mx-auto flex w-full max-w-[600px] flex-col overflow-hidden border border-[var(--saboro-border)] bg-[var(--saboro-bg)] text-[var(--saboro-text)] shadow-2xl md:my-4 md:rounded-3xl">
      <header className="z-10 flex shrink-0 items-center gap-3 border-b border-[var(--saboro-border)] bg-[var(--saboro-surface)] px-4 pb-3 pt-[calc(10px+env(safe-area-inset-top,0px))]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar"
          className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--saboro-surface-alt)] text-xl font-black"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1 text-center leading-tight">
          <h1 className="text-base font-black">Finalizar Compra</h1>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-[var(--saboro-muted)]">{restaurant.name}</p>
        </div>
        <button
          type="button"
          onClick={handleOpenCoupons}
          className="rounded-xl bg-[var(--saboro-red)]/10 px-3 py-2 text-xs font-extrabold text-[var(--saboro-red)]"
        >
          Cupom
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 pb-32 pt-3">
        <section className={cardClass}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-black">Resumo da Sacola</h2>
            <button type="button" onClick={onClose} className="text-xs font-extrabold text-[var(--saboro-red)]">
              + Adicionar itens
            </button>
          </div>

          {cart.items.length === 0 ? (
            <p className="py-5 text-center text-sm font-bold text-[var(--saboro-muted)]">Sua sacola está vazia.</p>
          ) : (
            <>
              <div className="divide-y divide-[var(--saboro-border)]">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-1">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold">{item.name}</p>
                      <p className="mt-0.5 text-xs font-semibold text-[var(--saboro-muted)]">
                        {formatBRL(item.price)} un. · {formatBRL(item.price * item.qty)} total
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 rounded-xl border border-[var(--saboro-border)] p-1">
                      <button
                        type="button"
                        aria-label={'Diminuir quantidade de ' + item.name}
                        onClick={() => onUpdateQty(item.id, -1)}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--saboro-surface-alt)] text-lg font-black"
                      >−</button>
                      <span className="min-w-6 text-center text-sm font-black tabular-nums">{item.qty}</span>
                      <button
                        type="button"
                        aria-label={'Aumentar quantidade de ' + item.name}
                        onClick={() => onUpdateQty(item.id, 1)}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--saboro-red)] text-lg font-black text-white"
                      >+</button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 border-t border-dashed border-[var(--saboro-border)] pt-3 text-sm">
                <div className="flex justify-between text-[var(--saboro-muted)]"><span>Subtotal</span><strong className="text-[var(--saboro-text)]">{formatBRL(subtotal)}</strong></div>
                {couponEligibility.applied && activeCoupon && (
                  <div className="mt-2 flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                    <span>Desconto · {activeCoupon.code}</span><strong>−{formatBRL(couponEligibility.discount)}</strong>
                  </div>
                )}
                <div className="mt-2 flex justify-between text-[var(--saboro-muted)]">
                  <span>Taxa de entrega</span>
                  <strong className={deliveryFee === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--saboro-text)]'}>
                    {deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)}
                  </strong>
                </div>
                <div className="mt-3 flex justify-between border-t border-dashed border-[var(--saboro-border)] pt-3 text-base font-black">
                  <span>Total</span><strong>{formatBRL(total)}</strong>
                </div>
              </div>
            </>
          )}

          <div className="mt-3 rounded-xl bg-[var(--saboro-surface-alt)] p-3">
            {activeCoupon && couponEligibility.applied ? (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">Cupom {activeCoupon.code} aplicado</span>
                <button type="button" onClick={handleOpenCoupons} className="font-extrabold text-[var(--saboro-red)]">Trocar</button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--saboro-muted)]">{couponEligibility.reason || 'Tem um cupom de desconto?'}</span>
                <button type="button" onClick={handleOpenCoupons} className="shrink-0 font-extrabold text-[var(--saboro-red)]">Ver cupons</button>
              </div>
            )}
          </div>
          {coupons.length === 0 && (
            <p className="mt-2 text-[10px] font-semibold text-[var(--saboro-muted)]">Nenhum cupom disponível no momento.</p>
          )}
        </section>

        <section className={cardClass}>
          <h2 className="mb-3 text-base font-black">Entrega e Seus Dados</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={labelClass} htmlFor="checkout-name">Seu nome *</label>
              <input id="checkout-name" autoComplete="name" value={customerName} onChange={(event) => { setCustomerName(event.target.value); setErrors((old) => ({ ...old, name: false })); }} placeholder="Ex: Maria Silva" className={fieldClass} aria-invalid={errors.name} />
              {errors.name && <FieldError>Informe seu nome.</FieldError>}
            </div>
            <div>
              <label className={labelClass} htmlFor="checkout-phone">WhatsApp *</label>
              <input id="checkout-phone" type="tel" inputMode="tel" autoComplete="tel" value={customerPhone} onChange={(event) => { setCustomerPhone(maskPhone(event.target.value)); setErrors((old) => ({ ...old, phone: false })); }} placeholder="(99) 99999-9999" className={fieldClass} aria-invalid={errors.phone} />
              {errors.phone && <FieldError>Informe um WhatsApp com DDD.</FieldError>}
            </div>
          </div>

          <div className="mt-3">
            <label className={labelClass}>Bairro / Cidade *</label>
            <button type="button" onClick={onOpenNeighborhoodModal} className="flex h-12 w-full items-center justify-between rounded-[14px] bg-[var(--saboro-surface-alt)] px-3.5 text-left text-sm font-bold">
              <span className="truncate">{neighborhood.label}, {neighborhood.cityState}</span>
              <span className="ml-2 shrink-0 text-xs font-extrabold text-[var(--saboro-red)]">Alterar</span>
            </button>
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <span aria-hidden="true">◷</span> Entrega estimada: {restaurant.eta || 'Consulte a loja'}
            </div>
          </div>

          <div className="mt-3">
            <label className={labelClass} htmlFor="checkout-street">Rua e número *</label>
            <input id="checkout-street" autoComplete="street-address" value={street} onChange={(event) => { setStreet(event.target.value); setErrors((old) => ({ ...old, street: false })); }} placeholder="Ex: Rua Principal, 120" className={fieldClass} aria-invalid={errors.street} />
            {errors.street && <FieldError>Informe a rua e o número.</FieldError>}
          </div>

          <div className="mt-3">
            <label className={labelClass} htmlFor="checkout-reference">Ponto de referência (opcional)</label>
            <input id="checkout-reference" autoComplete="address-line2" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Ex: Próximo à praça / portão preto" className={fieldClass} />
          </div>

          <div className="mt-3">
            <label className={labelClass} htmlFor="checkout-notes">Observações do pedido (opcional)</label>
            <input id="checkout-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Ex: Sem cebola, capricha no molho" className={fieldClass} />
          </div>
        </section>

        <section className={cardClass}>
          <h2 className="mb-3 text-base font-black">Forma de Pagamento</h2>
          <div className="space-y-2">
            {([
              { value: 'PIX', icon: '💠', title: 'PIX', detail: 'Copie a chave PIX ou envie o pedido pelo WhatsApp', tag: 'APROVAÇÃO RÁPIDA' },
              { value: 'Dinheiro', icon: '💵', title: 'Dinheiro', detail: 'Pagamento em espécie na entrega' },
              { value: 'Cartão', icon: '💳', title: 'Cartão na Entrega', detail: 'Maquininha levada pelo entregador' },
            ] as const).map((option) => {
              const selected = paymentMethod === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPaymentMethod(option.value)}
                  className={'flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition ' + (selected ? 'border-[var(--saboro-red)] bg-[var(--saboro-red)]/5' : 'border-[var(--saboro-border)]')}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--saboro-surface-alt)] text-xl">{option.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold">{option.title}{('tag' in option) && option.tag && <span className="ml-1.5 rounded-md bg-emerald-500/10 px-1.5 py-0.5 align-middle text-[9px] font-black text-emerald-600 dark:text-emerald-400">{option.tag}</span>}</span>
                    <span className="mt-0.5 block text-[11px] font-semibold text-[var(--saboro-muted)]">{option.detail}</span>
                  </span>
                  <span className={'h-5 w-5 shrink-0 rounded-full border-2 ' + (selected ? 'border-[6px] border-[var(--saboro-red)]' : 'border-[var(--saboro-border)]')} />
                </button>
              );
            })}
          </div>

          {paymentMethod === 'PIX' && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-[var(--saboro-surface-alt)] p-3">
              <span className="min-w-0 truncate text-xs font-extrabold">{PIX_KEY}</span>
              <button type="button" onClick={() => onCopyText(PIX_KEY, 'Chave PIX copiada!')} className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-extrabold text-white">Copiar chave</button>
            </div>
          )}

          {paymentMethod === 'Dinheiro' && (
            <div className="mt-2 rounded-xl bg-[var(--saboro-surface-alt)] p-3">
              <label className={labelClass} htmlFor="checkout-change">Troco para quanto? (opcional)</label>
              <input id="checkout-change" inputMode="decimal" value={changeFor} onChange={(event) => setChangeFor(event.target.value)} placeholder="Ex: 50,00" className={fieldClass} disabled={!needChange} />
              <label className="mt-2 flex items-center gap-2 text-xs font-bold">
                <input type="checkbox" checked={!needChange} onChange={(event) => setNeedChange(!event.target.checked)} className="h-4 w-4 accent-[var(--saboro-red)]" />
                Não preciso de troco
              </label>
              {needChange && changeForValue > total && <p className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">Troco: {formatBRL(changeReturn)}</p>}
            </div>
          )}

          {paymentMethod === 'Cartão' && (
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[var(--saboro-surface-alt)] p-2">
              {(['Crédito', 'Débito'] as CardSubType[]).map((type) => (
                <button key={type} type="button" aria-pressed={cardSubType === type} onClick={() => setCardSubType(type)} className={'h-10 rounded-xl border-2 text-sm font-extrabold ' + (cardSubType === type ? 'border-[var(--saboro-red)] text-[var(--saboro-red)]' : 'border-[var(--saboro-border)]')}>
                  {type}
                </button>
              ))}
            </div>
          )}
        </section>

        <details className={cardClass}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-black">
            <span>Ver mensagem que será enviada</span>
            <span className="rounded-lg bg-emerald-500/10 px-2 py-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400">Prévia</span>
          </summary>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-emerald-500/10 p-3 text-xs font-semibold leading-relaxed">{whatsappMessage}</pre>
        </details>
      </div>

      <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-[var(--saboro-bg)] via-[var(--saboro-bg)] to-transparent px-3.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-8">
        <button
          type="button"
          onClick={handleConfirmOrder}
          disabled={cart.items.length === 0}
          className="pointer-events-auto mx-auto flex h-14 w-full max-w-[560px] items-center justify-between rounded-[18px] bg-[#22B455] px-4 text-sm font-black text-white shadow-lg shadow-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>Enviar Pedido no WhatsApp</span>
          <strong className="rounded-lg bg-black/15 px-3 py-1.5 text-sm">{formatBRL(total)}</strong>
        </button>
      </div>
    </div>
  );
};
