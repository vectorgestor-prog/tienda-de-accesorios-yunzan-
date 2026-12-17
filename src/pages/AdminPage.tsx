import React, { useEffect, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  MousePointerClick,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AdminCEODashboard } from '../components/AdminCEODashboard';
import { AdminCRMPanel } from '../components/AdminCRMPanel';
import { StoreLocationPreviewMap } from '../components/StoreLocationMap';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import {
  getPendingAnalyticsAsBatches,
  subscribeLocalAnalytics,
} from '../lib/analyticsTracker';
import {
  Banner,
  Category,
  InvoiceStatus,
  LegalCertificateCategory,
  LegalCertificateConfig,
  LegalCertificateStatus,
  OrderStatus,
  PaymentCurrencyMode,
  PaymentMethodConfig,
  Product,
  SocialLinkConfig,
  SocialPlatform,
  StoreSettings,
} from '../types';
import {
  buildCustomerWhatsAppUrl,
  formatBytes,
  formatMoney,
  formatVes,
  sanitizeCsvCell,
  sanitizeUrl,
} from '../utils/formatters';
import { uploadWebPImage } from '../utils/imageCompressor';
import {
  getSocialPlatformMeta,
  inferSocialPlatformFromUrl,
  sanitizeExternalSocialUrl,
  SOCIAL_PLATFORM_OPTIONS,
  SocialPlatformIcon,
} from '../utils/socialLinks';
import {
  captureStoreLocationWithAddress,
  resolveAddressFromCoordinates,
} from '../utils/storeLocation';

type AdminTab =
  | 'dashboard'
  | 'ceo'
  | 'productos'
  | 'catalogos'
  | 'pedidos'
  | 'facturas'
  | 'transacciones'
  | 'crm'
  | 'config';

const ORDER_STATUSES: OrderStatus[] = [
  'Recibido',
  'Confirmado',
  'Preparando',
  'Enviado',
  'Entregado',
  'Cancelado',
];

const INVOICE_STATUSES: InvoiceStatus[] = ['Emitida', 'Pagada', 'Anulada'];

