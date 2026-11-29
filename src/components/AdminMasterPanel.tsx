import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { formatBRL } from '../data/saboroData';
import { isVerifiedAdminUser, storage } from '../firebase';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  AdminOrderLifecycleStatus,
  CategoryKey,
  Coupon,
  MenuItem,
  OrderStatus,
  Restaurant,
} from '../types/saboro';
import { AdminOrderCard } from './AdminOrderCard';
import { AdminMasterDestaques } from './AdminMasterDestaques';
import { AdminMasterCidades } from './AdminMasterCidades';

interface AdminMasterPanelProps {
  stores: Restaurant[];
  setStores: React.Dispatch<React.SetStateAction<Restaurant[]>>;
  coupons: Coupon[];
  onAddPopupCoupon: (code: string, store: string, offText: string) => void;
  onToggleCouponActive: (couponId: string) => void;
  onAddStoreCoupon: (store: Restaurant, code: string, offText: string) => void;
  onSyncCustomerOrderStatus: (orderId: string, status: OrderStatus) => void;
  commissionPct: number;
  setCommissionPct: React.Dispatch<React.SetStateAction<number>>;
  activeCities: string[];
  authUser: User | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onOpenPartnerAuth?: () => void;
  partnerOnlyMode?: boolean;
  onPartnerSignOut?: () => void;
  initialRole?: RoleView;
  initialStoreId?: string | null;
  onExitAdmin: () => void;
  onToast: (msg: string) => void;
}

type RoleView = 'master' | 'owner';
type MasterSubTab = 'stores' | 'popup' | 'highlights' | 'settings' | 'cities';
type StoreSubTab = 'orders' | 'menu' | 'coupons';

const CATEGORY_GRADIENTS: Record<Exclude<CategoryKey, 'Todos'>, string> = {
  Lanches: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
  Pizzas: 'linear-gradient(160deg, #141210 0%, #3A1B0C 100%)',
  Restaurantes: 'linear-gradient(160deg, #0F172A 0%, #1E293B 100%)',
  Bebidas: 'linear-gradient(160deg, #3B0764 0%, #6B21A8 100%)',
};

const CATEGORY_ICONS: Record<Exclude<CategoryKey, 'Todos'>, string> = {
  Lanches: '🍔',
  Pizzas: '🍕',
  Restaurantes: '🍽️',
  Bebidas: '🥤',
};

