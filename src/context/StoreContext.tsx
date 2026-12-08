import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  assetPath,
  DEFAULT_LEGAL_CERTIFICATES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SETTINGS,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_STORE_ADDRESS,
  DEFAULT_STORE_COORDS,
  LEGACY_DEFAULT_STORE_ADDRESS,
  LEGACY_DEFAULT_STORE_COORDS,
  LEGACY_YUNZAN_LOGO_FILENAME,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  YUNZAN_LOGO_PATH,
} from '../data/seedData';
import {
  auth,
  resolveUserRole,
  signInWithGooglePopup,
  signOutFirebase,
  syncFirebaseUserDoc,
} from '../lib/firebase';
import {
  adminUpdateCrmCustomerInFirestore,
  bootstrapFirestoreCatalog,
  deleteBannerInFirestore,
  deleteCategoryInFirestore,
  deleteProductInFirestore,
  fetchAnalyticsEventsFromFirestore,
  fetchOrderTrackingFromFirestore,
  fetchPrivateDataFromFirestore,
  fetchPublicCatalogFromFirestore,
  isOfflineNetworkError,
  placeOrderInFirestore,
  saveBannerInFirestore,
  saveCategoryInFirestore,
  saveProductInFirestore,
  saveSettingsInFirestore,
  subscribeAnalyticsEventsFromFirestore,
  subscribePrivateDataFromFirestore,
  subscribePublicCatalogFromFirestore,
  updateInvoiceStatusInFirestore,
  updateOrderStatusInFirestore,
  upsertCrmCustomerInFirestore,
  writeAnalyticsEventBatchToFirestore,
} from '../lib/firestoreStore';
import {
  drainPendingAnalyticsBatches,
  getPendingClickCount,
  recordProductEngagement,
  restorePendingAnalyticsBatches,
} from '../lib/analyticsTracker';
import {
  AnalyticsEventBatch,
  AuthSession,
  Banner,
  CRMCustomer,
  CartItem,
  CatalogViewMode,
  Category,
  CompletedTransaction,
  DisplayCurrency,
  ExchangeRatesSnapshot,
  GridDensity,
  Invoice,
  InvoiceStatus,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethodId,
  Product,
  Review,
  SortMode,
  StoreSettings,
  UserSavedOptions,
} from '../types';
import {
  fetchLiveVenezuelaRates,
  readCachedExchangeRates,
  shouldAutoRefreshRates,
} from '../utils/exchangeRates';
import { buildOrderWhatsAppUrl, computeFiscalBreakdown } from '../utils/formatters';
import {
  hydrateLocalArray,
  hydrateLocalObject,
  idbGet,
  idbSet,
  persistLocalCollection,
} from '../utils/localDb';
import {
  enqueueOfflineMutation,
  getOfflineOutbox,
  markProductDeletedByAdmin,
  OfflineMutation,
  readAdminDeletedProductIds,
  readCatalogBootstrapped,
  readKnownRemoteProductIds,
  readOfflineModePref,
  setOfflineOutbox,
  unmarkProductDeletedByAdmin,
  writeCatalogBootstrapped,
  writeKnownRemoteProductIds,
  writeLastSyncTime,
  writeOfflineModePref,
} from '../utils/offlineSync';
import { recompressDataUrlIfNeeded } from '../utils/imageCompressor';
import {
  getSocialPlatformMeta,
  inferSocialPlatformFromUrl,
  normalizeSocialLinks,
  sanitizeExternalSocialUrl,
  VALID_SOCIAL_PLATFORMS,
} from '../utils/socialLinks';
import { sanitizeWorkerVerifyUrl } from '../utils/turnstile';

const STORAGE_KEYS = {
  CART: 'yunzan_cart_v1',
  PRODUCTS: 'yunzan_products_v2',
  PRODUCTS_LEGACY: 'yunzan_products_v1',
  REMOTE_PRODUCTS_CACHE: 'yunzan_remote_products_cache_v1',
  CATEGORIES: 'yunzan_categories_v2',
  BANNERS: 'yunzan_banners_v2',
  ORDERS: 'yunzan_orders_v2',
  INVOICES: 'yunzan_invoices_v1',
  TRANSACTIONS: 'yunzan_transactions_v2',
  CRM: 'yunzan_crm_v2',
  SETTINGS: 'yunzan_settings_v3',
  SAVED_OPTIONS: 'yunzan_saved_options_v1',
};

export const DEFAULT_SAVED_OPTIONS: UserSavedOptions = {
  displayCurrency: 'USD',
  defaultCategory: 'all',
  defaultSort: 'recientes',
  catalogView: 'grouped',
  gridDensity: 'comfortable',
  sidebarPinned: false,
  savedProductIds: [],
};

