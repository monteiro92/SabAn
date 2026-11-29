import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCidadesAtendidas } from './hooks/useCidadesAtendidas';
import type { User } from 'firebase/auth';
import { AdminMasterPanel } from './components/AdminMasterPanel';
import { CheckoutOverlay } from './components/CheckoutOverlay';
import { CouponsPopupModal } from './components/CouponsPopupModal';
import { RestaurantCardArtwork } from './components/FoodIllustrations';
import { CategoriasCarousel } from './components/CategoriasCarousel';
import { PainelRestaurante } from './components/PainelRestaurante';
import { PainelRestauranteProtegido } from './components/PainelRestauranteProtegido';
import { OfflineIndicator, PWAInstallMenuRow } from './components/PWAInstallBanner';
import { RestaurantMenuSheet } from './components/RestaurantMenuSheet';
import { BannerCarrossel3 } from './components/RestaurantesDestaqueCarousel';
import { VitrineEntregaGratis } from './components/VitrineEntregaGratis';
import { ListaLojasSaboro } from './components/ListaLojasSaboro';
import { BotaoFomeAgora } from './components/BotaoFomeAgora';
import { HeaderSaboro } from './components/HeaderSaboro';
import { AvatarBadge, SeletorAvatarPerfil } from './components/SeletorAvatarPerfil';
import { SplashScreen } from './components/SplashScreen';
import { TrackOrderPage, TrackOrderViewData } from './components/TrackOrderPage';
import {
  COUPONS,
  formatBRL,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORDERS,
  NEIGHBORHOODS,
  PROMO_BANNERS,
  RESTAURANTS,
} from './data/saboroData';
import {
  createFirestoreOrder,
  getPartnerStoreByUid,
  isVerifiedAdminUser,
  PartnerStoreDoc,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
  subscribeOrdersForUser,
} from './firebase';
import {
  AdminOrderLifecycleStatus,
  BranchOrderStatus,
  CartState,
  CategoryKey,
  Coupon,
  MenuItem,
  NotificationItem,
  OrderRecord,
  OrderStatus,
  Restaurant,
  RestaurantId,
  TabKey,
} from './types/saboro';

const STORAGE_KEYS = {
  CART: 'saboro_cart_v1',
  ORDERS: 'saboro_orders_v1',
  COUPON: 'saboro_coupon_v1',
  NEIGHBORHOOD: 'saboro_neighborhood_v1',
  STORES: 'saboro_stores_v2',
  COUPONS_LIST: 'saboro_coupons_list_v2',
  COMMISSION: 'saboro_commission_v1',
};

function getEtaMaxMinutes(eta: string): number | null {
  const numbers = String(eta || '').match(/\d+/g)?.map(Number) ?? [];
  if (numbers.length === 0) return null;
  return numbers.length > 1 ? Math.max(...numbers) : numbers[0];
}

function getEffectiveDeliveryFee(
  store: Pick<Restaurant, 'deliveryFee'>,
  neighborhood?: { extraFee?: number } | null
): number {
  const baseFee = Number(store.deliveryFee ?? 0);
  const extraFee = Number(neighborhood?.extraFee ?? 0);
  const safeBaseFee = Number.isFinite(baseFee) ? baseFee : 0;
  const safeExtraFee = Number.isFinite(extraFee) ? extraFee : 0;
  return Math.round((safeBaseFee + safeExtraFee) * 100) / 100;
}

function spawnCouponBurst(originX: number, originY: number) {
  const wave = document.createElement('div');
  wave.className = 'radial-wave-burst';
  wave.style.left = `${originX - 28}px`;
  wave.style.top = `${originY - 28}px`;
  wave.style.width = '56px';
  wave.style.height = '56px';
  document.body.appendChild(wave);
  setTimeout(() => wave.remove(), 680);

  const colors = ['#F97316', '#D92027', '#FACC15', '#10B981', '#FFFFFF'];
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-particle';
    const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.3;
    const dist = 48 + Math.random() * 54;
    p.style.left = `${originX - 4}px`;
    p.style.top = `${originY - 4}px`;
    p.style.width = `${6 + Math.random() * 5}px`;
    p.style.height = `${6 + Math.random() * 5}px`;
    p.style.backgroundColor = colors[i % colors.length];
    p.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--ty', `${Math.sin(angle) * dist - 14}px`);
    p.style.setProperty('--rot', `${Math.round(Math.random() * 360)}deg`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 820);
  }
}

function extractTrackedOrderIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/(SB-\d{4})\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).replace(/^#/, '').trim().toUpperCase() || null;
  } catch {
    return match[1].replace(/^#/, '').trim().toUpperCase() || null;
  }
}

function mapBranchToCustomerStatus(status: BranchOrderStatus): OrderStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'recebido';
  if (status === 'preparo' || status === 'pix_recebido') return 'preparo';
  if (status === 'entrega' || status === 'em_rota') return 'entrega';
  if (status === 'concluido') return 'entregue';
  if (status === 'recusado') return 'recusado';
  return 'recebido';
}

function mapCustomerToLifecycleStatus(status: OrderStatus): AdminOrderLifecycleStatus {
  if (status === 'recebido') return 'aguardando_pix';
  if (status === 'preparo') return 'pix_recebido';
  if (status === 'entrega') return 'em_rota';
  if (status === 'entregue') return 'concluido';
  return 'recusado';
}

function normalizeBranchToLifecycleStatus(
  status: BranchOrderStatus
): AdminOrderLifecycleStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'aguardando_pix';
  if (status === 'preparo' || status === 'pix_recebido') return 'pix_recebido';
  if (status === 'entrega' || status === 'em_rota') return 'em_rota';
  if (status === 'concluido') return 'concluido';
  return 'recusado';
}