export const AdminMasterPanel: React.FC<AdminMasterPanelProps> = ({
  stores,
  setStores,
  coupons,
  onAddPopupCoupon,
  onToggleCouponActive,
  onAddStoreCoupon,
  onSyncCustomerOrderStatus,
  commissionPct,
  setCommissionPct,
  activeCities,
  authUser,
  onSignInGoogle,
  onSignOutGoogle,
  onOpenPartnerAuth,
  partnerOnlyMode = false,
  onPartnerSignOut,
  initialRole = 'master',
  initialStoreId = null,
  onExitAdmin,
  onToast,
}) => {
  const [role, setRole] = useState<RoleView>(partnerOnlyMode ? 'owner' : initialRole);
  const [enteredFromMaster, setEnteredFromMaster] = useState(false);
  const [masterSubTab, setMasterSubTab] = useState<MasterSubTab>('stores');
  const [storeSubTab, setStoreSubTab] = useState<StoreSubTab>('orders');
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    initialStoreId || stores[0]?.id || 'brasa'
  );

  useEffect(() => {
    if (initialStoreId && stores.some((s) => s.id === initialStoreId)) {
      setSelectedStoreId(initialStoreId);
    }
  }, [initialStoreId, stores]);
  // Form States (Master Pop-up Coupon)
  const [mcCode, setMcCode] = useState('');
  const [mcStore, setMcStore] = useState('');
  const [mcOff, setMcOff] = useState('');

  // Form States (New Store & Owner Modal)
  const [showNewStoreModal, setShowNewStoreModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPhone, setNewOwnerPhone] = useState('(99) 99999-0000');
  const [newStoreCity, setNewStoreCity] = useState(activeCities[0] || 'Balsas - MA');
  const [newStoreCategory, setNewStoreCategory] =
    useState<Exclude<CategoryKey, 'Todos'>>('Lanches');

  // Form States (Single Store Menu & Coupon)
  const [bmName, setBmName] = useState('');
  const [bmPrice, setBmPrice] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [bcCode, setBcCode] = useState('');
  const [bcDesc, setBcDesc] = useState('');

  const totalGmv = useMemo(() => stores.reduce((sum, s) => sum + s.revenue, 0), [stores]);
  const masterEarnings = useMemo(
    () => totalGmv * (commissionPct / 100),
    [totalGmv, commissionPct]
  );
  const openStoresCount = useMemo(() => stores.filter((s) => s.isOpen).length, [stores]);

  const currentStore = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) || stores[0],
    [stores, selectedStoreId]
  );

  const popupCoupons = useMemo(
    () => coupons.filter((c) => c.isPopup !== false),
    [coupons]
  );

  const storeCoupons = useMemo(
    () =>
      currentStore
        ? coupons.filter((c) => c.restaurantId === currentStore.id)
        : [],
    [coupons, currentStore]
  );

  const handleSelectRole = (nextRole: RoleView) => {
    setRole(nextRole);
    setEnteredFromMaster(false);
    if (nextRole === 'owner' && !stores.some((s) => s.id === selectedStoreId)) {
      setSelectedStoreId(stores[0]?.id || 'brasa');
    }
  };

  const enterStoreAsMaster = (storeId: string) => {
    setSelectedStoreId(storeId);
    setEnteredFromMaster(true);
    setStoreSubTab('orders');
    setRole('owner');
  };

  const toggleStoreOpenById = (storeId: string) => {
    const target = stores.find((s) => s.id === storeId);
    setStores((prev) =>
      prev.map((s) => (s.id === storeId ? { ...s, isOpen: !s.isOpen } : s))
    );
    if (target) {
      onToast(
        target.isOpen
          ? `${target.name} pausada no App Cliente.`
          : `${target.name} ativada no App Cliente!`
      );
    }
  };

  const handleRegisterStoreAndOwner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreName.trim() || !newOwnerName.trim()) return;
    const cleanName = newStoreName.trim();
    const parts = cleanName.split(' ');
    const displayPart1 = parts[0] || cleanName;
    const displayPart2 = parts.slice(1).join(' ') || newStoreCity.split(' - ')[0];
    const cleanDigits = newOwnerPhone.replace(/\D/g, '');
    const waDigits =
      cleanDigits.length >= 10
        ? cleanDigits.startsWith('55')
          ? cleanDigits
          : `55${cleanDigits}`
        : '5599999990099';

    const created: Restaurant = {
      id: `loja-${Date.now()}`,
      name: cleanName,
      displayPart1,
      displayPart2,
      subtitle: newStoreCity.split(' - ')[0] || newStoreCity,
      city: newStoreCity,
      category: newStoreCategory,
      icon: CATEGORY_ICONS[newStoreCategory],
      rating: 5.0,
      deliveryFee: 0,
      eta: '25-35 min',
      promoBadge: 'Nova Loja',
      cardGradient: CATEGORY_GRADIENTS[newStoreCategory],
      ownerName: newOwnerName.trim(),
      whatsappNumber: waDigits,
      whatsappDisplay: newOwnerPhone.trim() || '(99) 99999-0000',
      isOpen: true,
      revenue: 0,
      liveOrders: [],
      menu: [
        {
          id: `item-${Date.now()}`,
          name: `Especial ${displayPart1}`,
          description: `Prato destaque da casa em ${newStoreCity}`,
          price: 29.9,
          available: true,
        },
      ],
    };

    setStores((prev) => [...prev, created]);
    setNewStoreName('');
    setNewOwnerName('');
    setShowNewStoreModal(false);
    onToast(`Loja ${created.name} cadastrada na rede!`);
  };

  const handleCreatePopupCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcCode.trim() || !mcStore.trim() || !mcOff.trim()) return;
    onAddPopupCoupon(mcCode.toUpperCase().trim(), mcStore.trim(), mcOff.trim());
    setMcCode('');
    setMcStore('');
    setMcOff('');
  };

  const simulateOrderInStore = () => {
    if (!currentStore) return;
    const code = `#SB-${Math.floor(8510 + Math.random() * 480)}`;
    const firstAvailable =
      currentStore.menu.find((m) => m.available !== false) || currentStore.menu[0];
    const orderTotal = firstAvailable ? firstAvailable.price : 34.9;
    setStores((prev) =>
      prev.map((s) =>
        s.id === currentStore.id
          ? {
              ...s,
              revenue: s.revenue + orderTotal,
              liveOrders: [
                {
                  id: code,
                  customer: 'Cliente Saborô',
                  phone: '5599999999999',
                  address: `Centro - ${s.city}`,
                  items: firstAvailable ? `1x ${firstAvailable.name}` : '1x Combo Especial',
                  total: orderTotal,
                  payment: 'PIX (Aguardando)',
                  status: 'aguardando_pix',
                  horario: new Date().toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                },
                ...s.liveOrders,
              ],
            }
          : s
      )
    );
    onToast(`Novo pedido ${code} recebido!`);
  };

  const handleOrderCardStatusChange = (
    orderId: string,
    novoStatus: AdminOrderLifecycleStatus
  ) => {
    if (!currentStore) return;
    const normalizedId = orderId.replace(/^#/, '');

    const customerStatusMap: Record<AdminOrderLifecycleStatus, OrderStatus> = {
      aguardando_pix: 'recebido',
      pix_recebido: 'preparo',
      em_rota: 'entrega',
      concluido: 'entregue',
      recusado: 'recusado',
    };
    onSyncCustomerOrderStatus(normalizedId, customerStatusMap[novoStatus]);

    setStores((prev) =>
      prev.map((s) => {
        if (s.id !== currentStore.id) return s;
        return {
          ...s,
          liveOrders: s.liveOrders.map((ord) =>
            ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
              ? { ...ord, status: novoStatus }
              : ord
          ),
        };
      })
    );
  };

  const handleUploadFotoUnica = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentStore) return;

    if (!file.type.startsWith('image/')) {
      onToast('Selecione um arquivo de imagem válido.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onToast('A imagem deve ter no máximo 5 MB.');
      e.target.value = '';
      return;
    }

    setEnviandoFoto(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `produtos/${currentStore.id}/${Date.now()}_${safeName}`);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const url = await getDownloadURL(storageRef);
      setFotoUrl(url);
      onToast('Foto enviada. Ela será vinculada ao próximo produto cadastrado.');
    } catch (error) {
      console.error('Erro ao enviar foto do produto:', error);
      onToast('Não foi possível enviar a foto. Verifique as permissões do Firebase Storage.');
    } finally {
      setEnviandoFoto(false);
      e.target.value = '';
    }
  };
  const addStoreMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStore || !bmName.trim() || !bmPrice) return;
    const price = parseFloat(bmPrice.replace(',', '.'));
    if (Number.isNaN(price) || price <= 0) return;

    const newItem: MenuItem = {
      id: `item-${Date.now()}`,
      name: bmName.trim(),
      description: `Preparado na hora em ${currentStore.name}`,
      price,
      ...(fotoUrl ? { imageUrl: fotoUrl } : {}),
      available: true,
    };

    setStores((prev) =>
      prev.map((s) =>
        s.id === currentStore.id ? { ...s, menu: [newItem, ...s.menu] } : s
      )
    );
    setBmName('');
    setBmPrice('');
    setFotoUrl('');
    onToast('Produto adicionado e sincronizado com o App Cliente!');
  };

  const toggleMenuItemAvailability = (itemId: string) => {
    if (!currentStore) return;
    setStores((prev) =>
      prev.map((s) =>
        s.id === currentStore.id
          ? {
              ...s,
              menu: s.menu.map((item) =>
                item.id === itemId
                  ? { ...item, available: item.available === false }
                  : item
              ),
            }
          : s
      )
    );
  };

  const handleCreateStoreCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStore || !bcCode.trim() || !bcDesc.trim()) return;
    onAddStoreCoupon(currentStore, bcCode.toUpperCase().trim(), bcDesc.trim());
    setBcCode('');
    setBcDesc('');
  };

  return (
    <div className="min-h-dvh bg-[#F6F7F9] text-[#1A1A1A] pb-16">
      {/* ================================================================= */}
      {/* 1. CABEÇALHO STICKY MOBILE-FIRST (SEM CORTES)                    */}
      {/* ================================================================= */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 pt-2.5 pb-3 space-y-2.5">
          {/* Linha 1: Botão App Cliente à esquerda + Logo Saborô. e badge à direita */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-xs font-extrabold text-gray-800 transition whitespace-nowrap shrink-0"
            >
              &lt; App Cliente
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#D92027] leading-none shrink-0">
                Saborô<span className="text-[#FFB52E]">.</span>
              </span>
              <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold bg-neutral-900 text-[#FFB52E] whitespace-nowrap shrink-0">
                {role === 'master' ? '👑 Master' : '🏪 1 Loja'}
              </span>
              {partnerOnlyMode && onPartnerSignOut && (
                <button
                  type="button"
                  onClick={onPartnerSignOut}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] text-[11px] font-extrabold transition shrink-0"
                >
                  Sair
                </button>
              )}
            </div>
          </div>

          {/* Linha 2: Seletor segmentado em largura total (oculto para dono restrito à própria loja) */}
          {!partnerOnlyMode && (
            <div className="grid grid-cols-2 w-full bg-gray-100 p-1 rounded-2xl gap-1">
              <button
                type="button"
                onClick={() => handleSelectRole('master')}
                className={`min-h-[40px] px-1.5 py-2 rounded-xl text-[11px] sm:text-xs text-center leading-tight transition ${
                  role === 'master'
                    ? 'font-extrabold bg-[#D92027] text-white shadow-sm'
                    : 'font-bold text-gray-700 hover:text-gray-950'
                }`}
              >
                👑 Eu (Master Multi-Lojas)
              </button>
              <button
                type="button"
                onClick={() => handleSelectRole('owner')}
                className={`min-h-[40px] px-1.5 py-2 rounded-xl text-[11px] sm:text-xs text-center leading-tight transition ${
                  role === 'owner'
                    ? 'font-extrabold bg-[#D92027] text-white shadow-sm'
                    : 'font-bold text-gray-700 hover:text-gray-950'
                }`}
              >
                🏪 Admin Dono (1 Loja)
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ================================================================= */}
      {/* 2. PAINEL MASTER MULTI-LOJAS (CONTROLE TOTAL)                     */}
      {/* ================================================================= */}
      {role === 'master' && (
        <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
          {/* KPIs em grade 2x2 sem corte de texto */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
            <div className="bg-white rounded-[20px] p-3.5 sm:p-5 border border-gray-200/80 shadow-xs">
              <p className="text-[11px] sm:text-xs font-bold text-gray-500 leading-snug">
                Volume Total (GMV)
              </p>
              <p className="text-lg sm:text-2xl font-extrabold text-gray-900 mt-1">
                {formatBRL(totalGmv)}
              </p>
            </div>
            <div className="bg-white rounded-[20px] p-3.5 sm:p-5 border border-gray-200/80 shadow-xs">
              <p className="text-[11px] sm:text-xs font-bold text-gray-500 leading-snug">
                Lucro Master ({commissionPct}%)
              </p>
              <p className="text-lg sm:text-2xl font-extrabold text-[#D92027] mt-1">
                {formatBRL(masterEarnings)}
              </p>
            </div>
            <div className="bg-white rounded-[20px] p-3.5 sm:p-5 border border-gray-200/80 shadow-xs">
              <p className="text-[11px] sm:text-xs font-bold text-gray-500 leading-snug">
                Lojas Parceiras
              </p>
              <p className="text-lg sm:text-2xl font-extrabold text-gray-900 mt-1">
                {stores.length} lojas
              </p>
            </div>
            <div className="bg-white rounded-[20px] p-3.5 sm:p-5 border border-gray-200/80 shadow-xs">
              <p className="text-[11px] sm:text-xs font-bold text-gray-500 leading-snug">
                Lojas Abertas
              </p>
              <p className="text-lg sm:text-2xl font-extrabold text-emerald-600 mt-1">
                {openStoresCount} de {stores.length}
              </p>
            </div>
          </div>

          {/* 3 Abas do Master */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'stores' as const, label: '🏪 Todas as Lojas' },
              { id: 'popup' as const, label: '🎟️ Cupons Pop-up' },
              { id: 'highlights' as const, label: '🔥 Destaques' },
              { id: 'settings' as const, label: '⚙️ Taxas' },
              { id: 'cities' as const, label: '📍 Cidades' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMasterSubTab(tab.id)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
                  masterSubTab === tab.id
                    ? 'font-extrabold bg-neutral-900 text-white'
                    : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* ABA 1: TODAS AS LOJAS */}
          {masterSubTab === 'stores' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-gray-950">Rede de Restaurantes</h2>
                  <p className="text-xs text-gray-500">
                    Gerencie todas as lojas de Balsas - MA e Riachão - MA
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewStoreModal(true)}
                  className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#D92027] text-white text-xs font-extrabold shadow-sm hover:bg-red-700 transition"
                >
                  + Cadastrar Nova Loja &amp; Dono
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {stores.map((store) => (
                  <div
                    key={store.id}
                    className="bg-white rounded-[20px] p-4 sm:p-5 border border-gray-200/80 shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-gray-950 truncate">
                            {store.icon} {store.name}
                          </h3>
                          <p className="text-xs font-semibold text-gray-500 mt-0.5">
                            {store.city} · {store.category}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                            store.isOpen
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {store.isOpen ? 'Aberta' : 'Pausada'}
                        </span>
                      </div>

                      <div className="mt-3 p-3 rounded-2xl bg-gray-50 border border-gray-100 space-y-1 text-xs tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">Dono(a):</span>
                          <span className="font-bold text-gray-900 truncate">{store.ownerName}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">WhatsApp:</span>
                          <span className="font-bold text-gray-900">{store.whatsappDisplay}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">Faturamento:</span>
                          <span className="font-extrabold text-[#D92027]">
                            {formatBRL(store.revenue)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => toggleStoreOpenById(store.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold transition ${
                          store.isOpen
                            ? 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {store.isOpen ? 'Pausar Loja' : 'Ativar Loja'}
                      </button>
                      <button
                        type="button"
                        onClick={() => enterStoreAsMaster(store.id)}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-extrabold transition"
                      >
                        Entrar na Loja →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ABA 2: CUPONS POP-UP */}
          {masterSubTab === 'popup' && (
            <section className="space-y-4">
              <div className="bg-white rounded-[20px] p-4 sm:p-5 border border-gray-200/80 shadow-xs">
                <h2 className="text-base font-extrabold mb-1">
                  Publicar Cupom no Botão Central do App
                </h2>
                <p className="text-xs text-gray-500 mb-4">
                  Aparece no pop-up laranja central e na aba Cupons do App do Cliente
                </p>
                <form
                  onSubmit={handleCreatePopupCoupon}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-3"
                >
                  <input
                    type="text"
                    value={mcCode}
                    onChange={(e) => setMcCode(e.target.value)}
                    placeholder="Código (ex: BRASA60)"
                    required
                    className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-bold uppercase focus:outline-none focus:border-[#D92027]"
                  />
                  <input
                    type="text"
                    value={mcStore}
                    onChange={(e) => setMcStore(e.target.value)}
                    placeholder="Loja (ex: Brasa & Pão)"
                    required
                    className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#D92027]"
                  />
                  <input
                    type="text"
                    value={mcOff}
                    onChange={(e) => setMcOff(e.target.value)}
                    placeholder="Desconto (ex: 50% OFF)"
                    required
                    className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#D92027]"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#D92027] hover:bg-red-700 text-white text-xs sm:text-sm font-extrabold transition"
                  >
                    + Ativar no Pop-up
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                {popupCoupons.map((c) => {
                  const isActive = c.active !== false;
                  return (
                    <div
                      key={c.id}
                      className="bg-white rounded-[20px] p-3.5 sm:p-4 border border-gray-200/80 shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-red-50 text-[#D92027] font-extrabold text-[11px] sm:text-xs">
                            {c.code}
                          </span>
                          <span className="text-[11px] sm:text-xs font-extrabold text-amber-600 tabular-nums">
                            {c.discountLabel} {c.discountSuffix}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-gray-900 mt-2.5 leading-snug">
                          {c.storeTitle}
                        </p>
                        <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5 leading-snug">
                          {c.conditionLabel}
                        </p>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-1.5">
                        <span className="text-[10px] sm:text-[11px] font-medium text-gray-500 truncate">
                          Pop-up Central
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleCouponActive(c.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold shrink-0 transition ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {isActive ? 'Ativo ✓' : 'Oculto'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ABA: CONTROLE MASTER DOS DESTAQUES */}
          {masterSubTab === 'highlights' && (
            <AdminMasterDestaques
              user={authUser}
              lojas={stores}
              onToast={onToast}
            />
          )}

          {masterSubTab === 'cities' && (
            <AdminMasterCidades user={authUser} onToast={onToast} />
          )}

          {/* ABA: TAXAS DA PLATAFORMA */}
          {masterSubTab === 'settings' && (
            <section>
              <div className="bg-white rounded-[20px] p-5 sm:p-6 max-w-lg border border-gray-200/80 shadow-xs space-y-5">
                <h2 className="text-base font-extrabold">Taxas da Plataforma</h2>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">
                    Taxa de Comissão Padrão (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={commissionPct}
                    onChange={(e) => setCommissionPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-extrabold tabular-nums focus:outline-none focus:border-[#D92027]"
                  />
                </div>
              </div>
            </section>
          )}
        </main>
      )}

      {/* ================================================================= */}
      {/* 3. PAINEL ADMIN DONO DO RESTAURANTE (APENAS 1 LOJA)               */}
      {/* ================================================================= */}
      {role === 'owner' && currentStore && (
        <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
          {/* Barra discreta apenas quando acessado pelo Master ("Entrar na Loja ->") */}
          {enteredFromMaster && (
            <div className="bg-neutral-900 text-white px-4 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                👑 <strong>Modo Master:</strong> Gerenciando {currentStore.name}
              </span>
              <button
                type="button"
                onClick={() => handleSelectRole('master')}
                className="px-3 py-1.5 rounded-lg bg-[#FFB52E] text-neutral-950 font-extrabold hover:brightness-95 transition"
              >
                ← Voltar ao Master
              </button>
            </div>
          )}

          {/* Cabeçalho da Única Loja */}
          <div className="bg-white rounded-[20px] p-4 sm:p-5 border border-gray-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-neutral-900 text-[#FFB52E] text-2xl flex items-center justify-center shrink-0">
                {currentStore.icon}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-extrabold text-gray-950 truncate">
                    {currentStore.name}
                  </h2>
                  <span className="text-xs font-semibold text-gray-500">
                    · {currentStore.city}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
                  WhatsApp: {currentStore.whatsappDisplay} · Faturamento:{' '}
                  <strong className="text-gray-900">{formatBRL(currentStore.revenue)}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleStoreOpenById(currentStore.id)}
              className={`min-h-[46px] px-5 py-2.5 rounded-2xl text-white text-xs font-extrabold tracking-wide transition shrink-0 ${
                currentStore.isOpen
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-gray-700 hover:bg-gray-800'
              }`}
            >
              {currentStore.isOpen ? 'LOJA ABERTA' : 'LOJA FECHADA'}
            </button>
          </div>

          {/* 3 Abas Diretas do Dono */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setStoreSubTab('orders')}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
                storeSubTab === 'orders'
                  ? 'font-extrabold bg-[#D92027] text-white'
                  : 'font-bold bg-white border border-gray-200 text-gray-700'
              }`}
            >
              🛵 Pedidos ao Vivo ({currentStore.liveOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setStoreSubTab('menu')}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
                storeSubTab === 'menu'
                  ? 'font-extrabold bg-[#D92027] text-white'
                  : 'font-bold bg-white border border-gray-200 text-gray-700'
              }`}
            >
              🍔 Meu Cardápio ({currentStore.menu.length})
            </button>
            <button
              type="button"
              onClick={() => setStoreSubTab('coupons')}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
                storeSubTab === 'coupons'
                  ? 'font-extrabold bg-[#D92027] text-white'
                  : 'font-bold bg-white border border-gray-200 text-gray-700'
              }`}
            >
              🎟️ Meus Cupons ({storeCoupons.length})
            </button>
          </div>

          {/* ABA 1: PEDIDOS AO VIVO */}
          {storeSubTab === 'orders' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl p-3.5 border border-gray-200/80 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-gray-900">
                    {isVerifiedAdminUser(authUser)
                      ? '🔥 Sincronização Firestore Ativa'
                      : 'Sincronize pedidos na nuvem (Firestore)'}
                  </p>
                  <p className="text-[11px] text-gray-500 truncate">
                    {authUser
                      ? `Conectado como ${authUser.email}`
                      : 'Entre com Google para salvar status PIX e rota em tempo real.'}
                  </p>
                </div>
                {authUser ? (
                  <button
                    type="button"
                    onClick={onSignOutGoogle}
                    className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold transition shrink-0"
                  >
                    Desconectar
                  </button>
                ) : (
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {onOpenPartnerAuth && (
                      <button
                        type="button"
                        onClick={onOpenPartnerAuth}
                        className="px-3 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-extrabold transition shrink-0"
                      >
                        Login Parceiro
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onSignInGoogle}
                      className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-extrabold transition shrink-0"
                    >
                      Conectar Google
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-extrabold">Pedidos da Loja</h3>
                <button
                  type="button"
                  onClick={simulateOrderInStore}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold transition"
                >
                  + Simular Pedido
                </button>
              </div>

              {currentStore.liveOrders.length === 0 ? (
                <div className="bg-white rounded-[20px] p-8 text-center text-xs text-gray-500 border border-gray-200/80">
                  Nenhum pedido na fila agora. Clique em &quot;+ Simular Pedido&quot; ou envie um
                  pedido pelo App Cliente.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {currentStore.liveOrders.map((o) => {
                    const cleanOrderId = o.id.replace(/^#/, '');
                    return (
                      <AdminOrderCard
                        key={o.id}
                        pedido={{
                          id: o.id,
                          codigo: cleanOrderId,
                          clienteNome: o.customer,
                          clienteTelefone: o.phone,
                          resumoItens: o.items,
                          formaPagamento: o.payment,
                          endereco: o.address,
                          horario: o.horario || 'Agora mesmo',
                          total: o.total,
                          status: o.status,
                        }}
                        lojaNome={currentStore.name}
                        onStatusChange={handleOrderCardStatusChange}
                        onToast={onToast}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ABA 2: MEU CARDÁPIO */}
          {storeSubTab === 'menu' && (
            <section className="space-y-4">
              <form
                onSubmit={addStoreMenuItem}
                className="bg-white rounded-[20px] p-4 border border-gray-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  value={bmName}
                  onChange={(e) => setBmName(e.target.value)}
                  placeholder="Nome do produto"
                  required
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#D92027]"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.50"
                  value={bmPrice}
                  onChange={(e) => setBmPrice(e.target.value)}
                  placeholder="Preço R$"
                  required
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm tabular-nums focus:outline-none focus:border-[#D92027]"
                />                <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
                  <label className="text-xs font-bold text-gray-700">
                    Foto única do produto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadFotoUnica}
                      disabled={enviandoFoto}
                      className="block mt-1 max-w-full text-xs"
                    />
                  </label>
                  {enviandoFoto && <span className="text-xs font-bold text-[#D92027]">Enviando foto...</span>}
                  {fotoUrl && (
                    <div className="flex items-center gap-2">
                      <img src={fotoUrl} alt="Prévia da foto do produto" className="w-14 h-14 rounded-xl object-cover border border-gray-200" />
                      <span className="text-xs font-bold text-emerald-700">Foto pronta</span>
                      <button type="button" onClick={() => setFotoUrl('')} className="text-xs font-bold text-red-600">Remover</button>
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={enviandoFoto}
                  className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#D92027] text-white text-xs font-extrabold hover:bg-red-700 transition disabled:opacity-50"
                >
                  + Adicionar Produto
                </button>
              </form>

              <div className="space-y-2.5">
                {currentStore.menu.map((item) => {
                  const isAvailable = item.available !== false;
                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl p-3.5 border border-gray-200/80 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-gray-900 truncate">{item.name}</p>
                        <p className="text-xs font-extrabold text-[#D92027] tabular-nums mt-0.5">
                          {formatBRL(item.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleMenuItemAvailability(item.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition ${
                          isAvailable
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-gray-100 text-gray-600 border border-gray-200'
                        }`}
                      >
                        {isAvailable ? 'Disponível' : 'Esgotado'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ABA 3: MEUS CUPONS (EXCLUSIVOS DESTA LOJA) */}
          {storeSubTab === 'coupons' && (
            <section className="space-y-4">
              <form
                onSubmit={handleCreateStoreCoupon}
                className="bg-white rounded-[20px] p-4 border border-gray-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  value={bcCode}
                  onChange={(e) => setBcCode(e.target.value)}
                  placeholder="Código (ex: BRASA20)"
                  required
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-bold uppercase focus:outline-none focus:border-[#D92027]"
                />
                <input
                  type="text"
                  value={bcDesc}
                  onChange={(e) => setBcDesc(e.target.value)}
                  placeholder="Desconto (ex: 20% OFF ou R$ 10 OFF)"
                  required
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#D92027]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#D92027] text-white text-xs font-extrabold hover:bg-red-700 transition"
                >
                  + Criar Cupom da Loja
                </button>
              </form>

              {storeCoupons.length === 0 ? (
                <div className="bg-white rounded-[20px] p-8 text-center text-xs text-gray-500 border border-gray-200/80">
                  Nenhum cupom exclusivo cadastrado para {currentStore.name}.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  {storeCoupons.map((c) => {
                    const isActive = c.active !== false;
                    return (
                      <div
                        key={c.id}
                        className="bg-white rounded-[20px] p-3.5 sm:p-4 border border-gray-200/80 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 text-xs font-extrabold">
                              {c.code}
                            </span>
                            <span className="text-xs font-extrabold text-[#D92027] tabular-nums">
                              {c.discountLabel} {c.discountSuffix}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-gray-600 mt-2 leading-snug">
                            Válido apenas em {currentStore.name}
                          </p>
                        </div>
                        <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                          <span className="text-[11px] text-gray-500 font-medium">Status</span>
                          <button
                            type="button"
                            onClick={() => onToggleCouponActive(c.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-gray-100 text-gray-500'
                            }`}
                          >
                            {isActive ? 'Ativo ✓' : 'Pausado'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>
      )}

      {/* MODAL: CADASTRAR NOVA LOJA & DONO */}
      {showNewStoreModal && (
        <div
          onClick={() => setShowNewStoreModal(false)}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center px-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRegisterStoreAndOwner}
            className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-3.5"
          >
            <h3 className="text-lg font-extrabold text-gray-950">Cadastrar Nova Loja &amp; Dono</h3>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Nome da Loja *
              </label>
              <input
                type="text"
                required
                value={newStoreName}
                onChange={(e) => setNewStoreName(e.target.value)}
                placeholder="Ex: Pastéis do Cerrado"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Nome do Dono / Parceiro *
              </label>
              <input
                type="text"
                required
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder="Ex: Lucas Ferreira"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">WhatsApp</label>
              <input
                type="text"
                value={newOwnerPhone}
                onChange={(e) => setNewOwnerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Cidade</label>
                <select
                  value={newStoreCity}
                  onChange={(e) => setNewStoreCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold bg-white focus:outline-none"
                >
                  {activeCities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Categoria</label>
                <select
                  value={newStoreCategory}
                  onChange={(e) =>
                    setNewStoreCategory(e.target.value as Exclude<CategoryKey, 'Todos'>)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold bg-white focus:outline-none"
                >
                  <option value="Lanches">Lanches</option>
                  <option value="Pizzas">Pizzas</option>
                  <option value="Restaurantes">Restaurantes</option>
                  <option value="Bebidas">Bebidas</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewStoreModal(false)}
                className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-extrabold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-[#D92027] text-white text-xs font-extrabold"
              >
                Cadastrar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
