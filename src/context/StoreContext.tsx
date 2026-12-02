import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
import { isSupabaseConfigured, supabase } from '../lib/supabase';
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
import { buildOrderWhatsAppUrl, computeFiscalBreakdown } from '../utils/formatters';
import {
  fetchLiveVenezuelaRates,
  readCachedExchangeRates,
  shouldAutoRefreshRates,
} from '../utils/exchangeRates';
import {
  hydrateLocalArray,
  hydrateLocalObject,
  idbSet,
  idbGet,
  persistLocalCollection,
} from '../utils/localDb';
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
  DEMO_AUTH: 'yunzan_demo_auth_v1',
  LOCAL_ADMIN: 'yunzan_local_admin_cred_v1',
};

interface LocalAdminRecord {
  email: string;
  saltHex: string;
  hashHex: string;
}

async function hashLocalPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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
  isSupabaseReady: boolean;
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
  // Auth
  hasLocalAdminClaimed: boolean;
  claimLocalAdmin: (email: string, password: string) => Promise<AuthSession>;
  loginWithEmail: (email: string, password: string) => Promise<AuthSession>;
  registerCustomer: (email: string, password: string, fullName: string) => Promise<AuthSession>;
  loginDemoSession: (role: 'admin' | 'customer') => void;
  logout: () => Promise<void>;
  // Admin & CRM mutations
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
  seedDemoCatalogToSupabase: () => Promise<void>;
  refreshData: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.PRODUCTS, SEED_PRODUCTS)
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    isSupabaseConfigured ? SEED_CATEGORIES : readStorage(STORAGE_KEYS.CATEGORIES, SEED_CATEGORIES)
  );
  const [banners, setBanners] = useState<Banner[]>(() =>
    isSupabaseConfigured ? SEED_BANNERS : readStorage(STORAGE_KEYS.BANNERS, SEED_BANNERS)
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.ORDERS, SEED_ORDERS)
  );
  const [invoices, setInvoices] = useState<Invoice[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.INVOICES, SEED_INVOICES)
  );
  const [transactions, setTransactions] = useState<CompletedTransaction[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.TRANSACTIONS, SEED_TRANSACTIONS)
  );
  const [crmCustomers, setCrmCustomers] = useState<CRMCustomer[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.CRM, SEED_CRM_CUSTOMERS)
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
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    isSupabaseConfigured ? null : readStorage<AuthSession | null>(STORAGE_KEYS.DEMO_AUTH, null)
  );
  const [localAdminCred, setLocalAdminCred] = useState<LocalAdminRecord | null>(() =>
    readStorage<LocalAdminRecord | null>(STORAGE_KEYS.LOCAL_ADMIN, null)
  );

  const isLocalHydratedRef = useRef(false);
  const hasInitialLoadRef = useRef(false);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const ratesRef = useRef(rates);
  ratesRef.current = rates;

  useEffect(() => {
    writeStorage(STORAGE_KEYS.CART, cart);
  }, [cart]);

  // Hidratación no destructiva desde IndexedDB en modo local (evita límite de 5MB de localStorage)
  useEffect(() => {
    if (isSupabaseConfigured) return;
    let cancelled = false;

    const hydrateLocal = async () => {
      try {
        const [
          hydratedProducts,
          hydratedCategories,
          hydratedBanners,
          hydratedOrders,
          hydratedInvoices,
          hydratedTransactions,
          hydratedCrm,
          hydratedSettings,
        ] = await Promise.all([
          hydrateLocalArray<Product>(
            STORAGE_KEYS.PRODUCTS,
            [STORAGE_KEYS.PRODUCTS_LEGACY],
            SEED_PRODUCTS
          ),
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
        ]);

        if (cancelled) return;

        // Fusionar sin borrar si se creó algo en memoria antes de terminar la lectura asíncrona
        setProducts((prev) => {
          if (prev.length === 0) return hydratedProducts;
          const map = new Map<string, Product>();
          for (const p of hydratedProducts) map.set(p.id, p);
          for (const p of prev) {
            if (!map.has(p.id)) map.set(p.id, p);
          }
          return Array.from(map.values());
        });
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
      } finally {
        if (!cancelled) {
          isLocalHydratedRef.current = true;
          setIsLoading(false);
        }
      }
    };

    void hydrateLocal();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persistencia individual por colección en IndexedDB (solo tras hidratar, sin re-serializar todo)
  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.PRODUCTS, products);
    }
  }, [products]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.CATEGORIES, categories);
    }
  }, [categories]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.BANNERS, banners);
    }
  }, [banners]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.ORDERS, orders);
    }
  }, [orders]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.INVOICES, invoices);
    }
  }, [invoices]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.TRANSACTIONS, transactions);
    }
  }, [transactions]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.CRM, crmCustomers);
    }
  }, [crmCustomers]);

  useEffect(() => {
    if (!isSupabaseConfigured && isLocalHydratedRef.current) {
      void persistLocalCollection(STORAGE_KEYS.SETTINGS, settings);
    }
  }, [settings]);

  const loadSupabaseProfile = useCallback(async (userId: string, email: string): Promise<AuthSession> => {
    if (!supabase) {
      return { userId, email, fullName: email.split('@')[0], role: 'customer' };
    }
    const { data } = await supabase
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', userId)
      .maybeSingle();

    return {
      userId,
      email: data?.email || email,
      fullName: data?.full_name || email.split('@')[0],
      role: data?.role === 'admin' ? 'admin' : 'customer',
    };
  }, []);

  const fetchAllProducts = useCallback(async (): Promise<Product[] | null> => {
    if (!supabase) return null;
    const all: Product[] = [];
    const batchSize = 1000;
    let from = 0;

    while (true) {
      let result = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + batchSize - 1);

      if (result.error || !result.data) {
        await new Promise((r) => setTimeout(r, 300));
        result = await supabase
          .from('products')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + batchSize - 1);
      }

      // Si un lote falla definitivamente, devolvemos null para NO truncar ni ocultar productos ya cargados
      if (result.error || !result.data) {
        return null;
      }

      all.push(...(result.data as Product[]));
      if (result.data.length < batchSize) break;
      from += batchSize;
    }

    return all;
  }, []);

  const refreshData = useCallback(async () => {
    if (!supabase) {
      return;
    }
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const run = (async () => {
      if (!hasInitialLoadRef.current) {
        setIsLoading(true);
        const cachedRemote = await idbGet<Product[]>(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE);
        if (Array.isArray(cachedRemote) && cachedRemote.length > 0) {
          setProducts((prev) => (prev.length === 0 ? cachedRemote : prev));
        }
      }

      try {
        const [allProducts, catRes, banRes, setRes, revRes] = await Promise.all([
          fetchAllProducts(),
          supabase.from('categories').select('*').order('sort_order', { ascending: true }),
          supabase.from('banners').select('*').order('sort_order', { ascending: true }),
          supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
          supabase.from('reviews').select('*').order('created_at', { ascending: false }),
        ]);

        if (allProducts !== null) {
          setProducts(allProducts);
          void idbSet(STORAGE_KEYS.REMOTE_PRODUCTS_CACHE, allProducts);
        }
        if (!catRes.error && catRes.data) setCategories(catRes.data as Category[]);
        if (!banRes.error && banRes.data) setBanners(banRes.data as Banner[]);
        if (setRes.data) {
          const remote = setRes.data as Partial<StoreSettings>;
          setSettings({
            ...DEFAULT_SETTINGS,
            ...remote,
            payment_methods: Array.isArray(remote.payment_methods)
              ? remote.payment_methods
              : DEFAULT_PAYMENT_METHODS,
          });
        }
        if (revRes.data && revRes.data.length > 0) setReviews(revRes.data as Review[]);

        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData.session?.user) {
          const user = sessionData.session.user;
          const profile = await loadSupabaseProfile(user.id, user.email || '');
          setAuthSession(profile);

          const [ordersRes, invoicesRes, crmRes, txnRes] = await Promise.all([
            supabase.from('orders').select('*').order('created_at', { ascending: false }),
            supabase.from('invoices').select('*').order('issued_at', { ascending: false }),
            supabase.from('crm_customers').select('*').order('created_at', { ascending: false }),
            supabase.from('completed_transactions').select('*').order('completed_at', { ascending: false }),
          ]);

          if (ordersRes.data) setOrders(ordersRes.data as Order[]);
          if (invoicesRes.data) setInvoices(invoicesRes.data as Invoice[]);
          if (crmRes.data) setCrmCustomers(crmRes.data as CRMCustomer[]);
          if (txnRes.data) setTransactions(txnRes.data as CompletedTransaction[]);
        }
      } catch (err) {
        console.error('Error sincronizando datos con Supabase:', err);
      } finally {
        hasInitialLoadRef.current = true;
        setIsLoading(false);
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = run;
    return run;
  }, [fetchAllProducts, loadSupabaseProfile]);

  const refreshExchangeRates = useCallback(
    async (force = false): Promise<ExchangeRatesSnapshot> => {
      const currentRates = ratesRef.current;
      if (!force && !shouldAutoRefreshRates(currentRates) && currentRates.bcv_rate > 0) {
        return currentRates;
      }
      setRatesLoading(true);
      try {
        const snapshot = await fetchLiveVenezuelaRates(
          settings.bcv_rate,
          settings.binance_usdt_rate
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
    [settings.bcv_rate, settings.binance_usdt_rate]
  );

  // Actualización diaria automática de tasa oficial BCV y cotización Binance USDT
  useEffect(() => {
    if (settings.auto_update_rates === false) return;
    if (shouldAutoRefreshRates(ratesRef.current)) {
      refreshExchangeRates(true).catch(() => {});
    }
    const intervalId = window.setInterval(() => {
      if (shouldAutoRefreshRates(ratesRef.current)) {
        refreshExchangeRates(true).catch(() => {});
      }
    }, 30 * 60 * 1000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && shouldAutoRefreshRates(ratesRef.current)) {
        refreshExchangeRates(true).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [settings.auto_update_rates, refreshExchangeRates]);

  useEffect(() => {
    if (!supabase) return;
    void refreshData();

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (session?.user) {
        const profile = await loadSupabaseProfile(session.user.id, session.user.email || '');
        setAuthSession(profile);
        void refreshData();
      } else {
        setAuthSession(null);
        setOrders([]);
        setInvoices([]);
        setTransactions([]);
        setCrmCustomers([]);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [loadSupabaseProfile, refreshData]);

  // Mantener el carrito y la vista de detalle sincronizados al crear, editar o eliminar productos
  useEffect(() => {
    if (isLoading) return;
    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next: CartItem[] = [];
      for (const item of prev) {
        const live = products.find((p) => p.id === item.product.id);
        if (!live || !live.active || live.stock <= 0) {
          changed = true;
          continue;
        }
        const clampedQty = Math.min(item.quantity, live.stock);
        if (
          clampedQty !== item.quantity ||
          item.product.price !== live.price ||
          item.product.sale_price !== live.sale_price ||
          item.product.stock !== live.stock ||
          item.product.name !== live.name ||
          (item.product.images[0] || '') !== (live.images[0] || '')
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
      const live = products.find((p) => p.id === prev.id);
      return live && live.active ? live : null;
    });
  }, [products, isLoading]);

  const addToCart = useCallback(
    (product: Product, quantity = 1, color?: string, size?: string) => {
      const liveProduct = products.find((p) => p.id === product.id) || product;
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
    [products]
  );

  const updateCartQty = useCallback(
    (productId: string, color: string | undefined, size: string | undefined, delta: number) => {
      const liveProduct = products.find((p) => p.id === productId);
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
    [products]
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

      const orderItems: OrderItem[] = [];
      const unavailableNames: string[] = [];

      for (const item of cart) {
        const live = products.find((p) => p.id === item.product.id);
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
            const live = products.find((p) => p.id === item.product.id);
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

      const subtotal = orderItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
      const baseShipping = Math.max(0, Number(settings.shipping_cost) || 0);
      const freeThreshold = Math.max(0, Number(settings.free_shipping_threshold) || 0);
      const qualifiesForFreeShipping =
        Boolean(settings.free_shipping_enabled) &&
        (freeThreshold === 0 || subtotal >= freeThreshold);
      const shippingCost = qualifiesForFreeShipping ? 0 : baseShipping;
      const activeMethods = settings.payment_methods.filter((m) => m.active);
      const paymentConfig = activeMethods.find((m) => m.id === input.paymentMethod);
      if (!paymentConfig) {
        throw new Error(
          'No hay un método de pago activo seleccionado. El administrador debe configurar los métodos de pago.'
        );
      }
      const activeBcvRate = rates.bcv_rate || settings.bcv_rate;
      const activeBinanceRate = rates.binance_usdt_rate || settings.binance_usdt_rate;
      const applyIgtf = Boolean(settings.enable_igtf && paymentConfig.apply_igtf);
      const fiscal = computeFiscalBreakdown({
        subtotalPlusShippingUsd: subtotal + shippingCost,
        ivaPercent: settings.iva_percent || 16,
        applyIgtf,
        igtfPercent: settings.igtf_percent || 3,
        bcvRate: activeBcvRate,
        binanceRate: activeBinanceRate,
      });

      const partnerCode = settings.partner_code || 'smith solutions';
      const orderSource = 'Web Oficial';
      const now = new Date().toISOString();

      if (supabase) {
        const { data, error } = await supabase.rpc('place_store_order', {
          p_customer_name: input.customerName,
          p_customer_document: input.customerDocument,
          p_customer_phone: input.customerPhone,
          p_customer_address: input.customerAddress,
          p_customer_notes: input.customerNotes,
          p_payment_method: paymentConfig.id,
          p_payment_reference: input.paymentReference,
          p_bcv_rate: activeBcvRate,
          p_binance_rate: activeBinanceRate,
          p_items: orderItems.map((i) => ({
            product_id: i.product_id,
            quantity: i.quantity,
            color: i.color || '',
            size: i.size || '',
          })),
        });

        if (error) {
          // Re-sincronizar catálogo silenciosamente si un producto cambió en servidor
          fetchAllProducts().then((latestProducts) => {
            if (latestProducts) setProducts(latestProducts);
          });
          throw new Error(error.message);
        }

        const newOrder: Order = {
          id: data.order_id || crypto.randomUUID(),
          order_code: data.order_code,
          partner_code: data.partner_code || partnerCode,
          order_source: data.order_source || orderSource,
          customer_user_id: authSession?.userId || null,
          customer_name: input.customerName,
          customer_document: input.customerDocument,
          customer_phone: input.customerPhone,
          customer_address: input.customerAddress,
          customer_notes: input.customerNotes,
          internal_notes: '',
          payment_method: paymentConfig.id,
          payment_method_label: data.payment_method_label || paymentConfig.name,
          payment_reference: input.paymentReference,
          bcv_rate: Number(data.bcv_rate || activeBcvRate),
          binance_rate: Number(data.binance_rate || activeBinanceRate),
          igtf_amount: Number(data.igtf_amount_usd ?? fiscal.igtfAmountUsd),
          total_ves: Number(data.total_ves_bcv ?? fiscal.totalVesBcv),
          items: orderItems,
          subtotal: Number(data.subtotal),
          shipping_cost: Number(data.shipping_cost),
          total: Number(data.total),
          status: 'Recibido',
          created_at: now,
          updated_at: now,
        };

        const newInvoice: Invoice = {
          id: data.invoice_id || crypto.randomUUID(),
          invoice_number: data.invoice_number || '00000124',
          control_number: data.control_number || '00-00000124',
          order_id: newOrder.id,
          order_code: newOrder.order_code,
          partner_code: newOrder.partner_code,
          order_source: newOrder.order_source,
          issuer_razon_social: settings.fiscal_razon_social,
          issuer_rif: settings.fiscal_rif,
          issuer_address: settings.store_address,
          issuer_phone: settings.whatsapp_number,
          customer_user_id: authSession?.userId || null,
          customer_name: input.customerName,
          customer_document: input.customerDocument,
          customer_phone: input.customerPhone,
          customer_address: input.customerAddress,
          items: orderItems,
          taxable_base_usd: Number(data.taxable_base_usd ?? fiscal.taxableBaseUsd),
          iva_percent: Number(data.iva_percent ?? settings.iva_percent),
          iva_amount_usd: Number(data.iva_amount_usd ?? fiscal.ivaAmountUsd),
          exempt_amount_usd: 0,
          shipping_cost_usd: Number(data.shipping_cost),
          igtf_percent: applyIgtf ? settings.igtf_percent || 3 : 0,
          igtf_amount_usd: Number(data.igtf_amount_usd ?? fiscal.igtfAmountUsd),
          total_usd: Number(data.total),
          bcv_rate: Number(data.bcv_rate || activeBcvRate),
          binance_rate: Number(data.binance_rate || activeBinanceRate),
          iva_amount_ves: Number(data.iva_amount_ves ?? fiscal.ivaAmountVes),
          total_ves_bcv: Number(data.total_ves_bcv ?? fiscal.totalVesBcv),
          total_ves_binance: Number(data.total_ves_binance ?? fiscal.totalVesBinance),
          payment_method: paymentConfig.id,
          payment_method_label: paymentConfig.name,
          payment_reference: input.paymentReference,
          status: 'Emitida',
          issued_at: now,
        };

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
            };
          })
        );
        clearCart();

        const whatsappUrl = buildOrderWhatsAppUrl({
          storePhone: settings.whatsapp_number,
          storeName: settings.store_name,
          orderCode: newOrder.order_code,
          invoiceNumber: newInvoice.invoice_number,
          partnerCode: newOrder.partner_code,
          customerName: input.customerName,
          customerDocument: input.customerDocument,
          customerPhone: input.customerPhone,
          customerAddress: input.customerAddress,
          customerNotes: input.customerNotes,
          paymentMethodLabel: paymentConfig.name,
          paymentReference: input.paymentReference,
          bcvRate: newInvoice.bcv_rate,
          binanceRate: newInvoice.binance_rate,
          igtfAmount: newInvoice.igtf_amount_usd,
          items: orderItems,
          subtotal: newOrder.subtotal,
          shippingCost: newOrder.shipping_cost,
          total: newOrder.total,
          currency: settings.currency_symbol,
        });

        return { order: newOrder, invoice: newInvoice, whatsappUrl };
      }

      // Modo vista previa local
      const nextOrderNum = 124 + orders.length;
      const orderCode = `YZ-${String(nextOrderNum).padStart(5, '0')}`;
      const nextInvNum = String(124 + invoices.length).padStart(8, '0');
      const controlNumber = `00-${nextInvNum}`;

      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        order_code: orderCode,
        partner_code: partnerCode,
        order_source: orderSource,
        customer_user_id: authSession?.userId || null,
        customer_name: input.customerName,
        customer_document: input.customerDocument,
        customer_phone: input.customerPhone,
        customer_address: input.customerAddress,
        customer_notes: input.customerNotes,
        internal_notes: '',
        payment_method: paymentConfig.id,
        payment_method_label: paymentConfig.name,
        payment_reference: input.paymentReference,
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
        id: `inv-${Date.now()}`,
        invoice_number: nextInvNum,
        control_number: controlNumber,
        order_id: newOrder.id,
        order_code: orderCode,
        partner_code: partnerCode,
        order_source: orderSource,
        issuer_razon_social: settings.fiscal_razon_social,
        issuer_rif: settings.fiscal_rif,
        issuer_address: settings.store_address,
        issuer_phone: settings.whatsapp_number,
        customer_user_id: authSession?.userId || null,
        customer_name: input.customerName,
        customer_document: input.customerDocument,
        customer_phone: input.customerPhone,
        customer_address: input.customerAddress,
        items: orderItems,
        taxable_base_usd: fiscal.taxableBaseUsd,
        iva_percent: settings.iva_percent || 16,
        iva_amount_usd: fiscal.ivaAmountUsd,
        exempt_amount_usd: 0,
        shipping_cost_usd: shippingCost,
        igtf_percent: applyIgtf ? settings.igtf_percent || 3 : 0,
        igtf_amount_usd: fiscal.igtfAmountUsd,
        total_usd: fiscal.totalUsd,
        bcv_rate: activeBcvRate,
        binance_rate: activeBinanceRate,
        iva_amount_ves: fiscal.ivaAmountVes,
        total_ves_bcv: fiscal.totalVesBcv,
        total_ves_binance: fiscal.totalVesBinance,
        payment_method: paymentConfig.id,
        payment_method_label: paymentConfig.name,
        payment_reference: input.paymentReference,
        status: 'Emitida',
        issued_at: now,
      };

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
          };
        })
      );
      clearCart();

      const whatsappUrl = buildOrderWhatsAppUrl({
        storePhone: settings.whatsapp_number,
        storeName: settings.store_name,
        orderCode,
        invoiceNumber: nextInvNum,
        partnerCode,
        customerName: input.customerName,
        customerDocument: input.customerDocument,
        customerPhone: input.customerPhone,
        customerAddress: input.customerAddress,
        customerNotes: input.customerNotes,
        paymentMethodLabel: paymentConfig.name,
        paymentReference: input.paymentReference,
        bcvRate: activeBcvRate,
        binanceRate: activeBinanceRate,
        igtfAmount: fiscal.igtfAmountUsd,
        items: orderItems,
        subtotal,
        shippingCost,
        total: fiscal.totalUsd,
        currency: settings.currency_symbol,
      });

      return { order: newOrder, invoice: newInvoice, whatsappUrl };
    },
    [authSession, cart, clearCart, fetchAllProducts, invoices.length, orders.length, products, rates, settings]
  );

  const trackOrder = useCallback(
    async (orderCode: string): Promise<Order | null> => {
      const normalized = orderCode.trim().toUpperCase();
      if (!normalized) return null;

      if (supabase) {
        const { data, error } = await supabase.rpc('track_store_order', {
          p_order_code: normalized,
        });
        if (error || !data) return null;
        return {
          id: data.order_code,
          order_code: data.order_code,
          partner_code: data.partner_code || settings.partner_code || 'smith solutions',
          order_source: data.order_source || 'Web Oficial',
          customer_name: data.customer_first_name || 'Cliente',
          customer_phone: '',
          customer_address: '',
          customer_notes: '',
          internal_notes: '',
          items: data.items || [],
          subtotal: Number(data.subtotal),
          shipping_cost: Number(data.shipping_cost),
          total: Number(data.total),
          status: data.status as OrderStatus,
          created_at: data.created_at,
          updated_at: data.updated_at,
        };
      }

      return orders.find((o) => o.order_code.toUpperCase() === normalized) || null;
    },
    [orders, settings.partner_code]
  );

  const claimLocalAdmin = useCallback(
    async (email: string, password: string): Promise<AuthSession> => {
      if (supabase) {
        throw new Error('En modo Supabase, registra o crea el administrador desde Supabase Auth.');
      }
      if (localAdminCred) {
        throw new Error('El administrador local ya fue configurado. Inicia sesión con tu contraseña.');
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || password.length < 6) {
        throw new Error('Ingresa un correo válido y una contraseña de al menos 6 caracteres.');
      }
      const saltHex = generateSaltHex();
      const hashHex = await hashLocalPassword(password, saltHex);
      const record: LocalAdminRecord = { email: normalizedEmail, saltHex, hashHex };
      writeStorage(STORAGE_KEYS.LOCAL_ADMIN, record);
      setLocalAdminCred(record);

      const session: AuthSession = {
        userId: 'local-admin-1',
        email: normalizedEmail,
        fullName: 'Administrador Yunzan',
        role: 'admin',
      };
      setAuthSession(session);
      writeStorage(STORAGE_KEYS.DEMO_AUTH, session);
      return session;
    },
    [localAdminCred]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthSession> => {
      if (!supabase) {
        const normalizedEmail = email.trim().toLowerCase();
        if (!localAdminCred) {
          throw new Error(
            'Aún no has configurado tu contraseña de administrador para Vista Previa Local. Configúrala primero en el formulario.'
          );
        }
        const computedHash = await hashLocalPassword(password, localAdminCred.saltHex);
        if (normalizedEmail !== localAdminCred.email || computedHash !== localAdminCred.hashHex) {
          throw new Error('Correo o contraseña de administrador incorrectos.');
        }
        const session: AuthSession = {
          userId: 'local-admin-1',
          email: localAdminCred.email,
          fullName: 'Administrador Yunzan',
          role: 'admin',
        };
        setAuthSession(session);
        writeStorage(STORAGE_KEYS.DEMO_AUTH, session);
        return session;
      }

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        throw new Error(error?.message || 'Credenciales inválidas.');
      }
      const session = await loadSupabaseProfile(data.user.id, data.user.email || email);
      setAuthSession(session);
      await refreshData();
      return session;
    },
    [loadSupabaseProfile, localAdminCred, refreshData]
  );

  const registerCustomer = useCallback(
    async (email: string, password: string, fullName: string): Promise<AuthSession> => {
      if (!supabase) {
        const demoSession: AuthSession = {
          userId: `demo-client-${Date.now()}`,
          email,
          fullName,
          role: 'customer',
        };
        setAuthSession(demoSession);
        writeStorage(STORAGE_KEYS.DEMO_AUTH, demoSession);
        return demoSession;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error || !data.user) {
        throw new Error(error?.message || 'No se pudo completar el registro.');
      }
      const session = await loadSupabaseProfile(data.user.id, data.user.email || email);
      setAuthSession(session);
      return session;
    },
    [loadSupabaseProfile]
  );

  const loginDemoSession = useCallback((role: 'admin' | 'customer') => {
    if (isSupabaseConfigured || role === 'admin') {
      return;
    }
    const session: AuthSession = {
      userId: 'demo-client-1',
      email: 'cliente.demo@ejemplo.com',
      fullName: 'Cliente Demo',
      role: 'customer',
    };
    setAuthSession(session);
    writeStorage(STORAGE_KEYS.DEMO_AUTH, session);
  }, []);

  const logout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAuthSession(null);
    writeStorage(STORAGE_KEYS.DEMO_AUTH, null);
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

      const { id, ...productFields } = product;
      const sanitizedFields = {
        ...productFields,
        price: Number.isFinite(Number(product.price)) ? Number(product.price) : 0,
        sale_price: normalizedSalePrice,
        stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
      };

      if (supabase) {
        if (id) {
          const { data, error } = await supabase
            .from('products')
            .update({ ...sanitizedFields, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select()
            .single();
          if (error) throw new Error(error.message);
          const updatedProduct = data as Product;
          setProducts((prev) => prev.map((p) => (p.id === id ? updatedProduct : p)));
        } else {
          const { data, error } = await supabase
            .from('products')
            .insert([{ ...sanitizedFields, sales_count: 0 }])
            .select()
            .single();
          if (error) throw new Error(error.message);
          const createdProduct = data as Product;
          setProducts((prev) => [createdProduct, ...prev]);
        }
        return;
      }

      if (id) {
        setProducts((prev) =>
          prev.map((p) => (p.id === id ? { ...p, ...sanitizedFields } : p))
        );
      } else {
        const created: Product = {
          ...sanitizedFields,
          id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sales_count: 0,
          created_at: new Date().toISOString(),
        };
        setProducts((prev) => [created, ...prev]);
      }
    },
    []
  );

  const deleteProduct = useCallback(async (id: string) => {
    if (supabase) {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw new Error(error.message);
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCart((prev) => prev.filter((item) => item.product.id !== id));
    setSelectedProduct((prev) => (prev?.id === id ? null : prev));
  }, []);

  const saveCategory = useCallback(
    async (category: Omit<Category, 'id'> & { id?: string }) => {
      if (supabase) {
        if (category.id) {
          const { error } = await supabase.from('categories').update(category).eq('id', category.id);
          if (error) throw new Error(error.message);
        } else {
          const { error } = await supabase.from('categories').insert([category]);
          if (error) throw new Error(error.message);
        }
        await refreshData();
        return;
      }
      if (category.id) {
        setCategories((prev) => prev.map((c) => (c.id === category.id ? { ...c, ...category } : c)));
      } else {
        setCategories((prev) => [...prev, { ...category, id: `cat-${Date.now()}` }]);
      }
    },
    [refreshData]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (supabase) {
        const { error } = await supabase.from('categories').delete().eq('id', id);
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== id));
    },
    [refreshData]
  );

  const saveBanner = useCallback(
    async (banner: Omit<Banner, 'id'> & { id?: string }) => {
      if (supabase) {
        if (banner.id) {
          const { error } = await supabase.from('banners').update(banner).eq('id', banner.id);
          if (error) throw new Error(error.message);
        } else {
          const { error } = await supabase.from('banners').insert([banner]);
          if (error) throw new Error(error.message);
        }
        await refreshData();
        return;
      }
      if (banner.id) {
        setBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, ...banner } : b)));
      } else {
        setBanners((prev) => [...prev, { ...banner, id: `ban-${Date.now()}` }]);
      }
    },
    [refreshData]
  );

  const deleteBanner = useCallback(
    async (id: string) => {
      if (supabase) {
        const { error } = await supabase.from('banners').delete().eq('id', id);
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }
      setBanners((prev) => prev.filter((b) => b.id !== id));
    },
    [refreshData]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus, internalNotes?: string) => {
      const now = new Date().toISOString();
      if (supabase) {
        const updatePayload: Record<string, unknown> = { status, updated_at: now };
        if (internalNotes !== undefined) updatePayload.internal_notes = internalNotes;
        const { error } = await supabase.from('orders').update(updatePayload).eq('id', orderId);
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }

      const targetOrder = orders.find((o) => o.id === orderId);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status,
                internal_notes: internalNotes !== undefined ? internalNotes : o.internal_notes,
                updated_at: now,
              }
            : o
        )
      );

      if (status === 'Entregado' && targetOrder) {
        setTransactions((prev) => {
          if (prev.some((t) => t.order_code === targetOrder.order_code)) return prev;
          const nextTxn: CompletedTransaction = {
            id: `txn-${Date.now()}`,
            transaction_ref: `TXN-${targetOrder.order_code}`,
            order_code: targetOrder.order_code,
            partner_code: targetOrder.partner_code || settings.partner_code || 'smith solutions',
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
    },
    [orders, refreshData, settings.partner_code]
  );

  const updateInvoiceStatus = useCallback(
    async (invoiceId: string, status: InvoiceStatus) => {
      if (supabase) {
        const { error } = await supabase.from('invoices').update({ status }).eq('id', invoiceId);
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }
      setInvoices((prev) => prev.map((inv) => (inv.id === invoiceId ? { ...inv, status } : inv)));
    },
    [refreshData]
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
      if (supabase) {
        const { error } = await supabase
          .from('store_settings')
          .upsert({ id: 1, ...sanitized, updated_at: new Date().toISOString() });
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }
      setSettings(sanitized);
    },
    [refreshData]
  );

  const upsertMyCRMProfile = useCallback(
    async (profile: Partial<CRMCustomer> & { full_name: string }): Promise<CRMCustomer> => {
      if (!authSession) {
        throw new Error('Debes iniciar sesión para guardar tu perfil CRM.');
      }
      const now = new Date().toISOString();
      const existing = crmCustomers.find((c) => c.user_id === authSession.userId);

      if (supabase) {
        if (existing) {
          const { data, error } = await supabase
            .from('crm_customers')
            .update({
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
            })
            .eq('id', existing.id)
            .select()
            .single();
          if (error) throw new Error(error.message);
          await refreshData();
          return data as CRMCustomer;
        } else {
          const { data, error } = await supabase
            .from('crm_customers')
            .insert([
              {
                user_id: authSession.userId,
                email: authSession.email,
                full_name: profile.full_name,
                business_name: profile.business_name || '',
                phone: profile.phone || '',
                address: profile.address || '',
                city: profile.city || '',
                document_type: profile.document_type || 'V',
                document_number: profile.document_number || '',
                kyc_id_front_path: profile.kyc_id_front_path || '',
                kyc_selfie_path: profile.kyc_selfie_path || '',
                kyc_status: profile.kyc_status || 'unsubmitted',
                kyc_submitted_at: profile.kyc_submitted_at || null,
              },
            ])
            .select()
            .single();
          if (error) throw new Error(error.message);
          await refreshData();
          return data as CRMCustomer;
        }
      }

      if (existing) {
        const updated: CRMCustomer = { ...existing, ...profile, updated_at: now };
        setCrmCustomers((prev) => prev.map((c) => (c.id === existing.id ? updated : c)));
        return updated;
      }

      const created: CRMCustomer = {
        id: `crm-${Date.now()}`,
        user_id: authSession.userId,
        email: authSession.email,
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
      setCrmCustomers((prev) => [created, ...prev]);
      return created;
    },
    [authSession, crmCustomers, refreshData]
  );

  const adminUpdateCRMCustomer = useCallback(
    async (id: string, patch: Partial<CRMCustomer>) => {
      const now = new Date().toISOString();
      if (supabase) {
        const { error } = await supabase
          .from('crm_customers')
          .update({ ...patch, updated_at: now })
          .eq('id', id);
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }
      setCrmCustomers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch, updated_at: now } : c))
      );
    },
    [refreshData]
  );

  const seedDemoCatalogToSupabase = useCallback(async () => {
    if (!supabase) return;
    await supabase.from('categories').upsert(
      SEED_CATEGORIES.map(({ id: _id, ...rest }) => rest),
      { onConflict: 'slug', ignoreDuplicates: true }
    );
    await supabase.from('products').upsert(
      SEED_PRODUCTS.map(({ id: _id, ...rest }) => rest),
      { onConflict: 'slug', ignoreDuplicates: true }
    );
    await supabase.from('banners').insert(SEED_BANNERS.map(({ id: _id, ...rest }) => rest));
    await supabase.from('reviews').insert(SEED_REVIEWS.map(({ id: _id, ...rest }) => rest));
    await refreshData();
  }, [refreshData]);

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      isLoading,
      isSupabaseReady: isSupabaseConfigured,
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
      hasLocalAdminClaimed: Boolean(localAdminCred),
      claimLocalAdmin,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      placeOrder,
      trackOrder,
      loginWithEmail,
      registerCustomer,
      loginDemoSession,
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
      seedDemoCatalogToSupabase,
      refreshData,
    }),
    [
      isLoading,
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
      localAdminCred,
      claimLocalAdmin,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      placeOrder,
      trackOrder,
      loginWithEmail,
      registerCustomer,
      loginDemoSession,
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
      seedDemoCatalogToSupabase,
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