export default function App() {
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(() =>
    extractTrackedOrderIdFromUrl()
  );
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    extractTrackedOrderIdFromUrl() ? 'pedidos' : 'inicio'
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('Todos');
  const [homeSearch, setHomeSearch] = useState('');
  const [tabSearch, setTabSearch] = useState('');
  const [bannerIndex, setBannerIndex] = useState(1);
  const [fomeAgoraAtivo, setFomeAgoraAtivo] = useState(false);
  const [compactHeaderVisible, setCompactHeaderVisible] = useState(false);
  const lojasSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const atualizarHeaderCompacto = () => setCompactHeaderVisible(window.scrollY > 150);
    window.addEventListener('scroll', atualizarHeaderCompacto, { passive: true });
    atualizarHeaderCompacto();
    return () => window.removeEventListener('scroll', atualizarHeaderCompacto);
  }, []);

  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.NEIGHBORHOOD) || 'centro-balsas';
    } catch {
      return 'centro-balsas';
    }
  });
  const [hasChosenNeighborhood, setHasChosenNeighborhood] = useState(false);

  const [activeCouponId, setActiveCouponId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.COUPON) || null;
    } catch {
      return null;
    }
  });

  const [cart, setCart] = useState<CartState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CART);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { restaurantId: null, items: [] };
  });

  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return INITIAL_ORDERS;
  });

  const [stores, setStores] = useState<Restaurant[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STORES);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return RESTAURANTS;
  });

  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COUPONS_LIST);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return COUPONS.map((c) => ({ ...c, active: true, isPopup: true }));
  });

  const [commissionPct, setCommissionPct] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COMMISSION);
      if (saved) return Number(saved) || 10;
    } catch {
      // ignore
    }
    return 10;
  });

  const cidadesAtendidas = useCidadesAtendidas();
  const activeCities = useMemo(
    () => cidadesAtendidas.map((cidade) => `${cidade.nome} - ${cidade.uf}`),
    [cidadesAtendidas]
  );

  const [isAdminMode, setIsAdminMode] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [showSplash, setShowSplash] = useState(() => !extractTrackedOrderIdFromUrl());
  const [isCouponsPopupOpen, setIsCouponsPopupOpen] = useState(false);
  const [isNeighborhoodModalOpen, setIsNeighborhoodModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [openMenuRestaurantId, setOpenMenuRestaurantId] = useState<RestaurantId | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [couponBtnBouncing, setCouponBtnBouncing] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [customerAvatarId, setCustomerAvatarId] = useState('chef-laranja');
  const [isPartnerAuthOpen, setIsPartnerAuthOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    /^\/parceiros?$/i.test(window.location.pathname)
  );
  const [isPartnerStoreOwner, setIsPartnerStoreOwner] = useState(false);
  const [adminEntryConfig, setAdminEntryConfig] = useState<{
    role: 'master' | 'owner';
    storeId: string | null;
  }>({ role: 'master', storeId: null });

  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  };

  const upsertPartnerStoreIntoState = (storeData: PartnerStoreDoc) => {
    const cleanDigits = storeData.whatsapp.replace(/\D/g, '');
    const waDigits = cleanDigits.startsWith('55') ? cleanDigits : `55${cleanDigits}`;
    const parts = storeData.nome.trim().split(/\s+/);
    const displayPart1 = parts[0] || storeData.nome;
    const displayPart2 = parts.slice(1).join(' ') || 'Parceiro';

    setStores((prev) => {
      const exists = prev.some((s) => s.id === storeData.ownerId);
      if (exists) {
        return prev.map((s) =>
          s.id === storeData.ownerId
            ? {
                ...s,
                name: storeData.nome,
                displayPart1,
                displayPart2,
                whatsappNumber: waDigits,
                isOpen: storeData.aberta,
              }
            : s
        );
      }
      const created: Restaurant = {
        id: storeData.ownerId,
        name: storeData.nome,
        displayPart1,
        displayPart2,
        subtitle: 'Parceiro Saborô',
        city: 'Balsas - MA',
        category: 'Restaurantes',
        icon: '🍽️',
        rating: 5.0,
        deliveryFee: 0,
        eta: '25-35 min',
        promoBadge: 'Nova Loja',
        cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
        ownerName: storeData.email.split('@')[0] || 'Parceiro',
        whatsappNumber: waDigits,
        whatsappDisplay: storeData.whatsapp,
        isOpen: storeData.aberta,
        revenue: 0,
        liveOrders: [],
        menu: [
          {
            id: `item-${storeData.ownerId.slice(0, 6)}`,
            name: `Especial ${displayPart1}`,
            description: 'Prato destaque cadastrado pelo restaurante parceiro',
            price: 29.9,
            available: true,
          },
        ],
      };
      return [created, ...prev];
    });
  };

  useEffect(() => {
    const unsubscribe = subscribeAuthState((user) => {
      setAuthUser(user);
      if (!user) {
        setIsPartnerStoreOwner(false);
        return;
      }
      if (!isVerifiedAdminUser(user)) {
        void getPartnerStoreByUid(user.uid)
          .then((storeDoc) => {
            if (storeDoc) {
              setIsPartnerStoreOwner(true);
              upsertPartnerStoreIntoState(storeDoc);
            } else {
              setIsPartnerStoreOwner(false);
            }
          })
          .catch(() => {
            setIsPartnerStoreOwner(false);
          });
      } else {
        setIsPartnerStoreOwner(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setTrackedOrderId(extractTrackedOrderIdFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!authUser) return;
    if (!authUser.emailVerified && !isPartnerStoreOwner) return;
    const unsubscribe = subscribeOrdersForUser(
      authUser,
      (remoteOrders) => {
      if (remoteOrders.length === 0) return;

      setStores((prev) =>
        prev.map((store) => {
          const storeRemoteOrders = remoteOrders.filter(
            (ro) => ro.restaurantId === store.id
          );
          if (storeRemoteOrders.length === 0) return store;

          const existingById = new Map(
            store.liveOrders.map((lo) => [lo.id.replace(/^#/, '').toLowerCase(), lo])
          );
          storeRemoteOrders.forEach((ro) => {
            existingById.set(ro.id.replace(/^#/, '').toLowerCase(), {
              id: `#${ro.codigo.replace(/^#/, '')}`,
              customer: ro.clienteNome,
              phone: ro.clienteTelefone,
              address: ro.endereco,
              items: ro.resumoItens,
              total: ro.total,
              payment: ro.formaPagamento,
              status: ro.status,
              horario: ro.horario,
              restaurantId: ro.restaurantId,
              lojaNome: ro.lojaNome,
            });
          });
          return { ...store, liveOrders: Array.from(existingById.values()) };
        })
      );

      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id.replace(/^#/, '').toLowerCase(), o]));
        remoteOrders.forEach((ro) => {
          const key = ro.id.replace(/^#/, '').toLowerCase();
          const mappedStatus = mapBranchToCustomerStatus(ro.status);
          const existingOrder = map.get(key);
          if (existingOrder) {
            map.set(key, { ...existingOrder, status: mappedStatus });
          } else {
            map.set(key, {
              id: ro.codigo.replace(/^#/, ''),
              restaurantId: ro.restaurantId,
              restaurantName: ro.lojaNome,
              items: [
                {
                  id: `remote-${ro.id}`,
                  name: ro.resumoItens,
                  description: '',
                  price: ro.total,
                  qty: 1,
                },
              ],
              subtotal: ro.total,
              discount: 0,
              deliveryFee: 0,
              total: ro.total,
              neighborhood: '',
              address: ro.endereco,
              customerName: ro.clienteNome,
              customerPhone: ro.clienteTelefone,
              paymentLabel: ro.formaPagamento,
              whatsappMessage: '',
              whatsappUrl: 'https://wa.me/',
              createdAt: ro.horario,
              status: mappedStatus,
            });
          }
        });
        return Array.from(map.values());
      });
    },
      isPartnerStoreOwner
    );
    return () => unsubscribe();
  }, [authUser, isPartnerStoreOwner]);

  const handlePartnerLoginSuccess = (
    user: User,
    storeData: PartnerStoreDoc | null
  ) => {
    if (storeData) {
      setIsPartnerStoreOwner(true);
      upsertPartnerStoreIntoState(storeData);
    }
    setAdminEntryConfig({
      role: 'owner',
      storeId: storeData?.ownerId || user.uid,
    });
    showToast(`Bem-vindo ao painel, ${storeData?.nome || user.email || 'Parceiro'}!`);
  };

  const handleGoogleSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      showToast(`Conectado como ${user.email || user.displayName || 'Google'}`);
    } catch {
      showToast('Não foi possível conectar a conta Google agora.');
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOutFirebase();
      showToast('Conta Google desconectada.');
    } catch {
      showToast('Erro ao desconectar conta.');
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders]);

  useEffect(() => {
    try {
      if (activeCouponId) localStorage.setItem(STORAGE_KEYS.COUPON, activeCouponId);
      else localStorage.removeItem(STORAGE_KEYS.COUPON);
    } catch {
      // ignore
    }
  }, [activeCouponId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NEIGHBORHOOD, selectedNeighborhoodId);
    } catch {
      // ignore
    }
  }, [selectedNeighborhoodId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(stores));
    } catch {
      // ignore
    }
  }, [stores]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COUPONS_LIST, JSON.stringify(coupons));
    } catch {
      // ignore
    }
  }, [coupons]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COMMISSION, String(commissionPct));
    } catch {
      // ignore
    }
  }, [commissionPct]);

  // Carrossel automático de banners promocionais
  useEffect(() => {
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % PROMO_BANNERS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  const currentNeighborhood = useMemo(
    () => NEIGHBORHOODS.find((n) => n.id === selectedNeighborhoodId) || NEIGHBORHOODS[0],
    [selectedNeighborhoodId]
  );

  const activeCoupon = useMemo(
    () => coupons.find((c) => c.id === activeCouponId && c.active !== false) || null,
    [activeCouponId, coupons]
  );

  const activeMenuRestaurant = useMemo(
    () => stores.find((r) => r.id === openMenuRestaurantId) || null,
    [stores, openMenuRestaurantId]
  );

  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const activeOrdersCount = orders.filter((o) => o.status !== 'entregue').length;
  const cartQty = cart.items.reduce((sum, i) => sum + i.qty, 0);
  const cartSubtotal = cart.items.reduce((sum, i) => sum + i.price * i.qty, 0);

  const filteredHomeRestaurants = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    return stores.filter((r) => {
      const catMatch = selectedCategory === 'Todos' || r.category === selectedCategory;
      if (!catMatch) return false;
      if (fomeAgoraAtivo) {
        const tempoMaximo = getEtaMaxMinutes(r.eta);
        if (!r.isOpen || tempoMaximo === null || tempoMaximo > 20) return false;
      }
      if (!q) return true;
      const inStore =
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const inMenu = r.menu.some(
        (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
      );
      return inStore || inMenu;
    });
  }, [stores, selectedCategory, homeSearch, fomeAgoraAtivo]);

  const ofertasEntregaGratis = useMemo(() => {
    // Sem confirmação do bairro, a taxa adicional é desconhecida:
    // não anunciamos entrega grátis até o cliente selecionar a região.
    if (!hasChosenNeighborhood) return [];

    return stores
      .filter(
        (store) =>
          store.city === currentNeighborhood.cityState &&
          store.isOpen &&
          Math.round(getEffectiveDeliveryFee(store, currentNeighborhood) * 100) === 0
      )
      .flatMap((store) =>
        store.menu
          .filter((item) => item.available)
          .slice(0, 2)
          .map((item) => ({
            id: `${store.id}-${item.id}`,
            lojaId: store.id,
            titulo: item.name,
            precoPromo: formatBRL(item.price),
            tempo: store.eta,
            entregaGratis: true,
            destaque: Boolean(item.tag),
            imagemUrl: item.imageUrl || '',
          }))
      );
  }, [stores, currentNeighborhood, hasChosenNeighborhood]);

  const searchTabResults = useMemo(() => {
    const q = tabSearch.trim().toLowerCase();
    return stores.filter((r) => {
      if (!q) return true;
      if (q === 'grátis' || q === 'gratis') return hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(r, currentNeighborhood) * 100) === 0;
      const inStore =
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const inMenu = r.menu.some(
        (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
      );
      return inStore || inMenu;
    });
  }, [stores, tabSearch, currentNeighborhood, hasChosenNeighborhood]);

  const handleAddItemToCart = (restaurant: Restaurant, item: MenuItem, replaceCart = false) => {
    setCart((prev) => {
      const baseItems = replaceCart || prev.restaurantId !== restaurant.id ? [] : prev.items;
      const existing = baseItems.find((i) => i.id === item.id);
      const nextItems = existing
        ? baseItems.map((i) => (i.id === item.id ? { ...i, qty: i.qty + 1 } : i))
        : [
            ...baseItems,
            {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              qty: 1,
            },
          ];
      return { restaurantId: restaurant.id, items: nextItems };
    });
    showToast(`${item.name} adicionado à sacola!`);
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    setCart((prev) => {
      const nextItems = prev.items
        .map((i) => (i.id === itemId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0);
      return {
        restaurantId: nextItems.length > 0 ? prev.restaurantId : null,
        items: nextItems,
      };
    });
  };

  const handleCenterCouponsClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    spawnCouponBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
    setCouponBtnBouncing(true);
    window.setTimeout(() => setCouponBtnBouncing(false), 500);
    setIsCouponsPopupOpen(true);
  };

  const handleActivateCoupon = (couponId: string, clientX?: number, clientY?: number) => {
    const found = coupons.find((c) => c.id === couponId);
    if (!found) return;
    if (activeCouponId === couponId) {
      setActiveCouponId(null);
      showToast(`Cupom ${found.code} desativado.`);
      return;
    }
    setActiveCouponId(couponId);
    if (clientX && clientY) spawnCouponBurst(clientX, clientY);
    showToast(`Cupom ${found.code} ativado (${found.discountLabel} ${found.discountSuffix})!`);
  };

  const handleAddMasterPopupCoupon = (code: string, store: string, offText: string) => {
    const isPercent = offText.includes('%');
    const numericMatch = offText.match(/\d+/);
    const numValue = numericMatch ? parseInt(numericMatch[0], 10) : 15;
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const newCoupon: Coupon = {
      id: `mc-${Date.now()}`,
      code,
      restaurantId: 'all',
      storeTitle: store,
      storeSub: 'Balsas & Riachão',
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: 'promoção master',
      description: `Cupom oficial ${code} publicado pelo Master Admin para ${store}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder: 0,
      leftBg: '#141414',
      accentText: 'text-amber-400',
      emoji: '🎟️',
      active: true,
      isPopup: true,
    };
    setCoupons((prev) => [newCoupon, ...prev]);
    showToast(`Cupom ${code} publicado no Pop-up do app!`);
  };

  const handleAddStoreCoupon = (store: Restaurant, code: string, offText: string) => {
    const isPercent = offText.includes('%');
    const numericMatch = offText.match(/\d+/);
    const numValue = numericMatch ? parseInt(numericMatch[0], 10) : 15;
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const newCoupon: Coupon = {
      id: `sc-${Date.now()}`,
      code,
      restaurantId: store.id,
      storeTitle: store.name,
      storeSub: store.city.split(' - ')[0] || store.city,
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: `exclusivo ${store.displayPart1}`,
      description: `Cupom exclusivo ${code} válido apenas em ${store.name}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder: 0,
      leftBg: '#1F2937',
      accentText: 'text-amber-400',
      emoji: store.icon || '🎟️',
      active: true,
      isPopup: false,
    };
    setCoupons((prev) => [newCoupon, ...prev]);
    showToast(`Cupom ${code} criado para ${store.name}!`);
  };

  const handleToggleCouponActive = (couponId: string) => {
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, active: c.active === false } : c))
    );
  };

  const handleCopyText = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(message);
    } catch {
      showToast(message);
    }
  };

  const handleOrderConfirmed = (newOrder: OrderRecord) => {
    const horarioAtual = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const resumoItens = newOrder.items.map((it) => `${it.qty}x ${it.name}`).join(', ');
    const fullAddress = `${newOrder.address} (${newOrder.neighborhood})`;

    setOrders((prev) => [newOrder, ...prev]);
    setStores((prev) =>
      prev.map((s) =>
        s.id === newOrder.restaurantId
          ? {
              ...s,
              revenue: s.revenue + newOrder.total,
              liveOrders: [
                {
                  id: `#${newOrder.id}`,
                  customer: newOrder.customerName,
                  phone: `55${newOrder.customerPhone.replace(/\D/g, '')}`,
                  address: fullAddress,
                  items: resumoItens,
                  total: newOrder.total,
                  payment: newOrder.paymentLabel,
                  status: 'aguardando_pix',
                  horario: horarioAtual,
                  restaurantId: newOrder.restaurantId,
                  lojaNome: newOrder.restaurantName,
                },
                ...s.liveOrders,
              ],
            }
          : s
      )
    );
    setCart({ restaurantId: null, items: [] });

    const lojaWhatsapp =
      stores.find((s) => s.id === newOrder.restaurantId)?.whatsappNumber || '';

    void createFirestoreOrder({
      id: newOrder.id,
      restaurantId: newOrder.restaurantId,
      lojaNome: newOrder.restaurantName,
      lojaWhatsapp,
      clienteNome: newOrder.customerName,
      clienteTelefone: newOrder.customerPhone,
      endereco: fullAddress,
      resumoItens,
      formaPagamento: newOrder.paymentLabel,
      total: newOrder.total,
      horario: horarioAtual,
    }).catch((err) => {
      console.error('Erro ao gravar pedido no Firestore:', err);
    });
  };

  const handleSyncCustomerOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
  };

  const advanceOrderStatus = (orderId: string) => {
    const flow: OrderStatus[] = ['recebido', 'preparo', 'entrega', 'entregue'];
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId || o.status === 'recusado') return o;
        const idx = flow.indexOf(o.status);
        const nextStatus = flow[Math.min(flow.length - 1, idx + 1)];
        return { ...o, status: nextStatus };
      })
    );
  };

  const trackedLocalFallback = useMemo<TrackOrderViewData | null>(() => {
    if (!trackedOrderId) return null;
    const normalized = trackedOrderId.replace(/^#/, '').toLowerCase();

    const localOrder = orders.find(
      (o) => o.id.replace(/^#/, '').toLowerCase() === normalized
    );
    if (localOrder) {
      const storeMatch = stores.find((s) => s.id === localOrder.restaurantId);
      return {
        id: localOrder.id.replace(/^#/, ''),
        codigo: localOrder.id.replace(/^#/, ''),
        lojaNome: localOrder.restaurantName,
        lojaWhatsapp: storeMatch?.whatsappNumber,
        clienteNome: localOrder.customerName,
        resumoItens: localOrder.items.map((it) => `${it.qty}x ${it.name}`).join(', '),
        endereco: `${localOrder.address} · ${localOrder.neighborhood}`,
        total: localOrder.total,
        status: mapCustomerToLifecycleStatus(localOrder.status),
      };
    }

    for (const store of stores) {
      const live = store.liveOrders.find(
        (lo) => lo.id.replace(/^#/, '').toLowerCase() === normalized
      );
      if (live) {
        return {
          id: live.id.replace(/^#/, ''),
          codigo: live.id.replace(/^#/, ''),
          lojaNome: store.name,
          lojaWhatsapp: store.whatsappNumber,
          clienteNome: live.customer,
          resumoItens: live.items,
          endereco: live.address,
          total: live.total,
          status: normalizeBranchToLifecycleStatus(live.status),
        };
      }
    }

    return null;
  }, [trackedOrderId, orders, stores]);

  const handleOpenTrackOrder = (orderId: string) => {
    const cleanId = orderId.replace(/^#/, '').trim();
    setTrackedOrderId(cleanId);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${encodeURIComponent(cleanId)}`);
    }
  };

  const handleClearTracking = (goHome = false) => {
    setTrackedOrderId(null);
    if (
      typeof window !== 'undefined' &&
      /^\/SB-\d{4}\/?$/i.test(window.location.pathname)
    ) {
      window.history.replaceState({}, '', '/');
    }
    if (goHome) setActiveTab('inicio');
  };

  return (
    <>
      <OfflineIndicator />

      {/* Toast Flutuante Global */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-gray-900/95 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-extrabold shrink-0">
            ✓
          </span>
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {isPartnerAuthOpen ? (
        <PainelRestauranteProtegido
          onLoginSuccess={handlePartnerLoginSuccess}
          onCancel={() => {
            setIsPartnerAuthOpen(false);
            if (
              typeof window !== 'undefined' &&
              /^\/parceiros?$/i.test(window.location.pathname)
            ) {
              window.history.replaceState({}, '', '/');
            }
          }}
        >
          {({ usuario, sair }) => (
            <PainelRestaurante
              user={usuario}
              onLogout={sair}
              stores={stores}
              setStores={setStores}
              coupons={coupons}
              onAddStoreCoupon={handleAddStoreCoupon}
              onToggleCouponActive={handleToggleCouponActive}
              onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
              onExitToClient={() => {
                setIsPartnerAuthOpen(false);
                if (
                  typeof window !== 'undefined' &&
                  /^\/parceiros?$/i.test(window.location.pathname)
                ) {
                  window.history.replaceState({}, '', '/');
                }
              }}
              onToast={showToast}
            />
          )}
        </PainelRestauranteProtegido>
      ) : isAdminMode ? (
        <AdminMasterPanel
          stores={stores}
          setStores={setStores}
          coupons={coupons}
          onAddPopupCoupon={handleAddMasterPopupCoupon}
          onToggleCouponActive={handleToggleCouponActive}
          onAddStoreCoupon={handleAddStoreCoupon}
          onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
          commissionPct={commissionPct}
          setCommissionPct={setCommissionPct}
          activeCities={activeCities}
          authUser={authUser}
          onSignInGoogle={() => void handleGoogleSignIn()}
          onSignOutGoogle={() => void handleGoogleSignOut()}
          onOpenPartnerAuth={() => {
            setIsAdminMode(false);
            setIsPartnerAuthOpen(true);
          }}
          initialRole={adminEntryConfig.role}
          initialStoreId={adminEntryConfig.storeId}
          onExitAdmin={() => setIsAdminMode(false)}
          onToast={showToast}
        />
      ) : trackedOrderId ? (
        <TrackOrderPage
          orderId={trackedOrderId}
          localFallback={trackedLocalFallback}
          onBackToApp={() => handleClearTracking(true)}
        />
      ) : (
        <div className="saboro-app min-h-dvh bg-[var(--saboro-bg)] text-[var(--saboro-text)] flex flex-col">

      {/* Cabeçalho principal Saborô */}
      {activeTab === 'inicio' && (
        <div className="sticky top-0 z-30 w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl mx-auto pt-[env(safe-area-inset-top)]">
          <HeaderSaboro
            nomeUsuario={authUser?.displayName?.trim().split(/\\s+/)[0] || 'Olá'}
            cidadeAtual={currentNeighborhood.cityState}
            cidadesDisponiveis={activeCities}
            notificacoesNaoLidas={unreadNotifCount}
            onTrocarCidade={(cidade) => {
              const bairroDaCidade = NEIGHBORHOODS.find((bairro) => bairro.cityState === cidade);
              if (bairroDaCidade) {
                setSelectedNeighborhoodId(bairroDaCidade.id);
                setHasChosenNeighborhood(true);
                showToast(`Entrega definida para ${bairroDaCidade.label}`);
              } else {
                setIsNeighborhoodModalOpen(true);
              }
            }}
            onAbrirClube={() => setActiveTab('cupons')}
            onAbrirNotificacoes={() => setIsNotificationsOpen(true)}
          />
        </div>
      )}
      {activeTab === 'inicio' && compactHeaderVisible && (
        <div className="fixed inset-x-0 top-0 z-[55] flex items-center justify-between bg-[var(--saboro-red)] px-4 pb-2 pt-[calc(env(safe-area-inset-top)+8px)] text-white shadow-md">
          <button type="button" onClick={() => setIsNeighborhoodModalOpen(true)} aria-label={`Alterar local de entrega: ${currentNeighborhood.cityState}`} className="flex min-w-0 items-center gap-1 text-sm font-extrabold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <span className="truncate">📍 {currentNeighborhood.cityState}</span>
          </button>
          <button type="button" onClick={() => setIsNotificationsOpen(true)} aria-label={unreadNotifCount > 0 ? `Notificações, ${unreadNotifCount} não lidas` : 'Notificações'} className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
            {unreadNotifCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--saboro-yellow)] px-1 text-[9px] font-black text-[#241B19]">{unreadNotifCount > 99 ? '99+' : unreadNotifCount}</span>}
          </button>
        </div>
      )}

      {/* Área Principal de Conteúdo */}
      <main className="flex-1 w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl mx-auto pb-[calc(245px+env(safe-area-inset-bottom,0px))]">
        {/* ======================== TELA 1: INÍCIO ======================== */}
        {activeTab === 'inicio' && (
          <div>
            {/* Banner de Cupom Ativo */}
            {activeCoupon && (
              <div className="mx-4 mt-2 mb-1 bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-3.5 py-2.5 rounded-2xl shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center text-sm shrink-0">
                    🎟️
                  </span>
                  <div className="truncate">
                    <p className="text-[11px] font-semibold text-emerald-100 leading-tight">
                      Cupom Ativo no App
                    </p>
                    <p className="text-xs font-extrabold truncate">
                      {activeCoupon.storeTitle} • {activeCoupon.discountLabel}{' '}
                      {activeCoupon.discountSuffix}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('cupons')}
                    className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-700 text-[11px] font-extrabold active:scale-95 transition"
                  >
                    Ver
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCouponId(null);
                      showToast('Cupom removido.');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 text-white text-[11px] font-bold active:scale-95 transition"
                  >
                    Sair
                  </button>
                </div>
              </div>
            )}

            {/* Barra de Pesquisa */}
            <div className="relative z-40 -mt-6 px-4">
              <div className="relative flex items-center bg-[var(--saboro-surface)] rounded-full shadow-md border border-[var(--saboro-border)] px-4 py-3 focus-within:ring-2 focus-within:ring-[#D92027]/30 transition">
                <svg className="w-5 h-5 text-gray-700 mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="text"
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  placeholder="Qual comida ou restaurante você procura?"
                  className="w-full bg-transparent text-sm text-gray-800 placeholder-gray-500 focus:outline-none font-medium"
                />
                {homeSearch && (
                  <button
                    type="button"
                    onClick={() => setHomeSearch('')}
                    aria-label="Limpar busca"
                    className="text-xs font-bold text-gray-500 hover:text-gray-800 px-2 py-1"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Carrossel horizontal de categorias */}
            <div className="px-4 mt-4">
              <CategoriasCarousel
                categoriaAtiva={selectedCategory}
                onSelecionarCategoria={setSelectedCategory}
              />
            </div>

            <div className="mt-5 px-4">
              <BannerCarrossel3
                cidadeFiltro={currentNeighborhood.cityState}
                onSelecionarLoja={(lojaId) => {
                  if (stores.some((store) => store.id === lojaId)) {
                    setOpenMenuRestaurantId(lojaId);
                  } else {
                    showToast('Este restaurante ainda não está disponível no cardápio.');
                  }
                }}
              />
            </div>

            <div className="px-4 mt-3">
              <VitrineEntregaGratis
                itens={ofertasEntregaGratis}
                emptyMessage={hasChosenNeighborhood ? 'Nenhum item com entrega grátis neste bairro.' : 'Selecione seu bairro para consultar a entrega grátis.'}
                onSelecionarItem={(item) => {
                  const lojaExiste = stores.some((store) => store.id === item.lojaId);
                  if (lojaExiste) {
                    setOpenMenuRestaurantId(item.lojaId);
                  } else {
                    showToast('Esta loja não está disponível no momento.');
                  }
                }}
                onVerMais={() => {
                  setTabSearch('Grátis');
                  setActiveTab('buscar');
                }}
              />
            </div>

            {/* Ofertas do dia */}
            <div className="px-4 mt-5">
              <h2 className="mb-3 px-1 text-[17px] font-extrabold tracking-tight text-[var(--saboro-text)]">Ofertas do dia</h2>
              <div className="relative overflow-hidden rounded-3xl shadow-md bg-white">
                <div
                  className="flex transition-transform duration-500 ease-out"
                  style={{ transform: `translateX(-${bannerIndex * 100}%)` }}
                >
                  {PROMO_BANNERS.map((banner) => (
                    <button
                      key={banner.id}
                      type="button"
                      onClick={() => setOpenMenuRestaurantId(banner.restaurantId)}
                      className={`w-full shrink-0 bg-gradient-to-r ${banner.gradient} p-5 md:px-8 md:py-6 text-white flex items-center justify-between text-left cursor-pointer`}
                    >
                      <div className="max-w-[68%]">
                        <span
                          className={`inline-block ${banner.badgeClass} text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1.5`}
                        >
                          {banner.badge}
                        </span>
                        <h3 className="text-lg md:text-2xl font-extrabold leading-tight text-balance">
                          {banner.title}
                        </h3>
                        <p className={`text-xs md:text-sm mt-1 ${banner.subtitleClass}`}>
                          {banner.subtitle}
                        </p>
                      </div>
                      <div className="text-5xl md:text-6xl drop-shadow-md shrink-0 select-none">
                        {banner.graphic === 'scooter' && '🛵'}
                        {banner.graphic === 'burger' && '🍔'}
                        {banner.graphic === 'pizza' && '🍕'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Indicadores */}
              <div className="flex items-center justify-center gap-2 mt-2.5">
                {PROMO_BANNERS.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBannerIndex(idx)}
                    aria-label={`Banner ${idx + 1}`}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      bannerIndex === idx ? 'w-5 bg-[#D92027]' : 'w-2 bg-gray-300'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Seção: Lojas */}
            <div ref={lojasSectionRef} className="px-4 mt-5 scroll-mt-4">
              {fomeAgoraAtivo && (
                <div className="flex items-center justify-between gap-2 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2 mb-2">
                  <span className="text-xs font-extrabold text-[#EA580C]">
                    ⚡ Mostrando lojas abertas com entrega em até 20 min
                  </span>
                  <button
                    type="button"
                    onClick={() => setFomeAgoraAtivo(false)}
                    className="shrink-0 text-[11px] font-bold text-gray-500 underline"
                  >
                    Limpar
                  </button>
                </div>
              )}
              <ListaLojasSaboro
                lojas={filteredHomeRestaurants.map((rest) => {
                  const cupom = coupons.find(
                    (item) =>
                      item.active !== false &&
                      (item.restaurantId === rest.id || item.restaurantId === 'all')
                  );
                  return {
                    id: rest.id,
                    nome: rest.name,
                    nota: rest.rating,
                    logoUrl: rest.logoUrl,
                    seloVerificado: rest.seloVerificado,
                    seloAte: rest.seloAte,
                    seloQualidade: rest.seloQualidade,
                    emDestaque: rest.emDestaque,
                    tempo: rest.eta,
                    aberta: rest.isOpen,
                    entregaGratis: hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0,
                    taxaEntrega: hasChosenNeighborhood
                      ? formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood))
                      : 'Selecione bairro',
                    cupomTexto: cupom ? (cupom.discountLabel + ' ' + cupom.discountSuffix).trim() : undefined,
                    icone: rest.icon,
                    corFundo: rest.cardGradient,
                  };
                })}
                onAbrirLoja={(loja) => setOpenMenuRestaurantId(loja.id)}
              />
            </div>
          </div>
        )}

        {/* ======================== TELA 2: BUSCAR ======================== */}
        {activeTab === 'buscar' && (
          <div className="px-4 pt-4">
            <h1 className="text-2xl font-extrabold text-gray-950 mb-3">Buscar no Saborô.</h1>

            <div className="relative flex items-center bg-[#EAECEF] rounded-full px-4 py-3 mb-4">
              <svg className="w-5 h-5 text-gray-700 mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={tabSearch}
                onChange={(e) => setTabSearch(e.target.value)}
                placeholder="Digite prato, pizza, lanche ou loja..."
                className="w-full bg-transparent text-sm text-gray-800 placeholder-gray-500 focus:outline-none font-medium"
              />
              {tabSearch && (
                <button
                  type="button"
                  onClick={() => setTabSearch('')}
                  className="text-xs font-bold text-gray-500 hover:text-gray-900 px-2"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mb-5">
              {[
                { label: '🍔 Hambúrguer', query: 'Burger' },
                { label: '🍕 Pizza', query: 'Pizza' },
                { label: '🥤 Açaí', query: 'Açaí' },
                { label: '🥩 Picanha', query: 'Picanha' },
                { label: '🛵 Entrega Grátis', query: 'Grátis' },
              ].map((tag) => (
                <button
                  key={tag.query}
                  type="button"
                  onClick={() => setTabSearch(tag.query)}
                  className="px-3.5 py-2 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:border-[#D92027] hover:text-[#D92027] transition"
                >
                  {tag.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchTabResults.map((rest) => (
                <button
                  key={rest.id}
                  type="button"
                  onClick={() => setOpenMenuRestaurantId(rest.id)}
                  className={`bg-white rounded-2xl p-4 shadow-xs border border-gray-100 flex items-center justify-between gap-3 text-left hover:border-[#D92027]/40 active:scale-[0.99] transition ${
                    !rest.isOpen ? 'opacity-75' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-gray-950 truncate">{rest.name}</h3>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          rest.isOpen
                            ? 'bg-red-50 text-[#D92027]'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {rest.isOpen ? rest.promoBadge : 'Fechada'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 truncate">
                      {rest.category} · {rest.city}
                    </p>
                    <p className="text-xs font-bold text-gray-700 mt-1.5 tabular-nums">
                      <span className="text-amber-500">★</span> {rest.rating.toFixed(1)} ·{' '}
                      {rest.eta} ·{' '}
                      <span className={hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'text-[var(--saboro-green)]' : ''}>
                        {hasChosenNeighborhood
                          ? (Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'Grátis' : formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood)))
                          : 'Selecione bairro'}
                      </span>
                    </p>
                  </div>
                  <span className="text-gray-400 font-extrabold text-sm shrink-0">&gt;</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ======================== TELA 3: CUPONS ======================== */}
        {activeTab === 'cupons' && (
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between mb-1">
              <h1 className="text-2xl font-extrabold text-gray-950">Cupons Ativos</h1>
              <span className="px-3 py-1 rounded-full bg-red-50 text-[#D92027] text-xs font-extrabold tabular-nums">
                {coupons.filter((c) => c.active !== false).length} disponíveis
              </span>
            </div>
            <p className="text-xs text-gray-500 font-medium mb-4">
              Ative um cupom abaixo para aplicar o desconto automaticamente na sua sacola
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {coupons
                .filter((c) => c.active !== false)
                .map((coupon) => {
                const isActive = activeCouponId === coupon.id;
                return (
                  <div
                    key={coupon.id}
                    className={`bg-white rounded-3xl overflow-hidden shadow-sm border-2 transition ${
                      isActive ? 'border-emerald-500' : 'border-gray-100'
                    }`}
                  >
                    <div className="h-24 flex relative">
                      <div
                        className="w-[46%] text-white p-3 flex flex-col items-center justify-center text-center"
                        style={{ backgroundColor: coupon.leftBg }}
                      >
                        <span className="text-xl leading-none mb-0.5">{coupon.emoji}</span>
                        <p className="text-xs font-extrabold leading-tight">{coupon.storeTitle}</p>
                        <p className="text-[10px] text-gray-300 font-semibold mt-0.5">
                          {coupon.storeSub}
                        </p>
                      </div>
                      <div className="w-[10px] bg-[#D92027] ticket-dots-line shrink-0" />
                      <div className="flex-1 bg-[#D92027] text-white p-3 flex flex-col items-center justify-center text-center">
                        <p className="text-2xl font-extrabold leading-none tabular-nums">
                          {coupon.discountLabel}{' '}
                          <span className="text-xs">{coupon.discountSuffix}</span>
                        </p>
                        <span className="mt-1.5 bg-[#FACC15] text-gray-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {coupon.conditionLabel}
                        </span>
                      </div>
                    </div>

                    <div className="p-4">
                      <p className="text-xs text-gray-600 leading-relaxed">{coupon.description}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(coupon.code, `Código ${coupon.code} copiado!`)
                          }
                          className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-extrabold text-gray-800 transition"
                        >
                          Código: {coupon.code}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleActivateCoupon(coupon.id, e.clientX, e.clientY)}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                            isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#D92027] hover:bg-[#B91C1C] text-white'
                          }`}
                        >
                          {isActive ? '✓ Ativo' : 'Ativar Cupom'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================== TELA 4: PEDIDOS ======================== */}
        {activeTab === 'pedidos' && (
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between mb-1">
              <h1 className="text-2xl font-extrabold text-gray-950">Meus Pedidos</h1>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(true)}
                className="px-3.5 py-2 rounded-full bg-[#D92027] text-white text-xs font-extrabold shadow-sm active:scale-95 transition tabular-nums"
              >
                🛍️ Abrir Sacola ({cartQty})
              </button>
            </div>
            <p className="text-xs text-gray-500 font-medium mb-4">
              Acompanhe seus pedidos enviados pelo WhatsApp em tempo real
            </p>

            {orders.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center border border-gray-100">
                <p className="text-sm font-extrabold text-gray-900">Nenhum pedido ainda</p>
                <p className="text-xs text-gray-500 mt-1">
                  Escolha um restaurante na aba Início para fazer seu primeiro pedido.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {orders.map((order) => {
                  const statusLabels: Record<OrderStatus, string> = {
                    recebido: 'Pedido recebido',
                    preparo: 'PIX Confirmado • Em preparo',
                    entrega: 'Saiu para entrega',
                    entregue: 'Pedido entregue',
                    recusado: 'Pedido recusado',
                  };
                  const steps: OrderStatus[] = ['recebido', 'preparo', 'entrega', 'entregue'];
                  const isRefused = order.status === 'recusado';
                  const currentStepIdx = isRefused ? -1 : steps.indexOf(order.status);

                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-3xl p-4 shadow-sm border border-gray-100"
                    >
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100">
                        <div>
                          <p className="text-sm font-extrabold text-gray-950">
                            {order.restaurantName}
                          </p>
                          <p className="text-[11px] text-gray-500 font-medium tabular-nums">
                            Pedido #{order.id} · {order.createdAt}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                            isRefused
                              ? 'bg-red-100 text-red-700'
                              : order.status === 'entregue'
                                ? 'bg-gray-100 text-gray-700'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {statusLabels[order.status]}
                        </span>
                      </div>

                      {/* Barra de Progresso */}
                      {!isRefused && (
                        <div className="grid grid-cols-4 gap-1.5 my-3">
                          {steps.map((step, i) => (
                            <div
                              key={step}
                              className={`h-1.5 rounded-full transition-colors ${
                                i <= currentStepIdx ? 'bg-[#D92027]' : 'bg-gray-200'
                              }`}
                            />
                          ))}
                        </div>
                      )}

                      <div className="space-y-1 text-xs text-gray-700">
                        {order.items.map((it) => (
                          <p key={it.id} className="font-semibold tabular-nums">
                            {it.qty}x {it.name}
                          </p>
                        ))}
                      </div>

                      <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-xs tabular-nums">
                          <span className="text-gray-500">Total: </span>
                          <span className="font-extrabold text-gray-950">
                            {formatBRL(order.total)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleOpenTrackOrder(order.id)}
                            className="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#EA580C] text-[11px] font-extrabold transition"
                          >
                            📍 Acompanhar
                          </button>
                          {order.status !== 'entregue' && order.status !== 'recusado' && (
                            <button
                              type="button"
                              onClick={() => advanceOrderStatus(order.id)}
                              className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-extrabold transition"
                            >
                              Atualizar status
                            </button>
                          )}
                          <a
                            href={order.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-[11px] font-extrabold"
                          >
                            WhatsApp
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================== TELA 5: PERFIL ======================== */}
        {activeTab === 'perfil' && (
          <div className="px-4 pt-4">
            <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
              <AvatarBadge avatarId={customerAvatarId} size="lg" />
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold text-gray-900 truncate">
                  {authUser?.displayName || authUser?.email?.split('@')[0] || 'Cliente Saborô'}
                </h1>
                <p className="text-xs text-gray-500 font-medium">
                  {currentNeighborhood.cityState} · {currentNeighborhood.label}
                </p>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                  Cliente Saborô
                </span>
              </div>
            </div>

            <div className="mt-4">
              <SeletorAvatarPerfil
                userId={authUser?.uid}
                avatarAtual={customerAvatarId}
                onSalvar={setCustomerAvatarId}
                onErro={showToast}
              />
            </div>

            <div className="mt-4 bg-white rounded-3xl overflow-hidden shadow-sm border border-gray-100 divide-y divide-gray-100">
              <button
                type="button"
                onClick={() => setIsNeighborhoodModalOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">📍</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900">Endereços de entrega</p>
                    <p className="text-xs text-gray-500">
                      Bairro atual: {currentNeighborhood.label}
                    </p>
                  </div>
                </div>
                <span className="text-gray-400 font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCouponsPopupOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">🎟️</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900">Abrir Pop-up de Cupons</p>
                    <p className="text-xs text-gray-500">Visualizar promoções relâmpago</p>
                  </div>
                </div>
                <span className="text-gray-400 font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pedidos')}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">🧾</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900">Histórico de pedidos</p>
                    <p className="text-xs text-gray-500 tabular-nums">
                      {orders.length} pedido(s) registrados
                    </p>
                  </div>
                </div>
                <span className="text-gray-400 font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSplash(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">✨</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900">Tela de abertura (Splash)</p>
                    <p className="text-xs text-gray-500">Reproduzir animação inicial do Saborô.</p>
                  </div>
                </div>
                <span className="text-gray-400 font-bold">&gt;</span>
              </button>

              <PWAInstallMenuRow onToast={showToast} />

              <button
                type="button"
                onClick={() =>
                  authUser ? void handleGoogleSignOut() : void handleGoogleSignIn()
                }
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">☁️</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      {authUser ? 'Conta Google Conectada' : 'Conectar Conta Google'}
                    </p>
                    <p className="text-xs text-gray-500 truncate max-w-[220px]">
                      {authUser
                        ? `${authUser.email} (toque para sair)`
                        : 'Sincronize pedidos na nuvem em tempo real'}
                    </p>
                  </div>
                </div>
                <span className="text-gray-400 font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPartnerAuthOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-orange-50/60 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">🏪</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      Saborô Parceiros (Login / Cadastro)
                    </p>
                    <p className="text-xs text-gray-500">
                      Cadastre sua loja ou acesse com e-mail e senha
                    </p>
                  </div>
                </div>
                <span className="text-[#EA580C] font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAdminEntryConfig({ role: 'master', storeId: null });
                  setIsAdminMode(true);
                }}
                className="w-full px-5 py-4 flex items-center justify-between text-left bg-neutral-950 hover:bg-neutral-900 text-white transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">👑</span>
                  <div>
                    <p className="text-sm font-extrabold text-amber-400">
                      Master Admin &amp; Gestão de Donos
                    </p>
                    <p className="text-xs text-gray-300">
                      Controle total de lojas, pedidos ao vivo e cupons
                    </p>
                  </div>
                </div>
                <span className="text-amber-400 font-bold">&gt;</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {activeTab === 'inicio' && !isCheckoutOpen && (
        <BotaoFomeAgora
          ativo={fomeAgoraAtivo}
          onAlternarFiltro={setFomeAgoraAtivo}
          temSacolaAtiva={cartQty > 0}
          onRolarParaLojas={() => {
            window.requestAnimationFrame(() => {
              lojasSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          }}
        />
      )}

      {/* Botão Flutuante 'Ver Sacola & Comprar' */}
      {cartQty > 0 && !isCheckoutOpen && (
        <div className="fixed bottom-[calc(114px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 w-full max-w-[480px] md:max-w-xl px-4 z-[45] pointer-events-none">
          <button
            type="button"
            onClick={() => setIsCheckoutOpen(true)}
            className="pointer-events-auto w-full py-3.5 px-4 rounded-2xl bg-[var(--saboro-red)] text-white shadow-md flex items-center justify-between active:scale-[0.98] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-yellow)]"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-white/20 text-white text-xs font-extrabold flex items-center justify-center tabular-nums">
                {cartQty}
              </span>
              <span className="text-xs font-extrabold">Ver Sacola &amp; Comprar</span>
            </div>
            <div className="flex items-center gap-1.5 tabular-nums">
              <span className="text-xs font-extrabold text-white">
                {formatBRL(cartSubtotal)}
              </span>
              <span className="text-xs font-bold text-gray-400">&gt;</span>
            </div>
          </button>
        </div>
      )}

      {/* Barra de Navegação Inferior Fixa */}
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 md:bottom-3 left-1/2 -translate-x-1/2 w-full max-w-[480px] md:max-w-xl z-40 bg-[var(--saboro-surface)]/95 backdrop-blur-md border-t md:border border-[var(--saboro-border)] md:rounded-3xl shadow-[0_-6px_24px_rgba(15,23,42,0.07)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-5 items-end h-[74px] pb-2 px-1">
          {/* 1. Início */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'inicio' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
            </svg>
            <span className={`text-[11px] leading-none ${activeTab === 'inicio' ? 'font-extrabold' : 'font-bold'}`}>
              Início
            </span>
          </button>

          {/* 2. Buscar */}
          <button
            type="button"
            onClick={() => setActiveTab('buscar')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'buscar' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <span className={`text-[11px] leading-none ${activeTab === 'buscar' ? 'font-extrabold' : 'font-bold'}`}>
              Buscar
            </span>
          </button>

          {/* 3. Botão Central Elevado 'Cupons' */}
          <div className="flex flex-col items-center justify-end relative h-full">
            <div className="relative w-16 h-[47px] flex items-start justify-center shrink-0">
              
              <button
                type="button"
                onClick={handleCenterCouponsClick}
                aria-label="Abrir Cupons"
                className={`center-coupon-btn overflow-hidden text-white focus:outline-none ${
                  couponBtnBouncing ? 'animate-elastic' : ''
                }`}
              >
                <span className="center-coupon-shimmer" />
                <svg className="w-7 h-7 relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                  />
                </svg>
              </button>
              {activeCoupon && (
                <span className="absolute -top-5 -right-1 z-[43] bg-emerald-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border-2 border-white shadow">
                  ON
                </span>
              )}
            </div>
            <span className="text-[11px] leading-none font-extrabold text-[var(--saboro-red)] mt-1">Cupons</span>
          </div>

          {/* 4. Pedidos */}
          <button
            type="button"
            onClick={() => setActiveTab('pedidos')}
            className={`relative flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'pedidos' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <div className="relative">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              {activeOrdersCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--saboro-red)] text-white text-[10px] font-extrabold flex items-center justify-center shadow tabular-nums">
                  {activeOrdersCount}
                </span>
              )}
            </div>
            <span className={`text-[11px] ${activeTab === 'pedidos' ? 'font-extrabold' : 'font-bold'}`}>
              Pedidos
            </span>
          </button>

          {/* 5. Perfil */}
          <button
            type="button"
            onClick={() => setActiveTab('perfil')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'perfil' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
              />
            </svg>
            <span className={`text-[11px] ${activeTab === 'perfil' ? 'font-extrabold' : 'font-bold'}`}>
              Perfil
            </span>
          </button>
        </div>
      </nav>

      {/* Pop-up Central de Cupons */}
      <CouponsPopupModal
        isOpen={isCouponsPopupOpen}
        coupons={coupons}
        activeCouponId={activeCouponId}
        onClose={() => setIsCouponsPopupOpen(false)}
        onActivateCoupon={handleActivateCoupon}
        onViewAllCoupons={() => setActiveTab('cupons')}
      />

      {/* Modal Seletor de Bairros */}
      {isNeighborhoodModalOpen && (
        <div
          onClick={() => setIsNeighborhoodModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Selecionar bairro"
          className="fixed inset-0 z-50 bg-black/55 flex items-end md:items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet-slide-up w-full max-w-[480px] bg-white rounded-t-3xl md:rounded-3xl p-5 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-gray-300 rounded-full mx-auto mb-4 md:hidden" />
            <h3 className="text-lg font-extrabold text-gray-950 mb-1">Onde vamos entregar?</h3>
            <p className="text-xs text-gray-500 mb-4">
              Selecione seu bairro em Balsas ou Riachão - MA
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto no-scrollbar">
              {NEIGHBORHOODS.map((n) => {
                const isSelected = n.id === selectedNeighborhoodId && hasChosenNeighborhood;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setSelectedNeighborhoodId(n.id);
                      setHasChosenNeighborhood(true);
                      setIsNeighborhoodModalOpen(false);
                      showToast(`Entrega definida para ${n.label}`);
                    }}
                    className={`w-full p-3.5 rounded-2xl text-left flex items-center justify-between font-bold text-sm transition ${
                      isSelected
                        ? 'bg-red-50 border border-[#D92027]/30 text-[#D92027]'
                        : 'bg-gray-50 hover:bg-red-50 text-gray-900'
                    }`}
                  >
                    <span>
                      📍 {n.label} ({n.cityState.split(' - ')[1]})
                    </span>
                    <span
                      className={`text-xs font-extrabold tabular-nums ${
                        n.extraFee === 0 ? 'text-emerald-600' : 'text-gray-600'
                      }`}
                    >
                      {n.extraFee === 0 ? 'Grátis' : `+${formatBRL(n.extraFee)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Notificações */}
      {isNotificationsOpen && (
        <div
          onClick={() => setIsNotificationsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Notificações"
          className="fixed inset-0 z-50 bg-black/55 flex items-end md:items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet-slide-up w-full max-w-[480px] bg-white rounded-t-3xl md:rounded-3xl p-5 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-gray-300 rounded-full mx-auto mb-4 md:hidden" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-gray-950">Notificações</h3>
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
                  }
                  className="text-xs font-extrabold text-[#D92027]"
                >
                  Marcar lidas
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {notifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    setNotifications((prev) =>
                      prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
                    );
                    setIsNotificationsOpen(false);
                    if (notif.actionTab) setActiveTab(notif.actionTab);
                  }}
                  className={`w-full p-3.5 rounded-2xl text-left border transition ${
                    notif.unread
                      ? 'bg-red-50/50 border-red-200/70'
                      : 'bg-gray-50 border-gray-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-gray-950">{notif.title}</p>
                    <span className="text-[10px] font-semibold text-gray-400 shrink-0">
                      {notif.time}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1 leading-relaxed">{notif.body}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Cardápio Rápido do Restaurante */}
      <RestaurantMenuSheet
        restaurant={activeMenuRestaurant}
        cart={cart}
        onClose={() => setOpenMenuRestaurantId(null)}
        onAddItem={handleAddItemToCart}
        onUpdateQty={handleUpdateCartQty}
        onOpenCheckout={() => setIsCheckoutOpen(true)}
      />

      {/* Tela Dedicada de Checkout -> WhatsApp */}
      <CheckoutOverlay
        isOpen={isCheckoutOpen}
        cart={cart}
        stores={stores}
        coupons={coupons}
        neighborhood={currentNeighborhood}
        activeCoupon={activeCoupon}
        onClose={() => setIsCheckoutOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onOpenNeighborhoodModal={() => setIsNeighborhoodModalOpen(true)}
        onOpenCouponsTab={() => setActiveTab('cupons')}
        onCopyText={handleCopyText}
        onOrderConfirmed={handleOrderConfirmed}
        onGoToOrders={() => setActiveTab('pedidos')}
        onToast={showToast}
      />

      {/* Splash Screen Inicial */}
      <SplashScreen visible={showSplash} onFinish={() => setShowSplash(false)} />
    </div>
      )}
    </>
  );
}
