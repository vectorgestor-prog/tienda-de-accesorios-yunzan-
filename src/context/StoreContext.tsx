import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SETTINGS,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_CRM_CUSTOMERS,
  SEED_INVOICES,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_TRANSACTIONS,
} from '../data/seedData';
import {
  auth,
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
  fetchOrderTrackingFromFirestore,
  fetchPrivateDataFromFirestore,
  fetchPublicCatalogFromFirestore,
  isOfflineNetworkError,
  placeOrderInFirestore,
  saveBannerInFirestore,
  saveCategoryInFirestore,
  saveProductInFirestore,
  saveSettingsInFirestore,
  updateInvoiceStatusInFirestore,
  updateOrderStatusInFirestore,
  upsertCrmCustomerInFirestore,
} from '../lib/firestoreStore';
import {
  AuthSession,
  Banner,
  CRMCustomer,
  CartItem,
  Category,
  CompletedTransaction,
  ExchangeRatesSnapshot,
  Invoice,
  InvoiceStatus,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethodId,
  Product,
  Review,
  StoreSettings,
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
  OfflineMutation,
  readOfflineModePref,
  setOfflineOutbox,
  writeLastSyncTime,
  writeOfflineModePref,
} from '../utils/offlineSync';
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
};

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
    readStorage(STORAGE_KEYS.ORDERS, SEED_ORDERS)
  );
  const [invoices, setInvoices] = useState<Invoice[]>(() =>
    readStorage(STORAGE_KEYS.INVOICES, SEED_INVOICES)
  );
  const [transactions, setTransactions] = useState<CompletedTransaction[]>(() =>
    readStorage(STORAGE_KEYS.TRANSACTIONS, SEED_TRANSACTIONS)
  );
  const [crmCustomers, setCrmCustomers] = useState<CRMCustomer[]>(() =>
    readStorage(STORAGE_KEYS.CRM, SEED_CRM_CUSTOMERS)
  );
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS);
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const stored = readStorage<StoreSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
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

  const isLocalHydratedRef = useRef(false);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const lastRemoteSyncRef = useRef(0);
  const bootstrappedRef = useRef(false);

  const productsRef = useRef(products);
  productsRef.current = products;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const invoicesRef = useRef(invoices);
  invoicesRef.current = invoices;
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
          offlinePref,
          outbox,
        ] = await Promise.all([
          hydrateLocalArray<Product>(
            STORAGE_KEYS.PRODUCTS,
            [STORAGE_KEYS.PRODUCTS_LEGACY],
            SEED_PRODUCTS
          ),
          idbGet<Product[]>(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE),
          hydrateLocalArray<Category>(STORAGE_KEYS.CATEGORIES, [], SEED_CATEGORIES),
          hydrateLocalArray<Banner>(STORAGE_KEYS.BANNERS, [], SEED_BANNERS),
          hydrateLocalArray<Order>(STORAGE_KEYS.ORDERS, [], SEED_ORDERS),
          hydrateLocalArray<Invoice>(STORAGE_KEYS.INVOICES, [], SEED_INVOICES),
          hydrateLocalArray<CompletedTransaction>(
            STORAGE_KEYS.TRANSACTIONS,
            [],
            SEED_TRANSACTIONS
          ),
          hydrateLocalArray<CRMCustomer>(STORAGE_KEYS.CRM, [], SEED_CRM_CUSTOMERS),
          hydrateLocalObject<StoreSettings>(STORAGE_KEYS.SETTINGS, [], DEFAULT_SETTINGS),
          readOfflineModePref(),
          getOfflineOutbox(),
        ]);

        if (cancelled) return;

        const baseProducts =
          hydratedProducts.length > 0
            ? hydratedProducts
            : Array.isArray(remoteCache) && remoteCache.length > 0
            ? remoteCache
            : SEED_PRODUCTS;

        setProducts(baseProducts);
        setCategories(hydratedCategories);
        setBanners(hydratedBanners);
        setOrders(hydratedOrders);
        setInvoices(hydratedInvoices);
        setTransactions(hydratedTransactions);
        setCrmCustomers(hydratedCrm);
        setSettings({
          ...DEFAULT_SETTINGS,
          ...hydratedSettings,
          payment_methods: Array.isArray(hydratedSettings.payment_methods)
            ? hydratedSettings.payment_methods
            : DEFAULT_PAYMENT_METHODS,
        });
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
      void idbSet(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE, products);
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

  const queueMutation = useCallback(async (mutation: OfflineMutation) => {
    const next = await enqueueOfflineMutation(mutation);
    setPendingSyncCount(next.length);
  }, []);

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
        const pendingProductSaves = new Map<string, Product>();
        const pendingProductDeletes = new Set<string>();
        for (const item of outbox) {
          if (item.kind === 'save_product') {
            pendingProductSaves.set(item.entityId, item.payload);
          } else if (item.kind === 'delete_product') {
            pendingProductDeletes.add(item.entityId);
          }
        }

        let publicCatalog = await fetchPublicCatalogFromFirestore();

        // Inicialización automática de catálogo semilla la primera vez que un admin autenticado conecta
        const currentUser = auth.currentUser;
        const currentSession = authSessionRef.current;
        if (
          publicCatalog.products.length === 0 &&
          currentUser &&
          currentSession?.role === 'admin' &&
          !bootstrappedRef.current &&
          outbox.length === 0
        ) {
          bootstrappedRef.current = true;
          await bootstrapFirestoreCatalog(settingsRef.current);
          publicCatalog = await fetchPublicCatalogFromFirestore();
        }

        if (publicCatalog.products.length > 0) {
          const mergedMap = new Map<string, Product>();
          for (const p of publicCatalog.products) {
            if (!pendingProductDeletes.has(p.id)) {
              mergedMap.set(p.id, p);
            }
          }
          for (const [id, p] of pendingProductSaves.entries()) {
            if (!pendingProductDeletes.has(id)) {
              mergedMap.set(id, p);
            }
          }
          const mergedList = Array.from(mergedMap.values()).sort((a, b) => {
            const ta = a.created_at ? Date.parse(a.created_at) : 0;
            const tb = b.created_at ? Date.parse(b.created_at) : 0;
            return tb - ta;
          });
          setProducts(mergedList);
          void idbSet(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE, mergedList);
        }

        if (publicCatalog.categories.length > 0) {
          setCategories(publicCatalog.categories);
        }
        if (publicCatalog.banners.length > 0) {
          setBanners(publicCatalog.banners);
        }
        if (publicCatalog.reviews.length > 0) {
          setReviews(publicCatalog.reviews);
        }
        if (publicCatalog.settings) {
          const remote = publicCatalog.settings;
          setSettings((prev) => ({
            ...DEFAULT_SETTINGS,
            ...prev,
            ...remote,
            payment_methods: Array.isArray(remote.payment_methods)
              ? remote.payment_methods
              : prev.payment_methods || DEFAULT_PAYMENT_METHODS,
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
          setCrmCustomers(privateData.crmCustomers);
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
  }, []);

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
                break;
              case 'delete_product':
                await deleteProductInFirestore(item.entityId);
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
        return;
      }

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
    });

    return () => unsubscribe();
  }, [refreshData, syncPendingChanges]);

  // Re-sincronización al volver online o al enfocar pestaña (solo cuando no está en Modo Offline)
  useEffect(() => {
    if (!effectiveOffline) {
      void syncPendingChanges().then(() => refreshData());
    }
  }, [effectiveOffline, refreshData, syncPendingChanges]);

  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!isOnlineRef.current || offlineModeRef.current) return;
      if (Date.now() - lastRemoteSyncRef.current >= 20000) {
        void syncPendingChanges().then(() => refreshData());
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
      const orderItems: OrderItem[] = [];
      const unavailableNames: string[] = [];

      for (const item of cart) {
        const live = liveProducts.find((p) => p.id === item.product.id);
        if (!live || !live.active || live.stock <= 0) {
          unavailableNames.push(item.product.name);
          continue;
        }
        const safeQty = Math.min(item.quantity, live.stock);
        orderItems.push({
          product_id: live.id,
          name: live.name,
          quantity: safeQty,
          unit_price: live.sale_price ?? live.price,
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
      const targetId =
        product.id || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const nextProduct: Product = {
        id: targetId,
        name: String(product.name || '').trim(),
        slug: String(product.slug || '').trim() || targetId,
        description: String(product.description || '').trim(),
        category_slug:
          String(product.category_slug || '').trim() ||
          categories[0]?.slug ||
          'pelucas-naturales',
        price: Number.isFinite(Number(product.price)) ? Math.max(0, Number(product.price)) : 0,
        sale_price: normalizedSalePrice,
        stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
        images: Array.isArray(product.images) ? product.images.slice(0, 6) : [],
        variants: {
          colors: Array.isArray(product.variants?.colors) ? product.variants.colors : [],
          sizes: Array.isArray(product.variants?.sizes) ? product.variants.sizes : [],
        },
        featured: Boolean(product.featured),
        best_seller: Boolean(product.best_seller),
        flash_deal: Boolean(product.flash_deal),
        active: product.active !== false,
        sales_count: existing?.sales_count ?? 0,
        created_at: existing?.created_at || product.created_at || nowIso,
        updated_at: nowIso,
      };

      // Actualización optimista inmediata en catálogo, caché local y detalle abierto
      setProducts((prev) => {
        const existsInList = prev.some((p) => p.id === targetId);
        const updatedList = existsInList
          ? prev.map((p) => (p.id === targetId ? nextProduct : p))
          : [nextProduct, ...prev];
        void persistLocalCollection(STORAGE_KEYS.PRODUCTS, updatedList);
        void idbSet(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE, updatedList);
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
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) {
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
      setProducts((prev) => {
        const nextList = prev.filter((p) => p.id !== id);
        void persistLocalCollection(STORAGE_KEYS.PRODUCTS, nextList);
        void idbSet(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE, nextList);
        return nextList;
      });
      setCart((prev) => prev.filter((item) => item.product.id !== id));
      setSelectedProduct((prev) => (prev?.id === id ? null : prev));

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
      const targetId = banner.id || `ban-${Date.now()}`;
      const nextBan: Banner = {
        id: targetId,
        title: banner.title.trim(),
        subtitle: banner.subtitle.trim(),
        cta_text: banner.cta_text.trim() || 'Explorar',
        cta_link: banner.cta_link.trim() || '#catalogo',
        image_url: banner.image_url.trim(),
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
        turnstile_enabled: turnstileEnabled,
        turnstile_site_key: siteKey,
        turnstile_verify_url: safeVerifyUrl,
        turnstile_theme:
          next.turnstile_theme === 'light' || next.turnstile_theme === 'auto'
            ? next.turnstile_theme
            : 'dark',
        store_lat: Math.min(90, Math.max(-90, Number(next.store_lat) || 10.4959)),
        store_lng: Math.min(180, Math.max(-180, Number(next.store_lng) || -66.8781)),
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
      const existing = crmCustomers.find((c) => c.user_id === currentAuth.userId);

      const nextCustomer: CRMCustomer = existing
        ? {
            ...existing,
            full_name: profile.full_name,
            business_name: profile.business_name ?? existing.business_name,
            phone: profile.phone ?? existing.phone,
            address: profile.address ?? existing.address,
            city: profile.city ?? existing.city,
            document_type: profile.document_type ?? existing.document_type,
            document_number: profile.document_number ?? existing.document_number,
            kyc_id_front_path: profile.kyc_id_front_path ?? existing.kyc_id_front_path,
            kyc_selfie_path: profile.kyc_selfie_path ?? existing.kyc_selfie_path,
            kyc_status: profile.kyc_status ?? existing.kyc_status,
            kyc_submitted_at: profile.kyc_submitted_at ?? existing.kyc_submitted_at,
            updated_at: now,
          }
        : {
            id: `crm-${currentAuth.userId}`,
            user_id: currentAuth.userId,
            email: currentAuth.email,
            full_name: profile.full_name,
            business_name: profile.business_name || '',
            phone: profile.phone || '',
            address: profile.address || '',
            city: profile.city || '',
            document_type: profile.document_type || 'V',
            document_number: profile.document_number || '',
            segment: 'Minorista',
            kyc_status: profile.kyc_status || 'unsubmitted',
            kyc_rejection_reason: '',
            kyc_id_front_path: profile.kyc_id_front_path || '',
            kyc_selfie_path: profile.kyc_selfie_path || '',
            kyc_submitted_at: profile.kyc_submitted_at || null,
            kyc_verified_at: null,
            credit_limit: 0,
            discount_percent: 0,
            tags: [],
            internal_notes: '',
            created_at: now,
            updated_at: now,
          };

      setCrmCustomers((prev) =>
        existing
          ? prev.map((c) => (c.id === existing.id ? nextCustomer : c))
          : [nextCustomer, ...prev]
      );

      if (isOnlineRef.current && !offlineModeRef.current && auth.currentUser) {
        try {
          await upsertCrmCustomerInFirestore(nextCustomer);
          return nextCustomer;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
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
    [crmCustomers, queueMutation]
  );

  const adminUpdateCRMCustomer = useCallback(
    async (id: string, patch: Partial<CRMCustomer>) => {
      const now = new Date().toISOString();
      setCrmCustomers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch, updated_at: now } : c))
      );

      if (
        isOnlineRef.current &&
        !offlineModeRef.current &&
        auth.currentUser &&
        authSessionRef.current?.role === 'admin'
      ) {
        try {
          await adminUpdateCrmCustomerInFirestore(id, patch);
          return;
        } catch (err) {
          if (!isOfflineNetworkError(err)) throw err;
        }
      }

      await queueMutation({
        id: `mut-admin-crm-${id}`,
        kind: 'admin_update_crm',
        entityId: id,
        payload: { id, patch },
        createdAt: Date.now(),
      });
    },
    [queueMutation]
  );

  const seedDemoCatalog = useCallback(async () => {
    const existingIds = new Set(productsRef.current.map((p) => p.id));
    const missingSeed = SEED_PRODUCTS.filter((p) => !existingIds.has(p.id));
    if (missingSeed.length > 0) {
      setProducts((prev) => [...prev, ...missingSeed]);
    }

    if (
      isOnlineRef.current &&
      !offlineModeRef.current &&
      auth.currentUser &&
      authSessionRef.current?.role === 'admin'
    ) {
      await bootstrapFirestoreCatalog(settingsRef.current);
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

        toAdd.push({
          id: raw.id || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: raw.name.trim(),
          slug: safeSlug,
          description: String(raw.description || ''),
          category_slug: String(raw.category_slug || categories[0]?.slug || 'pelucas-naturales'),
          price: Math.max(0, Number(raw.price) || 0),
          sale_price:
            raw.sale_price !== null &&
            raw.sale_price !== undefined &&
            Number(raw.sale_price) > 0
              ? Number(raw.sale_price)
              : null,
          stock: Math.max(0, Math.floor(Number(raw.stock) || 0)),
          images: Array.isArray(raw.images)
            ? raw.images.filter((u) => typeof u === 'string').slice(0, 6)
            : [],
          variants: {
            colors: Array.isArray(raw.variants?.colors) ? raw.variants.colors : [],
            sizes: Array.isArray(raw.variants?.sizes) ? raw.variants.sizes : [],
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
      setSelectedProduct,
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
    ]
  );

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