export const AdminPage: React.FC = () => {
  const {
    authSession,
    offlineModeEnabled,
    effectiveOffline,
    pendingSyncCount,
    isSyncing,
    toggleOfflineMode,
    syncPendingChanges,
    loginWithGoogle,
    logout,
    products,
    categories,
    banners,
    orders,
    invoices,
    setSelectedInvoice,
    transactions,
    crmCustomers,
    analyticsEvents,
    flushPendingAnalytics,
    settings,
    rates,
    ratesLoading,
    refreshExchangeRates,
    saveProduct,
    deleteProduct,
    saveCategory,
    deleteCategory,
    saveBanner,
    deleteBanner,
    updateOrderStatus,
    updateInvoiceStatus,
    saveSettings,
    seedDemoCatalog,
    importProductsMerge,
    refreshData,
  } = useStore();
  const {
    t,
    dateLocale,
    trProductName,
    trCategory,
    trOrderStatus,
    trInvoiceStatus,
    trOrderItemName,
    trPaymentMode,
    trSocialLabel,
    trCertCategory,
    trCertStatus,
  } = useI18n();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [localClickTick, setLocalClickTick] = useState(0);
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<string | undefined>(undefined);
  const [prodForm, setProdForm] = useState({
    name: '',
    slug: '',
    description: '',
    category_slug: categories[0]?.slug || 'pelucas-naturales',
    price: 45,
    sale_price: '' as string | number,
    stock: 10,
    images: [] as string[],
    colorsText: 'Castaño Chocolate, Negro Natural',
    sizesText: 'Estándar',
    featured: true,
    best_seller: false,
    flash_deal: false,
    active: true,
  });
  const [prodMsg, setProdMsg] = useState('');
  const [prodError, setProdError] = useState('');
  const [prodBusy, setProdBusy] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [adminProdSearch, setAdminProdSearch] = useState('');

  // Category & Banner Forms
  const [catForm, setCatForm] = useState<Omit<Category, 'id'> & { id?: string }>({
    name: '',
    slug: '',
    icon: 'Sparkles',
    sort_order: 1,
    active: true,
  });
  const [banForm, setBanForm] = useState<Omit<Banner, 'id'> & { id?: string }>({
    title: '',
    subtitle: '',
    cta_text: 'Ver Colección',
    cta_link: '#catalogo',
    image_url: '',
    sort_order: 1,
    active: true,
  });

  // Order & Invoice Filters & Notes
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [txnSearch, setTxnSearch] = useState('');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  // Settings Form
  const [cfgForm, setCfgForm] = useState<StoreSettings>(settings);
  const [cfgSaved, setCfgSaved] = useState('');
  const [locatingStore, setLocatingStore] = useState(false);
  const [locationMsg, setLocationMsg] = useState('');
  const [locationError, setLocationError] = useState('');
  const placesLib = useMapsLibrary('places');
  const [newPayment, setNewPayment] = useState<{
    name: string;
    currency_mode: PaymentCurrencyMode;
    details: string;
    apply_igtf: boolean;
    active: boolean;
  }>({
    name: '',
    currency_mode: 'VES_BCV',
    details: '',
    apply_igtf: false,
    active: true,
  });
  const [pmError, setPmError] = useState('');
  const [newSocial, setNewSocial] = useState<{
    platform: SocialPlatform;
    label: string;
    handle: string;
    url: string;
    active: boolean;
  }>({
    platform: 'instagram',
    label: '',
    handle: '',
    url: '',
    active: true,
  });
  const [socialError, setSocialError] = useState('');
  const [newCert, setNewCert] = useState<{
    code: string;
    title: string;
    issuer: string;
    category: LegalCertificateCategory;
    status: LegalCertificateStatus;
    issued_at: string;
    expires_at: string;
    document_url: string;
    summary: string;
  }>({
    code: '',
    title: '',
    issuer: '',
    category: 'comercial',
    status: 'vigente',
    issued_at: new Date().toISOString().slice(0, 10),
    expires_at: '',
    document_url: '',
    summary: '',
  });
  const [certError, setCertError] = useState('');

  useEffect(() => {
    setCfgForm(settings);
  }, [settings]);

  useEffect(() => {
    return subscribeLocalAnalytics(() => setLocalClickTick((v) => v + 1));
  }, []);

  const handleGoogleAdminLogin = async () => {
    setLoginError('');
    setLoginBusy(true);
    try {
      const session = await loginWithGoogle();
      if (session.role !== 'admin') {
        setLoginError(
          `${t.admin.noAdminRolePrefix} (${session.email}) ${t.admin.noAdminRoleSuffix}`
        );
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : t.admin.loginFailErr);
    } finally {
      setLoginBusy(false);
    }
  };

  if (!authSession || authSession.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-white">
        <div className="crystal-dark rounded-2xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg crystal-crimson text-[#F3D37A] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#F3D37A] font-semibold">
                {t.admin.superUserAccess}
              </p>
              <h1 className="font-serif text-2xl font-semibold text-white">
                {t.admin.loginTitle}
              </h1>
            </div>
          </div>

          <p className="text-xs text-white/75 leading-relaxed">
            {t.admin.loginDesc}
          </p>

          {loginError && (
            <p className="p-3 rounded-lg bg-[#7F1D1D]/45 border border-[#DC2626]/60 text-xs text-[#FCA5A5]">
              {loginError}
            </p>
          )}

          {authSession && authSession.role !== 'admin' && (
            <div className="p-3 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs text-[#F3D37A] space-y-2">
              <p>
                {t.admin.currentSession} <strong className="text-white">{authSession.email}</strong> {t.admin.noAdminAccess}
              </p>
              <button
                type="button"
                onClick={logout}
                className="underline font-semibold text-white hover:text-[#F3D37A] cursor-pointer"
              >
                {t.admin.logoutCurrent}
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={loginBusy}
            onClick={handleGoogleAdminLogin}
            className="w-full py-3 rounded-lg crystal-crimson text-white text-sm font-semibold disabled:opacity-50 transition-all cursor-pointer"
          >
            {loginBusy ? t.admin.verifying : t.admin.signInGoogle}
          </button>
        </div>
      </div>
    );
  }

  // Dashboard KPIs
  const totalSales = orders
    .filter((o) => o.status !== 'Cancelado')
    .reduce((sum, o) => sum + o.total, 0);
  const todayStr = new Date().toISOString().slice(0, 10);
  const ordersToday = orders.filter((o) => o.created_at.slice(0, 10) === todayStr).length;
  const lowStockProducts = products.filter((p) => p.stock <= 5);
  const pendingKycCount = crmCustomers.filter((c) => c.kyc_status === 'pending').length;
  void localClickTick;
  const dashboardWebClicks =
    analyticsEvents.reduce((sum, b) => sum + (b.total_clicks || 0), 0) +
    getPendingAnalyticsAsBatches().reduce((sum, b) => sum + (b.total_clicks || 0), 0);
  const topDashboardProduct = [...products].sort(
    (a, b) => (b.sales_count || 0) - (a.sales_count || 0)
  )[0];

  const handleUploadProductImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setProdError('');

    const currentCount = prodForm.images.length;
    const remainingSlots = Math.max(0, 6 - currentCount);
    if (remainingSlots === 0) {
      setProdError(t.admin.maxPhotosErr);
      return;
    }

    const selectedFiles = Array.from(files).slice(0, remainingSlots);
    const skippedCount = files.length - selectedFiles.length;

    setUploadingImages(true);
    setProdMsg(`${t.admin.optimizingPhotos} (${selectedFiles.length})`);
    try {
      const uploaded: string[] = [];
      let totalOrig = 0;
      let totalComp = 0;
      for (const file of selectedFiles) {
        const res = await uploadWebPImage(file, 'product-images', 'products');
        uploaded.push(res.pathOrUrl);
        totalOrig += res.compressed.originalBytes;
        totalComp += res.compressed.compressedBytes;
      }
      setProdForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploaded].slice(0, 6),
      }));
      setProdMsg(
        `${uploaded.length} ${t.admin.photosWord} (${formatBytes(totalOrig)} → ${formatBytes(
          totalComp
        )})${skippedCount > 0 ? ` · ${skippedCount} ${t.admin.jsonSkippedWord}` : '.'}`
      );
    } catch (err) {
      setProdMsg('');
      setProdError(err instanceof Error ? err.message : t.admin.imgOptErr);
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingImages) {
      setProdError(t.admin.waitPhotosErr);
      return;
    }
    setProdMsg('');
    setProdError('');

    const rawPrice = Number(String(prodForm.price).replace(',', '.'));
    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
      setProdError(t.admin.invalidPriceErr);
      return;
    }

    const rawSaleStr = String(prodForm.sale_price ?? '').trim().replace(',', '.');
    let parsedSalePrice: number | null = null;
    if (rawSaleStr !== '') {
      const n = Number(rawSaleStr);
      if (!Number.isFinite(n) || n < 0) {
        setProdError(t.admin.invalidSalePriceErr);
        return;
      }
      parsedSalePrice = n > 0 ? Math.round(n * 100) / 100 : null;
    }

    const baseSlug =
      prodForm.slug.trim() ||
      prodForm.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') ||
      `producto-${Date.now()}`;

    const slugExists = products.some(
      (p) => p.slug === baseSlug && p.id !== editingProductId
    );
    const slug = slugExists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const wasEditing = Boolean(editingProductId);

    setProdBusy(true);
    try {
      await saveProduct({
        id: editingProductId,
        name: prodForm.name.trim(),
        slug,
        description: prodForm.description.trim(),
        category_slug: prodForm.category_slug || categories[0]?.slug || 'pelucas-naturales',
        price: Math.round(rawPrice * 100) / 100,
        sale_price: parsedSalePrice,
        stock: Math.max(0, Math.floor(Number(prodForm.stock) || 0)),
        images: prodForm.images.slice(0, 6),
        variants: {
          colors: prodForm.colorsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          sizes: prodForm.sizesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        featured: prodForm.featured,
        best_seller: prodForm.best_seller,
        flash_deal: prodForm.flash_deal,
        active: prodForm.active,
      });

      setEditingProductId(undefined);
      setProdForm({
        name: '',
        slug: '',
        description: '',
        category_slug: categories[0]?.slug || 'pelucas-naturales',
        price: 45,
        sale_price: '',
        stock: 10,
        images: [],
        colorsText: 'Castaño Chocolate, Negro Natural',
        sizesText: 'Estándar',
        featured: false,
        best_seller: false,
        flash_deal: false,
        active: true,
      });
      setProdMsg(wasEditing ? t.admin.prodUpdatedMsg : t.admin.prodCreatedMsg);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : t.admin.prodSaveErr);
    } finally {
      setProdBusy(false);
    }
  };

  const startEditProduct = (p: Product) => {
    setProdMsg('');
    setProdError('');
    setConfirmDeleteId(null);
    setEditingProductId(p.id);
    setProdForm({
      name: p.name,
      slug: p.slug,
      description: p.description,
      category_slug: p.category_slug || categories[0]?.slug || 'pelucas-naturales',
      price: p.price,
      sale_price: p.sale_price ?? '',
      stock: p.stock,
      images: [...p.images],
      colorsText: p.variants.colors.join(', '),
      sizesText: p.variants.sizes.join(', '),
      featured: p.featured,
      best_seller: p.best_seller,
      flash_deal: p.flash_deal,
      active: p.active,
    });
    setTab('productos');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetProductForm = () => {
    setEditingProductId(undefined);
    setProdForm({
      name: '',
      slug: '',
      description: '',
      category_slug: categories[0]?.slug || 'pelucas-naturales',
      price: 45,
      sale_price: '',
      stock: 10,
      images: [],
      colorsText: 'Castaño Chocolate, Negro Natural',
      sizesText: 'Estándar',
      featured: false,
      best_seller: false,
      flash_deal: false,
      active: true,
    });
  };

  const handleDeleteProduct = async (p: Product) => {
    setProdMsg('');
    setProdError('');
    setDeletingProductId(p.id);
    try {
      await deleteProduct(p.id);
      if (editingProductId === p.id) {
        resetProductForm();
      }
      setConfirmDeleteId(null);
      setProdMsg(`${t.admin.prodDeletedMsg} (${trProductName(p)})`);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : t.admin.prodDeleteErr);
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleUseCurrentGps = async () => {
    setLocationMsg('');
    setLocationError('');
    setCfgSaved('');
    setLocatingStore(true);
    try {
      const resolved = await captureStoreLocationWithAddress(placesLib);
      const nextSettings: StoreSettings = {
        ...cfgForm,
        store_lat: resolved.lat,
        store_lng: resolved.lng,
        store_address: resolved.address || cfgForm.store_address,
      };
      setCfgForm(nextSettings);
      await saveSettings(nextSettings);
      if (resolved.address) {
        setLocationMsg(t.admin.gpsSavedFullMsg);
      } else {
        setLocationMsg(t.admin.gpsSavedCoordsMsg);
      }
      setCfgSaved(t.admin.gpsSavedToast);
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : t.admin.gpsErr);
    } finally {
      setLocatingStore(false);
    }
  };

  const handleSelectPinOnMap = async (lat: number, lng: number) => {
    setLocationMsg('');
    setLocationError('');
    const resolved = await resolveAddressFromCoordinates(lat, lng, placesLib);
    setCfgForm((prev) => ({
      ...prev,
      store_lat: lat,
      store_lng: lng,
      store_address: resolved.address || prev.store_address,
    }));
    setLocationMsg(resolved.address ? t.admin.mapPinFullMsg : t.admin.mapPinCoordsMsg);
  };

  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return `${o.order_code} ${o.customer_name} ${o.customer_phone} ${o.partner_code || ''}`
      .toLowerCase()
      .includes(q);
  });

  const filteredTransactions = transactions.filter((t) => {
    const q = txnSearch.trim().toLowerCase();
    if (!q) return true;
    return `${t.transaction_ref} ${t.order_code} ${t.customer_name} ${t.customer_phone} ${t.partner_code}`
      .toLowerCase()
      .includes(q);
  });

  const filteredInvoices = invoices.filter((inv) => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return true;
    return `${inv.invoice_number} ${inv.control_number} ${inv.order_code} ${inv.customer_name} ${inv.customer_document} ${inv.payment_method_label}`
      .toLowerCase()
      .includes(q);
  });

  const activeInvoices = invoices.filter((i) => i.status !== 'Anulada');
  const totalInvoicedUsd = activeInvoices.reduce((sum, i) => sum + i.total_usd, 0);
  const totalIvaUsd = activeInvoices.reduce((sum, i) => sum + i.iva_amount_usd, 0);

  const exportInvoicesCsv = () => {
    const headers = [
      'Nro Factura',
      'Nro Control',
      'Codigo Pedido',
      'Fecha Emision',
      'Estado',
      'Cliente',
      'CI / RIF',
      'Metodo de Pago',
      'Referencia Pago',
      'Base Imponible USD',
      'IVA 16% USD',
      'IGTF USD',
      'Total USD',
      'Tasa BCV',
      'Total Bs BCV',
      'Tasa Binance USDT',
    ];
    const rows = filteredInvoices.map((inv) => [
      sanitizeCsvCell(inv.invoice_number),
      sanitizeCsvCell(inv.control_number),
      sanitizeCsvCell(inv.order_code),
      sanitizeCsvCell(inv.issued_at),
      sanitizeCsvCell(inv.status),
      sanitizeCsvCell(inv.customer_name),
      sanitizeCsvCell(inv.customer_document),
      sanitizeCsvCell(inv.payment_method_label),
      sanitizeCsvCell(inv.payment_reference),
      sanitizeCsvCell(inv.taxable_base_usd.toFixed(2)),
      sanitizeCsvCell(inv.iva_amount_usd.toFixed(2)),
      sanitizeCsvCell(inv.igtf_amount_usd.toFixed(2)),
      sanitizeCsvCell(inv.total_usd.toFixed(2)),
      sanitizeCsvCell(inv.bcv_rate.toFixed(2)),
      sanitizeCsvCell(inv.total_ves_bcv.toFixed(2)),
      sanitizeCsvCell(inv.binance_rate.toFixed(2)),
    ]);
    const csvContent = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((r) => r.join(',')),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yunzan-facturas-seniat-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const completedRevenue = transactions.reduce((sum, t) => sum + t.total, 0);

  const exportTransactionsCsv = () => {
    const headers = [
      'Referencia Transaccion',
      'Codigo Pedido',
      'Codigo Socio',
      'Origen',
      'Cliente',
      'Telefono',
      'Articulos',
      'Subtotal',
      'Envio',
      'Total',
      'Fecha Completado',
    ];
    const rows = filteredTransactions.map((t) => [
      sanitizeCsvCell(t.transaction_ref),
      sanitizeCsvCell(t.order_code),
      sanitizeCsvCell(t.partner_code),
      sanitizeCsvCell(t.order_source),
      sanitizeCsvCell(t.customer_name),
      sanitizeCsvCell(t.customer_phone),
      sanitizeCsvCell(t.items.map((i) => `${i.quantity}x ${i.name}`).join(' | ')),
      sanitizeCsvCell(t.subtotal.toFixed(2)),
      sanitizeCsvCell(t.shipping_cost.toFixed(2)),
      sanitizeCsvCell(t.total.toFixed(2)),
      sanitizeCsvCell(t.completed_at),
    ]);
    const csvContent = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((r) => r.join(',')),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yunzan-transacciones-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 text-white">
      {/* Top Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/15">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#F3D37A] font-semibold">
            {t.admin.consoleEyebrow}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-white">
            {t.admin.consoleTitlePrefix} · {settings.store_name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void toggleOfflineMode()}
            aria-pressed={offlineModeEnabled}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
              offlineModeEnabled
                ? 'crystal-gold border-[#D4AF37] text-[#09090b]'
                : 'bg-white/10 border-white/20 text-white hover:border-[#D4AF37]'
            }`}
          >
            {effectiveOffline ? (
              <WifiOff className="w-3.5 h-3.5" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-[#F3D37A]" />
            )}
            <span>{offlineModeEnabled ? t.admin.offlineActive : t.admin.offlineBtn}</span>
          </button>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void syncPendingChanges().then(() => refreshData())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 border border-white/20 text-xs font-medium text-white hover:border-[#D4AF37] disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#F3D37A] ${isSyncing ? 'animate-spin' : ''}`} />
            <span>
              {pendingSyncCount > 0 ? `${t.admin.syncBtn} (${pendingSyncCount})` : t.admin.syncBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void seedDemoCatalog()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 border border-[#D4AF37]/50 text-xs font-medium text-[#F3D37A] hover:bg-white/15 cursor-pointer transition-colors"
          >
            <Database className="w-3.5 h-3.5 text-[#F3D37A]" />
            {t.admin.seedBtn}
          </button>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#F3D37A]" />
            {t.admin.exitBtn}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'dashboard', label: t.admin.tabDashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'ceo', label: t.admin.tabCeo, icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'productos', label: t.admin.tabProducts, icon: <Package className="w-4 h-4" /> },
            {
              id: 'catalogos',
              label: t.admin.tabCatalogs,
              icon: <ImageIcon className="w-4 h-4" />,
            },
            { id: 'pedidos', label: t.admin.tabOrders, icon: <ShoppingBag className="w-4 h-4" /> },
            { id: 'facturas', label: t.admin.tabInvoices, icon: <FileText className="w-4 h-4" /> },
            {
              id: 'transacciones',
              label: t.admin.tabTransactions,
              icon: <Receipt className="w-4 h-4" />,
            },
            { id: 'crm', label: t.admin.tabCrm, icon: <Users className="w-4 h-4" /> },
            { id: 'config', label: t.admin.tabConfig, icon: <Settings className="w-4 h-4" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              if (item.id === 'config') setCfgForm(settings);
              if (item.id === 'ceo') void flushPendingAnalytics();
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              tab === item.id
                ? 'crystal-crimson text-white'
                : 'bg-white/[0.08] border border-white/15 text-white/80 hover:border-[#D4AF37]/50 hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.kpiTotalSales}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-white mt-1">
                {formatMoney(totalSales, settings.currency_symbol)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.kpiOrdersToday}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-white mt-1">
                {ordersToday}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65 flex items-center gap-1.5">
                <MousePointerClick className="w-3.5 h-3.5 text-[#F3D37A]" />
                <span>{t.admin.kpiWebClicks}</span>
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#F3D37A] mt-1">
                {dashboardWebClicks.toLocaleString(dateLocale)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.kpiLowStock}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#F3D37A] mt-1">
                {lowStockProducts.length}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.kpiPendingKyc}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#FCA5A5] mt-1">
                {pendingKycCount}
              </p>
            </div>
          </div>

          <div className="crystal-dark rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#D4AF37]/30">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-widest font-semibold text-[#F3D37A] flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4" />
                <span>{t.admin.ceoBannerEyebrow}</span>
              </p>
              <p className="text-sm text-white">
                {topDashboardProduct && (topDashboardProduct.sales_count || 0) > 0
                  ? `${t.admin.ceoLeadPrefix} ${trProductName(topDashboardProduct)} (${topDashboardProduct.sales_count} ${t.common.unitsShort}) · ${dashboardWebClicks.toLocaleString(dateLocale)} ${t.admin.ceoTotalClicksSuffix}`
                  : `${dashboardWebClicks.toLocaleString(dateLocale)} ${t.admin.ceoFallbackSummary}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('ceo');
                void flushPendingAnalytics();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg crystal-gold text-xs font-semibold cursor-pointer whitespace-nowrap self-start sm:self-center"
            >
              <BarChart3 className="w-4 h-4" />
              <span>{t.admin.openCeoBtn}</span>
            </button>
          </div>

          <div className="crystal-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs text-white/65">{t.admin.bcvDailyLabel}</p>
                <p className="font-mono text-xl font-bold tabular-nums text-white mt-0.5">
                  Bs. {rates.bcv_rate.toFixed(2)} / USD
                </p>
                <p className="text-[11px] text-white/55">{rates.source_bcv}</p>
              </div>
              <div>
                <p className="text-xs text-white/65">{t.admin.binanceDailyLabel}</p>
                <p className="font-mono text-xl font-bold tabular-nums text-[#F3D37A] mt-0.5">
                  Bs. {rates.binance_usdt_rate.toFixed(2)} / USDT
                </p>
                <p className="text-[11px] text-white/55">{rates.source_binance}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={ratesLoading}
              onClick={() => refreshExchangeRates(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:border-[#D4AF37] cursor-pointer self-start sm:self-center transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#F3D37A] ${ratesLoading ? 'animate-spin' : ''}`} />
              {ratesLoading ? t.admin.queryingApis : t.admin.syncRatesBtn}
            </button>
          </div>

          <div className="crystal-panel rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-5 h-5 text-[#F3D37A]" />
              <h2 className="font-serif text-xl font-semibold text-white">
                {t.admin.lowStockTitle}
              </h2>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="text-sm text-white/65">{t.admin.lowStockHealthy}</p>
            ) : (
              <div className="divide-y divide-white/15">
                {lowStockProducts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <span className="font-medium text-white">{trProductName(p)}</span>
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs font-semibold text-[#FCA5A5] tabular-nums">
                        {p.stock} {t.common.unitsShort}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditProduct(p)}
                        className="text-xs font-medium text-[#F3D37A] hover:underline cursor-pointer"
                      >
                        {t.admin.restockBtn}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1B: PANEL GRÁFICO CEO */}
      {tab === 'ceo' && <AdminCEODashboard />}

      {/* TAB 2: PRODUCTOS CRUD */}
      {tab === 'productos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create / Edit Form */}
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 crystal-panel rounded-xl p-6 space-y-4"
          >
            <h2 className="font-serif text-xl font-semibold text-white">
              {editingProductId ? t.admin.editProductTitle : t.admin.newProductTitle}
            </h2>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">{t.admin.prodNameLabel}</label>
              <input
                type="text"
                required
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.prodCatLabel}
                </label>
                <select
                  value={prodForm.category_slug}
                  onChange={(e) => setProdForm({ ...prodForm, category_slug: e.target.value })}
                  className="w-full px-3 py-2 text-sm crystal-input rounded-md"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {trCategory(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">{t.admin.prodStockLabel}</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={prodForm.stock}
                  onChange={(e) => setProdForm({ ...prodForm, stock: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.prodPriceLabel} ({settings.currency_symbol}) *
                </label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  required
                  value={prodForm.price}
                  onChange={(e) => setProdForm({ ...prodForm, price: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.prodSalePriceLabel}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={t.admin.prodSalePricePlaceholder}
                  value={prodForm.sale_price}
                  onChange={(e) => setProdForm({ ...prodForm, sale_price: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.prodDescLabel}
              </label>
              <textarea
                rows={3}
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.prodColorsLabel}
                </label>
                <input
                  type="text"
                  value={prodForm.colorsText}
                  onChange={(e) => setProdForm({ ...prodForm, colorsText: e.target.value })}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.prodSizesLabel}
                </label>
                <input
                  type="text"
                  value={prodForm.sizesText}
                  onChange={(e) => setProdForm({ ...prodForm, sizesText: e.target.value })}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>
            </div>

            {/* WebP Multi-Image Uploader */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-white/80">
                  {t.admin.prodImagesLabel}
                </label>
                <span className="text-[11px] font-mono tabular-nums text-white/60">
                  {prodForm.images.length}/6 {t.admin.photosWord}
                </span>
              </div>
              <label
                className={`flex items-center justify-center gap-2 border border-dashed border-[#D4AF37]/40 rounded-lg p-3 text-xs font-medium bg-black/35 text-white ${
                  uploadingImages || prodForm.images.length >= 6
                    ? 'opacity-60 cursor-not-allowed'
                    : 'cursor-pointer hover:border-[#F3D37A]'
                }`}
              >
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  disabled={uploadingImages || prodForm.images.length >= 6}
                  className="hidden"
                  onChange={async (e) => {
                    const files = e.target.files;
                    await handleUploadProductImages(files);
                    e.target.value = '';
                  }}
                />
                <Upload className="w-4 h-4 text-[#F3D37A]" />
                <span>
                  {uploadingImages
                    ? t.admin.optimizingPhotos
                    : prodForm.images.length >= 6
                    ? t.admin.photoLimitReached
                    : t.admin.uploadPhotosCta}
                </span>
              </label>

              {prodForm.images.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {prodForm.images.map((img, i) => (
                    <div
                      key={`${i}-${img.slice(0, 24)}`}
                      className={`relative w-16 h-16 rounded overflow-hidden border-2 ${
                        i === 0 ? 'border-[#D4AF37]' : 'border-white/20'
                      }`}
                    >
                      <img
                        src={sanitizeUrl(img)}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                      {i > 0 && (
                        <button
                          type="button"
                          title={t.admin.coverPhotoTitle}
                          aria-label={t.admin.coverPhotoAria}
                          onClick={() =>
                            setProdForm((prev) => {
                              const next = [...prev.images];
                              const [chosen] = next.splice(i, 1);
                              return { ...prev, images: [chosen, ...next] };
                            })
                          }
                          className="absolute bottom-0 left-0 bg-black/75 text-[#F3D37A] text-[10px] p-1 cursor-pointer"
                        >
                          <Star className="w-2.5 h-2.5 fill-[#F3D37A]" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={t.admin.removeImgAria}
                        onClick={() =>
                          setProdForm((prev) => ({
                            ...prev,
                            images: prev.images.filter((_, idx) => idx !== i),
                          }))
                        }
                        className="absolute top-0 right-0 bg-black/75 text-white text-[10px] px-1.5 py-0.5 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {prodError && (
                <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#DC2626]/60 rounded p-2 mt-1.5">
                  {prodError}
                </p>
              )}
              {prodMsg && <p className="text-xs text-emerald-300 mt-1.5">{prodMsg}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-white/85 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.featured}
                  onChange={(e) => setProdForm({ ...prodForm, featured: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                {t.admin.featuredCheck}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.best_seller}
                  onChange={(e) => setProdForm({ ...prodForm, best_seller: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                {t.admin.bestSellerCheck}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.flash_deal}
                  onChange={(e) => setProdForm({ ...prodForm, flash_deal: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                {t.admin.flashDealCheck}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.active}
                  onChange={(e) => setProdForm({ ...prodForm, active: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                {t.admin.activeInStoreCheck}
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={prodBusy || uploadingImages}
                className="flex-1 py-2.5 rounded-lg crystal-crimson text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {uploadingImages
                  ? t.admin.processingPhotosBtn
                  : prodBusy
                  ? t.admin.savingBtn
                  : editingProductId
                  ? t.admin.updateProductBtn
                  : t.admin.createProductBtn}
              </button>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="px-4 py-2.5 rounded-lg border border-white/20 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
              )}
            </div>
          </form>

          {/* Product List */}
          <div className="lg:col-span-7 crystal-panel rounded-xl overflow-hidden">
            {(() => {
              const q = adminProdSearch.trim().toLowerCase();
              const matching = q
                ? products.filter((p) =>
                    `${p.name} ${trProductName(p)} ${p.slug} ${p.category_slug}`
                      .toLowerCase()
                      .includes(q)
                  )
                : products;
              return (
                <>
                  <div className="p-4 border-b border-white/15 flex flex-col gap-3 bg-black/35">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <input
                        type="search"
                        value={adminProdSearch}
                        onChange={(e) => setAdminProdSearch(e.target.value)}
                        placeholder={t.admin.searchInventoryPlaceholder}
                        className="flex-1 px-3 py-2 text-xs crystal-input rounded-md"
                      />
                      <span className="text-xs text-white/65 tabular-nums whitespace-nowrap">
                        {matching.length}{' '}
                        {matching.length === 1 ? t.admin.productSingular : t.admin.productPlural}{' '}
                        {t.admin.inList}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(products, null, 2)], {
                            type: 'application/json;charset=utf-8;',
                          });
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = `yunzan-catalogo-${new Date().toISOString().slice(0, 10)}.json`;
                          document.body.appendChild(link);
                          link.click();
                          link.remove();
                          URL.revokeObjectURL(url);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/20 bg-white/10 text-[11px] font-medium text-white hover:border-[#D4AF37] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#F3D37A]" />
                        {t.admin.exportJsonBtn}
                      </button>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/20 bg-white/10 text-[11px] font-medium text-white hover:border-[#D4AF37] cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#F3D37A]" />
                        <span>{t.admin.importJsonBtn}</span>
                        <input
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setProdError('');
                            setProdMsg('');
                            try {
                              const text = await file.text();
                              const parsed = JSON.parse(text);
                              if (!Array.isArray(parsed)) {
                                throw new Error(t.admin.jsonInvalidErr);
                              }
                              const res = await importProductsMerge(parsed);
                              setProdMsg(
                                `${t.admin.jsonImportDone}: ${res.added} ${t.admin.jsonAddedWord}, ${res.skipped} ${t.admin.jsonSkippedWord}.`
                              );
                            } catch (err) {
                              setProdError(
                                err instanceof Error
                                  ? err.message
                                  : t.admin.jsonImportErr
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="divide-y divide-white/10">
                    {matching.map((p) => (
                      <div key={p.id} className="p-4 flex items-center justify-between gap-4 hover:bg-white/[0.04]">
                        <div className="flex items-center gap-3 min-w-0">
                          {p.images[0] && (
                            <img
                              src={sanitizeUrl(p.images[0])}
                              alt={trProductName(p)}
                              loading="lazy"
                              decoding="async"
                              className="w-12 h-12 rounded object-cover bg-black/40 border border-white/15 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{trProductName(p)}</p>
                            <p className="text-xs text-white/65 tabular-nums">
                              <span className="text-[#F3D37A]">
                                {formatMoney(p.sale_price ?? p.price, settings.currency_symbol)}
                              </span>{' '}
                              · {t.admin.stockWord} {p.stock} · {p.active ? t.common.active : t.common.hidden}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditProduct(p)}
                            aria-label={`${t.admin.editAriaPrefix} ${trProductName(p)}`}
                            className="p-2 rounded hover:bg-white/15 text-white cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {confirmDeleteId === p.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingProductId === p.id}
                                onClick={() => handleDeleteProduct(p)}
                                className="px-2.5 py-1.5 rounded crystal-crimson text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                              >
                                {deletingProductId === p.id ? t.admin.deletingBtn : t.common.confirm}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded border border-white/20 text-[11px] font-medium text-white hover:bg-white/10 cursor-pointer"
                              >
                                {t.common.no}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={deletingProductId === p.id}
                              onClick={() => setConfirmDeleteId(p.id)}
                              aria-label={`${t.admin.deleteAriaPrefix} ${trProductName(p)}`}
                              className="p-2 rounded hover:bg-[#7F1D1D]/45 text-[#FCA5A5] disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIAS Y BANNERS */}
      {tab === 'catalogos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Categories */}
          <div className="crystal-panel rounded-xl p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-white">{t.admin.categoriesTitle}</h2>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={t.admin.categoryNamePlaceholder}
                value={catForm.name}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    name: e.target.value,
                    slug: e.target.value
                      .toLowerCase()
                      .normalize('NFD')
                      .replace(/[\u0300-\u036f]/g, '')
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/(^-|-$)/g, ''),
                  })
                }
                className="flex-1 px-3 py-2 text-sm crystal-input rounded-md"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!catForm.name.trim()) return;
                  await saveCategory(catForm);
                  setCatForm({ name: '', slug: '', icon: 'Sparkles', sort_order: 1, active: true });
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t.admin.addBtn}
              </button>
            </div>

            <div className="divide-y divide-white/10">
              {categories.map((cat) => (
                <div key={cat.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="text-white">
                    {trCategory(cat)} <span className="text-xs text-white/55">({cat.slug})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteCategory(cat.id)}
                    className="p-1.5 text-[#FCA5A5] hover:bg-[#7F1D1D]/45 rounded cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Banners */}
          <div className="crystal-panel rounded-xl p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-white">{t.admin.bannersTitle}</h2>
            <div className="space-y-3">
              <input
                type="text"
                placeholder={t.admin.bannerTitlePlaceholder}
                value={banForm.title}
                onChange={(e) => setBanForm({ ...banForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
              <input
                type="text"
                placeholder={t.admin.bannerSubtitlePlaceholder}
                value={banForm.subtitle}
                onChange={(e) => setBanForm({ ...banForm, subtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
              <label className="flex items-center justify-center gap-2 border border-dashed border-[#D4AF37]/40 rounded-lg p-2.5 text-xs cursor-pointer bg-black/35 text-white hover:border-[#F3D37A]">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      const res = await uploadWebPImage(file, 'product-images', 'banners');
                      setBanForm((prev) => ({ ...prev, image_url: res.pathOrUrl }));
                    } catch (err) {
                      setProdError(
                        err instanceof Error ? err.message : t.admin.bannerImgErr
                      );
                    }
                  }}
                />
                <Upload className="w-4 h-4 text-[#F3D37A]" />
                <span>{banForm.image_url ? t.admin.bannerImgReady : t.admin.bannerImgUpload}</span>
              </label>
              <button
                type="button"
                onClick={async () => {
                  if (!banForm.title.trim()) return;
                  await saveBanner(banForm);
                  setBanForm({
                    title: '',
                    subtitle: '',
                    cta_text: 'Ver Colección',
                    cta_link: '#catalogo',
                    image_url: '',
                    sort_order: 1,
                    active: true,
                  });
                }}
                className="w-full py-2.5 rounded-lg crystal-crimson text-white text-xs font-semibold cursor-pointer"
              >
                {t.admin.saveBannerBtn}
              </button>
            </div>

            <div className="divide-y divide-white/10 pt-2">
              {banners.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{b.title}</p>
                    <p className="text-xs text-white/60 truncate">{b.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBanner(b.id)}
                    className="p-1.5 text-[#FCA5A5] hover:bg-[#7F1D1D]/45 rounded cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PEDIDOS */}
      {tab === 'pedidos' && (
        <div className="space-y-4">
          <div className="crystal-panel rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <input
              type="search"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder={t.admin.searchOrdersPlaceholder}
              className="w-full sm:max-w-sm px-3 py-2 text-sm crystal-input rounded-md"
            />
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | OrderStatus)}
              className="px-3 py-2 text-xs font-medium crystal-input rounded-md"
            >
              <option value="all">{t.admin.allStatuses}</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {trOrderStatus(st)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            {filteredOrders.map((ord) => {
              const noteVal = draftNotes[ord.id] ?? ord.internal_notes;
              const linkedInvoice = invoices.find((inv) => inv.order_code === ord.order_code);
              return (
                <div
                  key={ord.id}
                  className="crystal-panel rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-base font-bold text-white">
                          {ord.order_code}
                        </span>
                        <span className="text-xs text-white/60">
                          {new Date(ord.created_at).toLocaleString(dateLocale)}
                        </span>
                        <span className="text-xs font-medium text-[#F3D37A]">
                          {t.common.partnerLabel}: <span className="font-mono">{ord.partner_code || settings.partner_code}</span> ·{' '}
                          {ord.order_source || t.common.officialWeb}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-white mt-1">
                        {ord.customer_name}
                        {ord.customer_document ? ` (${ord.customer_document})` : ''} · {ord.customer_phone}
                      </p>
                      <p className="text-xs text-white/65">{ord.customer_address}</p>
                      {ord.payment_method_label && (
                        <p className="text-xs text-white/75 mt-1">
                          {t.cart.paymentMethodLabel}: <strong className="text-white">{ord.payment_method_label}</strong>
                          {ord.payment_reference ? (
                            <> · {t.admin.refShort} <span className="font-mono text-[#F3D37A]">{ord.payment_reference}</span></>
                          ) : null}
                          {ord.total_ves ? (
                            <> · <span className="font-mono text-[#F3D37A]">Bs. {ord.total_ves.toLocaleString(dateLocale, { minimumFractionDigits: 2 })}</span></>
                          ) : null}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-base font-bold tabular-nums text-[#F3D37A] mr-2">
                        {formatMoney(ord.total, settings.currency_symbol)}
                      </span>

                      {linkedInvoice && (
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(linkedInvoice)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white/10 border border-white/20 text-xs font-semibold text-white hover:border-[#D4AF37] cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#F3D37A]" />
                          {t.admin.viewInvoiceBtn}
                        </button>
                      )}

                      <select
                        aria-label={`${t.admin.orderPrefix} ${ord.order_code}`}
                        value={ord.status}
                        onChange={(e) =>
                          updateOrderStatus(ord.id, e.target.value as OrderStatus, noteVal)
                        }
                        className="px-3 py-2 rounded-md crystal-input text-xs font-semibold"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {trOrderStatus(st)}
                          </option>
                        ))}
                      </select>

                      <a
                        href={buildCustomerWhatsAppUrl(
                          ord.customer_phone,
                          `${t.whatsapp.greetingPrefix} ${ord.customer_name}, ${settings.store_name} · ${t.admin.orderPrefix} ${ord.order_code} (${trOrderStatus(ord.status)}).`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-700/85 border border-emerald-400/50 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t.admin.writeWhatsappClient}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-white/15">
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) => setDraftNotes({ ...draftNotes, [ord.id]: e.target.value })}
                      placeholder={t.admin.internalNotePlaceholder}
                      className="flex-1 px-3 py-1.5 text-xs crystal-input rounded"
                    />
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, ord.status, noteVal)}
                      className="px-3.5 py-1.5 rounded crystal-gold text-xs font-semibold cursor-pointer"
                    >
                      {t.admin.saveNoteBtn}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4A: FACTURAS DIGITALES (NORMATIVA VENEZUELA SENIAT) */}
      {tab === 'facturas' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.issuedInvoicesKpi}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-white mt-1">
                {activeInvoices.length}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.totalInvoicedKpi} ({settings.currency_symbol} / Bs. {t.admin.bcvShortTag})</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-emerald-300 mt-1">
                {formatMoney(totalInvoicedUsd, settings.currency_symbol)}
              </p>
              <p className="text-xs font-mono text-white/65 mt-0.5">
                {formatVes(totalInvoicedUsd, rates.bcv_rate)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.fiscalDebitKpi} ({settings.iva_percent}%)</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#F3D37A] mt-1">
                {formatMoney(totalIvaUsd, settings.currency_symbol)}
              </p>
              <p className="text-xs font-mono text-white/65 mt-0.5">
                {formatVes(totalIvaUsd, rates.bcv_rate)}
              </p>
            </div>
          </div>

          <div className="crystal-panel rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
            <input
              type="search"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder={t.admin.searchInvoicesPlaceholder}
              className="w-full sm:max-w-sm px-3 py-2 text-sm crystal-input rounded-md"
            />
            <button
              type="button"
              onClick={exportInvoicesCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              {t.admin.exportCsvBookBtn}
            </button>
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="crystal-panel rounded-xl p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-white/30 mx-auto" />
              <p className="text-sm text-white/65">
                {t.admin.noInvoicesFound}
              </p>
            </div>
          ) : (
            <div className="crystal-panel rounded-xl divide-y divide-white/10">
              {filteredInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm font-bold text-white">
                        {t.admin.invoicePrefix} {inv.invoice_number}
                      </span>
                      <span className="font-mono text-xs text-[#FCA5A5]">
                        {t.admin.ctrlPrefix} {inv.control_number}
                      </span>
                      <span className="font-mono text-xs text-white/60">
                        {t.admin.orderPrefix} {inv.order_code}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-white">
                      {inv.customer_name} ·{' '}
                      <span className="font-mono text-xs text-white/80">{inv.customer_document || t.admin.noRifLabel}</span>
                    </p>
                    <p className="text-xs text-white/65">
                      {inv.payment_method_label}
                      {inv.payment_reference ? ` · ${t.admin.refShort} ${inv.payment_reference}` : ''} · {t.admin.issuedWord}{' '}
                      {new Date(inv.issued_at).toLocaleString(dateLocale)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="text-left md:text-right mr-2">
                      <p className="font-mono text-base font-bold tabular-nums text-white">
                        {formatMoney(inv.total_usd, settings.currency_symbol)}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-[#F3D37A]">
                        {formatVes(inv.total_usd, inv.bcv_rate)} ({t.admin.bcvShortTag})
                      </p>
                    </div>

                    <select
                      aria-label={`${t.admin.invoicePrefix} ${inv.invoice_number}`}
                      value={inv.status}
                      onChange={(e) =>
                        updateInvoiceStatus(inv.id, e.target.value as InvoiceStatus)
                      }
                      className="px-3 py-1.5 rounded-md crystal-input text-xs font-semibold"
                    >
                      {INVOICE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {trInvoiceStatus(st)}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md crystal-crimson text-white text-xs font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#F3D37A]" />
                      {t.admin.viewPdfBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4B: HISTORIAL DE TRANSACCIONES COMPLETADAS */}
      {tab === 'transacciones' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.completedTxnsKpi}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-white mt-1">
                {transactions.length}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.completedRevenueKpi}</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-emerald-300 mt-1">
                {formatMoney(completedRevenue, settings.currency_symbol)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs text-white/65">{t.admin.activePartnerCodeKpi}</p>
              <p className="font-mono text-xl font-bold text-[#F3D37A] mt-1">
                {settings.partner_code}
              </p>
            </div>
          </div>

          <div className="crystal-panel rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
            <input
              type="search"
              value={txnSearch}
              onChange={(e) => setTxnSearch(e.target.value)}
              placeholder={t.admin.searchTxnPlaceholder}
              className="w-full sm:max-w-sm px-3 py-2 text-sm crystal-input rounded-md"
            />
            <button
              type="button"
              onClick={exportTransactionsCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              {t.admin.exportTxnCsvBtn}
            </button>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="crystal-panel rounded-xl p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-white/30 mx-auto" />
              <p className="text-sm text-white/65">
                {t.admin.noTxnsNote}
              </p>
            </div>
          ) : (
            <div className="crystal-panel rounded-xl divide-y divide-white/10">
              {filteredTransactions.map((txn) => (
                <div
                  key={txn.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm font-bold text-white">
                        {txn.transaction_ref}
                      </span>
                      <span className="font-mono text-xs text-white/65">
                        {t.admin.orderPrefix} {txn.order_code}
                      </span>
                      <span className="text-xs font-medium text-[#F3D37A]">
                        {t.common.partnerLabel}: <span className="font-mono">{txn.partner_code}</span> · {txn.order_source}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-white">
                      {txn.customer_name} · {txn.customer_phone}
                    </p>
                    <p className="text-xs text-white/65 truncate">
                      {txn.items.map((i) => `${i.quantity}x ${trOrderItemName(i)}`).join(', ')}
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0 space-y-0.5">
                    <p className="font-mono text-lg font-bold tabular-nums text-emerald-300">
                      {formatMoney(txn.total, settings.currency_symbol)}
                    </p>
                    <p className="text-xs text-white/60">
                      {t.admin.completedWord} {new Date(txn.completed_at).toLocaleString(dateLocale)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CRM & KYC */}
      {tab === 'crm' && <AdminCRMPanel />}

      {/* TAB 6: CONFIGURACION (INCLUDING GOOGLE MAPS HQ COORDINATES) */}
      {tab === 'config' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setCfgSaved('');
            try {
              await saveSettings(cfgForm);
              setCfgSaved(t.admin.cfgSavedMsg);
            } catch (err) {
              setCfgSaved(
                err instanceof Error
                  ? err.message
                  : t.admin.cfgSaveErr
              );
            }
          }}
          className="crystal-panel rounded-xl p-6 sm:p-8 space-y-6 max-w-4xl"
        >
          <h2 className="font-serif text-2xl font-semibold text-white">
            {t.admin.configTitle}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.storeNameLabel}
              </label>
              <input
                type="text"
                value={cfgForm.store_name}
                onChange={(e) => setCfgForm({ ...cfgForm, store_name: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.storeWhatsappLabel}
              </label>
              <input
                type="text"
                value={cfgForm.whatsapp_number}
                onChange={(e) => setCfgForm({ ...cfgForm, whatsapp_number: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.partnerCodeFieldLabel}
              </label>
              <input
                type="text"
                value={cfgForm.partner_code}
                onChange={(e) => setCfgForm({ ...cfgForm, partner_code: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">{t.admin.currencyFieldLabel}</label>
              <input
                type="text"
                value={cfgForm.currency_symbol}
                onChange={(e) => setCfgForm({ ...cfgForm, currency_symbol: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.logoFieldLabel}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cfgForm.logo_url}
                  onChange={(e) => setCfgForm({ ...cfgForm, logo_url: e.target.value })}
                  className="flex-1 px-3 py-2 text-xs crystal-input rounded-md"
                />
                <label className="px-3 py-2 rounded-md bg-white/10 border border-white/20 text-xs font-medium text-white cursor-pointer hover:border-[#D4AF37]">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const res = await uploadWebPImage(f, 'product-images', 'brand');
                      setCfgForm((prev) => ({ ...prev, logo_url: res.pathOrUrl }));
                    }}
                  />
                  WebP
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.shippingCostLabel} ({cfgForm.currency_symbol})
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={cfgForm.shipping_cost}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, shipping_cost: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
              />
            </div>

            <div className="sm:col-span-2 p-4 rounded-xl border border-white/15 bg-black/35 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-medium text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(cfgForm.free_shipping_enabled)}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, free_shipping_enabled: e.target.checked })
                  }
                  className="accent-[#DC2626]"
                />
                <span>{t.admin.enableFreeShipping}</span>
              </label>

              {cfgForm.free_shipping_enabled ? (
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.minFreeShippingLabel} ({cfgForm.currency_symbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={cfgForm.free_shipping_threshold}
                    onChange={(e) =>
                      setCfgForm({
                        ...cfgForm,
                        free_shipping_threshold: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full sm:w-64 px-3 py-2 text-sm font-mono crystal-input rounded-md"
                  />
                  <p className="text-[11px] text-white/60 mt-1">
                    {t.admin.minFreeShippingHint}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-white/60">
                  {t.admin.freeShippingOffHint}
                </p>
              )}
            </div>
          </div>

          {/* Store Location Google Maps HQ */}
          <div className="pt-5 border-t border-white/15 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#F3D37A]" />
                <div>
                  <h3 className="font-serif text-lg font-semibold text-white">
                    {t.admin.mapsSectionTitle}
                  </h3>
                  <p className="text-xs text-white/65">
                    {t.admin.mapsSectionDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={locatingStore}
                onClick={() => void handleUseCurrentGps()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4AF37]/60 bg-black/40 text-xs font-semibold text-[#F3D37A] hover:bg-white/10 disabled:opacity-60 cursor-pointer"
              >
                <LocateFixed className={`w-3.5 h-3.5 text-[#F3D37A] ${locatingStore ? 'animate-pulse' : ''}`} />
                <span>{locatingStore ? t.admin.gettingLocation : t.admin.useCurrentLocation}</span>
              </button>
            </div>

            {locationMsg && (
              <p className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
                {locationMsg}
              </p>
            )}
            {locationError && (
              <p className="p-2.5 rounded-lg bg-[#7F1D1D]/45 border border-[#DC2626]/60 text-xs text-[#FCA5A5]">
                {locationError}
              </p>
            )}

            <StoreLocationPreviewMap
              lat={Number(cfgForm.store_lat)}
              lng={Number(cfgForm.store_lng)}
              storeName={cfgForm.store_name}
              address={cfgForm.store_address}
              hours={cfgForm.store_hours}
              onSelectCoordinates={(lat, lng) => void handleSelectPinOnMap(lat, lng)}
            />

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.admin.physicalAddressLabel}
              </label>
              <input
                type="text"
                value={cfgForm.store_address}
                onChange={(e) => setCfgForm({ ...cfgForm, store_address: e.target.value })}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">{t.admin.latLabel}</label>
                <input
                  type="number"
                  step="0.000001"
                  value={cfgForm.store_lat}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, store_lat: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">{t.admin.lngLabel}</label>
                <input
                  type="number"
                  step="0.000001"
                  value={cfgForm.store_lng}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, store_lng: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">{t.admin.hoursLabel}</label>
                <input
                  type="text"
                  value={cfgForm.store_hours}
                  onChange={(e) => setCfgForm({ ...cfgForm, store_hours: e.target.value })}
                  className="w-full px-3 py-2 text-sm crystal-input rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Fiscal Venezuela (SENIAT) + Exchange Rates BCV & Binance */}
          <div className="pt-5 border-t border-white/15 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#F3D37A]" />
                <h3 className="font-serif text-lg font-semibold text-white">
                  {t.admin.fiscalSectionTitle}
                </h3>
              </div>
              <button
                type="button"
                disabled={ratesLoading}
                onClick={async () => {
                  const snap = await refreshExchangeRates(true);
                  setCfgForm((prev) => ({
                    ...prev,
                    bcv_rate: snap.bcv_rate,
                    binance_usdt_rate: snap.binance_usdt_rate,
                    rates_updated_at: snap.bcv_updated_at,
                  }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4AF37]/60 bg-white/10 text-xs font-medium text-[#F3D37A] hover:bg-white/15 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
                {t.admin.syncRatesNow}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.issuerRazonSocialLabel}
                </label>
                <input
                  type="text"
                  value={cfgForm.fiscal_razon_social}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, fiscal_razon_social: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.fiscalRifLabel}
                </label>
                <input
                  type="text"
                  value={cfgForm.fiscal_rif}
                  onChange={(e) => setCfgForm({ ...cfgForm, fiscal_rif: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.ivaPercentLabel}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={cfgForm.iva_percent}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, iva_percent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.igtfPercentLabel}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={cfgForm.igtf_percent}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, igtf_percent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.bcvRateInputLabel}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={cfgForm.bcv_rate}
                  onChange={(e) => setCfgForm({ ...cfgForm, bcv_rate: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.binanceRateInputLabel}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={cfgForm.binance_usdt_rate}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, binance_usdt_rate: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-white/85 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgForm.auto_update_rates}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, auto_update_rates: e.target.checked })
                  }
                  className="accent-[#DC2626]"
                />
                {t.admin.autoUpdateRatesCheck}
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgForm.enable_igtf}
                  onChange={(e) => setCfgForm({ ...cfgForm, enable_igtf: e.target.checked })}
                  className="accent-[#DC2626]"
                />
                {t.admin.applyIgtfCheck} ({cfgForm.igtf_percent}%) {t.admin.applyIgtfSuffix}
              </label>
            </div>
          </div>

          {/* Manual Payment Methods Configurator */}
          <div className="pt-5 border-t border-white/15 space-y-4">
            <div>
              <h3 className="font-serif text-lg font-semibold text-white">
                {t.admin.paymentsTitle}
              </h3>
              <p className="text-xs text-white/65 mt-0.5">
                {t.admin.paymentsDesc}
              </p>
            </div>

            {/* Formulario para agregar nuevo método de pago */}
            <div className="p-4 rounded-xl border border-[#D4AF37]/40 bg-black/35 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D37A]">
                {t.admin.addPaymentTitle}
              </p>

              {pmError && (
                <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#DC2626]/60 rounded p-2">
                  {pmError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.paymentNameLabel}
                  </label>
                  <input
                    type="text"
                    value={newPayment.name}
                    onChange={(e) => {
                      setPmError('');
                      setNewPayment({ ...newPayment, name: e.target.value });
                    }}
                    placeholder={t.admin.paymentNamePlaceholder}
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.paymentCurrencyLabel}
                  </label>
                  <select
                    value={newPayment.currency_mode}
                    onChange={(e) =>
                      setNewPayment({
                        ...newPayment,
                        currency_mode: e.target.value as PaymentCurrencyMode,
                      })
                    }
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  >
                    <option value="VES_BCV">{trPaymentMode('VES_BCV')}</option>
                    <option value="USDT_BINANCE">{trPaymentMode('USDT_BINANCE')}</option>
                    <option value="USD">{trPaymentMode('USD')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.paymentDetailsLabel}
                </label>
                <input
                  type="text"
                  value={newPayment.details}
                  onChange={(e) => setNewPayment({ ...newPayment, details: e.target.value })}
                  placeholder={t.admin.paymentDetailsPlaceholder}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-5 text-xs text-white/85">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newPayment.active}
                      onChange={(e) =>
                        setNewPayment({ ...newPayment, active: e.target.checked })
                      }
                      className="accent-[#DC2626]"
                    />
                    <span>{t.admin.activeInCartCheck}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newPayment.apply_igtf}
                      onChange={(e) =>
                        setNewPayment({ ...newPayment, apply_igtf: e.target.checked })
                      }
                      className="accent-[#DC2626]"
                    />
                    <span>{t.admin.appliesIgtfCheck} ({cfgForm.igtf_percent}%)</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    setPmError('');
                    setCfgSaved('');
                    const trimmedName = newPayment.name.trim();
                    if (!trimmedName) {
                      setPmError(t.admin.pmNameRequiredErr);
                      return;
                    }
                    const created: PaymentMethodConfig = {
                      id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      name: trimmedName,
                      currency_mode: newPayment.currency_mode,
                      details: newPayment.details.trim(),
                      apply_igtf: newPayment.apply_igtf,
                      active: newPayment.active,
                    };
                    const nextSettings: StoreSettings = {
                      ...cfgForm,
                      payment_methods: [...cfgForm.payment_methods, created],
                    };
                    setCfgForm(nextSettings);
                    setNewPayment({
                      name: '',
                      currency_mode: 'VES_BCV',
                      details: '',
                      apply_igtf: false,
                      active: true,
                    });
                    try {
                      await saveSettings(nextSettings);
                      setCfgSaved(`${created.name} · ${t.admin.pmAddedMsg}`);
                    } catch (err) {
                      setPmError(
                        err instanceof Error
                          ? err.message
                          : t.admin.pmSaveErr
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.admin.addPaymentBtn}
                </button>
              </div>
            </div>

            {/* Lista de métodos agregados */}
            {cfgForm.payment_methods.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-white/20 text-center text-xs text-white/60">
                {t.admin.noPaymentsMsg}
              </div>
            ) : (
              <div className="space-y-3">
                {cfgForm.payment_methods.map((pm, idx) => (
                  <div
                    key={pm.id}
                    className="p-3.5 rounded-xl crystal-card space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={pm.active}
                          aria-label={pm.name}
                          onChange={(e) => {
                            const next = [...cfgForm.payment_methods];
                            next[idx] = { ...pm, active: e.target.checked };
                            setCfgForm({ ...cfgForm, payment_methods: next });
                          }}
                          className="accent-[#DC2626]"
                        />
                        <input
                          type="text"
                          value={pm.name}
                          onChange={(e) => {
                            const next = [...cfgForm.payment_methods];
                            next[idx] = { ...pm, name: e.target.value };
                            setCfgForm({ ...cfgForm, payment_methods: next });
                          }}
                          placeholder={t.admin.paymentNameLabel}
                          className="flex-1 min-w-[180px] px-2.5 py-1 text-xs font-semibold crystal-input rounded"
                        />
                        <select
                          value={pm.currency_mode}
                          onChange={(e) => {
                            const next = [...cfgForm.payment_methods];
                            next[idx] = {
                              ...pm,
                              currency_mode: e.target.value as PaymentCurrencyMode,
                            };
                            setCfgForm({ ...cfgForm, payment_methods: next });
                          }}
                          className="px-2 py-1 text-[11px] crystal-input rounded"
                        >
                          <option value="VES_BCV">{trPaymentMode('VES_BCV')}</option>
                          <option value="USDT_BINANCE">{trPaymentMode('USDT_BINANCE')}</option>
                          <option value="USD">{trPaymentMode('USD')}</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-[11px] text-white/75 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pm.apply_igtf}
                            onChange={(e) => {
                              const next = [...cfgForm.payment_methods];
                              next[idx] = { ...pm, apply_igtf: e.target.checked };
                              setCfgForm({ ...cfgForm, payment_methods: next });
                            }}
                            className="accent-[#DC2626]"
                          />
                          {t.admin.appliesIgtfCheck}
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextMethods = cfgForm.payment_methods.filter(
                              (item) => item.id !== pm.id
                            );
                            const nextSettings: StoreSettings = {
                              ...cfgForm,
                              payment_methods: nextMethods,
                            };
                            setCfgForm(nextSettings);
                            try {
                              await saveSettings(nextSettings);
                              setCfgSaved(`${pm.name} · ${t.admin.pmDeletedMsg}`);
                            } catch (err) {
                              setPmError(
                                err instanceof Error
                                  ? err.message
                                  : t.admin.pmDeleteErr
                              );
                            }
                          }}
                          aria-label={`${t.admin.deleteAriaPrefix} ${pm.name}`}
                          className="p-1.5 rounded border border-white/15 text-[#FCA5A5] hover:bg-[#7F1D1D]/45 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={pm.details}
                      onChange={(e) => {
                        const next = [...cfgForm.payment_methods];
                        next[idx] = { ...pm, details: e.target.value };
                        setCfgForm({ ...cfgForm, payment_methods: next });
                      }}
                      placeholder={t.admin.pmDetailsPlaceholder}
                      className="w-full px-3 py-1.5 text-xs crystal-input rounded"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Manual Social Media & Community Links Configurator */}
          <div className="pt-5 border-t border-white/15 space-y-4">
            <div className="flex items-center gap-2">
              <Share2 className="w-5 h-5 text-[#F3D37A]" />
              <div>
                <h3 className="font-serif text-lg font-semibold text-white">
                  {t.admin.socialsTitle}
                </h3>
                <p className="text-xs text-white/65 mt-0.5">
                  {t.admin.socialsDesc}
                </p>
              </div>
            </div>

            {/* Formulario para agregar nueva red social */}
            <div className="p-4 rounded-xl border border-[#D4AF37]/40 bg-black/35 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D37A]">
                {t.admin.addSocialTitle}
              </p>

              {socialError && (
                <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#DC2626]/60 rounded p-2">
                  {socialError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.socialPlatformLabel}
                  </label>
                  <select
                    value={newSocial.platform}
                    onChange={(e) => {
                      setSocialError('');
                      setNewSocial({
                        ...newSocial,
                        platform: e.target.value as SocialPlatform,
                      });
                    }}
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  >
                    {SOCIAL_PLATFORM_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {trSocialLabel(opt.id, opt.label)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.socialLabelLabel}
                  </label>
                  <input
                    type="text"
                    value={newSocial.label}
                    onChange={(e) => {
                      setSocialError('');
                      setNewSocial({ ...newSocial, label: e.target.value });
                    }}
                    placeholder={getSocialPlatformMeta(newSocial.platform).defaultTitle}
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.socialUrlLabel}
                  </label>
                  <input
                    type="text"
                    value={newSocial.url}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSocialError('');
                      const detected = inferSocialPlatformFromUrl(val);
                      setNewSocial((prev) => ({
                        ...prev,
                        url: val,
                        platform: detected !== 'other' ? detected : prev.platform,
                      }));
                    }}
                    placeholder={getSocialPlatformMeta(newSocial.platform).placeholderUrl}
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.socialHandleLabel}
                  </label>
                  <input
                    type="text"
                    value={newSocial.handle}
                    onChange={(e) => setNewSocial({ ...newSocial, handle: e.target.value })}
                    placeholder={t.admin.socialHandlePlaceholder}
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-white/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSocial.active}
                    onChange={(e) =>
                      setNewSocial({ ...newSocial, active: e.target.checked })
                    }
                    className="accent-[#DC2626]"
                  />
                  <span>{t.admin.visibleInStoreCheck}</span>
                </label>

                <button
                  type="button"
                  onClick={async () => {
                    setSocialError('');
                    setCfgSaved('');
                    const checked = sanitizeExternalSocialUrl(newSocial.url);
                    if (!checked.url) {
                      setSocialError(
                        checked.error || t.admin.socialUrlErr
                      );
                      return;
                    }
                    const currentLinks = Array.isArray(cfgForm.social_links)
                      ? cfgForm.social_links
                      : [];
                    if (currentLinks.length >= 15) {
                      setSocialError(t.admin.socialMaxErr);
                      return;
                    }
                    const meta = getSocialPlatformMeta(newSocial.platform);
                    const created: SocialLinkConfig = {
                      id: `soc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      platform: newSocial.platform,
                      label: newSocial.label.trim().slice(0, 80) || meta.defaultTitle,
                      ...(newSocial.handle.trim()
                        ? { handle: newSocial.handle.trim().slice(0, 80) }
                        : {}),
                      url: checked.url,
                      active: newSocial.active,
                    };
                    const nextSettings: StoreSettings = {
                      ...cfgForm,
                      social_links: [...currentLinks, created],
                    };
                    setCfgForm(nextSettings);
                    setNewSocial({
                      platform: 'instagram',
                      label: '',
                      handle: '',
                      url: '',
                      active: true,
                    });
                    try {
                      await saveSettings(nextSettings);
                      setCfgSaved(`${created.label} · ${t.admin.socialAddedMsg}`);
                    } catch (err) {
                      setCfgForm(cfgForm);
                      setSocialError(
                        err instanceof Error
                          ? err.message
                          : t.admin.socialSaveErr
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.admin.addSocialBtn}
                </button>
              </div>
            </div>

            {/* Lista de redes sociales configuradas */}
            {(cfgForm.social_links || []).length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-white/20 text-center text-xs text-white/60">
                {t.admin.noSocialsMsg}
              </div>
            ) : (
              <div className="space-y-3">
                {(cfgForm.social_links || []).map((soc, idx) => (
                  <div
                    key={soc.id}
                    className="p-3.5 rounded-xl crystal-card space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={soc.active}
                          aria-label={soc.label}
                          onChange={(e) => {
                            const next = [...(cfgForm.social_links || [])];
                            next[idx] = { ...soc, active: e.target.checked };
                            setCfgForm({ ...cfgForm, social_links: next });
                          }}
                          className="accent-[#DC2626]"
                        />
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-black/45 border border-[#D4AF37]/30 text-[#F3D37A] shrink-0">
                          <SocialPlatformIcon platform={soc.platform} className="w-4 h-4" />
                        </span>
                        <select
                          value={soc.platform}
                          onChange={(e) => {
                            const next = [...(cfgForm.social_links || [])];
                            next[idx] = {
                              ...soc,
                              platform: e.target.value as SocialPlatform,
                            };
                            setCfgForm({ ...cfgForm, social_links: next });
                          }}
                          className="px-2 py-1 text-[11px] crystal-input rounded"
                        >
                          {SOCIAL_PLATFORM_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {trSocialLabel(opt.id, opt.label)}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={soc.label}
                          onChange={(e) => {
                            const next = [...(cfgForm.social_links || [])];
                            next[idx] = { ...soc, label: e.target.value };
                            setCfgForm({ ...cfgForm, social_links: next });
                          }}
                          placeholder={t.admin.socialLabelLabel}
                          className="flex-1 min-w-[150px] px-2.5 py-1 text-xs font-semibold crystal-input rounded"
                        />
                        <input
                          type="text"
                          value={soc.handle || ''}
                          onChange={(e) => {
                            const next = [...(cfgForm.social_links || [])];
                            next[idx] = { ...soc, handle: e.target.value };
                            setCfgForm({ ...cfgForm, social_links: next });
                          }}
                          placeholder={t.admin.socialHandlePlaceholder}
                          className="w-36 px-2.5 py-1 text-xs crystal-input rounded"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={sanitizeExternalSocialUrl(soc.url).url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t.admin.verifyLinkTitle}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/20 bg-white/10 text-[11px] font-medium text-white hover:border-[#D4AF37]"
                        >
                          <span>{t.admin.testBtn}</span>
                          <ExternalLink className="w-3 h-3 text-[#F3D37A]" />
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextLinks = (cfgForm.social_links || []).filter(
                              (item) => item.id !== soc.id
                            );
                            const nextSettings: StoreSettings = {
                              ...cfgForm,
                              social_links: nextLinks,
                            };
                            setCfgForm(nextSettings);
                            try {
                              await saveSettings(nextSettings);
                              setCfgSaved(`${soc.label} · ${t.admin.socialDeletedMsg}`);
                            } catch (err) {
                              setCfgForm(cfgForm);
                              setSocialError(
                                err instanceof Error
                                  ? err.message
                                  : t.admin.socialDeleteErr
                              );
                            }
                          }}
                          aria-label={`${t.admin.deleteAriaPrefix} ${soc.label}`}
                          className="p-1.5 rounded border border-white/15 text-[#FCA5A5] hover:bg-[#7F1D1D]/45 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={soc.url}
                      onChange={(e) => {
                        const next = [...(cfgForm.social_links || [])];
                        next[idx] = { ...soc, url: e.target.value };
                        setCfgForm({ ...cfgForm, social_links: next });
                      }}
                      placeholder="https://..."
                      className="w-full px-3 py-1.5 text-xs font-mono crystal-input rounded"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Legal Certificates & Compliance Registry */}
          <div className="pt-5 border-t border-white/15 space-y-4">
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#F3D37A]" />
              <div>
                <h3 className="font-serif text-lg font-semibold text-white">
                  {t.admin.legalSectionTitle}
                </h3>
                <p className="text-xs text-white/65 mt-0.5">
                  {t.admin.legalSectionDesc}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#D4AF37]/40 bg-black/35 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D37A]">
                {t.admin.addCertTitle}
              </p>

              {certError && (
                <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#DC2626]/60 rounded p-2">
                  {certError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certCodeLabel}
                  </label>
                  <input
                    type="text"
                    value={newCert.code}
                    onChange={(e) => {
                      setCertError('');
                      setNewCert({ ...newCert, code: e.target.value });
                    }}
                    placeholder="RM-CCS-2026-01"
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certTitleLabel}
                  </label>
                  <input
                    type="text"
                    value={newCert.title}
                    onChange={(e) => {
                      setCertError('');
                      setNewCert({ ...newCert, title: e.target.value });
                    }}
                    placeholder={t.admin.certTitleLabel}
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certCategoryLabel}
                  </label>
                  <select
                    value={newCert.category}
                    onChange={(e) =>
                      setNewCert({
                        ...newCert,
                        category: e.target.value as LegalCertificateCategory,
                      })
                    }
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  >
                    <option value="fiscal">{trCertCategory('fiscal')}</option>
                    <option value="comercial">{trCertCategory('comercial')}</option>
                    <option value="origen">{trCertCategory('origen')}</option>
                    <option value="privacidad">{trCertCategory('privacidad')}</option>
                    <option value="seguridad">{trCertCategory('seguridad')}</option>
                    <option value="calidad">{trCertCategory('calidad')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certStatusLabel}
                  </label>
                  <select
                    value={newCert.status}
                    onChange={(e) =>
                      setNewCert({
                        ...newCert,
                        status: e.target.value as LegalCertificateStatus,
                      })
                    }
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  >
                    <option value="vigente">{trCertStatus('vigente')}</option>
                    <option value="verificado">{trCertStatus('verificado')}</option>
                    <option value="en_tramite">{trCertStatus('en_tramite')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certIssuedLabel}
                  </label>
                  <input
                    type="date"
                    value={newCert.issued_at}
                    onChange={(e) => setNewCert({ ...newCert, issued_at: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certIssuerLabel}
                  </label>
                  <input
                    type="text"
                    value={newCert.issuer}
                    onChange={(e) => {
                      setCertError('');
                      setNewCert({ ...newCert, issuer: e.target.value });
                    }}
                    placeholder="SAREN / SENIAT / SENCAMER / Zhu Jai"
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.certDocUrlLabel}
                  </label>
                  <input
                    type="url"
                    value={newCert.document_url}
                    onChange={(e) => {
                      setCertError('');
                      setNewCert({ ...newCert, document_url: e.target.value });
                    }}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.admin.certSummaryLabel}
                </label>
                <textarea
                  rows={2}
                  value={newCert.summary}
                  onChange={(e) => {
                    setCertError('');
                    setNewCert({ ...newCert, summary: e.target.value });
                  }}
                  placeholder={t.admin.certSummaryPlaceholder}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    setCertError('');
                    setCfgSaved('');
                    const code = newCert.code.trim();
                    const title = newCert.title.trim();
                    const issuer = newCert.issuer.trim();
                    const summary = newCert.summary.trim();
                    const docUrl = newCert.document_url.trim();
                    if (!code || !title || !issuer || !summary) {
                      setCertError(t.admin.certFieldsErr);
                      return;
                    }
                    if (docUrl && !/^https:\/\/.+/i.test(docUrl)) {
                      setCertError(t.admin.certHttpsErr);
                      return;
                    }
                    const currentCerts = Array.isArray(cfgForm.legal_certificates)
                      ? cfgForm.legal_certificates
                      : [];
                    if (currentCerts.length >= 20) {
                      setCertError(t.admin.certMaxErr);
                      return;
                    }
                    const created: LegalCertificateConfig = {
                      id: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      code: code.slice(0, 80),
                      title: title.slice(0, 160),
                      issuer: issuer.slice(0, 160),
                      category: newCert.category,
                      status: newCert.status,
                      issued_at: newCert.issued_at || new Date().toISOString().slice(0, 10),
                      ...(newCert.expires_at ? { expires_at: newCert.expires_at } : {}),
                      document_url: docUrl.slice(0, 500),
                      summary: summary.slice(0, 600),
                      active: true,
                    };
                    const nextSettings: StoreSettings = {
                      ...cfgForm,
                      legal_certificates: [...currentCerts, created],
                    };
                    setCfgForm(nextSettings);
                    setNewCert({
                      code: '',
                      title: '',
                      issuer: '',
                      category: 'comercial',
                      status: 'vigente',
                      issued_at: new Date().toISOString().slice(0, 10),
                      expires_at: '',
                      document_url: '',
                      summary: '',
                    });
                    try {
                      await saveSettings(nextSettings);
                      setCfgSaved(`${created.title} · ${t.admin.certSavedMsg}`);
                    } catch (err) {
                      setCfgForm(cfgForm);
                      setCertError(
                        err instanceof Error
                          ? err.message
                          : t.admin.certSaveErr
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg crystal-crimson text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.admin.addCertBtn}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {(cfgForm.legal_certificates || []).map((cert, idx) => (
                <div key={cert.id} className="p-3.5 rounded-xl crystal-card space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={cert.active !== false}
                        aria-label={cert.title}
                        onChange={(e) => {
                          const next = [...(cfgForm.legal_certificates || [])];
                          next[idx] = { ...cert, active: e.target.checked };
                          setCfgForm({ ...cfgForm, legal_certificates: next });
                        }}
                        className="accent-[#DC2626]"
                      />
                      <input
                        type="text"
                        value={cert.code}
                        onChange={(e) => {
                          const next = [...(cfgForm.legal_certificates || [])];
                          next[idx] = { ...cert, code: e.target.value };
                          setCfgForm({ ...cfgForm, legal_certificates: next });
                        }}
                        className="w-36 px-2.5 py-1 text-xs font-mono crystal-input rounded"
                      />
                      <input
                        type="text"
                        value={cert.title}
                        onChange={(e) => {
                          const next = [...(cfgForm.legal_certificates || [])];
                          next[idx] = { ...cert, title: e.target.value };
                          setCfgForm({ ...cfgForm, legal_certificates: next });
                        }}
                        className="flex-1 min-w-[200px] px-2.5 py-1 text-xs font-semibold crystal-input rounded"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={cert.status}
                        onChange={(e) => {
                          const next = [...(cfgForm.legal_certificates || [])];
                          next[idx] = {
                            ...cert,
                            status: e.target.value as LegalCertificateStatus,
                          };
                          setCfgForm({ ...cfgForm, legal_certificates: next });
                        }}
                        className="px-2 py-1 text-[11px] crystal-input rounded"
                      >
                        <option value="vigente">{trCertStatus('vigente')}</option>
                        <option value="verificado">{trCertStatus('verificado')}</option>
                        <option value="en_tramite">{trCertStatus('en_tramite')}</option>
                      </select>

                      <button
                        type="button"
                        onClick={async () => {
                          const nextCerts = (cfgForm.legal_certificates || []).filter(
                            (item) => item.id !== cert.id
                          );
                          const nextSettings: StoreSettings = {
                            ...cfgForm,
                            legal_certificates: nextCerts,
                          };
                          setCfgForm(nextSettings);
                          try {
                            await saveSettings(nextSettings);
                            setCfgSaved(`${cert.title} · ${t.admin.certDeletedMsg}`);
                          } catch (err) {
                            setCfgForm(cfgForm);
                            setCertError(
                              err instanceof Error
                                ? err.message
                                : t.admin.certDeleteErr
                            );
                          }
                        }}
                        aria-label={`${t.admin.deleteAriaPrefix} ${cert.title}`}
                        className="p-1.5 rounded border border-white/15 text-[#FCA5A5] hover:bg-[#7F1D1D]/45 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={cert.issuer}
                      onChange={(e) => {
                        const next = [...(cfgForm.legal_certificates || [])];
                        next[idx] = { ...cert, issuer: e.target.value };
                        setCfgForm({ ...cfgForm, legal_certificates: next });
                      }}
                      placeholder={t.admin.certIssuerLabel}
                      className="px-2.5 py-1 text-xs crystal-input rounded"
                    />
                    <input
                      type="url"
                      value={cert.document_url || ''}
                      onChange={(e) => {
                        const next = [...(cfgForm.legal_certificates || [])];
                        next[idx] = { ...cert, document_url: e.target.value };
                        setCfgForm({ ...cfgForm, legal_certificates: next });
                      }}
                      placeholder="https://..."
                      className="px-2.5 py-1 text-xs font-mono crystal-input rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cloudflare Turnstile Anti-Bot Verification Configurator */}
          <div className="pt-5 border-t border-white/15 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#F3D37A]" />
              <div>
                <h3 className="font-serif text-lg font-semibold text-white">
                  {t.admin.turnstileTitle}
                </h3>
                <p className="text-xs text-white/65">
                  {t.admin.turnstileDesc}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-white/15 bg-black/35 space-y-4">
              <label className="flex items-center gap-2.5 text-sm font-medium text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(cfgForm.turnstile_enabled)}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, turnstile_enabled: e.target.checked })
                  }
                  className="accent-[#DC2626]"
                />
                <span>{t.admin.enableTurnstileCheck}</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.turnstileSiteKeyLabel}
                  </label>
                  <input
                    type="text"
                    value={cfgForm.turnstile_site_key}
                    onChange={(e) =>
                      setCfgForm({ ...cfgForm, turnstile_site_key: e.target.value })
                    }
                    placeholder="0x4AAAAAAA..."
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.turnstileVerifyUrlLabel}
                  </label>
                  <input
                    type="url"
                    value={cfgForm.turnstile_verify_url}
                    onChange={(e) =>
                      setCfgForm({ ...cfgForm, turnstile_verify_url: e.target.value })
                    }
                    placeholder="https://worker.example.workers.dev/verify"
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.admin.turnstileThemeLabel}
                  </label>
                  <select
                    value={cfgForm.turnstile_theme || 'dark'}
                    onChange={(e) =>
                      setCfgForm({
                        ...cfgForm,
                        turnstile_theme: e.target.value as 'dark' | 'light' | 'auto',
                      })
                    }
                    className="px-3 py-1.5 text-xs crystal-input rounded-md"
                  >
                    <option value="dark">{t.admin.themeDark}</option>
                    <option value="light">{t.admin.themeLight}</option>
                    <option value="auto">{t.admin.themeAuto}</option>
                  </select>
                </div>

                <p className="text-[11px] text-white/65 max-w-md">
                  {t.admin.turnstileSecretNote}
                </p>
              </div>
            </div>
          </div>

          {cfgSaved && <p className="text-xs font-medium text-emerald-300">{cfgSaved}</p>}

          <button
            type="submit"
            className="px-6 py-3 rounded-lg crystal-crimson text-white text-sm font-semibold cursor-pointer"
          >
            {t.admin.saveConfigBtn}
          </button>
        </form>
      )}
    </div>
  );
};
