import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_REVIEWS,
} from '../data/seedData';
import {
  AnalyticsActionKey,
  AnalyticsEventBatch,
  AnalyticsRouteKey,
  Banner,
  CRMCustomer,
  Category,
  CompletedTransaction,
  Invoice,
  InvoiceStatus,
  Order,
  OrderStatus,
  Product,
  ProductClickStat,
  Review,
  StoreSettings,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

function toIsoString(value: unknown, fallback = new Date().toISOString()): string {
  if (typeof value === 'string' && value.length > 0) return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

export function isOfflineNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('network-request-failed')
  );
}

function normalizeProductDoc(raw: Record<string, unknown>, id: string): Product {
  const createdAt = toIsoString(raw.created_at ?? raw.createdAt);
  const updatedAt = toIsoString(raw.updated_at ?? raw.updatedAt, createdAt);
  const variantsRaw = (raw.variants && typeof raw.variants === 'object' ? raw.variants : {}) as {
    colors?: unknown;
    sizes?: unknown;
  };
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : id,
    name: String(raw.name || ''),
    slug: String(raw.slug || ''),
    description: String(raw.description || ''),
    category_slug: String(raw.category_slug || 'pelucas-naturales'),
    price: Number(raw.price) || 0,
    sale_price:
      raw.sale_price !== null && raw.sale_price !== undefined && Number(raw.sale_price) > 0
        ? Number(raw.sale_price)
        : null,
    stock: Math.max(0, Math.floor(Number(raw.stock) || 0)),
    images: Array.isArray(raw.images) ? raw.images.filter((i): i is string => typeof i === 'string') : [],
    variants: {
      colors: Array.isArray(variantsRaw.colors)
        ? variantsRaw.colors.filter((c): c is string => typeof c === 'string')
        : [],
      sizes: Array.isArray(variantsRaw.sizes)
        ? variantsRaw.sizes.filter((s): s is string => typeof s === 'string')
        : [],
    },
    featured: Boolean(raw.featured),
    best_seller: Boolean(raw.best_seller),
    flash_deal: Boolean(raw.flash_deal),
    active: raw.active !== false,
    sales_count: Math.max(0, Number(raw.sales_count) || 0),
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function sortProductsDesc(list: Product[]): Product[] {
  return [...list].sort((a, b) => {
    const ta = a.created_at ? Date.parse(a.created_at) : 0;
    const tb = b.created_at ? Date.parse(b.created_at) : 0;
    if (tb !== ta) return tb - ta;
    return a.name.localeCompare(b.name, 'es');
  });
}

function normalizeCategoryDoc(r: Record<string, unknown>, id: string): Category {
  return {
    id: String(r.id || id),
    name: String(r.name || ''),
    slug: String(r.slug || ''),
    icon: String(r.icon || 'Sparkles'),
    sort_order: Number(r.sort_order) || 1,
    active: r.active !== false,
  };
}

function normalizeBannerDoc(r: Record<string, unknown>, id: string): Banner {
  return {
    id: String(r.id || id),
    title: String(r.title || ''),
    subtitle: String(r.subtitle || ''),
    cta_text: String(r.cta_text || 'Explorar'),
    cta_link: String(r.cta_link || '#catalogo'),
    image_url: String(r.image_url || ''),
    sort_order: Number(r.sort_order) || 1,
    active: r.active !== false,
  };
}

function normalizeReviewDoc(r: Record<string, unknown>, id: string): Review {
  return {
    id: String(r.id || id),
    author_name: String(r.author_name || ''),
    city: String(r.city || ''),
    rating: Number(r.rating) || 5,
    comment: String(r.comment || ''),
    featured: r.featured !== false,
  };
}

export async function fetchPublicCatalogFromFirestore(): Promise<{
  products: Product[];
  categories: Category[];
  banners: Banner[];
  reviews: Review[];
  settings: Partial<StoreSettings> | null;
}> {
  try {
    // Consultar colecciones completas sin orderBy en Firestore para evitar excluir documentos sin campo de orden
    const [prodSnap, catSnap, banSnap, revSnap, setSnap] = await Promise.all([
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'banners')),
      getDocs(collection(db, 'reviews')),
      getDoc(doc(db, 'settings', 'store')),
    ]);

    const products = sortProductsDesc(
      prodSnap.docs.map((d) =>
        normalizeProductDoc(d.data() as Record<string, unknown>, d.id)
      )
    );

    const categories: Category[] = catSnap.docs
      .map((d) => normalizeCategoryDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => a.sort_order - b.sort_order);

    const banners: Banner[] = banSnap.docs
      .map((d) => normalizeBannerDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => a.sort_order - b.sort_order);

    const reviews: Review[] = revSnap.docs.map((d) =>
      normalizeReviewDoc(d.data() as Record<string, unknown>, d.id)
    );

    const settings = setSnap.exists() ? (setSnap.data() as Partial<StoreSettings>) : null;

    return { products, categories, banners, reviews, settings };
  } catch (error) {
    if (isOfflineNetworkError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export function subscribePublicCatalogFromFirestore(callbacks: {
  onProducts: (products: Product[]) => void;
  onCategories: (categories: Category[]) => void;
  onBanners: (banners: Banner[]) => void;
  onReviews?: (reviews: Review[]) => void;
  onSettings?: (settings: Partial<StoreSettings>) => void;
  onError?: (error: unknown) => void;
}): Unsubscribe {
  const handleErr = (error: unknown) => {
    if (isOfflineNetworkError(error)) return;
    callbacks.onError?.(error);
  };

  const unsubProducts = onSnapshot(
    collection(db, 'products'),
    (snap) => {
      const list = sortProductsDesc(
        snap.docs.map((d) =>
          normalizeProductDoc(d.data() as Record<string, unknown>, d.id)
        )
      );
      callbacks.onProducts(list);
    },
    handleErr
  );

  const unsubCategories = onSnapshot(
    collection(db, 'categories'),
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeCategoryDoc(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => a.sort_order - b.sort_order);
      callbacks.onCategories(list);
    },
    handleErr
  );

  const unsubBanners = onSnapshot(
    collection(db, 'banners'),
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeBannerDoc(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => a.sort_order - b.sort_order);
      callbacks.onBanners(list);
    },
    handleErr
  );

  const unsubReviews = onSnapshot(
    collection(db, 'reviews'),
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeReviewDoc(d.data() as Record<string, unknown>, d.id)
      );
      callbacks.onReviews?.(list);
    },
    handleErr
  );

  const unsubSettings = onSnapshot(
    doc(db, 'settings', 'store'),
    (snap) => {
      if (snap.exists()) {
        callbacks.onSettings?.(snap.data() as Partial<StoreSettings>);
      }
    },
    handleErr
  );

  return () => {
    unsubProducts();
    unsubCategories();
    unsubBanners();
    unsubReviews();
    unsubSettings();
  };
}

