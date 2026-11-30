import { initializeApp } from 'firebase/app';
import { getStorage } from 'firebase/storage';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { AdminOrderLifecycleStatus, Coupon, Restaurant } from './types/saboro';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_BOOTSTRAP_EMAIL = 'kaciodev@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuthState(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function isVerifiedAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL
  );
}


export interface PlatformConfigData {
  stores: Restaurant[];
  coupons: Coupon[];
  commissionPct: number;
}

export function subscribePlatformConfig(
  onData: (config: PlatformConfigData | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platform_config', 'saboro'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data();
      if (!Array.isArray(data.stores) || !Array.isArray(data.coupons)) return;
      onData({
        stores: data.stores.map((store) => ({
          ...(store as Restaurant),
          ownerName: '',
          revenue: 0,
          liveOrders: [],
        })),
        coupons: data.coupons as Coupon[],
        commissionPct:
          typeof data.commissionPct === 'number'
            ? Math.max(0, Math.min(50, data.commissionPct))
            : 10,
      });
    },
    (error) => {
      console.error('Falha ao sincronizar a configuração pública do Saborô:', error);
      onError?.(error);
    }
  );
}


export function subscribeMasterPlatformConfig(
  onData: (config: PlatformConfigData | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!isVerifiedAdminUser(auth.currentUser)) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'platform_config', 'master'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data();
      if (!Array.isArray(data.stores) || !Array.isArray(data.coupons)) return;
      onData({
        stores: data.stores as Restaurant[],
        coupons: data.coupons as Coupon[],
        commissionPct:
          typeof data.commissionPct === 'number'
            ? Math.max(0, Math.min(50, data.commissionPct))
            : 10,
      });
    },
    (error) => {
      console.error('Falha ao sincronizar os dados privados do Master:', error);
      onError?.(error);
    }
  );
}

export async function savePlatformConfig(config: PlatformConfigData): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedAdminUser(user)) {
    throw new Error('Somente o Master verificado pode publicar configurações da plataforma.');
  }

  // Pedidos ao vivo, faturamento e nome interno do responsável nunca são publicados.
  const publicStores = config.stores.map(
    ({ ownerName: _ownerName, revenue: _revenue, liveOrders: _liveOrders, ...store }) => store
  );
  const masterStores = config.stores.map(
    ({ liveOrders: _liveOrders, ...store }) => ({ ...store, liveOrders: [] })
  );

  const batch = writeBatch(db);
  const updatedAt = serverTimestamp();
  batch.set(doc(db, 'platform_config', 'saboro'), {
    stores: publicStores,
    coupons: config.coupons,
    updatedAt,
  });
  // Dados internos e comissão ficam em documento legível somente pelo Master.
  // A fila de pedidos é reconstruída pela coleção orders, evitando guardar PII duplicada.
  batch.set(doc(db, 'platform_config', 'master'), {
    stores: masterStores,
    coupons: config.coupons,
    commissionPct: Math.max(0, Math.min(50, config.commissionPct)),
    updatedAt,
  });
  // Alterações feitas pelo Master também são refletidas no catálogo que o parceiro publica ao cliente.
  config.stores.forEach((store) => {
    batch.set(doc(db, 'partner_catalog', store.id), {
      storeId: store.id,
      storeName: store.name,
      whatsapp: (store.whatsappDisplay || store.whatsappNumber || '').replace(/\\D/g, '').slice(0, 30),
      isOpen: Boolean(store.isOpen),
      menu: store.menu || [],
      coupons: config.coupons.filter((coupon) => coupon.restaurantId === store.id),
      updatedAt,
    });
  });
  await batch.commit();
}


export interface PartnerCatalogDoc {
  storeId: string;
  storeName: string;
  whatsapp: string;
  isOpen: boolean;
  menu: Restaurant['menu'];
  coupons: Coupon[];
}

export function subscribePartnerCatalog(
  onData: (catalogs: PartnerCatalogDoc[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'partner_catalog'),
    (snapshot) => {
      onData(snapshot.docs.map((item) => item.data() as PartnerCatalogDoc));
    },
    (error) => {
      console.error('Falha ao sincronizar cardápios de parceiros:', error);
      onError?.(error);
    }
  );
}

export async function savePartnerCatalog(
  storeId: string,
  catalog: Omit<PartnerCatalogDoc, 'storeId'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user || (user.uid !== storeId && !isVerifiedAdminUser(user))) {
    throw new Error('Somente o responsável pela loja pode alterar seu cardápio.');
  }
  await setDoc(doc(db, 'partner_catalog', storeId), {
    storeId,
    storeName: catalog.storeName.trim().slice(0, 120),
    whatsapp: catalog.whatsapp.replace(/\\D/g, '').slice(0, 30),
    isOpen: Boolean(catalog.isOpen),
    menu: catalog.menu,
    coupons: catalog.coupons,
    updatedAt: serverTimestamp(),
  });
}

export interface FirestoreOrderDoc {
  id: string;
  codigo: string;
  restaurantId: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  clienteNome: string;
  clienteTelefone: string;
  endereco: string;
  resumoItens: string;
  formaPagamento: string;
  total: number;
  status: AdminOrderLifecycleStatus;
  horario: string;
  ownerUid: string;
}

export interface FirestoreTrackingDoc {
  id: string;
  codigo: string;
  restaurantId: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  resumoItens: string;
  total: number;
  status: AdminOrderLifecycleStatus;
  horario: string;
  ownerUid: string;
}

