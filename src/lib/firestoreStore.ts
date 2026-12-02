import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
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
  Banner,
  CRMCustomer,
  Category,
  CompletedTransaction,
  Invoice,
  InvoiceStatus,
  Order,
  OrderStatus,
  Product,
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

export async function fetchPublicCatalogFromFirestore(): Promise<{
  products: Product[];
  categories: Category[];
  banners: Banner[];
  reviews: Review[];
  settings: Partial<StoreSettings> | null;
}> {
  try {
    const [prodSnap, catSnap, banSnap, revSnap, setSnap] = await Promise.all([
      getDocs(query(collection(db, 'products'), orderBy('created_at', 'desc'))),
      getDocs(query(collection(db, 'categories'), orderBy('sort_order', 'asc'))),
      getDocs(query(collection(db, 'banners'), orderBy('sort_order', 'asc'))),
      getDocs(collection(db, 'reviews')),
      getDoc(doc(db, 'settings', 'store')),
    ]);

    const products = prodSnap.docs.map((d) =>
      normalizeProductDoc(d.data() as Record<string, unknown>, d.id)
    );

    const categories: Category[] = catSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: String(r.id || d.id),
        name: String(r.name || ''),
        slug: String(r.slug || ''),
        icon: String(r.icon || 'Sparkles'),
        sort_order: Number(r.sort_order) || 1,
        active: r.active !== false,
      };
    });

    const banners: Banner[] = banSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: String(r.id || d.id),
        title: String(r.title || ''),
        subtitle: String(r.subtitle || ''),
        cta_text: String(r.cta_text || 'Explorar'),
        cta_link: String(r.cta_link || '#catalogo'),
        image_url: String(r.image_url || ''),
        sort_order: Number(r.sort_order) || 1,
        active: r.active !== false,
      };
    });

    const reviews: Review[] = revSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: String(r.id || d.id),
        author_name: String(r.author_name || ''),
        city: String(r.city || ''),
        rating: Number(r.rating) || 5,
        comment: String(r.comment || ''),
        featured: r.featured !== false,
      };
    });

    const settings = setSnap.exists() ? (setSnap.data() as Partial<StoreSettings>) : null;

    return { products, categories, banners, reviews, settings };
  } catch (error) {
    if (isOfflineNetworkError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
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

export async function bootstrapFirestoreCatalog(defaultSettings: StoreSettings): Promise<void> {
  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    for (const cat of SEED_CATEGORIES) {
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

    const existingSettings = await getDoc(doc(db, 'settings', 'store'));
    if (!existingSettings.exists()) {
      batch.set(doc(db, 'settings', 'store'), {
        ...defaultSettings,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function saveProductInFirestore(product: Product): Promise<void> {
  const path = `products/${product.id}`;
  const ref = doc(db, 'products', product.id);
  const nowIso = product.updated_at || new Date().toISOString();
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: product.name,
        slug: product.slug,
        description: product.description,
        category_slug: product.category_slug,
        price: product.price,
        sale_price: product.sale_price ?? null,
        stock: product.stock,
        images: product.images.slice(0, 6),
        variants: {
          colors: product.variants.colors.slice(0, 30),
          sizes: product.variants.sizes.slice(0, 30),
        },
        featured: product.featured,
        best_seller: product.best_seller,
        flash_deal: product.flash_deal,
        active: product.active,
        sales_count: product.sales_count,
        updated_at: nowIso,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        category_slug: product.category_slug,
        price: product.price,
        sale_price: product.sale_price ?? null,
        stock: product.stock,
        images: product.images.slice(0, 6),
        variants: {
          colors: product.variants.colors.slice(0, 30),
          sizes: product.variants.sizes.slice(0, 30),
        },
        featured: product.featured,
        best_seller: product.best_seller,
        flash_deal: product.flash_deal,
        active: product.active,
        sales_count: product.sales_count,
        created_at: product.created_at || nowIso,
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
  const path = `products/${id}`;
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryInFirestore(category: Category): Promise<void> {
  const path = `categories/${category.id}`;
  const ref = doc(db, 'categories', category.id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: category.name,
        slug: category.slug,
        icon: category.icon,
        sort_order: category.sort_order,
        active: category.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: category.id,
        name: category.name,
        slug: category.slug,
        icon: category.icon,
        sort_order: category.sort_order,
        active: category.active,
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
  const path = `categories/${id}`;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBannerInFirestore(banner: Banner): Promise<void> {
  const path = `banners/${banner.id}`;
  const ref = doc(db, 'banners', banner.id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: banner.title,
        subtitle: banner.subtitle,
        cta_text: banner.cta_text,
        cta_link: banner.cta_link,
        image_url: banner.image_url,
        sort_order: banner.sort_order,
        active: banner.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: banner.id,
        title: banner.title,
        subtitle: banner.subtitle,
        cta_text: banner.cta_text,
        cta_link: banner.cta_link,
        image_url: banner.image_url,
        sort_order: banner.sort_order,
        active: banner.active,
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
  const path = `banners/${id}`;
  try {
    await deleteDoc(doc(db, 'banners', id));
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
    payment_methods: settings.payment_methods,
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

export async function upsertCrmCustomerInFirestore(customer: CRMCustomer): Promise<void> {
  const path = `crm_customers/${customer.id}`;
  const ref = doc(db, 'crm_customers', customer.id);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        full_name: customer.full_name,
        business_name: customer.business_name,
        phone: customer.phone,
        address: customer.address,
        city: customer.city,
        document_type: customer.document_type,
        document_number: customer.document_number,
        kyc_id_front_path: customer.kyc_id_front_path,
        kyc_selfie_path: customer.kyc_selfie_path,
        kyc_status: customer.kyc_status,
        kyc_submitted_at: customer.kyc_submitted_at ?? null,
        updated_at: customer.updated_at,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...customer,
        kyc_submitted_at: customer.kyc_submitted_at ?? null,
        kyc_verified_at: customer.kyc_verified_at ?? null,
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
  const path = `crm_customers/${id}`;
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    updated_at: now,
    updatedAt: serverTimestamp(),
  };
  if (patch.segment !== undefined) payload.segment = patch.segment;
  if (patch.credit_limit !== undefined) payload.credit_limit = patch.credit_limit;
  if (patch.discount_percent !== undefined) payload.discount_percent = patch.discount_percent;
  if (patch.tags !== undefined) payload.tags = patch.tags;
  if (patch.internal_notes !== undefined) payload.internal_notes = patch.internal_notes;
  if (patch.kyc_status !== undefined) payload.kyc_status = patch.kyc_status;
  if (patch.kyc_rejection_reason !== undefined) {
    payload.kyc_rejection_reason = patch.kyc_rejection_reason;
  }
  if (patch.kyc_verified_at !== undefined) payload.kyc_verified_at = patch.kyc_verified_at;

  try {
    await updateDoc(doc(db, 'crm_customers', id), payload);
  } catch (error) {
    if (isOfflineNetworkError(error)) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