export async function fetchPrivateDataFromFirestore(params: {
  uid: string;
  isAdmin: boolean;
}): Promise<{
  orders: Order[];
  invoices: Invoice[];
  transactions: CompletedTransaction[];
  crmCustomers: CRMCustomer[];
}> {
  const { uid, isAdmin } = params;
  try {
    const ordersQ = isAdmin
      ? query(collection(db, 'orders'), orderBy('created_at', 'desc'))
      : query(collection(db, 'orders'), where('customer_user_id', '==', uid));

    const invoicesQ = isAdmin
      ? query(collection(db, 'invoices'), orderBy('issued_at', 'desc'))
      : query(collection(db, 'invoices'), where('customer_user_id', '==', uid));

    const txnQ = isAdmin
      ? query(collection(db, 'transactions'), orderBy('completed_at', 'desc'))
      : query(collection(db, 'transactions'), where('customer_user_id', '==', uid));

    const crmQ = isAdmin
      ? query(collection(db, 'crm_customers'), orderBy('created_at', 'desc'))
      : query(collection(db, 'crm_customers'), where('user_id', '==', uid));

    const [ordersSnap, invSnap, txnSnap, crmSnap] = await Promise.all([
      getDocs(ordersQ),
      getDocs(invoicesQ),
      getDocs(txnQ),
      getDocs(crmQ),
    ]);

    const orders = ordersSnap.docs
      .map((d) => d.data() as Order)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const invoices = invSnap.docs
      .map((d) => d.data() as Invoice)
      .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at));
    const transactions = txnSnap.docs
      .map((d) => d.data() as CompletedTransaction)
      .sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at));
    const crmCustomers = crmSnap.docs
      .map((d) => d.data() as CRMCustomer)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

    return { orders, invoices, transactions, crmCustomers };
  } catch (error) {
    if (isOfflineNetworkError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export function subscribePrivateDataFromFirestore(params: {
  uid: string;
  isAdmin: boolean;
  onOrders: (orders: Order[]) => void;
  onInvoices: (invoices: Invoice[]) => void;
  onTransactions: (transactions: CompletedTransaction[]) => void;
  onCrmCustomers: (crmCustomers: CRMCustomer[]) => void;
  onError?: (error: unknown) => void;
}): Unsubscribe {
  const { uid, isAdmin, onOrders, onInvoices, onTransactions, onCrmCustomers, onError } = params;

  const handleErr = (path: string) => (error: unknown) => {
    if (isOfflineNetworkError(error)) return;
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrapped) {
      onError?.(wrapped);
    }
  };

  const ordersQ = isAdmin
    ? collection(db, 'orders')
    : query(collection(db, 'orders'), where('customer_user_id', '==', uid));

  const invoicesQ = isAdmin
    ? collection(db, 'invoices')
    : query(collection(db, 'invoices'), where('customer_user_id', '==', uid));

  const txnQ = isAdmin
    ? collection(db, 'transactions')
    : query(collection(db, 'transactions'), where('customer_user_id', '==', uid));

  const crmQ = isAdmin
    ? collection(db, 'crm_customers')
    : query(collection(db, 'crm_customers'), where('user_id', '==', uid));

  const unsubOrders = onSnapshot(
    ordersQ,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Order)
        .sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''));
      onOrders(list);
    },
    handleErr('orders')
  );

  const unsubInvoices = onSnapshot(
    invoicesQ,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Invoice)
        .sort((a, b) => Date.parse(b.issued_at || '') - Date.parse(a.issued_at || ''));
      onInvoices(list);
    },
    handleErr('invoices')
  );

  const unsubTxns = onSnapshot(
    txnQ,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CompletedTransaction)
        .sort((a, b) => Date.parse(b.completed_at || '') - Date.parse(a.completed_at || ''));
      onTransactions(list);
    },
    handleErr('transactions')
  );

  const unsubCrm = onSnapshot(
    crmQ,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CRMCustomer)
        .sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''));
      onCrmCustomers(list);
    },
    handleErr('crm_customers')
  );

  return () => {
    unsubOrders();
    unsubInvoices();
    unsubTxns();
    unsubCrm();
  };
}