function sanitizeId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/^#/, '').replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function clampStr(val: string, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = val.trim();
  const base = trimmed.length >= minLen ? trimmed : fallback;
  return base.slice(0, maxLen);
}

export async function createFirestoreOrder(input: {
  id: string;
  restaurantId: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  clienteNome: string;
  clienteTelefone: string;
  endereco: string;
  resumoItens: string;
  formaPagamento: string;
  total: number;
  horario: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const orderId = sanitizeId(input.id, `SB-${Date.now()}`);
  const restaurantId = sanitizeId(input.restaurantId, 'saboro-loja');
  const codigo = clampStr(input.id.replace(/^#/, ''), orderId, 2, 64);
  const lojaNome = clampStr(input.lojaNome, 'Restaurante Saborô', 1, 120);
  const lojaWhatsapp = input.lojaWhatsapp
    ? clampStr(input.lojaWhatsapp.replace(/\D/g, ''), '5599999999999', 8, 30)
    : undefined;
  const clienteNome = clampStr(input.clienteNome, 'Cliente Saborô', 1, 120);
  const clienteTelefone = clampStr(input.clienteTelefone, '(99) 99999-9999', 8, 30);
  const endereco = clampStr(input.endereco, 'Centro, Balsas - MA', 3, 240);
  const resumoItens = clampStr(input.resumoItens, '1x Pedido Saborô', 1, 600);
  const formaPagamento = clampStr(input.formaPagamento, 'PIX', 1, 160);
  const horario = clampStr(input.horario, 'Agora mesmo', 1, 40);
  const total = Math.min(100000, Math.max(0, Number(input.total) || 0));

  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const orderPayload: Record<string, unknown> = {
      id: orderId,
      codigo,
      restaurantId,
      lojaNome,
      clienteNome,
      clienteTelefone,
      endereco,
      resumoItens,
      formaPagamento,
      total,
      status: 'aguardando_pix' as AdminOrderLifecycleStatus,
      horario,
      ownerUid: user.uid,
      createdAt: now,
      updatedAt: now,
    };
    if (lojaWhatsapp) orderPayload.lojaWhatsapp = lojaWhatsapp;

    const trackingPayload: Record<string, unknown> = {
      id: orderId,
      codigo,
      restaurantId,
      lojaNome,
      resumoItens,
      total,
      status: 'aguardando_pix' as AdminOrderLifecycleStatus,
      horario,
      ownerUid: user.uid,
      updatedAt: now,
    };
    if (lojaWhatsapp) trackingPayload.lojaWhatsapp = lojaWhatsapp;

    batch.set(doc(db, 'orders', orderId), orderPayload);
    batch.set(doc(db, 'order_tracking', orderId), trackingPayload);

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface PartnerStoreDoc {
  ownerId: string;
  nome: string;
  whatsapp: string;
  email: string;
  aberta: boolean;
}

export async function getPartnerStoreByUid(uid: string): Promise<PartnerStoreDoc | null> {
  if (!uid) return null;
  const path = `stores/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'stores', uid));
    if (!snap.exists()) return null;
    return snap.data() as PartnerStoreDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateFirestoreOrderStatus(
  orderId: string,
  novoStatus: AdminOrderLifecycleStatus
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;

  const cleanId = sanitizeId(orderId, '');
  if (!cleanId) return false;

  const isAdmin = isVerifiedAdminUser(user);
  let isPartnerOwner = false;
  if (!isAdmin) {
    try {
      const storeSnap = await getDoc(doc(db, 'stores', user.uid));
      isPartnerOwner = storeSnap.exists();
    } catch {
      isPartnerOwner = false;
    }
  }
  if (!isAdmin && !isPartnerOwner) return false;

  const path = `orders/${cleanId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const orderPayload: Record<string, unknown> = {
      status: novoStatus,
      updatedAt: now,
    };

    if (novoStatus === 'pix_recebido') orderPayload.pixConfirmedAt = now;
    if (novoStatus === 'em_rota') orderPayload.dispatchedAt = now;
    if (novoStatus === 'concluido') orderPayload.completedAt = now;

    batch.update(doc(db, 'orders', cleanId), orderPayload);
    batch.update(doc(db, 'order_tracking', cleanId), {
      status: novoStatus,
      updatedAt: now,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribePublicOrderTracking(
  orderId: string,
  onData: (tracking: FirestoreTrackingDoc | null) => void
): Unsubscribe {
  const cleanId = sanitizeId(orderId, '');
  if (!cleanId) {
    onData(null);
    return () => {};
  }

  const path = `order_tracking/${cleanId}`;
  return onSnapshot(
    doc(db, 'order_tracking', cleanId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as FirestoreTrackingDoc);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeOrdersForUser(
  user: User,
  onData: (orders: FirestoreOrderDoc[]) => void,
  isPartnerStore = false
): Unsubscribe {
  if (!user.emailVerified && !isPartnerStore) {
    onData([]);
    return () => {};
  }

  const path = 'orders';
  const q = isVerifiedAdminUser(user)
    ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))
    : isPartnerStore
      ? query(collection(db, 'orders'), where('restaurantId', '==', user.uid), limit(100))
      : query(collection(db, 'orders'), where('ownerUid', '==', user.uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as FirestoreOrderDoc);
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
