import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_CRM_CUSTOMERS,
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
  Order,
  OrderStatus,
  Product,
  Review,
  StoreSettings,
} from '../types';
import { buildOrderWhatsAppUrl } from '../utils/formatters';

const STORAGE_KEYS = {
  CART: 'yunzan_cart_v1',
  PRODUCTS: 'yunzan_products_v2',
  CATEGORIES: 'yunzan_categories_v2',
  BANNERS: 'yunzan_banners_v2',
  ORDERS: 'yunzan_orders_v2',
  TRANSACTIONS: 'yunzan_transactions_v2',
  CRM: 'yunzan_crm_v2',
  SETTINGS: 'yunzan_settings_v2',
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
  customerPhone: string;
  customerAddress: string;
  customerNotes: string;
}

interface StoreContextValue {
  isLoading: boolean;
  isSupabaseReady: boolean;
  products: Product[];
  categories: Category[];
  banners: Banner[];
  orders: Order[];
  transactions: CompletedTransaction[];
  crmCustomers: CRMCustomer[];
  reviews: Review[];
  settings: StoreSettings;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  authSession: AuthSession | null;
  addToCart: (product: Product, quantity?: number, color?: string, size?: string) => void;
  updateCartQty: (productId: string, color: string | undefined, size: string | undefined, delta: number) => void;
  removeFromCart: (productId: string, color?: string, size?: string) => void;
  clearCart: () => void;
  placeOrder: (input: CheckoutInput) => Promise<{ order: Order; whatsappUrl: string }>;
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
  saveSettings: (next: StoreSettings) => Promise<void>;
  upsertMyCRMProfile: (profile: Partial<CRMCustomer> & { full_name: string }) => Promise<CRMCustomer>;
  adminUpdateCRMCustomer: (id: string, patch: Partial<CRMCustomer>) => Promise<void>;
  seedDemoCatalogToSupabase: () => Promise<void>;
  refreshData: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>(() => readStorage(STORAGE_KEYS.PRODUCTS, SEED_PRODUCTS));
  const [categories, setCategories] = useState<Category[]>(() => readStorage(STORAGE_KEYS.CATEGORIES, SEED_CATEGORIES));
  const [banners, setBanners] = useState<Banner[]>(() => readStorage(STORAGE_KEYS.BANNERS, SEED_BANNERS));
  const [orders, setOrders] = useState<Order[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.ORDERS, SEED_ORDERS)
  );
  const [transactions, setTransactions] = useState<CompletedTransaction[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.TRANSACTIONS, SEED_TRANSACTIONS)
  );
  const [crmCustomers, setCrmCustomers] = useState<CRMCustomer[]>(() =>
    isSupabaseConfigured ? [] : readStorage(STORAGE_KEYS.CRM, SEED_CRM_CUSTOMERS)
  );
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS);
  const [settings, setSettings] = useState<StoreSettings>(() => readStorage(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS));
  const [cart, setCart] = useState<CartItem[]>(() => readStorage(STORAGE_KEYS.CART, []));
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    isSupabaseConfigured ? null : readStorage<AuthSession | null>(STORAGE_KEYS.DEMO_AUTH, null)
  );
  const [localAdminCred, setLocalAdminCred] = useState<LocalAdminRecord | null>(() =>
    readStorage<LocalAdminRecord | null>(STORAGE_KEYS.LOCAL_ADMIN, null)
  );

  useEffect(() => {
    writeStorage(STORAGE_KEYS.CART, cart);
  }, [cart]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      writeStorage(STORAGE_KEYS.PRODUCTS, products);
      writeStorage(STORAGE_KEYS.CATEGORIES, categories);
      writeStorage(STORAGE_KEYS.BANNERS, banners);
      writeStorage(STORAGE_KEYS.ORDERS, orders);
      writeStorage(STORAGE_KEYS.TRANSACTIONS, transactions);
      writeStorage(STORAGE_KEYS.CRM, crmCustomers);
      writeStorage(STORAGE_KEYS.SETTINGS, settings);
    }
  }, [products, categories, banners, orders, transactions, crmCustomers, settings]);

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

  const refreshData = useCallback(async () => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [prodRes, catRes, banRes, setRes, revRes] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('banners').select('*').order('sort_order', { ascending: true }),
        supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('reviews').select('*').order('created_at', { ascending: false }),
      ]);

      if (prodRes.data && prodRes.data.length > 0) setProducts(prodRes.data as Product[]);
      if (catRes.data && catRes.data.length > 0) setCategories(catRes.data as Category[]);
      if (banRes.data && banRes.data.length > 0) setBanners(banRes.data as Banner[]);
      if (setRes.data) setSettings({ ...DEFAULT_SETTINGS, ...(setRes.data as Partial<StoreSettings>) });
      if (revRes.data && revRes.data.length > 0) setReviews(revRes.data as Review[]);

      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user) {
        const user = sessionData.session.user;
        const profile = await loadSupabaseProfile(user.id, user.email || '');
        setAuthSession(profile);

        const [ordersRes, crmRes, txnRes] = await Promise.all([
          supabase.from('orders').select('*').order('created_at', { ascending: false }),
          supabase.from('crm_customers').select('*').order('created_at', { ascending: false }),
          supabase.from('completed_transactions').select('*').order('completed_at', { ascending: false }),
        ]);

        if (ordersRes.data) setOrders(ordersRes.data as Order[]);
        if (crmRes.data) setCrmCustomers(crmRes.data as CRMCustomer[]);
        if (txnRes.data) setTransactions(txnRes.data as CompletedTransaction[]);
      }
    } catch (err) {
      console.error('Error sincronizando datos con Supabase:', err);
    } finally {
      setIsLoading(false);
    }
  }, [loadSupabaseProfile]);

  useEffect(() => {
    refreshData();
    if (!supabase) return;

    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        const profile = await loadSupabaseProfile(session.user.id, session.user.email || '');
        setAuthSession(profile);
        refreshData();
      } else {
        setAuthSession(null);
        setOrders([]);
        setTransactions([]);
        setCrmCustomers([]);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [loadSupabaseProfile, refreshData]);

  const addToCart = useCallback(
    (product: Product, quantity = 1, color?: string, size?: string) => {
      const resolvedColor = color || product.variants.colors[0] || '';
      const resolvedSize = size || product.variants.sizes[0] || '';
      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (item) =>
            item.product.id === product.id &&
            (item.selectedColor || '') === resolvedColor &&
            (item.selectedSize || '') === resolvedSize
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: Math.min(product.stock || 99, next[existingIdx].quantity + quantity),
          };
          return next;
        }
        return [
          ...prev,
          { product, quantity, selectedColor: resolvedColor, selectedSize: resolvedSize },
        ];
      });
      setCartOpen(true);
    },
    []
  );

  const updateCartQty = useCallback(
    (productId: string, color: string | undefined, size: string | undefined, delta: number) => {
      setCart((prev) =>
        prev
          .map((item) => {
            if (
              item.product.id === productId &&
              (item.selectedColor || '') === (color || '') &&
              (item.selectedSize || '') === (size || '')
            ) {
              const nextQty = item.quantity + delta;
              return nextQty > 0 ? { ...item, quantity: nextQty } : null;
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
    async (input: CheckoutInput): Promise<{ order: Order; whatsappUrl: string }> => {
      if (cart.length === 0) {
        throw new Error('Tu carrito está vacío.');
      }

      const orderItems = cart.map((item) => ({
        product_id: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
        unit_price: item.product.sale_price ?? item.product.price,
        color: item.selectedColor,
        size: item.selectedSize,
        image: item.product.images[0] || '',
      }));

      const subtotal = orderItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
      const shippingCost = subtotal >= settings.free_shipping_threshold ? 0 : settings.shipping_cost;
      const total = subtotal + shippingCost;
      const partnerCode = settings.partner_code || 'smith solutions';
      const orderSource = 'Web Oficial';

      if (supabase) {
        const { data, error } = await supabase.rpc('place_store_order', {
          p_customer_name: input.customerName,
          p_customer_phone: input.customerPhone,
          p_customer_address: input.customerAddress,
          p_customer_notes: input.customerNotes,
          p_items: orderItems.map((i) => ({
            product_id: i.product_id,
            quantity: i.quantity,
            color: i.color || '',
            size: i.size || '',
          })),
        });

        if (error) {
          throw new Error(error.message);
        }

        const newOrder: Order = {
          id: crypto.randomUUID(),
          order_code: data.order_code,
          partner_code: data.partner_code || partnerCode,
          order_source: data.order_source || orderSource,
          customer_user_id: authSession?.userId || null,
          customer_name: input.customerName,
          customer_phone: input.customerPhone,
          customer_address: input.customerAddress,
          customer_notes: input.customerNotes,
          internal_notes: '',
          items: orderItems,
          subtotal: Number(data.subtotal),
          shipping_cost: Number(data.shipping_cost),
          total: Number(data.total),
          status: 'Recibido',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        setOrders((prev) => [newOrder, ...prev]);
        clearCart();

        const whatsappUrl = buildOrderWhatsAppUrl({
          storePhone: settings.whatsapp_number,
          storeName: settings.store_name,
          orderCode: newOrder.order_code,
          partnerCode: newOrder.partner_code,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          customerAddress: input.customerAddress,
          customerNotes: input.customerNotes,
          items: orderItems,
          subtotal: newOrder.subtotal,
          shippingCost: newOrder.shipping_cost,
          total: newOrder.total,
          currency: settings.currency_symbol,
        });

        return { order: newOrder, whatsappUrl };
      }

      // Modo vista previa local
      const nextNumber = 124 + orders.length;
      const orderCode = `YZ-${String(nextNumber).padStart(5, '0')}`;
      const now = new Date().toISOString();

      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        order_code: orderCode,
        partner_code: partnerCode,
        order_source: orderSource,
        customer_user_id: authSession?.userId || null,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        customer_address: input.customerAddress,
        customer_notes: input.customerNotes,
        internal_notes: '',
        items: orderItems,
        subtotal,
        shipping_cost: shippingCost,
        total,
        status: 'Recibido',
        created_at: now,
        updated_at: now,
      };

      setOrders((prev) => [newOrder, ...prev]);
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
        partnerCode,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerAddress: input.customerAddress,
        customerNotes: input.customerNotes,
        items: orderItems,
        subtotal,
        shippingCost,
        total,
        currency: settings.currency_symbol,
      });

      return { order: newOrder, whatsappUrl };
    },
    [authSession, cart, clearCart, orders.length, settings]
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
      if (supabase) {
        if (product.id) {
          const { error } = await supabase
            .from('products')
            .update({ ...product, updated_at: new Date().toISOString() })
            .eq('id', product.id);
          if (error) throw new Error(error.message);
        } else {
          const { error } = await supabase.from('products').insert([{ ...product, sales_count: 0 }]);
          if (error) throw new Error(error.message);
        }
        await refreshData();
        return;
      }

      if (product.id) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, ...product } : p))
        );
      } else {
        const created: Product = {
          ...product,
          id: `prod-${Date.now()}`,
          sales_count: 0,
        };
        setProducts((prev) => [created, ...prev]);
      }
    },
    [refreshData]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (supabase) {
        const { error } = await supabase.from('products').delete().eq('id', id);
        if (error) throw new Error(error.message);
        await refreshData();
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== id));
    },
    [refreshData]
  );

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
      }
    },
    [orders, refreshData, settings.partner_code]
  );

  const saveSettings = useCallback(
    async (next: StoreSettings) => {
      const sanitized: StoreSettings = {
        ...next,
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
      { onConflict: 'slug' }
    );
    await supabase.from('products').upsert(
      SEED_PRODUCTS.map(({ id: _id, ...rest }) => rest),
      { onConflict: 'slug' }
    );
    await supabase.from('banners').insert(SEED_BANNERS.map(({ id: _id, ...rest }) => rest));
    await supabase.from('reviews').insert(SEED_REVIEWS.map(({ id: _id, ...rest }) => rest));
    await refreshData();
  }, [refreshData]);

  return (
    <StoreContext.Provider
      value={{
        isLoading,
        isSupabaseReady: isSupabaseConfigured,
        products,
        categories,
        banners,
        orders,
        transactions,
        crmCustomers,
        reviews,
        settings,
        cart,
        cartOpen,
        setCartOpen,
        selectedProduct,
        setSelectedProduct,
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
        saveSettings,
        upsertMyCRMProfile,
        adminUpdateCRMCustomer,
        seedDemoCatalogToSupabase,
        refreshData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
