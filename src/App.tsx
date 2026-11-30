import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Cloud, MessageCircle, MapPin, Monitor, Moon, ReceiptText, ShieldCheck, ShoppingBag, Sun, Ticket } from 'lucide-react';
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
import { SeletorAvatarPerfil } from './components/SeletorAvatarPerfil';
import { SplashScreen } from './components/SplashScreen';
import { TrackOrderPage, TrackOrderViewData } from './components/TrackOrderPage';
import {
  COUPONS,
  formatBRL,
  INITIAL_NOTIFICATIONS,
  NEIGHBORHOODS,
  PROMO_BANNERS,
  RESTAURANTS,
} from './data/saboroData';
import {
  createFirestoreOrder,
  getPartnerStoreByUid,
  isVerifiedAdminUser,
  PartnerStoreDoc,
  PartnerCatalogDoc,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
  subscribeOrdersForUser,
  subscribePlatformConfig,
  subscribeMasterPlatformConfig,
  savePlatformConfig,
  subscribePartnerCatalog,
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

type ThemeMode = 'light' | 'dark' | 'system';

const CHECKOUT_PROFILE_STORAGE_KEY = 'saboro_dados_checkout_v1';
const SABORO_SUPPORT_WHATSAPP = ''; // Configure aqui se o número oficial não estiver na lista de lojas.
const APP_VERSION = '1.0.0';

function formatProfilePhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits ? '(' + digits : '';
  if (digits.length <= 6) return '(' + digits.slice(0, 2) + ') ' + digits.slice(2);
  if (digits.length <= 10) return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 6) + '-' + digits.slice(6);
  return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
}

const STORAGE_KEYS = {
  CART: 'saboro_cart_v1',
  ORDERS: 'saboro_orders_v2',
  COUPON: 'saboro_coupon_v1',
  NEIGHBORHOOD: 'saboro_neighborhood_v1',
  STORES: 'saboro_stores_v2',
  COUPONS_LIST: 'saboro_coupons_list_v2',
  COMMISSION: 'saboro_commission_v1',
  THEME: 'saboro_theme_v1',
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

function isPartnerRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();
  return /^\/(parceiros?|dono)\/?$/i.test(path) || panel === 'dono' || panel === 'parceiro' || panel === 'parceiros';
}

function isAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();
  return /^\/(admin|master)\/?$/i.test(path) || panel === 'admin' || panel === 'master';
}