function sanitizeSavedOptions(raw: Partial<UserSavedOptions> | null | undefined): UserSavedOptions {
  if (!raw || typeof raw !== 'object') return DEFAULT_SAVED_OPTIONS;
  const validCurrencies: DisplayCurrency[] = ['USD', 'VES_BCV', 'USDT_BINANCE'];
  const validViews: CatalogViewMode[] = ['grouped', 'grid'];
  const validDensity: GridDensity[] = ['comfortable', 'compact'];
  const validSorts: SortMode[] = [
    'recientes',
    'relevancia',
    'menor-precio',
    'mayor-precio',
    'mas-vendidos',
  ];

  return {
    displayCurrency: validCurrencies.includes(raw.displayCurrency as DisplayCurrency)
      ? (raw.displayCurrency as DisplayCurrency)
      : DEFAULT_SAVED_OPTIONS.displayCurrency,
    defaultCategory:
      typeof raw.defaultCategory === 'string' && raw.defaultCategory.trim()
        ? raw.defaultCategory.trim()
        : DEFAULT_SAVED_OPTIONS.defaultCategory,
    defaultSort: validSorts.includes(raw.defaultSort as SortMode)
      ? (raw.defaultSort as SortMode)
      : DEFAULT_SAVED_OPTIONS.defaultSort,
    catalogView: validViews.includes(raw.catalogView as CatalogViewMode)
      ? (raw.catalogView as CatalogViewMode)
      : DEFAULT_SAVED_OPTIONS.catalogView,
    gridDensity: validDensity.includes(raw.gridDensity as GridDensity)
      ? (raw.gridDensity as GridDensity)
      : DEFAULT_SAVED_OPTIONS.gridDensity,
    sidebarPinned: Boolean(raw.sidebarPinned),
    savedProductIds: Array.isArray(raw.savedProductIds)
      ? Array.from(new Set(raw.savedProductIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)))
      : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

const SEED_PRODUCT_ID_SET = new Set(SEED_PRODUCTS.map((p) => p.id));

function mergeProductsNonDestructively(params: {
  remoteProducts: Product[];
  localProducts: Product[];
  outbox: OfflineMutation[];
  adminDeletedIds: Set<string>;
  knownRemoteIds: Set<string>;
}): Product[] {
  const { remoteProducts, localProducts, outbox, adminDeletedIds, knownRemoteIds } = params;
  const pendingSaves = new Map<string, Product>();
  const pendingDeletes = new Set<string>();
  for (const item of outbox) {
    if (item.kind === 'save_product') {
      pendingSaves.set(item.entityId, item.payload);
    } else if (item.kind === 'delete_product') {
      pendingDeletes.add(item.entityId);
    }
  }

  const excludedIds = new Set<string>(adminDeletedIds);
  for (const id of pendingDeletes) {
    excludedIds.add(id);
  }

  const remoteIdSet = new Set(remoteProducts.map((p) => p.id));
  const mergedMap = new Map<string, Product>();

  // Conservar todo el inventario local que no fue eliminado explícitamente por el administrador
  for (const localProd of localProducts) {
    if (!localProd || typeof localProd.id !== 'string') continue;
    if (excludedIds.has(localProd.id)) continue;
    const removedByRemoteAdmin =
      knownRemoteIds.has(localProd.id) &&
      !remoteIdSet.has(localProd.id) &&
      !pendingSaves.has(localProd.id);
    if (!removedByRemoteAdmin) {
      mergedMap.set(localProd.id, localProd);
    }
  }

  // Combinar productos de Firestore: Firestore es autoritativo para artículos sincronizados
  // (las ediciones pendientes en outbox se aplican en el paso 3).
  for (const remoteProd of remoteProducts) {
    if (!remoteProd || typeof remoteProd.id !== 'string') continue;
    if (excludedIds.has(remoteProd.id)) continue;
    mergedMap.set(remoteProd.id, remoteProd);
  }

  // Priorizar cambios pendientes de la cola offline
  for (const [id, pendingProd] of pendingSaves.entries()) {
    if (!excludedIds.has(id)) {
      mergedMap.set(id, pendingProd);
    }
  }

  return Array.from(mergedMap.values()).sort((a, b) => {
    const ta = a.created_at ? Date.parse(a.created_at) : 0;
    const tb = b.created_at ? Date.parse(b.created_at) : 0;
    if (tb !== ta) return tb - ta;
    return a.name.localeCompare(b.name, 'es');
  });
}

function mergeRemoteCategoriesWithOutbox(
  remoteCategories: Category[],
  outbox: OfflineMutation[]
): Category[] {
  const pendingSaves = new Map<string, Category>();
  const pendingDeletes = new Set<string>();
  for (const item of outbox) {
    if (item.kind === 'save_category') {
      pendingSaves.set(item.entityId, item.payload);
    } else if (item.kind === 'delete_category') {
      pendingDeletes.add(item.entityId);
    }
  }
  const map = new Map<string, Category>();
  for (const c of remoteCategories) {
    if (!pendingDeletes.has(c.id)) map.set(c.id, c);
  }
  for (const [id, c] of pendingSaves.entries()) {
    if (!pendingDeletes.has(id)) map.set(id, c);
  }
  return Array.from(map.values()).sort((a, b) => a.sort_order - b.sort_order);
}

function mergeRemoteBannersWithOutbox(
  remoteBanners: Banner[],
  outbox: OfflineMutation[]
): Banner[] {
  const pendingSaves = new Map<string, Banner>();
  const pendingDeletes = new Set<string>();
  for (const item of outbox) {
    if (item.kind === 'save_banner') {
      pendingSaves.set(item.entityId, item.payload);
    } else if (item.kind === 'delete_banner') {
      pendingDeletes.add(item.entityId);
    }
  }
  const map = new Map<string, Banner>();
  for (const b of remoteBanners) {
    if (!pendingDeletes.has(b.id)) map.set(b.id, b);
  }
  for (const [id, b] of pendingSaves.entries()) {
    if (!pendingDeletes.has(id)) map.set(id, b);
  }
  return Array.from(map.values()).sort((a, b) => a.sort_order - b.sort_order);
}

function mergeRemoteCrmWithOutbox(
  remoteCrm: CRMCustomer[],
  outbox: OfflineMutation[]
): CRMCustomer[] {
  const map = new Map<string, CRMCustomer>();
  for (const item of remoteCrm) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  for (const mut of outbox) {
    if (mut.kind === 'upsert_crm' && mut.payload) {
      const existing = map.get(mut.entityId);
      map.set(mut.entityId, existing ? { ...existing, ...mut.payload } : mut.payload);
    } else if (mut.kind === 'admin_update_crm' && mut.payload) {
      const existing = map.get(mut.entityId);
      if (existing) {
        map.set(mut.entityId, { ...existing, ...mut.payload.patch });
      }
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || '')
  );
}

function normalizeLegacyStoreLocationSettings(
  raw: Partial<StoreSettings> | null | undefined
): Partial<StoreSettings> {
  if (!raw || typeof raw !== 'object') return {};
  const next: Partial<StoreSettings> = { ...raw };

  const lat = Number(raw.store_lat);
  const lng = Number(raw.store_lng);
  const address = typeof raw.store_address === 'string' ? raw.store_address.trim() : '';
  const isLegacyAddress = !address || address === LEGACY_DEFAULT_STORE_ADDRESS;
  const isLegacyCoords =
    (!Number.isFinite(lat) || Math.abs(lat - LEGACY_DEFAULT_STORE_COORDS.lat) < 0.0001) &&
    (!Number.isFinite(lng) || Math.abs(lng - LEGACY_DEFAULT_STORE_COORDS.lng) < 0.0001);

  if (isLegacyAddress && isLegacyCoords) {
    next.store_address = DEFAULT_STORE_ADDRESS;
    next.store_lat = DEFAULT_STORE_COORDS.lat;
    next.store_lng = DEFAULT_STORE_COORDS.lng;
  }

  const rawLogo = typeof raw.logo_url === 'string' ? raw.logo_url.trim() : '';
  if (!rawLogo || rawLogo.includes(LEGACY_YUNZAN_LOGO_FILENAME)) {
    next.logo_url = assetPath(YUNZAN_LOGO_PATH);
  }

  if (!raw.primary_color || raw.primary_color.toUpperCase() === '#C9A962') {
    next.primary_color = DEFAULT_SETTINGS.primary_color;
  }
  if (!raw.secondary_color || raw.secondary_color.toUpperCase() === '#18181B') {
    next.secondary_color = DEFAULT_SETTINGS.secondary_color;
  }
  if (!raw.background_color || raw.background_color.toUpperCase() === '#FAF7F2') {
    next.background_color = DEFAULT_SETTINGS.background_color;
  }

  if (!Array.isArray(raw.legal_certificates) || raw.legal_certificates.length === 0) {
    next.legal_certificates = DEFAULT_LEGAL_CERTIFICATES;
  }

  return next;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function productFingerprint(p: Product): string {
  return [
    p.id,
    p.name,
    p.slug,
    p.description,
    p.category_slug,
    p.price,
    p.sale_price ?? '',
    p.stock,
    p.featured ? '1' : '0',
    p.best_seller ? '1' : '0',
    p.flash_deal ? '1' : '0',
    p.active ? '1' : '0',
    p.updated_at || '',
    p.images.join('|'),
    p.variants.colors.join('|'),
    p.variants.sizes.join('|'),
  ].join('::');
}

interface CheckoutInput {
  customerName: string;
  customerDocument: string;
  customerPhone: string;
  customerAddress: string;
  customerNotes: string;
  paymentMethod: PaymentMethodId;
  paymentReference: string;
}

interface StoreContextValue {
  isLoading: boolean;
  isOnline: boolean;
  offlineModeEnabled: boolean;
  effectiveOffline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  toggleOfflineMode: (next?: boolean) => Promise<void>;
  syncPendingChanges: () => Promise<void>;
  products: Product[];
  categories: Category[];
  banners: Banner[];
  orders: Order[];
  invoices: Invoice[];
  transactions: CompletedTransaction[];
  crmCustomers: CRMCustomer[];
  reviews: Review[];
  settings: StoreSettings;
  rates: ExchangeRatesSnapshot;
  ratesLoading: boolean;
  refreshExchangeRates: (force?: boolean) => Promise<ExchangeRatesSnapshot>;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  selectedInvoice: Invoice | null;
  setSelectedInvoice: (invoice: Invoice | null) => void;
  authSession: AuthSession | null;
  addToCart: (product: Product, quantity?: number, color?: string, size?: string) => void;
  updateCartQty: (productId: string, color: string | undefined, size: string | undefined, delta: number) => void;
  removeFromCart: (productId: string, color?: string, size?: string) => void;
  clearCart: () => void;
  placeOrder: (input: CheckoutInput) => Promise<{ order: Order; invoice: Invoice; whatsappUrl: string }>;
  trackOrder: (orderCode: string) => Promise<Order | null>;
  loginWithGoogle: () => Promise<AuthSession>;
  logout: () => Promise<void>;
  saveProduct: (product: Omit<Product, 'id' | 'sales_count'> & { id?: string }) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  saveCategory: (category: Omit<Category, 'id'> & { id?: string }) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveBanner: (banner: Omit<Banner, 'id'> & { id?: string }) => Promise<void>;
  deleteBanner: (id: string) => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus, internalNotes?: string) => Promise<void>;
  updateInvoiceStatus: (invoiceId: string, status: InvoiceStatus) => Promise<void>;
  saveSettings: (next: StoreSettings) => Promise<void>;
  upsertMyCRMProfile: (profile: Partial<CRMCustomer> & { full_name: string }) => Promise<CRMCustomer>;
  adminUpdateCRMCustomer: (id: string, patch: Partial<CRMCustomer>) => Promise<void>;
  seedDemoCatalog: () => Promise<void>;
  importProductsMerge: (incoming: Product[]) => Promise<{ added: number; skipped: number }>;
  refreshData: () => Promise<void>;
  savedOptions: UserSavedOptions;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  saveUserOptions: (next: Partial<UserSavedOptions> | UserSavedOptions) => void;
  resetUserOptions: () => void;
  toggleSavedProduct: (productId: string) => void;
  analyticsEvents: AnalyticsEventBatch[];
  flushPendingAnalytics: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineModeEnabled, setOfflineModeEnabled] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const [products, setProducts] = useState<Product[]>(() =>
    readStorage(STORAGE_KEYS.PRODUCTS, SEED_PRODUCTS)
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    readStorage(STORAGE_KEYS.CATEGORIES, SEED_CATEGORIES)
  );
  const [banners, setBanners] = useState<Banner[]>(() =>
    readStorage(STORAGE_KEYS.BANNERS, SEED_BANNERS)
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    readStorage(STORAGE_KEYS.ORDERS, [])
  );
  const [invoices, setInvoices] = useState<Invoice[]>(() =>
    readStorage(STORAGE_KEYS.INVOICES, [])
  );
  const [transactions, setTransactions] = useState<CompletedTransaction[]>(() =>
    readStorage(STORAGE_KEYS.TRANSACTIONS, [])
  );
  const [crmCustomers, setCrmCustomers] = useState<CRMCustomer[]>(() =>
    readStorage(STORAGE_KEYS.CRM, [])
  );
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS);
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const rawStored = readStorage<StoreSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    const stored = normalizeLegacyStoreLocationSettings(rawStored);
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      payment_methods: Array.isArray(stored.payment_methods)
        ? stored.payment_methods
        : DEFAULT_PAYMENT_METHODS,
    };
  });
  const [rates, setRates] = useState<ExchangeRatesSnapshot>(() =>
    readCachedExchangeRates(DEFAULT_SETTINGS.bcv_rate, DEFAULT_SETTINGS.binance_usdt_rate)
  );
  const [ratesLoading, setRatesLoading] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => readStorage(STORAGE_KEYS.CART, []));
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [savedOptions, setSavedOptions] = useState<UserSavedOptions>(() =>
    sanitizeSavedOptions(readStorage<Partial<UserSavedOptions>>(STORAGE_KEYS.SAVED_OPTIONS, {}))
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [analyticsEvents, setAnalyticsEvents] = useState<AnalyticsEventBatch[]>([]);

  const isLocalHydratedRef = useRef(false);
  const analyticsFlushInFlightRef = useRef<Promise<void> | null>(null);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const lastRemoteSyncRef = useRef(0);
  const lastCatalogSnapshotAtRef = useRef(0);
  const bootstrappedRef = useRef(false);
  const adminDeletedProductIdsRef = useRef<Set<string>>(new Set());
  const knownRemoteProductIdsRef = useRef<Set<string>>(new Set());
  const catalogBootstrappedRef = useRef(false);
  const backfillingLocalProductsRef = useRef(false);

  const productsRef = useRef(products);
  productsRef.current = products;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const invoicesRef = useRef(invoices);
  invoicesRef.current = invoices;
  const crmCustomersRef = useRef(crmCustomers);
  crmCustomersRef.current = crmCustomers;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const ratesRef = useRef(rates);
  ratesRef.current = rates;
  const authSessionRef = useRef(authSession);
  authSessionRef.current = authSession;
  const offlineModeRef = useRef(offlineModeEnabled);
  offlineModeRef.current = offlineModeEnabled;
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const effectiveOffline = !isOnline || offlineModeEnabled;

  useEffect(() => {
    writeStorage(STORAGE_KEYS.CART, cart);
  }, [cart]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Hidratación instantánea offline-first desde IndexedDB
  useEffect(() => {
    let cancelled = false;

    const hydrateAll = async () => {
      try {
        const rawIdbProducts = await idbGet<Product[]>(STORAGE_KEYS.PRODUCTS);
        const [
          hydratedProducts,
          remoteCache,
          hydratedCategories,
          hydratedBanners,
          hydratedOrders,
          hydratedInvoices,
          hydratedTransactions,
          hydratedCrm,
          hydratedSettings,
          hydratedSavedOptions,
          offlinePref,
          outbox,
          deletedIdsList,
          knownRemoteList,
          bootstrappedFlag,
        ] = await Promise.all([
          hydrateLocalArray<Product>(
            STORAGE_KEYS.PRODUCTS,
            [STORAGE_KEYS.PRODUCTS_LEGACY],
            SEED_PRODUCTS
          ),
          idbGet<Product[]>(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE),
          hydrateLocalArray<Category>(STORAGE_KEYS.CATEGORIES, [], SEED_CATEGORIES),
          hydrateLocalArray<Banner>(STORAGE_KEYS.BANNERS, [], SEED_BANNERS),
          hydrateLocalArray<Order>(STORAGE_KEYS.ORDERS, [], []),
          hydrateLocalArray<Invoice>(STORAGE_KEYS.INVOICES, [], []),
          hydrateLocalArray<CompletedTransaction>(STORAGE_KEYS.TRANSACTIONS, [], []),
          hydrateLocalArray<CRMCustomer>(STORAGE_KEYS.CRM, [], []),
          hydrateLocalObject<StoreSettings>(STORAGE_KEYS.SETTINGS, [], DEFAULT_SETTINGS),
          idbGet<Partial<UserSavedOptions>>(STORAGE_KEYS.SAVED_OPTIONS),
          readOfflineModePref(),
          getOfflineOutbox(),
          readAdminDeletedProductIds(),
          readKnownRemoteProductIds(),
          readCatalogBootstrapped(),
        ]);

        if (cancelled) return;

        const deletedSet = new Set(deletedIdsList);
        for (const item of outbox) {
          if (item.kind === 'delete_product') {
            deletedSet.add(item.entityId);
          }
        }
        adminDeletedProductIdsRef.current = deletedSet;
        knownRemoteProductIdsRef.current = new Set(knownRemoteList);
        catalogBootstrappedRef.current = bootstrappedFlag;
        if (bootstrappedFlag) {
          bootstrappedRef.current = true;
        }

        const adminEmptiedCatalog =
          Array.isArray(rawIdbProducts) &&
          rawIdbProducts.length === 0 &&
          (bootstrappedFlag || deletedSet.size > 0);

        const rawBaseProducts = adminEmptiedCatalog
          ? []
          : hydratedProducts.length > 0
          ? hydratedProducts
          : Array.isArray(remoteCache) && remoteCache.length > 0
          ? remoteCache
          : SEED_PRODUCTS;

        const baseProducts = mergeProductsNonDestructively({
          remoteProducts: [],
          localProducts: rawBaseProducts,
          outbox,
          adminDeletedIds: deletedSet,
          knownRemoteIds: new Set<string>(),
        });

        setProducts(baseProducts);
        setCategories(hydratedCategories);
        setBanners(hydratedBanners);
        setOrders(hydratedOrders);
        setInvoices(hydratedInvoices);
        setTransactions(hydratedTransactions);
        setCrmCustomers(hydratedCrm);
        const normalizedHydratedSettings = normalizeLegacyStoreLocationSettings(hydratedSettings);
        setSettings({
          ...DEFAULT_SETTINGS,
          ...normalizedHydratedSettings,
          payment_methods: Array.isArray(normalizedHydratedSettings.payment_methods)
            ? normalizedHydratedSettings.payment_methods
            : DEFAULT_PAYMENT_METHODS,
          social_links: Array.isArray(normalizedHydratedSettings.social_links)
            ? normalizeSocialLinks(normalizedHydratedSettings.social_links)
            : DEFAULT_SOCIAL_LINKS,
        });

        const localOpt = sanitizeSavedOptions(
          readStorage<Partial<UserSavedOptions>>(STORAGE_KEYS.SAVED_OPTIONS, {})
        );
        const idbOpt = sanitizeSavedOptions(hydratedSavedOptions);
        const localTime = localOpt.updatedAt ? Date.parse(localOpt.updatedAt) : 0;
        const idbTime = idbOpt.updatedAt ? Date.parse(idbOpt.updatedAt) : 0;
        setSavedOptions(idbTime > localTime ? idbOpt : localOpt);

        setOfflineModeEnabled(offlinePref);
        offlineModeRef.current = offlinePref;
        setPendingSyncCount(outbox.length);
      } finally {
        if (!cancelled) {
          isLocalHydratedRef.current = true;
          setIsLoading(false);
        }
      }
    };

    void hydrateAll();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persistencia automática por colección en IndexedDB tras hidratar (soporta modo offline completo)
  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.PRODUCTS, products);
    }
  }, [products]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.CATEGORIES, categories);
    }
  }, [categories]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.BANNERS, banners);
    }
  }, [banners]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.ORDERS, orders);
    }
  }, [orders]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.INVOICES, invoices);
    }
  }, [invoices]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.TRANSACTIONS, transactions);
    }
  }, [transactions]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.CRM, crmCustomers);
    }
  }, [crmCustomers]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.SETTINGS, settings);
    }
  }, [settings]);

  useEffect(() => {
    if (isLocalHydratedRef.current) {
      writeStorage(STORAGE_KEYS.SAVED_OPTIONS, savedOptions);
      void idbSet(STORAGE_KEYS.SAVED_OPTIONS, savedOptions);
    }
  }, [savedOptions]);

  const queueMutation = useCallback(async (mutation: OfflineMutation) => {
    const next = await enqueueOfflineMutation(mutation);
    setPendingSyncCount(next.length);
  }, []);

  const applyRemoteProductsSync = useCallback(
    async (remoteProducts: Product[], allowAdminBackfill: boolean) => {
      const outbox = await getOfflineOutbox();
      let localBase = productsRef.current;

      if (!isLocalHydratedRef.current) {
        const [idbProds, deletedList, knownList] = await Promise.all([
          idbGet<Product[]>(STORAGE_KEYS.PRODUCTS),
          readAdminDeletedProductIds(),
          readKnownRemoteProductIds(),
        ]);
        if (Array.isArray(idbProds) && idbProds.length > 0) {
          localBase = idbProds;
        }
        for (const id of deletedList) {
          adminDeletedProductIdsRef.current.add(id);
        }
        if (knownRemoteProductIdsRef.current.size === 0 && knownList.length > 0) {
          knownRemoteProductIdsRef.current = new Set(knownList);
        }
      }

      const mergedProducts = mergeProductsNonDestructively({
        remoteProducts,
        localProducts: localBase,
        outbox,
        adminDeletedIds: adminDeletedProductIdsRef.current,
        knownRemoteIds: knownRemoteProductIdsRef.current,
      });

      const remoteIdSet = new Set(remoteProducts.map((p) => p.id));
      if (remoteProducts.length > 0 || knownRemoteProductIdsRef.current.size > 0) {
        knownRemoteProductIdsRef.current = remoteIdSet;
        void writeKnownRemoteProductIds(Array.from(remoteIdSet));
      }
      if (remoteProducts.length > 0 && !catalogBootstrappedRef.current) {
        catalogBootstrappedRef.current = true;
        bootstrappedRef.current = true;
        void writeCatalogBootstrapped(true);
      }

      setProducts(mergedProducts);

      // Si el administrador inicia sesión y existen productos locales previos no subidos a Firestore,
      // respaldarlos automáticamente sin eliminar nada existente.
      if (
        allowAdminBackfill &&
        !backfillingLocalProductsRef.current &&
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        const outboxIds = new Set(outbox.map((m) => m.entityId));
        const toBackfill = mergedProducts.filter(
          (p) =>
            !remoteIdSet.has(p.id) &&
            !adminDeletedProductIdsRef.current.has(p.id) &&
            !outboxIds.has(p.id) &&
            (!SEED_PRODUCT_ID_SET.has(p.id) || remoteProducts.length === 0)
        );
        if (toBackfill.length > 0) {
          backfillingLocalProductsRef.current = true;
          try {
            for (const prod of toBackfill) {
              await saveProductInFirestore(prod);
              knownRemoteProductIdsRef.current.add(prod.id);
            }
            await writeKnownRemoteProductIds(Array.from(knownRemoteProductIdsRef.current));
          } catch (err) {
            if (!isOfflineNetworkError(err)) {
              console.error('Error respaldando inventario local en Firestore:', err);
            }
          } finally {
            backfillingLocalProductsRef.current = false;
          }
        }
      }
    },
    []
  );

  const refreshData = useCallback(async () => {
    if (!isOnlineRef.current || offlineModeRef.current) {
      return;
    }
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const run = (async () => {
      try {
        const outbox = await getOfflineOutbox();
        let publicCatalog = await fetchPublicCatalogFromFirestore();

        // Inicialización automática de catálogo semilla solo la primera vez si Firestore aún no fue inicializado
        const currentUser = auth.currentUser;
        const currentSession = authSessionRef.current;
        const onlyDefaultSeedsLocal =
          productsRef.current.length === 0 ||
          (productsRef.current.every((p) => SEED_PRODUCT_ID_SET.has(p.id)) &&
            publicCatalog.categories.length === 0);
        if (
          publicCatalog.products.length === 0 &&
          adminDeletedProductIdsRef.current.size === 0 &&
          currentUser &&
          currentSession?.role === 'admin' &&
          !bootstrappedRef.current &&
          !catalogBootstrappedRef.current &&
          outbox.length === 0 &&
          onlyDefaultSeedsLocal
        ) {
          bootstrappedRef.current = true;
          catalogBootstrappedRef.current = true;
          void writeCatalogBootstrapped(true);
          await bootstrapFirestoreCatalog(settingsRef.current, {
            deletedProductIds: adminDeletedProductIdsRef.current,
          });
          publicCatalog = await fetchPublicCatalogFromFirestore();
        }

        await applyRemoteProductsSync(publicCatalog.products, true);

        const mergedCategories = mergeRemoteCategoriesWithOutbox(publicCatalog.categories, outbox);
        if (mergedCategories.length > 0) {
          setCategories(mergedCategories);
        }

        const mergedBanners = mergeRemoteBannersWithOutbox(publicCatalog.banners, outbox);
        if (mergedBanners.length > 0) {
          setBanners(mergedBanners);
        }

        if (publicCatalog.reviews.length > 0) {
          setReviews(publicCatalog.reviews);
        }
        if (publicCatalog.settings) {
          const remote = normalizeLegacyStoreLocationSettings(publicCatalog.settings);
          setSettings((prev) => ({
            ...DEFAULT_SETTINGS,
            ...prev,
            ...remote,
            payment_methods: Array.isArray(remote.payment_methods)
              ? remote.payment_methods
              : prev.payment_methods || DEFAULT_PAYMENT_METHODS,
            social_links: Array.isArray(remote.social_links)
              ? normalizeSocialLinks(remote.social_links)
              : prev.social_links || DEFAULT_SOCIAL_LINKS,
          }));
        }

        if (currentUser && currentSession) {
          const privateData = await fetchPrivateDataFromFirestore({
            uid: currentUser.uid,
            isAdmin: currentSession.role === 'admin',
          });
          setOrders(privateData.orders);
          setInvoices(privateData.invoices);
          setTransactions(privateData.transactions);
          setCrmCustomers(mergeRemoteCrmWithOutbox(privateData.crmCustomers, outbox));
          if (currentSession.role === 'admin') {
            try {
              const events = await fetchAnalyticsEventsFromFirestore();
              setAnalyticsEvents(events);
            } catch {
              // Ignorar si está offline o sin permisos aún
            }
          }
        }

        const syncIso = new Date().toISOString();
        lastRemoteSyncRef.current = Date.now();
        void writeLastSyncTime(syncIso);
      } catch (err) {
        if (!isOfflineNetworkError(err)) {
          console.error('Error sincronizando tienda:', err);
        }
      } finally {
        setIsLoading(false);
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = run;
    return run;
  }, [applyRemoteProductsSync]);

  const syncPendingChanges = useCallback(async () => {
    if (!isOnlineRef.current || offlineModeRef.current) return;
    if (syncInFlightRef.current) return syncInFlightRef.current;

    const run = (async () => {
      const queue = await getOfflineOutbox();
      setPendingSyncCount(queue.length);
      if (queue.length === 0) return;

      setIsSyncing(true);
      const remaining: OfflineMutation[] = [];
      let syncedAny = false;

      try {
        for (let i = 0; i < queue.length; i++) {
          const item = queue[i];
          const currentUser = auth.currentUser;
          const isAdmin = authSessionRef.current?.role === 'admin' && Boolean(currentUser);

          const requiresAdmin = item.kind !== 'place_order' && item.kind !== 'upsert_crm';
          if (requiresAdmin && !isAdmin) {
            remaining.push(item);
            continue;
          }
          if (!requiresAdmin && !currentUser) {
            remaining.push(item);
            continue;
          }

          try {
            switch (item.kind) {
              case 'save_product':
                await saveProductInFirestore(item.payload);
                adminDeletedProductIdsRef.current.delete(item.entityId);
                knownRemoteProductIdsRef.current.add(item.entityId);
                void unmarkProductDeletedByAdmin(item.entityId);
                void writeKnownRemoteProductIds(Array.from(knownRemoteProductIdsRef.current));
                break;
              case 'delete_product':
                await deleteProductInFirestore(item.entityId);
                adminDeletedProductIdsRef.current.add(item.entityId);
                knownRemoteProductIdsRef.current.delete(item.entityId);
                void markProductDeletedByAdmin(item.entityId);
                void writeKnownRemoteProductIds(Array.from(knownRemoteProductIdsRef.current));
                break;
              case 'save_category':
                await saveCategoryInFirestore(item.payload);
                break;
              case 'delete_category':
                await deleteCategoryInFirestore(item.entityId);
                break;
              case 'save_banner':
                await saveBannerInFirestore(item.payload);
                break;
              case 'delete_banner':
                await deleteBannerInFirestore(item.entityId);
                break;
              case 'save_settings':
                await saveSettingsInFirestore(item.payload);
                break;
              case 'place_order':
                await placeOrderInFirestore(
                  item.payload.order,
                  item.payload.invoice,
                  productsRef.current
                );
                break;
              case 'update_order_status': {
                const ord = ordersRef.current.find((o) => o.id === item.payload.orderId);
                const linkedInv = invoicesRef.current.find(
                  (inv) => inv.order_code === item.payload.orderCode
                );
                await updateOrderStatusInFirestore({
                  ...item.payload,
                  orderSnapshot: ord,
                  partnerCodeFallback: settingsRef.current.partner_code || 'smith solutions',
                  linkedInvoiceId: linkedInv?.id,
                });
                break;
              }
              case 'update_invoice_status':
                await updateInvoiceStatusInFirestore(
                  item.payload.invoiceId,
                  item.payload.status
                );
                break;
              case 'upsert_crm':
                await upsertCrmCustomerInFirestore(item.payload);
                break;
              case 'admin_update_crm':
                await adminUpdateCrmCustomerInFirestore(
                  item.payload.id,
                  item.payload.patch
                );
                break;
            }
            syncedAny = true;
          } catch (err) {
            if (isOfflineNetworkError(err)) {
              remaining.push(...queue.slice(i));
              break;
            }
            console.error('Error reintentando operación offline:', err);
          }
        }

        await setOfflineOutbox(remaining);
        setPendingSyncCount(remaining.length);
        if (syncedAny) {
          await refreshData();
        }
      } finally {
        setIsSyncing(false);
        syncInFlightRef.current = null;
      }
    })();

    syncInFlightRef.current = run;
    return run;
  }, [refreshData]);

  const toggleOfflineMode = useCallback(
    async (next?: boolean) => {
      const target = typeof next === 'boolean' ? next : !offlineModeRef.current;
      offlineModeRef.current = target;
      setOfflineModeEnabled(target);
      await writeOfflineModePref(target);
      if (!target && isOnlineRef.current) {
        await syncPendingChanges();
        await refreshData();
      }
    },
    [refreshData, syncPendingChanges]
  );

  // Suscripción a Firebase Authentication
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthSession(null);
        authSessionRef.current = null;
        setOrders([]);
        setInvoices([]);
        setTransactions([]);
        setCrmCustomers([]);
        setAnalyticsEvents([]);
        return;
      }

      let role: 'admin' | 'customer' = 'customer';
      try {
        role = await syncFirebaseUserDoc(user);
      } catch (err) {
        console.error('Error sincronizando usuario Firebase:', err);
        role = await resolveUserRole(user);
      }
      const nextSession: AuthSession = {
        userId: user.uid,
        email: (user.email || '').trim().toLowerCase(),
        fullName: user.displayName?.trim() || (user.email || 'Cliente').split('@')[0],
        role,
      };
      authSessionRef.current = nextSession;
      setAuthSession(nextSession);

      if (isOnlineRef.current && !offlineModeRef.current) {
        await syncPendingChanges();
        if (Date.now() - lastRemoteSyncRef.current > 15_000) {
          await refreshData();
        }
      }
    });

    return () => unsubscribe();
  }, [refreshData, syncPendingChanges]);

  // Re-sincronización al volver online o al enfocar pestaña (solo cuando no está en Modo Offline)
  useEffect(() => {
    if (!effectiveOffline) {
      void syncPendingChanges().then(() => refreshData());
    }
  }, [effectiveOffline, refreshData, syncPendingChanges]);

  // Suscripción en tiempo real al catálogo público para visibilidad automática en PC, Mac, Android, iPhone y PWA
  useEffect(() => {
    if (effectiveOffline) return;
    let cancelled = false;

    const unsubscribe = subscribePublicCatalogFromFirestore({
      onProducts: (remoteProducts) => {
        if (cancelled) return;
        lastCatalogSnapshotAtRef.current = Date.now();
        void applyRemoteProductsSync(remoteProducts, true);
      },
      onCategories: (remoteCategories) => {
        void getOfflineOutbox().then((outbox) => {
          if (cancelled) return;
          lastCatalogSnapshotAtRef.current = Date.now();
          const merged = mergeRemoteCategoriesWithOutbox(remoteCategories, outbox);
          if (merged.length > 0) {
            setCategories(merged);
          }
        });
      },
      onBanners: (remoteBanners) => {
        void getOfflineOutbox().then((outbox) => {
          if (cancelled) return;
          lastCatalogSnapshotAtRef.current = Date.now();
          const merged = mergeRemoteBannersWithOutbox(remoteBanners, outbox);
          if (merged.length > 0) {
            setBanners(merged);
          }
        });
      },
      onReviews: (remoteReviews) => {
        if (!cancelled && remoteReviews.length > 0) {
          setReviews(remoteReviews);
        }
      },
      onSettings: (remoteSettings) => {
        if (cancelled) return;
        const normalizedRemote = normalizeLegacyStoreLocationSettings(remoteSettings);
        setSettings((prev) => ({
          ...DEFAULT_SETTINGS,
          ...prev,
          ...normalizedRemote,
          payment_methods: Array.isArray(normalizedRemote.payment_methods)
            ? normalizedRemote.payment_methods
            : prev.payment_methods || DEFAULT_PAYMENT_METHODS,
          social_links: Array.isArray(normalizedRemote.social_links)
            ? normalizeSocialLinks(normalizedRemote.social_links)
            : prev.social_links || DEFAULT_SOCIAL_LINKS,
        }));
      },
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [effectiveOffline, applyRemoteProductsSync]);

  // Suscripción en tiempo real a datos privados (CRM, KYC, pedidos, facturas) para el usuario autenticado
  useEffect(() => {
    if (effectiveOffline || !authSession || !auth.currentUser) return;
    if (auth.currentUser.uid !== authSession.userId) return;

    let cancelled = false;
    const unsubscribe = subscribePrivateDataFromFirestore({
      uid: authSession.userId,
      isAdmin: authSession.role === 'admin',
      onOrders: (remoteOrders) => {
        if (!cancelled) setOrders(remoteOrders);
      },
      onInvoices: (remoteInvoices) => {
        if (!cancelled) setInvoices(remoteInvoices);
      },
      onTransactions: (remoteTxns) => {
        if (!cancelled) setTransactions(remoteTxns);
      },
      onCrmCustomers: (remoteCrm) => {
        void getOfflineOutbox().then((outbox) => {
          if (!cancelled) {
            setCrmCustomers(mergeRemoteCrmWithOutbox(remoteCrm, outbox));
          }
        });
      },
    });

    const unsubAnalytics =
      authSession.role === 'admin'
        ? subscribeAnalyticsEventsFromFirestore((events) => {
            if (!cancelled) setAnalyticsEvents(events);
          })
        : undefined;

    return () => {
      cancelled = true;
      unsubscribe();
      unsubAnalytics?.();
    };
  }, [effectiveOffline, authSession]);

  const flushPendingAnalytics = useCallback(async () => {
    if (!isOnlineRef.current || offlineModeRef.current) return;
    const currentUser = auth.currentUser;
    if (!currentUser || (!currentUser.emailVerified && authSessionRef.current?.role !== 'admin')) {
      return;
    }
    if (analyticsFlushInFlightRef.current) {
      return analyticsFlushInFlightRef.current;
    }

    const run = (async () => {
      const { batches, rawSnapshot } = drainPendingAnalyticsBatches(currentUser.uid);
      if (batches.length === 0) return;

      for (let i = 0; i < batches.length; i++) {
        try {
          await writeAnalyticsEventBatchToFirestore(batches[i]);
        } catch (err) {
          restorePendingAnalyticsBatches(rawSnapshot);
          if (!isOfflineNetworkError(err)) {
            console.error('Error sincronizando clics web:', err);
          }
          return;
        }
      }
    })().finally(() => {
      analyticsFlushInFlightRef.current = null;
    });

    analyticsFlushInFlightRef.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (effectiveOffline || !authSession) return;
    if (getPendingClickCount() > 0) {
      void flushPendingAnalytics();
    }
    const timerId = window.setInterval(() => {
      if (getPendingClickCount() > 0) {
        void flushPendingAnalytics();
      }
    }, 20_000);
    const onVisChange = () => {
      if (document.visibilityState === 'hidden' && getPendingClickCount() > 0) {
        void flushPendingAnalytics();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [effectiveOffline, authSession, flushPendingAnalytics]);

  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!isOnlineRef.current || offlineModeRef.current) return;
      const now = Date.now();
      // Evitar lecturas repetidas si el listener en tiempo real recibió datos recientemente
      if (
        now - lastRemoteSyncRef.current >= 60000 &&
        now - lastCatalogSnapshotAtRef.current >= 60000
      ) {
        void syncPendingChanges().then(() => refreshData());
      } else if (now - lastRemoteSyncRef.current >= 60000) {
        void syncPendingChanges();
      }
    };
    document.addEventListener('visibilitychange', syncIfVisible);
    window.addEventListener('focus', syncIfVisible);
    return () => {
      document.removeEventListener('visibilitychange', syncIfVisible);
      window.removeEventListener('focus', syncIfVisible);
    };
  }, [refreshData, syncPendingChanges]);

  const refreshExchangeRates = useCallback(
    async (force = false): Promise<ExchangeRatesSnapshot> => {
      const currentRates = ratesRef.current;
      if (!isOnlineRef.current || offlineModeRef.current) {
        return currentRates;
      }
      if (!force && !shouldAutoRefreshRates(currentRates) && currentRates.bcv_rate > 0) {
        return currentRates;
      }
      setRatesLoading(true);
      try {
        const snapshot = await fetchLiveVenezuelaRates(
          settingsRef.current.bcv_rate,
          settingsRef.current.binance_usdt_rate
        );
        setRates(snapshot);
        setSettings((prev) => ({
          ...prev,
          bcv_rate: snapshot.bcv_rate,
          binance_usdt_rate: snapshot.binance_usdt_rate,
          rates_updated_at: snapshot.bcv_updated_at,
        }));
        return snapshot;
      } finally {
        setRatesLoading(false);
      }
    },
    []
  );

  // Actualización automática de tasas BCV / Binance cuando hay conexión
  useEffect(() => {
    if (settings.auto_update_rates === false || effectiveOffline) return;
    if (shouldAutoRefreshRates(ratesRef.current)) {
      refreshExchangeRates(true).catch(() => {});
    }
    const intervalId = window.setInterval(() => {
      if (!offlineModeRef.current && isOnlineRef.current && shouldAutoRefreshRates(ratesRef.current)) {
        refreshExchangeRates(true).catch(() => {});
      }
    }, 30 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [settings.auto_update_rates, effectiveOffline, refreshExchangeRates]);

  // Mantener carrito y vista de detalle sincronizados ante cualquier edición/borrado de productos
  useEffect(() => {
    if (isLoading) return;
    const productById = new Map<string, Product>();
    for (const p of products) {
      productById.set(p.id, p);
    }

    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next: CartItem[] = [];
      for (const item of prev) {
        const live = productById.get(item.product.id);
        if (!live || !live.active || live.stock <= 0) {
          changed = true;
          continue;
        }
        const clampedQty = Math.min(item.quantity, live.stock);
        if (
          clampedQty !== item.quantity ||
          productFingerprint(item.product) !== productFingerprint(live)
        ) {
          changed = true;
          next.push({ ...item, product: live, quantity: clampedQty });
        } else {
          next.push(item);
        }
      }
      return changed ? next : prev;
    });

    setSelectedProduct((prev) => {
      if (!prev) return null;
      const live = productById.get(prev.id);
      if (!live || !live.active) return null;
      return productFingerprint(live) === productFingerprint(prev) ? prev : live;
    });
  }, [products, isLoading]);

  const addToCart = useCallback(
    (product: Product, quantity = 1, color?: string, size?: string) => {
      const liveProduct = productsRef.current.find((p) => p.id === product.id) || product;
      if (!liveProduct.active || liveProduct.stock <= 0) {
        return;
      }
      const resolvedColor = color || liveProduct.variants.colors[0] || '';
      const resolvedSize = size || liveProduct.variants.sizes[0] || '';
      const safeQty = Math.max(1, Math.min(liveProduct.stock, Math.floor(quantity) || 1));
      recordProductEngagement(liveProduct.id, 'cart_add');

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (item) =>
            item.product.id === liveProduct.id &&
            (item.selectedColor || '') === resolvedColor &&
            (item.selectedSize || '') === resolvedSize
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            product: liveProduct,
            quantity: Math.min(liveProduct.stock, next[existingIdx].quantity + safeQty),
          };
          return next;
        }
        return [
          ...prev,
          {
            product: liveProduct,
            quantity: safeQty,
            selectedColor: resolvedColor,
            selectedSize: resolvedSize,
          },
        ];
      });
      setCartOpen(true);
    },
    []
  );

  const updateCartQty = useCallback(
    (productId: string, color: string | undefined, size: string | undefined, delta: number) => {
      const liveProduct = productsRef.current.find((p) => p.id === productId);
      setCart((prev) =>
        prev
          .map((item) => {
            if (
              item.product.id === productId &&
              (item.selectedColor || '') === (color || '') &&
              (item.selectedSize || '') === (size || '')
            ) {
              const maxStock = liveProduct ? liveProduct.stock : item.product.stock;
              if (maxStock <= 0) return null;
              const nextQty = Math.min(maxStock, item.quantity + delta);
              return nextQty > 0
                ? { ...item, product: liveProduct || item.product, quantity: nextQty }
                : null;
            }
            return item;
          })
          .filter(Boolean) as CartItem[]
      );
    },
    []
  );

  const removeFromCart = useCallback((productId: string, color?: string, size?: string) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.product.id === productId &&
            (item.selectedColor || '') === (color || '') &&
            (item.selectedSize || '') === (size || '')
          )
      )
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const placeOrder = useCallback(
    async (input: CheckoutInput): Promise<{ order: Order; invoice: Invoice; whatsappUrl: string }> => {
      if (cart.length === 0) {
        throw new Error('Tu carrito está vacío.');
      }

      const liveProducts = productsRef.current;
      const activeCrm = authSessionRef.current
        ? crmCustomersRef.current.find((c) => c.user_id === authSessionRef.current?.userId)
        : undefined;
      const crmDiscountPct =
        activeCrm && activeCrm.kyc_status === 'verified'
          ? Math.min(60, Math.max(0, Number(activeCrm.discount_percent) || 0))
          : 0;
      const orderItems: OrderItem[] = [];
      const unavailableNames: string[] = [];

      for (const item of cart) {
        const live = liveProducts.find((p) => p.id === item.product.id);
        if (!live || !live.active || live.stock <= 0) {
          unavailableNames.push(item.product.name);
          continue;
        }
        const safeQty = Math.min(item.quantity, live.stock);
        const baseUnitPrice = live.sale_price ?? live.price;
        const discountedUnitPrice =
          crmDiscountPct > 0
            ? Number((baseUnitPrice * (1 - crmDiscountPct / 100)).toFixed(2))
            : baseUnitPrice;
        orderItems.push({
          product_id: live.id,
          name: live.name,
          quantity: safeQty,
          unit_price: discountedUnitPrice,
          color: item.selectedColor,
          size: item.selectedSize,
          image: live.images[0] || '',
        });
      }

      if (unavailableNames.length > 0) {
        setCart((prev) =>
          prev.filter((item) => {
            const live = liveProducts.find((p) => p.id === item.product.id);
            return Boolean(live && live.active && live.stock > 0);
          })
        );
        throw new Error(
          `Se retiraron del carrito productos eliminados o sin stock (${unavailableNames.join(', ')}). Revisa tu carrito e intenta nuevamente.`
        );
      }

      if (orderItems.length === 0) {
        throw new Error('Tu carrito está vacío.');
      }

      const currentSettings = settingsRef.current;
      const currentRates = ratesRef.current;
      const subtotal = orderItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
      const baseShipping = Math.max(0, Number(currentSettings.shipping_cost) || 0);
      const freeThreshold = Math.max(0, Number(currentSettings.free_shipping_threshold) || 0);
      const qualifiesForFreeShipping =
        Boolean(currentSettings.free_shipping_enabled) &&
        (freeThreshold === 0 || subtotal >= freeThreshold);
      const shippingCost = qualifiesForFreeShipping ? 0 : baseShipping;

      const activeMethods = currentSettings.payment_methods.filter((m) => m.active);
      const paymentConfig = activeMethods.find((m) => m.id === input.paymentMethod);
      if (!paymentConfig) {
        throw new Error(
          'No hay un método de pago activo seleccionado. El administrador debe configurar los métodos de pago.'
        );
      }

      const activeBcvRate = currentRates.bcv_rate || currentSettings.bcv_rate;
      const activeBinanceRate = currentRates.binance_usdt_rate || currentSettings.binance_usdt_rate;
      const applyIgtf = Boolean(currentSettings.enable_igtf && paymentConfig.apply_igtf);
      const fiscal = computeFiscalBreakdown({
        subtotalPlusShippingUsd: subtotal + shippingCost,
        ivaPercent: currentSettings.iva_percent || 16,
        applyIgtf,
        igtfPercent: currentSettings.igtf_percent || 3,
        bcvRate: activeBcvRate,
        binanceRate: activeBinanceRate,
      });

      const partnerCode = currentSettings.partner_code || 'smith solutions';
      const orderSource = 'Web Oficial';
      const now = new Date().toISOString();
      const codeSuffix = String(Date.now()).slice(-5);
      const orderCode = `YZ-${codeSuffix}`;
      const invNum = codeSuffix.padStart(8, '0');
      const controlNumber = `00-${invNum}`;
      const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const invoiceId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const newOrder: Order = {
        id: orderId,
        order_code: orderCode,
        partner_code: partnerCode,
        order_source: orderSource,
        customer_user_id: authSessionRef.current?.userId || null,
        customer_name: input.customerName.trim(),
        customer_document: input.customerDocument.trim(),
        customer_phone: input.customerPhone.trim(),
        customer_address: input.customerAddress.trim(),
        customer_notes: input.customerNotes.trim(),
        internal_notes: '',
        payment_method: paymentConfig.id,
        payment_method_label: paymentConfig.name,
        payment_reference: input.paymentReference.trim(),
        bcv_rate: activeBcvRate,
        binance_rate: activeBinanceRate,
        igtf_amount: fiscal.igtfAmountUsd,
        total_ves: fiscal.totalVesBcv,
        items: orderItems,
        subtotal,
        shipping_cost: shippingCost,
        total: fiscal.totalUsd,
        status: 'Recibido',
        created_at: now,
        updated_at: now,
      };

      const newInvoice: Invoice = {
        id: invoiceId,
        invoice_number: invNum,
        control_number: controlNumber,
        order_id: orderId,
        order_code: orderCode,
        partner_code: partnerCode,
        order_source: orderSource,
        issuer_razon_social: currentSettings.fiscal_razon_social,
        issuer_rif: currentSettings.fiscal_rif,
        issuer_address: currentSettings.store_address,
        issuer_phone: currentSettings.whatsapp_number,
        customer_user_id: authSessionRef.current?.userId || null,
        customer_name: input.customerName.trim(),
        customer_document: input.customerDocument.trim(),
        customer_phone: input.customerPhone.trim(),
        customer_address: input.customerAddress.trim(),
        items: orderItems,
        taxable_base_usd: fiscal.taxableBaseUsd,
        iva_percent: currentSettings.iva_percent || 16,
        iva_amount_usd: fiscal.ivaAmountUsd,
        exempt_amount_usd: 0,
        shipping_cost_usd: shippingCost,
        igtf_percent: applyIgtf ? currentSettings.igtf_percent || 3 : 0,
        igtf_amount_usd: fiscal.igtfAmountUsd,
        total_usd: fiscal.totalUsd,
        bcv_rate: activeBcvRate,
        binance_rate: activeBinanceRate,
        iva_amount_ves: fiscal.ivaAmountVes,
        total_ves_bcv: fiscal.totalVesBcv,
        total_ves_binance: fiscal.totalVesBinance,
        payment_method: paymentConfig.id,
        payment_method_label: paymentConfig.name,
        payment_reference: input.paymentReference.trim(),
        status: 'Emitida',
        issued_at: now,
      };

      // Sincronizar con Firestore cuando hay sesión autenticada y conexión
      if (auth.currentUser) {
        if (!isOnlineRef.current || offlineModeRef.current) {
          await queueMutation({
            id: `mut-ord-${Date.now()}`,
            kind: 'place_order',
            entityId: newOrder.id,
            payload: { order: newOrder, invoice: newInvoice },
            createdAt: Date.now(),
          });
        } else {
          try {
            await placeOrderInFirestore(newOrder, newInvoice, liveProducts);
          } catch (err) {
            if (isOfflineNetworkError(err)) {
              await queueMutation({
                id: `mut-ord-${Date.now()}`,
                kind: 'place_order',
                entityId: newOrder.id,
                payload: { order: newOrder, invoice: newInvoice },
                createdAt: Date.now(),
              });
            } else {
              throw err;
            }
          }
        }
      }

      setOrders((prev) => [newOrder, ...prev]);
      setInvoices((prev) => [newInvoice, ...prev]);
      setProducts((prev) =>
        prev.map((prod) => {
          const ordered = orderItems.find((i) => i.product_id === prod.id);
          if (!ordered) return prod;
          return {
            ...prod,
            stock: Math.max(0, prod.stock - ordered.quantity),
            sales_count: prod.sales_count + ordered.quantity,
            updated_at: now,
          };
        })
      );
      clearCart();

      const whatsappUrl = buildOrderWhatsAppUrl({
        storePhone: currentSettings.whatsapp_number,
        storeName: currentSettings.store_name,
        orderCode: newOrder.order_code,
        invoiceNumber: newInvoice.invoice_number,
        partnerCode: newOrder.partner_code,
        customerName: newOrder.customer_name,
        customerDocument: newOrder.customer_document || '',
        customerPhone: newOrder.customer_phone,
        customerAddress: newOrder.customer_address,
        customerNotes: newOrder.customer_notes,
        paymentMethodLabel: paymentConfig.name,
        paymentReference: newOrder.payment_reference || '',
        bcvRate: newInvoice.bcv_rate,
        binanceRate: newInvoice.binance_rate,
        igtfAmount: newInvoice.igtf_amount_usd,
        items: orderItems,
        subtotal: newOrder.subtotal,
        shippingCost: newOrder.shipping_cost,
        total: newOrder.total,
        currency: currentSettings.currency_symbol,
      });

      return { order: newOrder, invoice: newInvoice, whatsappUrl };
    },
    [cart, clearCart, queueMutation]
  );

  const trackOrder = useCallback(async (orderCode: string): Promise<Order | null> => {
    const normalized = orderCode.trim().toUpperCase();
    if (!normalized) return null;

    const localMatch = ordersRef.current.find(
      (o) => o.order_code.toUpperCase() === normalized
    );

    if (isOnlineRef.current && !offlineModeRef.current) {
      try {
        const remote = await fetchOrderTrackingFromFirestore(normalized);
        if (remote) return remote;
      } catch {
        // Fallback a registro local offline si no hay conexión
      }
    }

    return localMatch || null;
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<AuthSession> => {
    const user = await signInWithGooglePopup();
    const role = await syncFirebaseUserDoc(user);
    const nextSession: AuthSession = {
      userId: user.uid,
      email: (user.email || '').trim().toLowerCase(),
      fullName: user.displayName?.trim() || (user.email || 'Cliente').split('@')[0],
      role,
    };
    authSessionRef.current = nextSession;
    setAuthSession(nextSession);

    if (isOnlineRef.current && !offlineModeRef.current) {
      await syncPendingChanges();
      await refreshData();
    }
    return nextSession;
  }, [refreshData, syncPendingChanges]);

  const logout = useCallback(async () => {
    await signOutFirebase();
    authSessionRef.current = null;
    setAuthSession(null);
    setOrders([]);
    setInvoices([]);
    setTransactions([]);
    setCrmCustomers([]);
    setAnalyticsEvents([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.ORDERS);
      localStorage.removeItem(STORAGE_KEYS.INVOICES);
      localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
      localStorage.removeItem(STORAGE_KEYS.CRM);
    } catch {
      // Ignore storage cleanup errors
    }
    await Promise.all([
      persistLocalCollection(STORAGE_KEYS.ORDERS, []),
      persistLocalCollection(STORAGE_KEYS.INVOICES, []),
      persistLocalCollection(STORAGE_KEYS.TRANSACTIONS, []),
      persistLocalCollection(STORAGE_KEYS.CRM, []),
    ]);
  }, []);

  const saveProduct = useCallback(
    async (product: Omit<Product, 'id' | 'sales_count'> & { id?: string }) => {
      const normalizedSalePrice =
        product.sale_price !== null &&
        product.sale_price !== undefined &&
        Number.isFinite(Number(product.sale_price)) &&
        Number(product.sale_price) > 0
          ? Number(product.sale_price)
          : null;

      const existing = product.id
        ? productsRef.current.find((p) => p.id === product.id)
        : undefined;
      const nowIso = new Date().toISOString();
      const rawId =
        product.id || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const targetId =
        rawId.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 128) ||
        `prod-${Date.now()}`;

      const rawImages = (Array.isArray(product.images) ? product.images : [])
        .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
        .slice(0, 6);
      const optimizedImages = await Promise.all(
        rawImages.map((img) => recompressDataUrlIfNeeded(img.trim(), 120_000))
      );

      const safeColors = (Array.isArray(product.variants?.colors) ? product.variants.colors : [])
        .map((c) => String(c || '').trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 30);
      const safeSizes = (Array.isArray(product.variants?.sizes) ? product.variants.sizes : [])
        .map((s) => String(s || '').trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 30);

      const nextProduct: Product = {
        id: targetId,
        name: String(product.name || '').trim().slice(0, 200),
        slug: (String(product.slug || '').trim() || targetId).slice(0, 200),
        description: String(product.description || '').trim().slice(0, 4000),
        category_slug: (
          String(product.category_slug || '').trim() ||
          categories[0]?.slug ||
          'pelucas-naturales'
        ).slice(0, 120),
        price: Number.isFinite(Number(product.price)) ? Math.max(0, Number(product.price)) : 0,
        sale_price: normalizedSalePrice,
        stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
        images: optimizedImages,
        variants: {
          colors: safeColors,
          sizes: safeSizes,
        },
        featured: Boolean(product.featured),
        best_seller: Boolean(product.best_seller),
        flash_deal: Boolean(product.flash_deal),
        active: product.active !== false,
        sales_count: existing?.sales_count ?? 0,
        created_at: existing?.created_at || product.created_at || nowIso,
        updated_at: nowIso,
      };

      adminDeletedProductIdsRef.current.delete(targetId);
      void unmarkProductDeletedByAdmin(targetId);

      const previousProductsSnapshot = productsRef.current;

      // Actualización optimista inmediata en catálogo, caché local y detalle abierto
      setProducts((prev) => {
        const existsInList = prev.some((p) => p.id === targetId);
        const updatedList = existsInList
          ? prev.map((p) => (p.id === targetId ? nextProduct : p))
          : [nextProduct, ...prev];
        void persistLocalCollection(STORAGE_KEYS.PRODUCTS, updatedList);
        return updatedList;
      });

      setSelectedProduct((prev) =>
        prev?.id === targetId ? (nextProduct.active ? nextProduct : null) : prev
      );

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await saveProductInFirestore(nextProduct);
          knownRemoteProductIdsRef.current.add(targetId);
          void writeKnownRemoteProductIds(Array.from(knownRemoteProductIdsRef.current));
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) {
            setProducts(previousProductsSnapshot);
            void persistLocalCollection(STORAGE_KEYS.PRODUCTS, previousProductsSnapshot);
            throw err;
          }
        }
      }

      await queueMutation({
        id: `mut-prod-${targetId}`,
        kind: 'save_product',
        entityId: targetId,
        payload: nextProduct,
        createdAt: Date.now(),
      });
    },
    [categories, queueMutation]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (authSessionRef.current?.role !== 'admin') {
        throw new Error('Solo el administrador puede eliminar productos del inventario.');
      }

      adminDeletedProductIdsRef.current.add(id);
      knownRemoteProductIdsRef.current.delete(id);
      await Promise.all([
        markProductDeletedByAdmin(id),
        writeKnownRemoteProductIds(Array.from(knownRemoteProductIdsRef.current)),
      ]);

      setProducts((prev) => {
        const nextList = prev.filter((p) => p.id !== id);
        void persistLocalCollection(STORAGE_KEYS.PRODUCTS, nextList);
        return nextList;
      });
      setCart((prev) => prev.filter((item) => item.product.id !== id));
      setSelectedProduct((prev) => (prev?.id === id ? null : prev));
      setSavedOptions((prev) => {
        if (!prev.savedProductIds.includes(id)) return prev;
        const updated = sanitizeSavedOptions({
          ...prev,
          savedProductIds: prev.savedProductIds.filter((pid) => pid !== id),
          updatedAt: new Date().toISOString(),
        });
        writeStorage(STORAGE_KEYS.SAVED_OPTIONS, updated);
        void idbSet(STORAGE_KEYS.SAVED_OPTIONS, updated);
        return updated;
      });

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await deleteProductInFirestore(id);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) {
            throw err;
          }
        }
      }

      await queueMutation({
        id: `mut-del-prod-${id}`,
        kind: 'delete_product',
        entityId: id,
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const saveCategory = useCallback(
    async (category: Omit<Category, 'id'> & { id?: string }) => {
      const targetId = category.id || `cat-${Date.now()}`;
      const nextCat: Category = {
        id: targetId,
        name: category.name.trim(),
        slug: category.slug.trim(),
        icon: category.icon || 'Sparkles',
        sort_order: Math.max(1, Number(category.sort_order) || 1),
        active: category.active !== false,
      };

      setCategories((prev) =>
        category.id
          ? prev.map((c) => (c.id === targetId ? nextCat : c))
          : [...prev, nextCat]
      );

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await saveCategoryInFirestore(nextCat);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: `mut-cat-${targetId}`,
        kind: 'save_category',
        entityId: targetId,
        payload: nextCat,
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      setCategories((prev) => prev.filter((c) => c.id !== id));

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await deleteCategoryInFirestore(id);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: `mut-del-cat-${id}`,
        kind: 'delete_category',
        entityId: id,
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const saveBanner = useCallback(
    async (banner: Omit<Banner, 'id'> & { id?: string }) => {
      const targetId =
        (banner.id || `ban-${Date.now()}`)
          .replace(/[^a-zA-Z0-9_-]/g, '-')
          .replace(/-+/g, '-')
          .slice(0, 128) || `ban-${Date.now()}`;
      const optimizedImageUrl = banner.image_url.trim()
        ? await recompressDataUrlIfNeeded(banner.image_url.trim(), 210_000)
        : '';
      const nextBan: Banner = {
        id: targetId,
        title: banner.title.trim().slice(0, 200),
        subtitle: banner.subtitle.trim().slice(0, 400),
        cta_text: (banner.cta_text.trim() || 'Explorar').slice(0, 80),
        cta_link: (banner.cta_link.trim() || '#catalogo').slice(0, 300),
        image_url: optimizedImageUrl,
        sort_order: Math.max(1, Number(banner.sort_order) || 1),
        active: banner.active !== false,
      };

      setBanners((prev) =>
        banner.id
          ? prev.map((b) => (b.id === targetId ? nextBan : b))
          : [...prev, nextBan]
      );

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await saveBannerInFirestore(nextBan);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: `mut-ban-${targetId}`,
        kind: 'save_banner',
        entityId: targetId,
        payload: nextBan,
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const deleteBanner = useCallback(
    async (id: string) => {
      setBanners((prev) => prev.filter((b) => b.id !== id));

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await deleteBannerInFirestore(id);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: `mut-del-ban-${id}`,
        kind: 'delete_banner',
        entityId: id,
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus, internalNotes?: string) => {
      const now = new Date().toISOString();
      const targetOrder = ordersRef.current.find((o) => o.id === orderId);
      const nextNotes = internalNotes !== undefined ? internalNotes : targetOrder?.internal_notes || '';

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status,
                internal_notes: nextNotes,
                updated_at: now,
              }
            : o
        )
      );

      if (status === 'Entregado' && targetOrder) {
        setTransactions((prev) => {
          if (prev.some((t) => t.order_code === targetOrder.order_code)) return prev;
          const nextTxn: CompletedTransaction = {
            id: `txn-${targetOrder.order_code}`,
            transaction_ref: `TXN-${targetOrder.order_code}`,
            order_code: targetOrder.order_code,
            partner_code: targetOrder.partner_code || settingsRef.current.partner_code || 'smith solutions',
            order_source: targetOrder.order_source || 'Web Oficial',
            customer_user_id: targetOrder.customer_user_id || null,
            customer_name: targetOrder.customer_name,
            customer_phone: targetOrder.customer_phone,
            items: targetOrder.items,
            subtotal: targetOrder.subtotal,
            shipping_cost: targetOrder.shipping_cost,
            total: targetOrder.total,
            completed_at: now,
          };
          return [nextTxn, ...prev];
        });
        setInvoices((prev) =>
          prev.map((inv) =>
            inv.order_code === targetOrder.order_code && inv.status === 'Emitida'
              ? { ...inv, status: 'Pagada' }
              : inv
          )
        );
      }

      if (
        targetOrder &&
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        const linkedInv = invoicesRef.current.find(
          (inv) => inv.order_code === targetOrder.order_code
        );
        try {
          await updateOrderStatusInFirestore({
            orderId,
            orderCode: targetOrder.order_code,
            status,
            internalNotes: nextNotes,
            updatedAt: now,
            orderSnapshot: targetOrder,
            partnerCodeFallback: settingsRef.current.partner_code || 'smith solutions',
            linkedInvoiceId: linkedInv?.id,
          });
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      if (targetOrder) {
        await queueMutation({
          id: `mut-ord-stat-${orderId}`,
          kind: 'update_order_status',
          entityId: orderId,
          payload: {
            orderId,
            orderCode: targetOrder.order_code,
            status,
            internalNotes: nextNotes,
            updatedAt: now,
          },
          createdAt: Date.now(),
        });
      }
    },
    [queueMutation]
  );

  const updateInvoiceStatus = useCallback(
    async (invoiceId: string, status: InvoiceStatus) => {
      setInvoices((prev) => prev.map((inv) => (inv.id === invoiceId ? { ...inv, status } : inv)));

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await updateInvoiceStatusInFirestore(invoiceId, status);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: `mut-inv-stat-${invoiceId}`,
        kind: 'update_invoice_status',
        entityId: invoiceId,
        payload: { invoiceId, status },
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const saveSettings = useCallback(
    async (next: StoreSettings) => {
      const rawVerifyUrl = String(next.turnstile_verify_url || '').trim();
      const safeVerifyUrl = rawVerifyUrl ? sanitizeWorkerVerifyUrl(rawVerifyUrl) : '';
      if (rawVerifyUrl && !safeVerifyUrl) {
        throw new Error(
          'La URL del Worker de Turnstile debe comenzar por https:// (o http://localhost en pruebas).'
        );
      }
      const siteKey = String(next.turnstile_site_key || '').trim();
      const turnstileEnabled = Boolean(next.turnstile_enabled);
      const effectiveKey = siteKey || import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
      const effectiveUrl =
        safeVerifyUrl ||
        sanitizeWorkerVerifyUrl(import.meta.env.VITE_TURNSTILE_VERIFY_URL || '');
      if (turnstileEnabled && (!effectiveKey || !effectiveUrl)) {
        throw new Error(
          'Para activar Cloudflare Turnstile debes indicar la Site Key pública y la URL del Worker (/verify).'
        );
      }

      const sanitized: StoreSettings = {
        ...next,
        shipping_cost: Math.max(0, Number(next.shipping_cost) || 0),
        free_shipping_enabled: Boolean(next.free_shipping_enabled),
        free_shipping_threshold: Math.max(0, Number(next.free_shipping_threshold) || 0),
        payment_methods: Array.isArray(next.payment_methods)
          ? next.payment_methods
              .map((pm, index) => ({
                ...pm,
                id: String(pm.id || '').trim() || `pm-${Date.now()}-${index}`,
                name: String(pm.name || '').trim(),
                details: String(pm.details || '').trim(),
                apply_igtf: Boolean(pm.apply_igtf),
                active: Boolean(pm.active),
              }))
              .filter((pm) => pm.name.length > 0)
          : [],
        social_links: Array.isArray(next.social_links)
          ? next.social_links
              .slice(0, 15)
              .map((link, index) => {
                const checked = sanitizeExternalSocialUrl(link.url);
                if (!checked.url) {
                  throw new Error(
                    `El enlace social "${link.label || `#${index + 1}`}" tiene una URL inválida: ${
                      checked.error || 'debe iniciar con https://'
                    }`
                  );
                }
                const platform = VALID_SOCIAL_PLATFORMS.has(link.platform)
                  ? link.platform
                  : inferSocialPlatformFromUrl(checked.url);
                const meta = getSocialPlatformMeta(platform);
                const rawId = String(link.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
                const safeId = rawId || `soc-${Date.now()}-${index}`;
                const safeLabel =
                  String(link.label || '').trim().slice(0, 80) || meta.defaultTitle;
                const safeHandle = String(link.handle || '').trim().slice(0, 80);
                return {
                  id: safeId,
                  platform,
                  label: safeLabel,
                  ...(safeHandle ? { handle: safeHandle } : {}),
                  url: checked.url,
                  active: link.active !== false,
                };
              })
          : [],
        turnstile_enabled: turnstileEnabled,
        turnstile_site_key: siteKey,
        turnstile_verify_url: safeVerifyUrl,
        turnstile_theme:
          next.turnstile_theme === 'light' || next.turnstile_theme === 'auto'
            ? next.turnstile_theme
            : 'dark',
        store_lat: Math.min(
          90,
          Math.max(
            -90,
            Number.isFinite(Number(next.store_lat)) ? Number(next.store_lat) : DEFAULT_STORE_COORDS.lat
          )
        ),
        store_lng: Math.min(
          180,
          Math.max(
            -180,
            Number.isFinite(Number(next.store_lng)) ? Number(next.store_lng) : DEFAULT_STORE_COORDS.lng
          )
        ),
      };

      setSettings(sanitized);

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await saveSettingsInFirestore(sanitized);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: 'mut-settings-store',
        kind: 'save_settings',
        entityId: 'store',
        payload: sanitized,
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const upsertMyCRMProfile = useCallback(
    async (profile: Partial<CRMCustomer> & { full_name: string }): Promise<CRMCustomer> => {
      const currentAuth = authSessionRef.current;
      if (!currentAuth) {
        throw new Error('Debes iniciar sesión para guardar tu perfil CRM.');
      }
      const now = new Date().toISOString();
      const canonicalId = `crm-${currentAuth.userId}`;
      const previousCrmSnapshot = crmCustomersRef.current;
      const existing = previousCrmSnapshot.find((c) => c.user_id === currentAuth.userId);

      const safeEmail = (auth.currentUser?.email || currentAuth.email || '').trim().toLowerCase().slice(0, 200);
      if (safeEmail.length < 3 || !safeEmail.includes('@')) {
        throw new Error('Tu sesión requiere un correo electrónico verificado para guardar tus datos.');
      }

      const safeFullName = String(
        profile.full_name ?? existing?.full_name ?? currentAuth.fullName
      )
        .trim()
        .slice(0, 160);
      if (safeFullName.length < 2) {
        throw new Error('Ingresa tu nombre completo (mínimo 2 caracteres) para guardar tus datos.');
      }

      const safeBusinessName = String(profile.business_name ?? existing?.business_name ?? '')
        .trim()
        .slice(0, 160);
      const safePhone = String(profile.phone ?? existing?.phone ?? '').trim().slice(0, 40);
      const safeAddress = String(profile.address ?? existing?.address ?? '').trim().slice(0, 400);
      const safeCity = String(profile.city ?? existing?.city ?? '').trim().slice(0, 100);

      let nextCustomer: CRMCustomer;

      if (existing?.kyc_status === 'verified') {
        nextCustomer = {
          ...existing,
          id: canonicalId,
          full_name: safeFullName,
          business_name: safeBusinessName,
          phone: safePhone,
          address: safeAddress,
          city: safeCity,
          updated_at: now,
        };
      } else {
        const rawDocType = profile.document_type ?? existing?.document_type ?? 'V';
        const safeDocType: CRMCustomer['document_type'] =
          rawDocType === 'V' || rawDocType === 'E' || rawDocType === 'J' || rawDocType === 'Pasaporte'
            ? rawDocType
            : 'V';
        const safeDocNumber = String(profile.document_number ?? existing?.document_number ?? '')
          .replace(/\s+/g, '')
          .trim()
          .slice(0, 40);

        const rawFront = String(profile.kyc_id_front_path ?? existing?.kyc_id_front_path ?? '').trim();
        const rawSelfie = String(profile.kyc_selfie_path ?? existing?.kyc_selfie_path ?? '').trim();

        let safeFront = await recompressDataUrlIfNeeded(rawFront, 180_000);
        let safeSelfie = await recompressDataUrlIfNeeded(rawSelfie, 180_000);
        if (safeFront.length + safeSelfie.length > 680_000) {
          safeFront = await recompressDataUrlIfNeeded(safeFront, 140_000);
          safeSelfie = await recompressDataUrlIfNeeded(safeSelfie, 140_000);
        }
        if (safeFront.length > 350_000 || safeSelfie.length > 350_000 || safeFront.length + safeSelfie.length > 680_000) {
          throw new Error(
            'Las fotografías KYC superan el tamaño permitido. Vuelve a cargar imágenes más ligeras.'
          );
        }

        const requestingKycReview = profile.kyc_status === 'pending';
        const nextKycStatus: CRMCustomer['kyc_status'] = requestingKycReview
          ? 'pending'
          : existing?.kyc_status === 'rejected'
          ? 'rejected'
          : existing?.kyc_status === 'pending'
          ? 'pending'
          : 'unsubmitted';

        if (nextKycStatus === 'pending') {
          const missing: string[] = [];
          if (!/^[A-Za-z0-9.\-]{5,40}$/.test(safeDocNumber)) {
            missing.push('número de documento válido (5-40 caracteres sin espacios)');
          }
          if (safePhone.length < 6 || safePhone.replace(/\D/g, '').length < 7) {
            missing.push('teléfono o WhatsApp válido');
          }
          if (safeCity.length < 2) missing.push('ciudad');
          if (safeAddress.length < 5) missing.push('dirección de entrega');
          if (safeFront.length < 20) missing.push('foto frontal del documento');
          if (safeSelfie.length < 20) missing.push('selfie o comprobante comercial');
          if (missing.length > 0) {
            throw new Error(`Para enviar tu verificación KYC completa: ${missing.join(', ')}.`);
          }
        }

        const clearingRejection = existing?.kyc_status === 'rejected' && nextKycStatus === 'pending';

        nextCustomer = existing
          ? {
              ...existing,
              id: canonicalId,
              full_name: safeFullName,
              business_name: safeBusinessName,
              phone: safePhone,
              address: safeAddress,
              city: safeCity,
              document_type: safeDocType,
              document_number: safeDocNumber,
              kyc_id_front_path: safeFront,
              kyc_selfie_path: safeSelfie,
              kyc_status: nextKycStatus,
              kyc_rejection_reason: clearingRejection ? '' : existing.kyc_rejection_reason,
              kyc_submitted_at:
                nextKycStatus === 'pending'
                  ? profile.kyc_submitted_at || existing.kyc_submitted_at || now
                  : existing.kyc_submitted_at,
              updated_at: now,
            }
          : {
              id: canonicalId,
              user_id: currentAuth.userId,
              email: currentAuth.email,
              full_name: safeFullName,
              business_name: safeBusinessName,
              phone: safePhone,
              address: safeAddress,
              city: safeCity,
              document_type: safeDocType,
              document_number: safeDocNumber,
              segment: 'Minorista',
              kyc_status: nextKycStatus,
              kyc_rejection_reason: '',
              kyc_id_front_path: safeFront,
              kyc_selfie_path: safeSelfie,
              kyc_submitted_at: nextKycStatus === 'pending' ? profile.kyc_submitted_at || now : null,
              kyc_verified_at: null,
              credit_limit: 0,
              discount_percent: 0,
              tags: [],
              internal_notes: '',
              created_at: now,
              updated_at: now,
            };
      }

      setCrmCustomers((prev) => {
        const nextList = existing
          ? prev.map((c) => (c.id === existing.id ? nextCustomer : c))
          : [nextCustomer, ...prev];
        void persistLocalCollection(STORAGE_KEYS.CRM, nextList);
        return nextList;
      });

      if (isOnlineRef.current && !offlineModeRef.current && auth.currentUser) {
        try {
          await upsertCrmCustomerInFirestore(nextCustomer);
          return nextCustomer;
        } catch (err) {
          if (!isOfflineNetworkError(err)) {
            setCrmCustomers(previousCrmSnapshot);
            void persistLocalCollection(STORAGE_KEYS.CRM, previousCrmSnapshot);
            throw err;
          }
        }
      }

      await queueMutation({
        id: `mut-crm-${nextCustomer.id}`,
        kind: 'upsert_crm',
        entityId: nextCustomer.id,
        payload: nextCustomer,
        createdAt: Date.now(),
      });
      return nextCustomer;
    },
    [queueMutation]
  );

  const adminUpdateCRMCustomer = useCallback(
    async (id: string, patch: Partial<CRMCustomer>) => {
      if (authSessionRef.current?.role !== 'admin') {
        throw new Error('Solo el administrador puede actualizar controles CRM y KYC.');
      }
      const now = new Date().toISOString();
      const normalizedPatch: Partial<CRMCustomer> = { ...patch };
      if (normalizedPatch.kyc_status === 'rejected') {
        const reason = String(normalizedPatch.kyc_rejection_reason || '').trim().slice(0, 300);
        if (reason.length < 3) {
          throw new Error('Indica el motivo del rechazo (mínimo 3 caracteres) antes de rechazar el KYC.');
        }
        normalizedPatch.kyc_rejection_reason = reason;
        normalizedPatch.kyc_verified_at = null;
      } else if (normalizedPatch.kyc_status === 'verified') {
        normalizedPatch.kyc_rejection_reason = '';
        normalizedPatch.kyc_verified_at = normalizedPatch.kyc_verified_at || now;
      }

      const previousCrmSnapshot = crmCustomersRef.current;
      setCrmCustomers((prev) => {
        const nextList = prev.map((c) =>
          c.id === id ? { ...c, ...normalizedPatch, updated_at: now } : c
        );
        void persistLocalCollection(STORAGE_KEYS.CRM, nextList);
        return nextList;
      });

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await adminUpdateCrmCustomerInFirestore(id, normalizedPatch);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) {
            setCrmCustomers(previousCrmSnapshot);
            void persistLocalCollection(STORAGE_KEYS.CRM, previousCrmSnapshot);
            throw err;
          }
        }
      }

      await queueMutation({
        id: `mut-admin-crm-${id}`,
        kind: 'admin_update_crm',
        entityId: id,
        payload: { id, patch: normalizedPatch },
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const seedDemoCatalog = useCallback(async () => {
    if (authSessionRef.current?.role !== 'admin') return;

    const existingIds = new Set(productsRef.current.map((p) => p.id));
    const missingSeed = SEED_PRODUCTS.filter((p) => !existingIds.has(p.id));
    for (const p of missingSeed) {
      adminDeletedProductIdsRef.current.delete(p.id);
      void unmarkProductDeletedByAdmin(p.id);
    }
    if (missingSeed.length > 0) {
      setProducts((prev) => [...prev, ...missingSeed]);
    }

    catalogBootstrappedRef.current = true;
    bootstrappedRef.current = true;
    void writeCatalogBootstrapped(true);

    if (
      isOnlineRef.current &&
      !offlineModeRef.current &&
      auth.currentUser
    ) {
      await bootstrapFirestoreCatalog(settingsRef.current, {
        includeDeletedSeeds: true,
      });
      await refreshData();
    }
  }, [refreshData]);

  const importProductsMerge = useCallback(
    async (incoming: Product[]): Promise<{ added: number; skipped: number }> => {
      if (!Array.isArray(incoming) || incoming.length === 0) {
        return { added: 0, skipped: 0 };
      }
      const currentProducts = productsRef.current;
      const existingSlugs = new Set(currentProducts.map((p) => p.slug));
      const existingIds = new Set(currentProducts.map((p) => p.id));
      const toAdd: Product[] = [];
      let skipped = 0;
      const nowIso = new Date().toISOString();

      for (const raw of incoming) {
        if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) {
          skipped++;
          continue;
        }
        const safeSlug =
          String(raw.slug || '').trim() ||
          `${raw.name
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

        if (existingSlugs.has(safeSlug) || (raw.id && existingIds.has(raw.id))) {
          skipped++;
          continue;
        }
        existingSlugs.add(safeSlug);

        const rawImages = Array.isArray(raw.images)
          ? raw.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0).slice(0, 6)
          : [];
        const optimizedImages = await Promise.all(
          rawImages.map((u) => recompressDataUrlIfNeeded(u.trim(), 120_000))
        );
        const rawId =
          raw.id || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const safeId =
          rawId.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 128) ||
          `prod-${Date.now()}`;

        toAdd.push({
          id: safeId,
          name: raw.name.trim().slice(0, 200),
          slug: safeSlug.slice(0, 200),
          description: String(raw.description || '').slice(0, 4000),
          category_slug: String(
            raw.category_slug || categories[0]?.slug || 'pelucas-naturales'
          ).slice(0, 120),
          price: Math.max(0, Number(raw.price) || 0),
          sale_price:
            raw.sale_price !== null &&
            raw.sale_price !== undefined &&
            Number(raw.sale_price) > 0
              ? Number(raw.sale_price)
              : null,
          stock: Math.max(0, Math.floor(Number(raw.stock) || 0)),
          images: optimizedImages,
          variants: {
            colors: Array.isArray(raw.variants?.colors)
              ? raw.variants.colors.map((c) => String(c || '').trim().slice(0, 80)).filter(Boolean).slice(0, 30)
              : [],
            sizes: Array.isArray(raw.variants?.sizes)
              ? raw.variants.sizes.map((s) => String(s || '').trim().slice(0, 80)).filter(Boolean).slice(0, 30)
              : [],
          },
          featured: Boolean(raw.featured),
          best_seller: Boolean(raw.best_seller),
          flash_deal: Boolean(raw.flash_deal),
          active: raw.active !== false,
          sales_count: Math.max(0, Number(raw.sales_count) || 0),
          created_at: raw.created_at || nowIso,
          updated_at: raw.updated_at || nowIso,
        });
      }

      if (toAdd.length === 0) {
        return { added: 0, skipped };
      }

      for (const prod of toAdd) {
        adminDeletedProductIdsRef.current.delete(prod.id);
        void unmarkProductDeletedByAdmin(prod.id);
      }

      setProducts((prev) => [...toAdd, ...prev]);

      for (const prod of toAdd) {
        if (
          isOnlineRef.current &&
          !offlineModeRef.current &&
          auth.currentUser &&
          authSessionRef.current?.role === 'admin'
        ) {
          try {
            await saveProductInFirestore(prod);
            knownRemoteProductIdsRef.current.add(prod.id);
            void writeKnownRemoteProductIds(Array.from(knownRemoteProductIdsRef.current));
            continue;
          } catch (err) {
            if (!isOfflineNetworkError(err)) throw err;
          }
        }
        await queueMutation({
          id: `mut-prod-${prod.id}`,
          kind: 'save_product',
          entityId: prod.id,
          payload: prod,
          createdAt: Date.now(),
        });
      }

      return { added: toAdd.length, skipped };
    },
    [categories, queueMutation]
  );

  const saveUserOptions = useCallback((next: Partial<UserSavedOptions> | UserSavedOptions) => {
    setSavedOptions((prev) => {
      const updated = sanitizeSavedOptions({
        ...prev,
        ...next,
        updatedAt: new Date().toISOString(),
      });
      writeStorage(STORAGE_KEYS.SAVED_OPTIONS, updated);
      void idbSet(STORAGE_KEYS.SAVED_OPTIONS, updated);
      return updated;
    });
  }, []);

  const resetUserOptions = useCallback(() => {
    const resetVal: UserSavedOptions = {
      ...DEFAULT_SAVED_OPTIONS,
      updatedAt: new Date().toISOString(),
    };
    setSavedOptions(resetVal);
    writeStorage(STORAGE_KEYS.SAVED_OPTIONS, resetVal);
    void idbSet(STORAGE_KEYS.SAVED_OPTIONS, resetVal);
  }, []);

  const handleSelectProduct = useCallback((product: Product | null) => {
    if (product?.id) {
      recordProductEngagement(product.id, 'detail_view');
    }
    setSelectedProduct(product);
  }, []);

  const toggleSavedProduct = useCallback((productId: string) => {
    if (!productId) return;
    setSavedOptions((prev) => {
      const exists = prev.savedProductIds.includes(productId);
      if (!exists) {
        recordProductEngagement(productId, 'save');
      }
      const nextIds = exists
        ? prev.savedProductIds.filter((id) => id !== productId)
        : [productId, ...prev.savedProductIds];
      const updated = sanitizeSavedOptions({
        ...prev,
        savedProductIds: nextIds,
        updatedAt: new Date().toISOString(),
      });
      writeStorage(STORAGE_KEYS.SAVED_OPTIONS, updated);
      void idbSet(STORAGE_KEYS.SAVED_OPTIONS, updated);
      return updated;
    });
  }, []);

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      isLoading,
      isOnline,
      offlineModeEnabled,
      effectiveOffline,
      pendingSyncCount,
      isSyncing,
      toggleOfflineMode,
      syncPendingChanges,
      products,
      categories,
      banners,
      orders,
      invoices,
      transactions,
      crmCustomers,
      reviews,
      settings,
      rates,
      ratesLoading,
      refreshExchangeRates,
      cart,
      cartOpen,
      setCartOpen,
      selectedProduct,
      setSelectedProduct: handleSelectProduct,
      selectedInvoice,
      setSelectedInvoice,
      authSession,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      placeOrder,
      trackOrder,
      loginWithGoogle,
      logout,
      saveProduct,
      deleteProduct,
      saveCategory,
      deleteCategory,
      saveBanner,
      deleteBanner,
      updateOrderStatus,
      updateInvoiceStatus,
      saveSettings,
      upsertMyCRMProfile,
      adminUpdateCRMCustomer,
      seedDemoCatalog,
      importProductsMerge,
      refreshData,
      savedOptions,
      sidebarOpen,
      setSidebarOpen,
      saveUserOptions,
      resetUserOptions,
      toggleSavedProduct,
      analyticsEvents,
      flushPendingAnalytics,
    }),
    [
      isLoading,
      isOnline,
      offlineModeEnabled,
      effectiveOffline,
      pendingSyncCount,
      isSyncing,
      toggleOfflineMode,
      syncPendingChanges,
      products,
      categories,
      banners,
      orders,
      invoices,
      transactions,
      crmCustomers,
      reviews,
      settings,
      rates,
      ratesLoading,
      refreshExchangeRates,
      cart,
      cartOpen,
      selectedProduct,
      handleSelectProduct,
      selectedInvoice,
      authSession,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      placeOrder,
      trackOrder,
      loginWithGoogle,
      logout,
      saveProduct,
      deleteProduct,
      saveCategory,
      deleteCategory,
      saveBanner,
      deleteBanner,
      updateOrderStatus,
      updateInvoiceStatus,
      saveSettings,
      upsertMyCRMProfile,
      adminUpdateCRMCustomer,
      seedDemoCatalog,
      importProductsMerge,
      refreshData,
      savedOptions,
      sidebarOpen,
      saveUserOptions,
      resetUserOptions,
      toggleSavedProduct,
      analyticsEvents,
      flushPendingAnalytics,
    ]
  );

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