export interface BootstrapCatalogOptions {
  deletedProductIds?: Set<string>;
  includeDeletedSeeds?: boolean;
}

export async function bootstrapFirestoreCatalog(
  defaultSettings: StoreSettings,
  options?: BootstrapCatalogOptions
): Promise<void> {
  try {
    const [prodSnap, catSnap, banSnap, revSnap, existingSettings] = await Promise.all([
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'banners')),
      getDocs(collection(db, 'reviews')),
      getDoc(doc(db, 'settings', 'store')),
    ]);

    const existingProdIds = new Set(prodSnap.docs.map((d) => d.id));
    const existingCatIds = new Set(catSnap.docs.map((d) => d.id));
    const existingBanIds = new Set(banSnap.docs.map((d) => d.id));
    const existingRevIds = new Set(revSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    let writeCount = 0;
    const nowIso = new Date().toISOString();

    for (const cat of SEED_CATEGORIES) {
      if (existingCatIds.has(cat.id)) continue;
      writeCount++;
      batch.set(doc(db, 'categories', cat.id), {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        icon: cat.icon,
        sort_order: cat.sort_order,
        active: cat.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (let i = 0; i < SEED_PRODUCTS.length; i++) {
      const p = SEED_PRODUCTS[i];
      if (existingProdIds.has(p.id)) continue;
      if (!options?.includeDeletedSeeds && options?.deletedProductIds?.has(p.id)) {
        continue;
      }
      writeCount++;
      const ts = new Date(Date.now() - i * 60000).toISOString();
      batch.set(doc(db, 'products', p.id), {
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        category_slug: p.category_slug,
        price: p.price,
        sale_price: p.sale_price ?? null,
        stock: p.stock,
        images: p.images.slice(0, 6),
        variants: p.variants,
        featured: p.featured,
        best_seller: p.best_seller,
        flash_deal: p.flash_deal,
        active: p.active,
        sales_count: p.sales_count,
        created_at: p.created_at || ts,
        updated_at: p.updated_at || nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const b of SEED_BANNERS) {
      if (existingBanIds.has(b.id)) continue;
      writeCount++;
      batch.set(doc(db, 'banners', b.id), {
        id: b.id,
        title: b.title,
        subtitle: b.subtitle,
        cta_text: b.cta_text,
        cta_link: b.cta_link,
        image_url: b.image_url,
        sort_order: b.sort_order,
        active: b.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const rev of SEED_REVIEWS) {
      if (existingRevIds.has(rev.id)) continue;
      writeCount++;
      batch.set(doc(db, 'reviews', rev.id), {
        id: rev.id,
        author_name: rev.author_name,
        city: rev.city,
        rating: rev.rating,
        comment: rev.comment,
        featured: rev.featured,
        createdAt: serverTimestamp(),
      });
    }

    if (!existingSettings.exists()) {
      writeCount++;
      batch.set(doc(db, 'settings', 'store'), {
        ...defaultSettings,
        updatedAt: serverTimestamp(),
      });
    }

    if (writeCount > 0) {
      await batch.commit();
    }
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

function sanitizeFirestoreDocId(rawId: string, fallbackPrefix: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export async function saveProductInFirestore(product: Product): Promise<void> {
  const safeId = sanitizeFirestoreDocId(product.id, 'prod');
  const path = `products/${safeId}`;
  const ref = doc(db, 'products', safeId);
  const nowIso = (product.updated_at || new Date().toISOString()).slice(0, 64);
  const createdIso = (product.created_at || nowIso).slice(0, 64);

  const safeImages = (Array.isArray(product.images) ? product.images : [])
    .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
    .map((img) => img.trim())
    .slice(0, 6);

  const totalImageBytes = safeImages.reduce((sum, img) => sum + img.length, 0);
  if (totalImageBytes > 850_000) {
    throw new Error(
      'Las fotos de este producto superan el límite por documento en la nube (850 KB máx. combinados). Reduce o elimina una foto e intenta de nuevo.'
    );
  }
  if (safeImages.length > 0 && safeImages[0].length > 350_000) {
    throw new Error('La foto principal supera el tamaño máximo permitido (350 KB).');
  }

  const safeName = String(product.name || '').trim().slice(0, 200) || 'Producto Yunzan';
  const safeSlug = String(product.slug || '').trim().slice(0, 200) || safeId;
  const safeDesc = String(product.description || '').trim().slice(0, 4000);
  const safeCat = String(product.category_slug || 'pelucas-naturales').trim().slice(0, 120) || 'pelucas-naturales';
  const safePrice = Number.isFinite(Number(product.price)) ? Math.max(0, Number(product.price)) : 0;
  const safeSalePrice =
    product.sale_price !== null &&
    product.sale_price !== undefined &&
    Number.isFinite(Number(product.sale_price)) &&
    Number(product.sale_price) > 0
      ? Math.max(0, Number(product.sale_price))
      : null;
  const safeStock = Math.max(0, Math.floor(Number(product.stock) || 0));
  const safeSalesCount = Math.max(0, Math.floor(Number(product.sales_count) || 0));
  const safeColors = (Array.isArray(product.variants?.colors) ? product.variants.colors : [])
    .map((c) => String(c || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 30);
  const safeSizes = (Array.isArray(product.variants?.sizes) ? product.variants.sizes : [])
    .map((s) => String(s || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 30);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: safeName,
        slug: safeSlug,
        description: safeDesc,
        category_slug: safeCat,
        price: safePrice,
        sale_price: safeSalePrice,
        stock: safeStock,
        images: safeImages,
        variants: {
          colors: safeColors,
          sizes: safeSizes,
        },
        featured: Boolean(product.featured),
        best_seller: Boolean(product.best_seller),
        flash_deal: Boolean(product.flash_deal),
        active: product.active !== false,
        sales_count: safeSalesCount,
        updated_at: nowIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        name: safeName,
        slug: safeSlug,
        description: safeDesc,
        category_slug: safeCat,
        price: safePrice,
        sale_price: safeSalePrice,
        stock: safeStock,
        images: safeImages,
        variants: {
          colors: safeColors,
          sizes: safeSizes,
        },
        featured: Boolean(product.featured),
        best_seller: Boolean(product.best_seller),
        flash_deal: Boolean(product.flash_deal),
        active: product.active !== false,
        sales_count: safeSalesCount,
        created_at: createdIso,
        updated_at: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductInFirestore(id: string): Promise<void> {
  const safeId = sanitizeFirestoreDocId(id, 'prod');
  const path = `products/${safeId}`;
  try {
    await deleteDoc(doc(db, 'products', safeId));
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryInFirestore(category: Category): Promise<void> {
  const safeId = sanitizeFirestoreDocId(category.id, 'cat');
  const path = `categories/${safeId}`;
  const ref = doc(db, 'categories', safeId);
  const safeName = String(category.name || '').trim().slice(0, 120) || 'Categoría';
  const safeSlug = String(category.slug || '').trim().slice(0, 120) || safeId;
  const safeIcon = String(category.icon || 'Sparkles').trim().slice(0, 60);
  const safeOrder = Math.max(0, Math.floor(Number(category.sort_order) || 1));

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: safeName,
        slug: safeSlug,
        icon: safeIcon,
        sort_order: safeOrder,
        active: category.active !== false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        name: safeName,
        slug: safeSlug,
        icon: safeIcon,
        sort_order: safeOrder,
        active: category.active !== false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryInFirestore(id: string): Promise<void> {
  const safeId = sanitizeFirestoreDocId(id, 'cat');
  const path = `categories/${safeId}`;
  try {
    await deleteDoc(doc(db, 'categories', safeId));
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBannerInFirestore(banner: Banner): Promise<void> {
  const safeId = sanitizeFirestoreDocId(banner.id, 'ban');
  const path = `banners/${safeId}`;
  const ref = doc(db, 'banners', safeId);
  const safeTitle = String(banner.title || '').trim().slice(0, 200) || 'Colección Yunzan';
  const safeSubtitle = String(banner.subtitle || '').trim().slice(0, 600);
  const safeCtaText = String(banner.cta_text || 'Explorar').trim().slice(0, 80);
  const safeCtaLink = String(banner.cta_link || '#catalogo').trim().slice(0, 200);
  const safeImageUrl = String(banner.image_url || '').trim();
  if (safeImageUrl.length > 350_000) {
    throw new Error('La imagen del banner supera el límite permitido (350 KB).');
  }
  const safeOrder = Math.max(0, Math.floor(Number(banner.sort_order) || 1));

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: safeTitle,
        subtitle: safeSubtitle,
        cta_text: safeCtaText,
        cta_link: safeCtaLink,
        image_url: safeImageUrl,
        sort_order: safeOrder,
        active: banner.active !== false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        title: safeTitle,
        subtitle: safeSubtitle,
        cta_text: safeCtaText,
        cta_link: safeCtaLink,
        image_url: safeImageUrl,
        sort_order: safeOrder,
        active: banner.active !== false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBannerInFirestore(id: string): Promise<void> {
  const safeId = sanitizeFirestoreDocId(id, 'ban');
  const path = `banners/${safeId}`;
  try {
    await deleteDoc(doc(db, 'banners', safeId));
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSettingsInFirestore(settings: StoreSettings): Promise<void> {
  const path = 'settings/store';
  const ref = doc(db, 'settings', 'store');
  const payload = {
    store_name: settings.store_name,
    tagline: settings.tagline,
    logo_url: settings.logo_url,
    whatsapp_number: settings.whatsapp_number,
    partner_code: settings.partner_code,
    currency_symbol: settings.currency_symbol,
    shipping_cost: settings.shipping_cost,
    free_shipping_enabled: settings.free_shipping_enabled,
    free_shipping_threshold: settings.free_shipping_threshold,
    primary_color: settings.primary_color,
    secondary_color: settings.secondary_color,
    background_color: settings.background_color,
    store_address: settings.store_address,
    store_lat: settings.store_lat,
    store_lng: settings.store_lng,
    store_hours: settings.store_hours,
    flash_sale_end: settings.flash_sale_end,
    fiscal_razon_social: settings.fiscal_razon_social,
    fiscal_rif: settings.fiscal_rif,
    iva_percent: settings.iva_percent,
    igtf_percent: settings.igtf_percent,
    enable_igtf: settings.enable_igtf,
    bcv_rate: settings.bcv_rate,
    binance_usdt_rate: settings.binance_usdt_rate,
    rates_updated_at: settings.rates_updated_at,
    auto_update_rates: settings.auto_update_rates,
    payment_methods: Array.isArray(settings.payment_methods) ? settings.payment_methods : [],
    social_links: Array.isArray(settings.social_links) ? settings.social_links : [],
    legal_certificates: (Array.isArray(settings.legal_certificates)
      ? settings.legal_certificates
      : []
    )
      .slice(0, 20)
      .map((cert, idx) => {
        const safeId = sanitizeFirestoreDocId(cert.id || `cert-${idx + 1}`, 'cert');
        const safeCategory = (
          ['fiscal', 'comercial', 'calidad', 'privacidad', 'seguridad', 'origen'] as const
        ).includes(cert.category)
          ? cert.category
          : 'comercial';
        const safeStatus = (['vigente', 'en_tramite', 'verificado'] as const).includes(
          cert.status
        )
          ? cert.status
          : 'vigente';
        const rawDocUrl = String(cert.document_url || '').trim().slice(0, 500);
        const safeDocUrl = /^https:\/\/.+/i.test(rawDocUrl) ? rawDocUrl : '';
        return {
          id: safeId,
          code: String(cert.code || 'CERT-YZ').trim().slice(0, 80) || 'CERT-YZ',
          title: String(cert.title || 'Certificado').trim().slice(0, 160) || 'Certificado',
          issuer:
            String(cert.issuer || settings.fiscal_razon_social || 'Adornos Elegantes Yunzan')
              .trim()
              .slice(0, 160) || 'Adornos Elegantes Yunzan',
          category: safeCategory,
          status: safeStatus,
          issued_at:
            String(cert.issued_at || new Date().toISOString().slice(0, 10))
              .trim()
              .slice(0, 64) || new Date().toISOString().slice(0, 10),
          ...(cert.expires_at ? { expires_at: String(cert.expires_at).trim().slice(0, 64) } : {}),
          ...(safeDocUrl ? { document_url: safeDocUrl } : { document_url: '' }),
          summary: String(cert.summary || 'Certificado registrado en plataforma.').trim().slice(0, 600) || 'Certificado registrado en plataforma.',
          active: cert.active !== false,
        };
      }),
    turnstile_enabled: settings.turnstile_enabled,
    turnstile_site_key: settings.turnstile_site_key,
    turnstile_verify_url: settings.turnstile_verify_url,
    turnstile_theme: settings.turnstile_theme,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function placeOrderInFirestore(
  order: Order,
  invoice: Invoice,
  productsToAdjust: Product[]
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const firstName = order.customer_name.trim().split(/\s+/)[0] || 'Cliente';

    batch.set(doc(db, 'orders', order.id), {
      ...order,
      customer_document: order.customer_document || '',
      customer_user_id: order.customer_user_id ?? null,
      payment_method: order.payment_method || '',
      payment_method_label: order.payment_method_label || '',
      payment_reference: order.payment_reference || '',
      bcv_rate: order.bcv_rate || 0,
      binance_rate: order.binance_rate || 0,
      igtf_amount: order.igtf_amount || 0,
      total_ves: order.total_ves || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'order_tracking', order.order_code), {
      order_code: order.order_code,
      partner_code: order.partner_code,
      order_source: order.order_source,
      customer_first_name: firstName,
      items: order.items,
      subtotal: order.subtotal,
      shipping_cost: order.shipping_cost,
      total: order.total,
      status: order.status,
      created_at: order.created_at,
      updated_at: order.updated_at,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invoices', invoice.id), {
      ...invoice,
      order_id: invoice.order_id ?? order.id,
      customer_user_id: invoice.customer_user_id ?? null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const prod of productsToAdjust) {
      const ordered = order.items.find((i) => i.product_id === prod.id);
      if (!ordered) continue;
      const prodSnap = await getDoc(doc(db, 'products', prod.id));
      if (prodSnap.exists()) {
        batch.update(doc(db, 'products', prod.id), {
          stock: Math.max(0, prod.stock - ordered.quantity),
          sales_count: prod.sales_count + ordered.quantity,
          updated_at: order.updated_at,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchOrderTrackingFromFirestore(orderCode: string): Promise<Order | null> {
  const normalized = orderCode.trim().toUpperCase();
  const path = `order_tracking/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'order_tracking', normalized));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: String(d.order_code),
      order_code: String(d.order_code),
      partner_code: String(d.partner_code || 'smith solutions'),
      order_source: String(d.order_source || 'Web Oficial'),
      customer_name: String(d.customer_first_name || 'Cliente'),
      customer_phone: '',
      customer_address: '',
      customer_notes: '',
      internal_notes: '',
      items: Array.isArray(d.items) ? d.items : [],
      subtotal: Number(d.subtotal) || 0,
      shipping_cost: Number(d.shipping_cost) || 0,
      total: Number(d.total) || 0,
      status: (d.status as OrderStatus) || 'Recibido',
      created_at: toIsoString(d.created_at),
      updated_at: toIsoString(d.updated_at),
    };
  } catch (error) {
    if (isOfflineNetworkError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateOrderStatusInFirestore(params: {
  orderId: string;
  orderCode: string;
  status: OrderStatus;
  internalNotes: string;
  updatedAt: string;
  orderSnapshot?: Order;
  partnerCodeFallback: string;
  linkedInvoiceId?: string;
}): Promise<void> {
  const {
    orderId,
    orderCode,
    status,
    internalNotes,
    updatedAt,
    orderSnapshot,
    partnerCodeFallback,
    linkedInvoiceId,
  } = params;
  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    const ordRef = doc(db, 'orders', orderId);
    const ordSnap = await getDoc(ordRef);
    if (ordSnap.exists()) {
      batch.update(ordRef, {
        status,
        internal_notes: internalNotes,
        updated_at: updatedAt,
        updatedAt: serverTimestamp(),
      });
    }

    const trackRef = doc(db, 'order_tracking', orderCode);
    const trackSnap = await getDoc(trackRef);
    if (trackSnap.exists()) {
      batch.update(trackRef, {
        status,
        updated_at: updatedAt,
        updatedAt: serverTimestamp(),
      });
    }

    if (status === 'Entregado' && orderSnapshot) {
      const txnId = `txn-${orderCode}`;
      const txnSnap = await getDoc(doc(db, 'transactions', txnId));
      if (!txnSnap.exists()) {
        batch.set(doc(db, 'transactions', txnId), {
          id: txnId,
          transaction_ref: `TXN-${orderCode}`,
          order_code: orderCode,
          partner_code: orderSnapshot.partner_code || partnerCodeFallback || 'smith solutions',
          order_source: orderSnapshot.order_source || 'Web Oficial',
          customer_user_id: orderSnapshot.customer_user_id ?? null,
          customer_name: orderSnapshot.customer_name,
          customer_phone: orderSnapshot.customer_phone || '',
          items: orderSnapshot.items,
          subtotal: orderSnapshot.subtotal,
          shipping_cost: orderSnapshot.shipping_cost,
          total: orderSnapshot.total,
          completed_at: updatedAt,
          createdAt: serverTimestamp(),
        });
      }
      if (linkedInvoiceId) {
        const invRef = doc(db, 'invoices', linkedInvoiceId);
        const invSnap = await getDoc(invRef);
        if (invSnap.exists() && invSnap.data().status === 'Emitida') {
          batch.update(invRef, {
            status: 'Pagada',
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateInvoiceStatusInFirestore(
  invoiceId: string,
  status: InvoiceStatus
): Promise<void> {
  const path = `invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, 'invoices', invoiceId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizeKycMediaUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (
    val.startsWith('https://') ||
    /^data:image\/(?:webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i.test(val)
  ) {
    return val;
  }
  throw new Error('Formato de imagen KYC no permitido. Usa imágenes WebP, JPG o PNG.');
}

function normalizeDocType(raw: unknown): CRMCustomer['document_type'] {
  if (raw === 'V' || raw === 'E' || raw === 'J' || raw === 'Pasaporte') return raw;
  return 'V';
}

export async function upsertCrmCustomerInFirestore(customer: CRMCustomer): Promise<void> {
  const safeUserId = sanitizeFirestoreDocId(customer.user_id, 'user');
  const safeId = `crm-${safeUserId}`;
  const path = `crm_customers/${safeId}`;
  const ref = doc(db, 'crm_customers', safeId);

  const safeFront = sanitizeKycMediaUrl(customer.kyc_id_front_path);
  const safeSelfie = sanitizeKycMediaUrl(customer.kyc_selfie_path);
  if (safeFront.length > 350_000 || safeSelfie.length > 350_000) {
    throw new Error('Cada fotografía KYC debe pesar menos de 350 KB optimizada.');
  }
  if (safeFront.length + safeSelfie.length > 680_000) {
    throw new Error(
      'Las dos fotografías KYC juntas superan el límite por documento en la nube (680 KB máx.). Vuelve a cargar una imagen más ligera.'
    );
  }

  const nowIso = (customer.updated_at || new Date().toISOString()).slice(0, 64);
  const createdIso = (customer.created_at || nowIso).slice(0, 64);
  const safeFullName = String(customer.full_name || '').trim().slice(0, 160) || 'Cliente Yunzan';
  const safeBusinessName = String(customer.business_name || '').trim().slice(0, 160);
  const safePhone = String(customer.phone || '').trim().slice(0, 40);
  const safeAddress = String(customer.address || '').trim().slice(0, 400);
  const safeCity = String(customer.city || '').trim().slice(0, 100);
  const safeDocType = normalizeDocType(customer.document_type);
  const safeDocNumber = String(customer.document_number || '')
    .replace(/\s+/g, '')
    .trim()
    .slice(0, 40);
  const safeEmail = String(customer.email || '').trim().toLowerCase().slice(0, 200);
  if (safeEmail.length < 3 || !safeEmail.includes('@')) {
    throw new Error('Tu sesión debe tener un correo electrónico válido para guardar tu perfil.');
  }
  const safeSubmittedAt = customer.kyc_submitted_at
    ? String(customer.kyc_submitted_at).trim().slice(0, 64)
    : null;

  if (customer.kyc_status === 'pending') {
    if (!/^[A-Za-z0-9.\-]{5,40}$/.test(safeDocNumber)) {
      throw new Error(
        'El número de documento debe tener entre 5 y 40 caracteres válidos (letras, números, puntos o guiones, sin espacios).'
      );
    }
    if (safePhone.replace(/\D/g, '').length < 7) {
      throw new Error('Ingresa un número de teléfono o WhatsApp válido (mínimo 7 dígitos).');
    }
  }

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const existingData = existing.data() as Record<string, unknown>;
      if (existingData.kyc_status === 'verified') {
        await updateDoc(ref, {
          full_name: safeFullName,
          business_name: safeBusinessName,
          phone: safePhone,
          address: safeAddress,
          city: safeCity,
          updated_at: nowIso,
          updatedAt: serverTimestamp(),
        });
      } else {
        const nextStatus =
          customer.kyc_status === 'pending' ||
          customer.kyc_status === 'unsubmitted' ||
          (existingData.kyc_status === 'rejected' && customer.kyc_status === 'rejected')
            ? customer.kyc_status
            : 'unsubmitted';

        const updatePayload: Record<string, unknown> = {
          full_name: safeFullName,
          business_name: safeBusinessName,
          phone: safePhone,
          address: safeAddress,
          city: safeCity,
          document_type: safeDocType,
          document_number: safeDocNumber,
          kyc_id_front_path: safeFront,
          kyc_selfie_path: safeSelfie,
          kyc_status: nextStatus,
          kyc_submitted_at: safeSubmittedAt,
          updated_at: nowIso,
          updatedAt: serverTimestamp(),
        };
        if (existingData.kyc_status === 'rejected' && nextStatus === 'pending') {
          updatePayload.kyc_rejection_reason = '';
        }
        await updateDoc(ref, updatePayload);
      }
    } else {
      const createStatus = customer.kyc_status === 'pending' ? 'pending' : 'unsubmitted';
      await setDoc(ref, {
        id: safeId,
        user_id: safeUserId,
        email: safeEmail,
        full_name: safeFullName,
        business_name: safeBusinessName,
        phone: safePhone,
        address: safeAddress,
        city: safeCity,
        document_type: safeDocType,
        document_number: safeDocNumber,
        segment: 'Minorista',
        kyc_status: createStatus,
        kyc_rejection_reason: '',
        kyc_id_front_path: safeFront,
        kyc_selfie_path: safeSelfie,
        kyc_submitted_at: createStatus === 'pending' ? safeSubmittedAt || nowIso : null,
        kyc_verified_at: null,
        credit_limit: 0,
        discount_percent: 0,
        tags: [],
        internal_notes: '',
        created_at: createdIso,
        updated_at: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpdateCrmCustomerInFirestore(
  id: string,
  patch: Partial<CRMCustomer>
): Promise<void> {
  const safeId = sanitizeFirestoreDocId(id, 'crm');
  const path = `crm_customers/${safeId}`;
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    updated_at: now,
    updatedAt: serverTimestamp(),
  };
  if (patch.segment !== undefined) {
    payload.segment =
      patch.segment === 'Mayorista' || patch.segment === 'VIP' ? patch.segment : 'Minorista';
  }
  if (patch.credit_limit !== undefined) {
    payload.credit_limit = Math.max(0, Number(patch.credit_limit) || 0);
  }
  if (patch.discount_percent !== undefined) {
    payload.discount_percent = Math.min(60, Math.max(0, Number(patch.discount_percent) || 0));
  }
  if (patch.tags !== undefined) {
    payload.tags = Array.isArray(patch.tags)
      ? patch.tags.map((t) => String(t || '').trim().slice(0, 60)).filter(Boolean).slice(0, 20)
      : [];
  }
  if (patch.internal_notes !== undefined) {
    payload.internal_notes = String(patch.internal_notes || '').trim().slice(0, 1000);
  }
  if (patch.kyc_status !== undefined) {
    payload.kyc_status = patch.kyc_status;
    if (patch.kyc_status === 'verified') {
      payload.kyc_rejection_reason = '';
      payload.kyc_verified_at = (patch.kyc_verified_at || now).slice(0, 64);
    } else if (patch.kyc_status === 'rejected') {
      const reason = String(patch.kyc_rejection_reason || '').trim().slice(0, 300);
      if (reason.length < 3) {
        throw new Error('Debes indicar un motivo de rechazo (mínimo 3 caracteres).');
      }
      payload.kyc_rejection_reason = reason;
      payload.kyc_verified_at = null;
    }
  } else if (patch.kyc_rejection_reason !== undefined) {
    payload.kyc_rejection_reason = String(patch.kyc_rejection_reason || '').trim().slice(0, 300);
  }
  if (patch.kyc_status === undefined && patch.kyc_verified_at !== undefined) {
    payload.kyc_verified_at = patch.kyc_verified_at ? String(patch.kyc_verified_at).slice(0, 64) : null;
  }

  try {
    await updateDoc(doc(db, 'crm_customers', safeId), payload);
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function normalizeAnalyticsEventDoc(
  raw: Record<string, unknown>,
  id: string
): AnalyticsEventBatch {
  const rawActions = (raw.action_counts && typeof raw.action_counts === 'object'
    ? raw.action_counts
    : {}) as Partial<Record<AnalyticsActionKey, unknown>>;
  const rawRoutes = (raw.route_clicks && typeof raw.route_clicks === 'object'
    ? raw.route_clicks
    : {}) as Partial<Record<AnalyticsRouteKey, unknown>>;
  const rawProducts = Array.isArray(raw.product_clicks) ? raw.product_clicks : [];

  const product_clicks: ProductClickStat[] = rawProducts
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      product_id: String(item.product_id || ''),
      clicks: Math.max(0, Number(item.clicks) || 0),
      detail_views: Math.max(0, Number(item.detail_views) || 0),
      cart_adds: Math.max(0, Number(item.cart_adds) || 0),
      saves: Math.max(0, Number(item.saves) || 0),
    }))
    .filter((item) => Boolean(item.product_id));

  return {
    id: String(raw.id || id),
    user_id: String(raw.user_id || ''),
    date: String(raw.date || '').slice(0, 10),
    hour: Math.min(23, Math.max(0, Math.floor(Number(raw.hour) || 0))),
    total_clicks: Math.max(0, Math.floor(Number(raw.total_clicks) || 0)),
    product_clicks,
    action_counts: {
      product: Math.max(0, Number(rawActions.product) || 0),
      cart: Math.max(0, Number(rawActions.cart) || 0),
      category: Math.max(0, Number(rawActions.category) || 0),
      search: Math.max(0, Number(rawActions.search) || 0),
      social: Math.max(0, Number(rawActions.social) || 0),
      navigation: Math.max(0, Number(rawActions.navigation) || 0),
      other: Math.max(0, Number(rawActions.other) || 0),
    },
    route_clicks: {
      home: Math.max(0, Number(rawRoutes.home) || 0),
      cliente: Math.max(0, Number(rawRoutes.cliente) || 0),
      seguir: Math.max(0, Number(rawRoutes.seguir) || 0),
      other: Math.max(0, Number(rawRoutes.other) || 0),
    },
    created_at: toIsoString(raw.createdAt ?? raw.created_at),
  };
}

export async function writeAnalyticsEventBatchToFirestore(
  eventBatch: AnalyticsEventBatch
): Promise<void> {
  const safeId = sanitizeFirestoreDocId(eventBatch.id, 'evt');
  const safeUserId = sanitizeFirestoreDocId(eventBatch.user_id, 'usr');
  const path = `analytics_events/${safeId}`;

  const safeProducts: ProductClickStat[] = (eventBatch.product_clicks || [])
    .slice(0, 40)
    .map((item) => ({
      product_id: sanitizeFirestoreDocId(item.product_id, 'prod'),
      clicks: Math.max(0, Math.floor(Number(item.clicks) || 0)),
      detail_views: Math.max(0, Math.floor(Number(item.detail_views) || 0)),
      cart_adds: Math.max(0, Math.floor(Number(item.cart_adds) || 0)),
      saves: Math.max(0, Math.floor(Number(item.saves) || 0)),
    }))
    .filter((item) => Boolean(item.product_id));

  const payload = {
    id: safeId,
    user_id: safeUserId,
    date: /^\d{4}-\d{2}-\d{2}$/.test(eventBatch.date)
      ? eventBatch.date
      : new Date().toISOString().slice(0, 10),
    hour: Math.min(23, Math.max(0, Math.floor(Number(eventBatch.hour) || 0))),
    total_clicks: Math.min(5000, Math.max(1, Math.floor(Number(eventBatch.total_clicks) || 1))),
    product_clicks: safeProducts,
    action_counts: {
      product: Math.max(0, Math.floor(Number(eventBatch.action_counts?.product) || 0)),
      cart: Math.max(0, Math.floor(Number(eventBatch.action_counts?.cart) || 0)),
      category: Math.max(0, Math.floor(Number(eventBatch.action_counts?.category) || 0)),
      search: Math.max(0, Math.floor(Number(eventBatch.action_counts?.search) || 0)),
      social: Math.max(0, Math.floor(Number(eventBatch.action_counts?.social) || 0)),
      navigation: Math.max(0, Math.floor(Number(eventBatch.action_counts?.navigation) || 0)),
      other: Math.max(0, Math.floor(Number(eventBatch.action_counts?.other) || 0)),
    },
    route_clicks: {
      home: Math.max(0, Math.floor(Number(eventBatch.route_clicks?.home) || 0)),
      cliente: Math.max(0, Math.floor(Number(eventBatch.route_clicks?.cliente) || 0)),
      seguir: Math.max(0, Math.floor(Number(eventBatch.route_clicks?.seguir) || 0)),
      other: Math.max(0, Math.floor(Number(eventBatch.route_clicks?.other) || 0)),
    },
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'analytics_events', safeId), payload);
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAnalyticsEventsFromFirestore(): Promise<AnalyticsEventBatch[]> {
  try {
    const snap = await getDocs(collection(db, 'analytics_events'));
    return snap.docs.map((d) =>
      normalizeAnalyticsEventDoc(d.data() as Record<string, unknown>, d.id)
    );
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.LIST, 'analytics_events');
  }
}

export function subscribeAnalyticsEventsFromFirestore(
  onData: (events: AnalyticsEventBatch[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'analytics_events'),
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeAnalyticsEventDoc(d.data() as Record<string, unknown>, d.id)
      );
      onData(list);
    },
    (error) => {
      if (isOfflineNetworkError(error)) return;
      try {
        handleFirestoreError(error, OperationType.LIST, 'analytics_events');
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