function clearPanelRouteFromUrl() {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  if (/^\/(parceiros?|dono|admin|master)\/?$/i.test(path) || params.has('painel')) {
    window.history.replaceState({}, '', '/');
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
  const [searchPinned, setSearchPinned] = useState(false);
  const searchSentinelRef = useRef<HTMLDivElement | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });
  const lojasSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, themeMode);
    } catch {
      // ignore
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark =
        themeMode === 'dark' || (themeMode === 'system' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.themePref = themeMode;
      const metaTheme = document.getElementById('saboro-theme-color');
      if (metaTheme) {
        metaTheme.setAttribute('content', '#D92027');
      }
    };

    applyTheme();
    if (themeMode !== 'system') return;

    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [themeMode]);

  useEffect(() => {
    if (activeTab !== 'inicio') {
      setSearchPinned(false);
      return;
    }

    const atualizarPinBusca = () => {
      const sentinel = searchSentinelRef.current;
      if (!sentinel) {
        setSearchPinned(false);
        return;
      }
      setSearchPinned(sentinel.getBoundingClientRect().top <= 33);
    };

    window.addEventListener('scroll', atualizarPinBusca, { passive: true });
    atualizarPinBusca();
    return () => window.removeEventListener('scroll', atualizarPinBusca);
  }, [activeTab]);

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

  const [ordersView, setOrdersView] = useState<'active' | 'previous'>('active');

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
    return [];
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

  const [isAdminMode, setIsAdminMode] = useState<boolean>(() => isAdminRoute());
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [showSplash, setShowSplash] = useState(
    () => !extractTrackedOrderIdFromUrl() && !isPartnerRoute() && !isAdminRoute()
  );
  const [isCouponsPopupOpen, setIsCouponsPopupOpen] = useState(false);
  const [isNeighborhoodModalOpen, setIsNeighborhoodModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [openMenuRestaurantId, setOpenMenuRestaurantId] = useState<RestaurantId | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [cartClickPhase, setCartClickPhase] = useState<'idle' | 'cart' | 'done'>('idle');
  const cartClickTimersRef = useRef<number[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [couponBtnBouncing, setCouponBtnBouncing] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const platformConfigReadyRef = useRef(false);
  const platformConfigDirtyRef = useRef(false);
  const partnerCatalogsRef = useRef<PartnerCatalogDoc[]>([]);
  const mergePartnerStores = (baseStores: Restaurant[]) => {
    const next = [...baseStores];
    partnerCatalogsRef.current.forEach((catalog) => {
      const index = next.findIndex((store) => store.id === catalog.storeId);
      const parts = catalog.storeName.trim().split(/\s+/);
      const digits = catalog.whatsapp.replace(/\D/g, '');
      const whatsappNumber = digits.startsWith('55') ? digits : `55${digits}`;
      if (index >= 0) {
        next[index] = {
          ...next[index], name: catalog.storeName,
          displayPart1: parts[0] || catalog.storeName,
          displayPart2: parts.slice(1).join(' ') || 'Parceiro',
          whatsappNumber, whatsappDisplay: catalog.whatsapp,
          isOpen: catalog.isOpen, menu: catalog.menu || [],
        };
      } else {
        next.push({
          id: catalog.storeId, name: catalog.storeName,
          displayPart1: parts[0] || catalog.storeName,
          displayPart2: parts.slice(1).join(' ') || 'Parceiro',
          subtitle: 'Parceiro Saborô', city: 'Balsas - MA',
          category: 'Restaurantes', icon: '🍽️', rating: 5,
          deliveryFee: 0, eta: '25-35 min', promoBadge: 'Parceiro',
          cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
          ownerName: 'Parceiro', whatsappNumber, whatsappDisplay: catalog.whatsapp,
          isOpen: catalog.isOpen, revenue: 0, liveOrders: [], menu: catalog.menu || [],
        });
      }
    });
    return next;
  };
  const mergePartnerCoupons = (baseCoupons: Coupon[]) => {
    const partnerIds = new Set(partnerCatalogsRef.current.map((catalog) => catalog.storeId));
    return [
      ...baseCoupons.filter((coupon) => !partnerIds.has(coupon.restaurantId)),
      ...partnerCatalogsRef.current.flatMap((catalog) => catalog.coupons || []),
    ];
  };

  const setMasterStores: React.Dispatch<React.SetStateAction<Restaurant[]>> = (next) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
    setStores(next);
  };

  const setMasterCommissionPct: React.Dispatch<React.SetStateAction<number>> = (next) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
    setCommissionPct(next);
  };


  const [customerAvatarId, setCustomerAvatarId] = useState('chef-laranja');
  const [profileData, setProfileData] = useState<{ name: string; phone: string }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CHECKOUT_PROFILE_STORAGE_KEY) || '{}');
      return { name: typeof saved.name === 'string' ? saved.name : '', phone: typeof saved.phone === 'string' ? saved.phone : '' };
    } catch {
      return { name: '', phone: '' };
    }
  });
  const [profileSaved, setProfileSaved] = useState(false);
  const profileSavedTimerRef = useRef<number | null>(null);
  const [showTermsModal, setShowTermsModal] = useState(false);
  
  useEffect(() => {
    if (activeTab !== 'perfil') return;
    try {
      const saved = JSON.parse(localStorage.getItem(CHECKOUT_PROFILE_STORAGE_KEY) || '{}');
      const name = typeof saved.name === 'string' && saved.name
        ? saved.name
        : authUser?.displayName || authUser?.email?.split('@')[0] || '';
      const phone = typeof saved.phone === 'string' ? saved.phone : '';
      setProfileData({ name, phone });
      if (name && !saved.name) {
        localStorage.setItem(CHECKOUT_PROFILE_STORAGE_KEY, JSON.stringify({ ...saved, name }));
      }
    } catch {
      // Dados locais inválidos não devem bloquear o Perfil.
    }
  }, [activeTab, authUser]);

  useEffect(() => () => {
    if (profileSavedTimerRef.current) window.clearTimeout(profileSavedTimerRef.current);
  }, []);

  const [isPartnerAuthOpen, setIsPartnerAuthOpen] = useState<boolean>(() => isPartnerRoute());
  const [isPartnerStoreOwner, setIsPartnerStoreOwner] = useState(false);
  const [isRestrictedGateOpen, setIsRestrictedGateOpen] = useState(false);
  const secretTapCountRef = useRef(0);
  const secretTapTimerRef = useRef<number | null>(null);
  const [adminEntryConfig, setAdminEntryConfig] = useState<{
    role: 'master' | 'owner';
    storeId: string | null;
  }>({ role: 'master', storeId: null });

  const handleSecretStaffTap = () => {
    secretTapCountRef.current += 1;
    if (secretTapTimerRef.current) window.clearTimeout(secretTapTimerRef.current);
    if (secretTapCountRef.current >= 7) {
      secretTapCountRef.current = 0;
      setIsRestrictedGateOpen(true);
      return;
    }
    secretTapTimerRef.current = window.setTimeout(() => {
      secretTapCountRef.current = 0;
    }, 1800);
  };

  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  };

  const saveCheckoutProfileField = (field: 'name' | 'phone', value: string) => {
    setProfileData((previous) => ({ ...previous, [field]: value }));
    try {
      const saved = JSON.parse(localStorage.getItem(CHECKOUT_PROFILE_STORAGE_KEY) || '{}');
      localStorage.setItem(CHECKOUT_PROFILE_STORAGE_KEY, JSON.stringify({ ...saved, [field]: value }));
      setProfileSaved(true);
      if (profileSavedTimerRef.current) window.clearTimeout(profileSavedTimerRef.current);
      profileSavedTimerRef.current = window.setTimeout(() => setProfileSaved(false), 1500);
    } catch {
      showToast('Não foi possível salvar os dados neste aparelho.');
    }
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
    const unsubscribe = subscribePlatformConfig(
      (config) => {
        platformConfigReadyRef.current = true;
        if (!config || platformConfigDirtyRef.current || isVerifiedAdminUser(authUser)) return;
        setStores(mergePartnerStores(config.stores));
        setCoupons(mergePartnerCoupons(config.coupons));
        setCommissionPct(config.commissionPct);
      },
      () => {
        platformConfigReadyRef.current = true;
      }
    );
    return () => unsubscribe();
  }, [authUser]);

  useEffect(() => {
    if (!isVerifiedAdminUser(authUser)) return;
    const unsubscribe = subscribeMasterPlatformConfig(
      (config) => {
        if (!config || platformConfigDirtyRef.current) return;
        platformConfigReadyRef.current = true;
        setStores(mergePartnerStores(config.stores));
        setCoupons(mergePartnerCoupons(config.coupons));
        setCommissionPct(config.commissionPct);
      },
      () => {
        platformConfigReadyRef.current = true;
      }
    );
    return () => unsubscribe();
  }, [authUser]);

  useEffect(() => {
    const unsubscribe = subscribePartnerCatalog((catalogs) => {
      partnerCatalogsRef.current = catalogs;
      if (!catalogs.length) return;
      setStores((previous) => {
        const next = [...previous];
        catalogs.forEach((catalog) => {
          const index = next.findIndex((store) => store.id === catalog.storeId);
          const parts = catalog.storeName.trim().split(/\s+/);
          const digits = catalog.whatsapp.replace(/\D/g, '');
          const whatsappNumber = digits.startsWith('55') ? digits : `55${digits}`;
          if (index >= 0) {
            next[index] = {
              ...next[index],
              name: catalog.storeName,
              displayPart1: parts[0] || catalog.storeName,
              displayPart2: parts.slice(1).join(' ') || 'Parceiro',
              whatsappNumber,
              whatsappDisplay: catalog.whatsapp,
              isOpen: catalog.isOpen,
              menu: catalog.menu || [],
            };
          } else {
            next.push({
              id: catalog.storeId, name: catalog.storeName,
              displayPart1: parts[0] || catalog.storeName,
              displayPart2: parts.slice(1).join(' ') || 'Parceiro',
              subtitle: 'Parceiro Saborô', city: 'Balsas - MA',
              category: 'Restaurantes', icon: '🍽️', rating: 5,
              deliveryFee: 0, eta: '25-35 min', promoBadge: 'Parceiro',
              cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
              ownerName: 'Parceiro', whatsappNumber, whatsappDisplay: catalog.whatsapp,
              isOpen: catalog.isOpen, revenue: 0, liveOrders: [], menu: catalog.menu || [],
            });
          }
        });
        return next;
      });
      setCoupons((previous) => {
        const partnerIds = new Set(catalogs.map((catalog) => catalog.storeId));
        const retained = previous.filter((coupon) => !partnerIds.has(coupon.restaurantId));
        return [...retained, ...catalogs.flatMap((catalog) => catalog.coupons || [])];
      });
    }, (error) => console.error('Falha ao sincronizar catálogos públicos:', error));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setTrackedOrderId(extractTrackedOrderIdFromUrl());
      setIsPartnerAuthOpen(isPartnerRoute());
      setIsAdminMode(isAdminRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!authUser || isPartnerAuthOpen) return;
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
  }, [authUser, isPartnerStoreOwner, isPartnerAuthOpen]);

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

  useEffect(() => {
    if (
      !platformConfigReadyRef.current ||
      !platformConfigDirtyRef.current ||
      !isVerifiedAdminUser(authUser)
    ) return;

    platformConfigDirtyRef.current = false;
    void savePlatformConfig({ stores, coupons, commissionPct }).catch((error) => {
      platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
      console.error('Não foi possível publicar as configurações do Saborô:', error);
      showToast('Falha ao sincronizar. Verifique a conexão e as permissões do Firebase.');
    });
  }, [stores, coupons, commissionPct, authUser]);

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
  const activeOrdersCount = orders.filter((o) => o.status !== 'entregue' && o.status !== 'recusado').length;
  const activeCustomerOrders = orders.filter((order) => order.status !== 'entregue' && order.status !== 'recusado');
  const previousCustomerOrders = orders.filter((order) => order.status === 'entregue' || order.status === 'recusado');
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
    const elegiveis = stores.filter((store) => {
      if (!store.isOpen) return false;
      if (hasChosenNeighborhood) {
        return (
          store.city === currentNeighborhood.cityState &&
          Math.round(getEffectiveDeliveryFee(store, currentNeighborhood) * 100) === 0
        );
      }
      return Math.round(Number(store.deliveryFee ?? 0) * 100) === 0;
    });

    const ordenadas = [...elegiveis].sort((a, b) => {
      const aMatch = a.city === currentNeighborhood.cityState ? 0 : 1;
      const bMatch = b.city === currentNeighborhood.cityState ? 0 : 1;
      return aMatch - bMatch;
    });

    return ordenadas.flatMap((store) => {
      const demoStore = RESTAURANTS.find((r) => r.id === store.id);
      return store.menu
        .filter((item) => item.available)
        .slice(0, 2)
        .map((item) => {
          const fallbackImage =
            item.imageUrl ||
            demoStore?.menu.find((m) => m.id === item.id)?.imageUrl ||
            '';
          return {
            id: `${store.id}-${item.id}`,
            lojaId: store.id,
            lojaNome: store.name,
            titulo: item.name,
            precoPromo: formatBRL(item.price),
            tempo: store.eta,
            entregaGratis: true,
            destaque: Boolean(item.tag),
            imagemUrl: fallbackImage,
          };
        });
    });
  }, [stores, currentNeighborhood, hasChosenNeighborhood]);

  const searchTabResults = useMemo(() => {
    const q = tabSearch.trim().toLowerCase();
    return stores.filter((r) => {
      if (!q) return true;
      if (q === 'grátis' || q === 'gratis') {
        return hasChosenNeighborhood
          ? Math.round(getEffectiveDeliveryFee(r, currentNeighborhood) * 100) === 0
          : Math.round(Number(r.deliveryFee ?? 0) * 100) === 0;
      }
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

  const clearCartClickTimers = () => {
    cartClickTimersRef.current.forEach((id) => window.clearTimeout(id));
    cartClickTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearCartClickTimers();
  }, []);

  const handleVerSacolaClick = () => {
    if (cartClickPhase !== 'idle') {
      clearCartClickTimers();
      setCartClickPhase('idle');
      setIsCheckoutOpen(true);
      return;
    }

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setIsCheckoutOpen(true);
      return;
    }

    clearCartClickTimers();
    setCartClickPhase('cart');

    const t1 = window.setTimeout(() => {
      setCartClickPhase('done');
    }, 260);

    const t2 = window.setTimeout(() => {
      setIsCheckoutOpen(true);
      setCartClickPhase('idle');
      cartClickTimersRef.current = [];
    }, 520);

    cartClickTimersRef.current = [t1, t2];
  };

  const handleCenterCouponsClick = (_e: React.MouseEvent<HTMLButtonElement>) => {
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
    showToast(`Cupom ${found.code} ativado (${found.discountLabel} ${found.discountSuffix})!`);
  };

  const handleAddMasterPopupCoupon = (code: string, store: string, offText: string) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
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

  const handleAddStoreCoupon = (
    store: Restaurant,
    code: string,
    offText: string,
    details?: {
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      conditionLabel?: string;
      description?: string;
    }
  ) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
    const isPercent = details?.type ? details.type === 'percent' : offText.includes('%');
    const numericMatch = offText.match(/\d+(?:[.,]\d+)?/);
    const numValue =
      details?.value ?? (numericMatch ? parseFloat(numericMatch[0].replace(',', '.')) : 15);
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const minOrder = Math.max(0, details?.minOrder ?? 0);
    const newCoupon: Coupon = {
      id: `sc-${Date.now()}`,
      code,
      restaurantId: store.id,
      storeTitle: store.name,
      storeSub: store.city.split(' - ')[0] || store.city,
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: details?.conditionLabel || `exclusivo ${store.displayPart1}`,
      description:
        details?.description || `Cupom exclusivo ${code} válido apenas em ${store.name}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder,
      leftBg: '#1F2937',
      accentText: 'text-amber-400',
      emoji: store.icon || '🎟️',
      active: true,
      isPopup: false,
    };
    setCoupons((prev) => [newCoupon, ...prev]);
    showToast(`Cupom ${code} criado para ${store.name}!`);
  };

  const handleUpdateCoupon = (couponId: string, patch: Partial<Coupon>) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, ...patch } : c))
    );
    showToast('Cupom atualizado!');
  };

  const handleDeleteCoupon = (couponId: string) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
    setCoupons((prev) => prev.filter((c) => c.id !== couponId));
    setActiveCouponId((prev) => (prev === couponId ? null : prev));
    showToast('Cupom excluído.');
  };

  const handleToggleCouponActive = (couponId: string) => {
    platformConfigDirtyRef.current = isVerifiedAdminUser(authUser);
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
            clearPanelRouteFromUrl();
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
              onUpdateCoupon={handleUpdateCoupon}
              onDeleteCoupon={handleDeleteCoupon}
              onToggleCouponActive={handleToggleCouponActive}
              onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
              onExitToClient={() => {
                setIsPartnerAuthOpen(false);
                clearPanelRouteFromUrl();
              }}
              onToast={showToast}
            />
          )}
        </PainelRestauranteProtegido>
      ) : isAdminMode ? (
        <AdminMasterPanel
          stores={stores}
          setStores={setMasterStores}
          coupons={coupons}
          onAddPopupCoupon={handleAddMasterPopupCoupon}
          onToggleCouponActive={handleToggleCouponActive}
          onAddStoreCoupon={handleAddStoreCoupon}
          onUpdateCoupon={handleUpdateCoupon}
          onDeleteCoupon={handleDeleteCoupon}
          onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
          commissionPct={commissionPct}
          setCommissionPct={setMasterCommissionPct}
          activeCities={activeCities}
          authUser={authUser}
          onSignInGoogle={() => void handleGoogleSignIn()}
          onSignOutGoogle={() => void handleGoogleSignOut()}
          onOpenPartnerAuth={() => {
            setIsAdminMode(false);
            setIsPartnerAuthOpen(true);
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', '/parceiros');
            }
          }}
          initialRole={adminEntryConfig.role}
          initialStoreId={adminEntryConfig.storeId}
          onExitAdmin={() => {
            setIsAdminMode(false);
            clearPanelRouteFromUrl();
          }}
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

      {/* Cabeçalho principal Saborô (rola com a página para ocultar ao descer) */}
      {activeTab === 'inicio' && (
        <div className="relative w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl mx-auto">
          <HeaderSaboro
            nomeUsuario={authUser?.displayName?.trim().split(/\s+/)[0] || 'Olá'}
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

      {/* Área Principal de Conteúdo */}
      <main className="flex-1 w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl mx-auto pb-[calc(110px+env(safe-area-inset-bottom,0px))]">
        {/* ======================== TELA 1: INÍCIO ======================== */}
        {activeTab === 'inicio' && (
          <div>
            <div ref={searchSentinelRef} aria-hidden="true" className="h-0 w-full" />

            {/* Barra de Pesquisa mantida fixa no topo ao rolar */}
            <div
              className={`sticky top-0 z-30 -mt-8 px-4 pb-2 transition-colors duration-200 ${
                searchPinned
                  ? 'bg-[var(--saboro-bg)]/95 backdrop-blur-md pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] shadow-xs'
                  : 'pt-2'
              }`}
            >
              <div className="relative flex items-center bg-[var(--saboro-surface)] rounded-full shadow-md border border-[var(--saboro-border)] px-4 py-3 focus-within:ring-2 focus-within:ring-[#D92027]/30 transition">
                <svg className="w-5 h-5 text-[var(--saboro-muted)] mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="text"
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  placeholder="Qual comida ou restaurante você procura?"
                  className="w-full bg-transparent text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)] focus:outline-none font-medium"
                />
                {homeSearch && (
                  <button
                    type="button"
                    onClick={() => setHomeSearch('')}
                    aria-label="Limpar busca"
                    className="text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] px-2 py-1"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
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

            {/* Carrossel horizontal de categorias */}
            <div className="px-4 mt-2">
              <CategoriasCarousel
                categoriaAtiva={selectedCategory}
                onSelecionarCategoria={setSelectedCategory}
              />
            </div>

            <div className="mt-5 px-4">
              <BannerCarrossel3
                cidadeFiltro={currentNeighborhood.cityState}
                dadosLoja={Object.fromEntries(stores.map((store) => [
                  store.id,
                  {
                    nota: store.rating.toFixed(1),
                    tempo: store.eta,
                    taxa: hasChosenNeighborhood
                      ? (Math.round(getEffectiveDeliveryFee(store, currentNeighborhood) * 100) === 0
                        ? 'Grátis'
                        : formatBRL(getEffectiveDeliveryFee(store, currentNeighborhood)))
                      : 'Selecione bairro',
                  },
                ]))}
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
              <div className="relative h-[128px] w-full overflow-hidden rounded-2xl shadow-md bg-[var(--saboro-surface)]">
                <div
                  className="flex h-full transition-transform duration-500 ease-out"
                  style={{ transform: `translateX(-${bannerIndex * 100}%)` }}
                >
                  {PROMO_BANNERS.map((banner) => (
                    <button
                      key={banner.id}
                      type="button"
                      onClick={() => setOpenMenuRestaurantId(banner.restaurantId)}
                      className={`h-full w-full shrink-0 bg-gradient-to-r ${banner.gradient} p-4 md:px-6 text-white flex items-center justify-between text-left cursor-pointer`}
                    >
                      <div className="max-w-[68%]">
                        <span
                          className={`inline-block ${banner.badgeClass} text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1.5`}
                        >
                          {banner.badge}
                        </span>
                        <h3 className="text-base md:text-xl font-extrabold leading-tight text-balance line-clamp-2">
                          {banner.title}
                        </h3>
                        <p className={`text-xs md:text-sm mt-1 ${banner.subtitleClass}`}>
                          {banner.subtitle}
                        </p>
                      </div>
                      <div className="text-4xl md:text-5xl drop-shadow-md shrink-0 select-none">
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
                      bannerIndex === idx ? 'w-5 bg-[var(--saboro-red)]' : 'w-2 bg-[var(--saboro-border)]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Seção: Lojas */}
            <div ref={lojasSectionRef} className="px-4 mt-5 scroll-mt-4">
              {fomeAgoraAtivo && (
                <div className="flex items-center justify-between gap-2 bg-orange-50 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-800/60 rounded-xl px-3 py-2 mb-2">
                  <span className="text-xs font-extrabold text-[#EA580C] dark:text-orange-300">
                    ⚡ Mostrando lojas abertas com entrega em até 20 min
                  </span>
                  <button
                    type="button"
                    onClick={() => setFomeAgoraAtivo(false)}
                    className="shrink-0 text-[11px] font-bold text-[var(--saboro-muted)] underline"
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
                    cupomTexto: cupom ? (cupom.discountLabel + ' ' + cupom.discountSuffix).trim() : rest.promoBadge,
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
            <h1 className="text-2xl font-extrabold text-[var(--saboro-text)] mb-3">Buscar no Saborô.</h1>

            <div className="relative flex items-center bg-[var(--saboro-surface)] border border-[var(--saboro-border)] shadow-xs rounded-full px-4 py-3 mb-4 focus-within:ring-2 focus-within:ring-[#D92027]/25 transition">
              <svg className="w-5 h-5 text-[var(--saboro-muted)] mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={tabSearch}
                onChange={(e) => setTabSearch(e.target.value)}
                placeholder="Digite prato, pizza, lanche ou loja..."
                className="w-full bg-transparent text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)] focus:outline-none font-medium"
              />
              {tabSearch && (
                <button
                  type="button"
                  onClick={() => setTabSearch('')}
                  className="text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] px-2"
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
                  className="px-3.5 py-2 rounded-full bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-text)] hover:border-[var(--saboro-red)] hover:text-[var(--saboro-red)] transition"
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
                  className={`bg-[var(--saboro-surface)] rounded-2xl p-4 shadow-xs border border-[var(--saboro-border)] flex items-center justify-between gap-3 text-left hover:border-[var(--saboro-red)]/50 active:scale-[0.99] transition ${
                    !rest.isOpen ? 'opacity-75' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[var(--saboro-text)] truncate">{rest.name}</h3>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          rest.isOpen
                            ? 'bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)]'
                            : 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]'
                        }`}
                      >
                        {rest.isOpen ? rest.promoBadge : 'Fechada'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--saboro-muted)] mt-0.5 truncate">
                      {rest.category} · {rest.city}
                    </p>
                    <p className="text-xs font-bold text-[var(--saboro-text)] mt-1.5 tabular-nums">
                      <span className="text-amber-500">★</span> {rest.rating.toFixed(1)} ·{' '}
                      {rest.eta} ·{' '}
                      <span className={hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'text-[var(--saboro-red)]' : ''}>
                        {hasChosenNeighborhood
                          ? (Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'Grátis' : formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood)))
                          : 'Selecione bairro'}
                      </span>
                    </p>
                  </div>
                  <span className="text-[var(--saboro-muted)] font-extrabold text-sm shrink-0">&gt;</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ======================== TELA 3: CUPONS ======================== */}
        {activeTab === 'cupons' && (
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between mb-1">
              <h1 className="text-2xl font-extrabold text-[var(--saboro-text)]">Cupons Ativos</h1>
              <span className="px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)] text-xs font-extrabold tabular-nums">
                {coupons.filter((c) => c.active !== false).length} disponíveis
              </span>
            </div>
            <p className="text-xs text-[var(--saboro-muted)] font-medium mb-4">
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
                    className={`bg-[var(--saboro-surface)] rounded-3xl overflow-hidden shadow-sm border-2 transition ${
                      isActive ? 'border-emerald-500' : 'border-[var(--saboro-border)]'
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
                      <p className="text-xs text-[var(--saboro-muted)] leading-relaxed">{coupon.description}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(coupon.code, `Código ${coupon.code} copiado!`)
                          }
                          className="px-3 py-2 rounded-xl bg-[var(--saboro-surface-alt)] hover:brightness-95 text-xs font-extrabold text-[var(--saboro-text)] transition"
                        >
                          Código: {coupon.code}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleActivateCoupon(coupon.id, e.clientX, e.clientY)}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                            isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[var(--saboro-red)] hover:brightness-95 text-white'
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
          <div className={`px-4 pt-4 ${cartQty === 0 && orders.length === 0 ? 'min-h-[calc(100dvh-170px-env(safe-area-inset-bottom,0px))] flex flex-col' : ''}`}>
            <h1 className="text-2xl font-extrabold text-[var(--saboro-text)] mb-1">Meus Pedidos</h1>
            <p className="text-xs text-[var(--saboro-muted)] font-medium mb-4">
              Seus pedidos enviados pelo WhatsApp ficam aqui
            </p>

            {cartQty > 0 && (
              <section aria-label="Sacola em andamento" className="mb-5 rounded-2xl border-2 border-[var(--saboro-red)] bg-[var(--saboro-surface)] p-4 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <ShoppingBag className="h-5 w-5 text-[var(--saboro-red)]" aria-hidden="true" />
                  <h2 className="text-base font-extrabold text-[var(--saboro-text)]">Sacola em andamento</h2>
                  <span className="ml-auto rounded-full bg-red-50 dark:bg-red-950/45 px-2.5 py-1 text-[10px] font-extrabold text-[var(--saboro-red)]">{cartQty} {cartQty === 1 ? 'item' : 'itens'}</span>
                </div>
                <p className="text-sm font-bold text-[var(--saboro-text)]">{stores.find((store) => store.id === cart.restaurantId)?.name || 'Loja'}</p>
                <div className="mt-2 space-y-1">
                  {cart.items.map((item) => (
                    <p key={item.id} className="text-xs text-[var(--saboro-muted)]">{item.qty}x {item.name}</p>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--saboro-border)] pt-3">
                  <span className="text-xs text-[var(--saboro-muted)]">Total dos itens</span>
                  <strong className="text-sm tabular-nums text-[var(--saboro-text)]">{formatBRL(cartSubtotal)}</strong>
                </div>
                <button type="button" onClick={() => setIsCheckoutOpen(true)} className="mt-3 min-h-[48px] w-full rounded-2xl bg-[var(--saboro-red)] px-4 py-3 text-sm font-extrabold text-white transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]">
                  Finalizar pedido
                </button>
              </section>
            )}

            {orders.length === 0 ? (
              <div className={`flex flex-col items-center justify-center rounded-3xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] px-6 text-center ${cartQty > 0 ? 'py-6' : 'my-auto min-h-[300px] flex-1'}`}>
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-[var(--saboro-red)] dark:bg-red-950/45">
                  <ReceiptText className="h-8 w-8" strokeWidth={1.7} aria-hidden="true" />
                </div>
                <h2 className="text-base font-extrabold text-[var(--saboro-text)]">Nenhum pedido ainda</h2>
                <p className="mt-2 max-w-[260px] text-sm leading-relaxed text-[var(--saboro-muted)]">Quando você enviar um pedido pelo WhatsApp, ele aparece aqui.</p>
                <button type="button" onClick={() => setActiveTab('inicio')} className="mt-5 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[var(--saboro-red)] px-6 py-3 text-sm font-extrabold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]">
                  Ver lojas
                </button>
              </div>
            ) : (
              <>
                <div role="tablist" aria-label="Categorias de pedidos" className="mb-4 grid grid-cols-2 rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface-alt)] p-1">
                  <button type="button" role="tab" aria-selected={ordersView === 'active'} onClick={() => setOrdersView('active')} className={`min-h-[44px] rounded-xl px-2 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)] ${ordersView === 'active' ? 'bg-[var(--saboro-surface)] text-[var(--saboro-red)] shadow-sm' : 'text-[var(--saboro-muted)]'}`}>
                    Em andamento ({activeCustomerOrders.length})
                  </button>
                  <button type="button" role="tab" aria-selected={ordersView === 'previous'} onClick={() => setOrdersView('previous')} className={`min-h-[44px] rounded-xl px-2 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)] ${ordersView === 'previous' ? 'bg-[var(--saboro-surface)] text-[var(--saboro-red)] shadow-sm' : 'text-[var(--saboro-muted)]'}`}>
                    Anteriores ({previousCustomerOrders.length})
                  </button>
                </div>
                <div role="tabpanel" className="space-y-3.5">
                  {(ordersView === 'active' ? activeCustomerOrders : previousCustomerOrders).length === 0 ? (
                    <div className="rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-5 text-center text-sm text-[var(--saboro-muted)]">
                      {ordersView === 'active' ? 'Nenhum pedido em andamento.' : 'Nenhum pedido anterior.'}
                    </div>
                  ) : (
                    (ordersView === 'active' ? activeCustomerOrders : previousCustomerOrders).map((order) => {
                      const store = stores.find((item) => item.id === order.restaurantId);
                      const previous = order.status === 'entregue' || order.status === 'recusado';
                      const statusLabel = order.status === 'entregue' ? 'Entregue' : order.status === 'recusado' ? 'Recusado' : 'Enviado ao WhatsApp';
                      const phone = (store?.whatsappNumber || '').replace(/\D/g, '');
                      const waUrl = phone ? `https://wa.me/${phone.startsWith('55') ? phone : `55${phone}`}?text=${encodeURIComponent(`Olá! Gostaria de falar sobre meu pedido #${order.id}.`)}` : '';
                      return (
                        <article key={order.id} className="rounded-3xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-4 shadow-sm">
                          <div className="flex items-start justify-between gap-3 border-b border-[var(--saboro-border)] pb-3">
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-extrabold text-[var(--saboro-text)]">{order.restaurantName}</h3>
                              <p className="mt-1 text-[11px] text-[var(--saboro-muted)]">Pedido #{order.id} · {order.createdAt}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${order.status === 'entregue' ? 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]' : order.status === 'recusado' ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'}`}>{statusLabel}</span>
                          </div>
                          <div className="mt-3 space-y-1">
                            {order.items.map((item) => <p key={item.id} className="text-xs font-medium text-[var(--saboro-text)]">{item.qty}x {item.name}</p>)}
                          </div>
                          <div className="mt-3 flex items-center justify-between border-t border-[var(--saboro-border)] pt-3">
                            <span className="text-xs text-[var(--saboro-muted)]">Total</span>
                            <strong className="text-sm tabular-nums text-[var(--saboro-text)]">{formatBRL(order.total)}</strong>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {previous ? (
                              <button type="button" onClick={() => {
                                const availableItems = order.items.flatMap((orderedItem) => {
                                  const menuItem = store?.menu.find((candidate) => candidate.id === orderedItem.id && candidate.available !== false);
                                  return menuItem ? [{ id: menuItem.id, name: menuItem.name, description: menuItem.description, price: menuItem.price, qty: orderedItem.qty }] : [];
                                });
                                const missing = order.items.filter((orderedItem) => !store?.menu.some((candidate) => candidate.id === orderedItem.id && candidate.available !== false));
                                if (availableItems.length) {
                                  setCart({ restaurantId: order.restaurantId, items: availableItems });
                                  showToast(missing.length ? `${missing.length} item(ns) indisponível(is); os demais foram para a sacola.` : 'Itens adicionados novamente à sacola.');
                                } else {
                                  showToast('Nenhum item deste pedido está disponível no momento.');
                                }
                              }} className="min-h-[44px] rounded-xl bg-[var(--saboro-red)] px-4 py-2 text-xs font-extrabold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]">
                                Pedir de novo
                              </button>
                            ) : (
                              <>
                                {waUrl && <a href={waUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--saboro-green)] px-4 py-2 text-xs font-extrabold text-white"><MessageCircle className="h-4 w-4" aria-hidden="true" />Falar com a loja</a>}
                                <button type="button" onClick={() => handleOpenTrackOrder(order.id)} className="min-h-[44px] rounded-xl border border-[var(--saboro-border)] px-4 py-2 text-xs font-extrabold text-[var(--saboro-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]">Ver detalhes</button>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
        {/* ======================== TELA 5: PERFIL ======================== */}
        {activeTab === 'perfil' && (
          <div className="px-4 pb-8 pt-4">
            <section className="flex items-center gap-4 rounded-3xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-4 shadow-sm">
              <SeletorAvatarPerfil
                userId={authUser?.uid}
                avatarAtual={customerAvatarId}
                onSalvar={setCustomerAvatarId}
                onErro={showToast}
              />
              <div className="min-w-0 flex-1 space-y-2">
                <label className="sr-only" htmlFor="profile-customer-name">Seu nome</label>
                <input
                  id="profile-customer-name"
                  type="text"
                  autoComplete="name"
                  value={profileData.name || authUser?.displayName || authUser?.email?.split('@')[0] || ''}
                  onChange={(event) => saveCheckoutProfileField('name', event.target.value)}
                  placeholder="Seu nome"
                  aria-label="Seu nome"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--saboro-border)] bg-[var(--saboro-surface-alt)] px-3 text-base font-extrabold text-[var(--saboro-text)] outline-none focus-visible:border-[var(--saboro-red)] focus-visible:ring-2 focus-visible:ring-[var(--saboro-red)]/20"
                />
                <label className="sr-only" htmlFor="profile-customer-phone">WhatsApp</label>
                <input
                  id="profile-customer-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={profileData.phone}
                  onChange={(event) => saveCheckoutProfileField('phone', formatProfilePhone(event.target.value))}
                  placeholder="(99) 99999-9999"
                  aria-label="WhatsApp"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--saboro-border)] bg-[var(--saboro-surface-alt)] px-3 text-sm font-bold text-[var(--saboro-text)] outline-none focus-visible:border-[var(--saboro-red)] focus-visible:ring-2 focus-visible:ring-[var(--saboro-red)]/20"
                />
                <p className="text-xs font-semibold text-[var(--saboro-muted)]">{currentNeighborhood.label}</p>
              </div>
              <span role="status" aria-live="polite" className="min-w-[54px] self-start pt-1 text-right text-[10px] font-extrabold text-[var(--saboro-green)]">
                {profileSaved ? 'Salvo ✓' : ''}
              </span>
            </section>

            {/* Aparência / Tema do App */}
            <section
              aria-label="Aparência do aplicativo"
              className="mt-4 space-y-3 rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-4 shadow-sm"
            >
              <div>
                <h2 className="text-sm font-extrabold text-[var(--saboro-text)]">Aparência</h2>
                <p className="text-[11px] text-[var(--saboro-muted)]">Escolha entre Claro, Escuro ou Automático.</p>
              </div>

              <div
                role="radiogroup"
                aria-label="Tema do aplicativo"
                className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--saboro-border)] bg-[var(--saboro-surface-alt)] p-1"
              >
                {[
                  { id: 'light' as ThemeMode, label: 'Claro', icon: Sun },
                  { id: 'dark' as ThemeMode, label: 'Escuro', icon: Moon },
                  { id: 'system' as ThemeMode, label: 'Automático', icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = themeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setThemeMode(opt.id);
                        showToast(
                          opt.id === 'light'
                            ? 'Tema Claro Saborô ativado.'
                            : opt.id === 'dark'
                              ? 'Tema Escuro ativado.'
                              : 'Tema Automático (sistema) ativado.'
                        );
                      }}
                      className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)] ${
                        active
                          ? 'bg-[var(--saboro-red)] text-white shadow-sm'
                          : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="mt-4 overflow-hidden rounded-3xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] shadow-sm divide-y divide-[var(--saboro-border)]">
              <button
                type="button"
                onClick={() => setIsNeighborhoodModalOpen(true)}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <MapPin className="h-5 w-5 shrink-0 text-[var(--saboro-red)]" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--saboro-text)]">Endereços de entrega</span>
                    <span className="mt-0.5 block text-xs text-[var(--saboro-muted)]">Gerencie seus locais de entrega.</span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--saboro-muted)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsCouponsPopupOpen(true)}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Ticket className="h-5 w-5 shrink-0 text-[var(--saboro-red)]" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--saboro-text)]">Meus cupons</span>
                    <span className="mt-0.5 block text-xs text-[var(--saboro-muted)]">Veja seus descontos disponíveis.</span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--saboro-muted)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pedidos')}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ReceiptText className="h-5 w-5 shrink-0 text-[var(--saboro-red)]" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--saboro-text)]">Histórico de pedidos</span>
                    <span className="mt-0.5 block text-xs text-[var(--saboro-muted)]">{orders.length} pedido(s) registrados</span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--saboro-muted)]" aria-hidden="true" />
              </button>

              <PWAInstallMenuRow onToast={showToast} />

              <button
                type="button"
                onClick={() => {
                  if (authUser) return;
                  void handleGoogleSignIn();
                }}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Cloud className="h-5 w-5 shrink-0 text-[var(--saboro-red)]" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--saboro-text)]">{authUser ? 'Conta Google conectada' : 'Conectar conta Google'}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-[var(--saboro-muted)]">Guarde pedidos e avatar em qualquer aparelho.</span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--saboro-muted)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const configuredPhone = stores.find((store) => store.id === 'saboro-express')?.whatsappNumber || SABORO_SUPPORT_WHATSAPP;
                  const phone = configuredPhone.replace(/\D/g, '');
                  if (!phone) {
                    showToast('WhatsApp do Saborô ainda não configurado.');
                    return;
                  }
                  window.open('https://wa.me/' + phone, '_blank', 'noopener,noreferrer');
                }}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <MessageCircle className="h-5 w-5 shrink-0 text-[var(--saboro-red)]" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--saboro-text)]">Falar com o Saborô</span>
                    <span className="mt-0.5 block text-xs text-[var(--saboro-muted)]">Atendimento pelo WhatsApp.</span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--saboro-muted)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--saboro-red)]" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--saboro-text)]">Termos e privacidade</span>
                    <span className="mt-0.5 block text-xs text-[var(--saboro-muted)]">Informações sobre uso e proteção de dados.</span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--saboro-muted)]" aria-hidden="true" />
              </button>

              {authUser && (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  className="flex min-h-[56px] w-full items-center justify-center px-5 py-3 text-sm font-extrabold text-[var(--saboro-red)] transition hover:bg-[var(--saboro-surface-alt)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--saboro-red)]"
                >
                  Sair da conta Google
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleSecretStaffTap}
              aria-label="Versão do aplicativo"
              className="mt-5 flex min-h-[44px] w-full items-center justify-center text-xs font-semibold text-[var(--saboro-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]"
            >
              Saborô · versão {APP_VERSION}
            </button>

            {showTermsModal && (
              <div
                className="fixed inset-0 z-[85] flex items-end justify-center bg-black/55 px-0 md:items-center md:px-4"
                onClick={() => setShowTermsModal(false)}
              >
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="terms-modal-title"
                  onClick={(event) => event.stopPropagation()}
                  className="w-full max-w-[480px] rounded-t-3xl border border-[var(--saboro-border)] bg-[var(--saboro-surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-[var(--saboro-text)] shadow-2xl md:rounded-3xl"
                >
                  <h2 id="terms-modal-title" className="text-base font-extrabold">Termos e privacidade</h2>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--saboro-muted)]">
                    As informações fornecidas no Saborô são usadas para organizar pedidos, facilitar entregas e melhorar o atendimento. Os dados de perfil salvos neste aparelho são compartilhados com o checkout para evitar preenchimento repetido. Ao conectar sua conta Google, pedidos e avatar podem ser sincronizados conforme os recursos disponíveis no aplicativo.
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--saboro-muted)]">
                    Esta é uma página provisória. O texto jurídico oficial e os canais para solicitações de privacidade ainda precisam ser publicados.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowTermsModal(false)}
                    className="mt-5 min-h-[44px] w-full rounded-xl bg-[var(--saboro-red)] px-4 py-3 text-sm font-extrabold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)]"
                  >
                    Fechar
                  </button>
                </section>
              </div>
            )}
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
                <span className="absolute -top-5 -right-1 z-[43] bg-emerald-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border-2 border-[var(--saboro-surface)] shadow">
                  ON
                </span>
              )}
            </div>
            <span className="text-[11px] leading-none font-extrabold text-[var(--saboro-red)] mt-1">Cupons</span>
          </div>

          {/* 4. Pedidos */}
          <button
            type="button"
            onClick={() => cartQty > 0 ? setIsCheckoutOpen(true) : setActiveTab('pedidos')}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--saboro-red)] py-1 transition ${
              activeTab === 'pedidos' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <div className="relative">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              {(cartQty > 0 || activeOrdersCount > 0) && (
                <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--saboro-red)] text-white text-[10px] font-extrabold flex items-center justify-center shadow tabular-nums">
                  {cartQty > 0 ? cartQty : activeOrdersCount}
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
            className="sheet-slide-up w-full max-w-[480px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] border-t md:border border-[var(--saboro-border)] rounded-t-3xl md:rounded-3xl p-5 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-[var(--saboro-border)] rounded-full mx-auto mb-4 md:hidden" />
            <h3 className="text-lg font-extrabold text-[var(--saboro-text)] mb-1">Onde vamos entregar?</h3>
            <p className="text-xs text-[var(--saboro-muted)] mb-4">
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
                        ? 'bg-red-50 dark:bg-red-950/40 border border-[var(--saboro-red)]/35 text-[var(--saboro-red)]'
                        : 'bg-[var(--saboro-surface-alt)] hover:bg-red-50/70 dark:hover:bg-red-950/25 text-[var(--saboro-text)]'
                    }`}
                  >
                    <span>
                      📍 {n.label} ({n.cityState.split(' - ')[1]})
                    </span>
                    <span
                      className={`text-xs font-extrabold tabular-nums ${
                        n.extraFee === 0 ? 'text-[var(--saboro-green)]' : 'text-[var(--saboro-muted)]'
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
            className="sheet-slide-up w-full max-w-[480px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] border-t md:border border-[var(--saboro-border)] rounded-t-3xl md:rounded-3xl p-5 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-[var(--saboro-border)] rounded-full mx-auto mb-4 md:hidden" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-[var(--saboro-text)]">Notificações</h3>
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
                  }
                  className="text-xs font-extrabold text-[var(--saboro-red)]"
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
                      ? 'bg-red-50/50 dark:bg-red-950/35 border-red-200/70 dark:border-red-900/50'
                      : 'bg-[var(--saboro-surface-alt)] border-[var(--saboro-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[var(--saboro-text)]">{notif.title}</p>
                    <span className="text-[10px] font-semibold text-[var(--saboro-muted)] shrink-0">
                      {notif.time}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--saboro-muted)] mt-1 leading-relaxed">{notif.body}</p>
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

      {/* Acesso Restrito (oculto da interface do cliente; abre por /parceiros, /admin ou 5 toques no selo) */}
      {isRestrictedGateOpen && (
        <div
          onClick={() => setIsRestrictedGateOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Acesso restrito"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold">Acesso Restrito</h3>
              <button
                type="button"
                onClick={() => setIsRestrictedGateOpen(false)}
                className="w-8 h-8 rounded-full bg-[var(--saboro-surface-alt)] text-xs font-extrabold"
                aria-label="Fechar"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-[var(--saboro-muted)]">
              Rotas diretas: <span className="font-bold">/parceiros</span> ou{' '}
              <span className="font-bold">/admin</span>
            </p>
            <button
              type="button"
              onClick={() => {
                setIsRestrictedGateOpen(false);
                setIsPartnerAuthOpen(true);
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/parceiros');
                }
              }}
              className="w-full py-3 px-4 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold flex items-center justify-between transition"
            >
              <span>🏪 Painel do Dono (Parceiros)</span>
              <span>&gt;</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRestrictedGateOpen(false);
                setAdminEntryConfig({ role: 'master', storeId: null });
                setIsAdminMode(true);
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/admin');
                }
              }}
              className="w-full py-3 px-4 rounded-2xl bg-neutral-950 hover:bg-neutral-900 text-amber-400 text-xs font-extrabold flex items-center justify-between transition"
            >
              <span>👑 Master Admin</span>
              <span>&gt;</span>
            </button>
          </div>
        </div>
      )}

      {/* Splash Screen Inicial */}
      <SplashScreen visible={showSplash} onFinish={() => setShowSplash(false)} />
    </div>
      )}
    </>
  );
}
