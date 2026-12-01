import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { AdminCRMPanel } from '../components/AdminCRMPanel';
import { useStore } from '../context/StoreContext';
import { Banner, Category, OrderStatus, Product, StoreSettings } from '../types';
import {
  buildCustomerWhatsAppUrl,
  formatBytes,
  formatMoney,
  sanitizeUrl,
} from '../utils/formatters';
import { uploadWebPImage } from '../utils/imageCompressor';

type AdminTab =
  | 'dashboard'
  | 'productos'
  | 'catalogos'
  | 'pedidos'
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

export const AdminPage: React.FC = () => {
  const {
    authSession,
    isSupabaseReady,
    hasLocalAdminClaimed,
    claimLocalAdmin,
    loginWithEmail,
    loginDemoSession,
    logout,
    products,
    categories,
    banners,
    orders,
    transactions,
    crmCustomers,
    settings,
    saveProduct,
    deleteProduct,
    saveCategory,
    deleteCategory,
    saveBanner,
    deleteBanner,
    updateOrderStatus,
    saveSettings,
    seedDemoCatalogToSupabase,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [loginEmail, setLoginEmail] = useState('vectorgestor@gmail.com');
  const [loginPassword, setLoginPassword] = useState('');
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

  // Order Filters & Notes
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [txnSearch, setTxnSearch] = useState('');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  // Settings Form
  const [cfgForm, setCfgForm] = useState<StoreSettings>(settings);
  const [cfgSaved, setCfgSaved] = useState('');

  const isLocalSetupMode = !isSupabaseReady && !hasLocalAdminClaimed;

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const session = isLocalSetupMode
        ? await claimLocalAdmin(loginEmail, loginPassword)
        : await loginWithEmail(loginEmail, loginPassword);
      if (session.role !== 'admin') {
        await logout();
        setLoginError(
          'Esta cuenta no tiene rol administrador. Verifica el campo role="admin" en la tabla profiles de Supabase.'
        );
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setLoginBusy(false);
    }
  };

  if (!authSession || authSession.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-[#18181B]/10 rounded-xl p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#18181B] text-[#C9A962] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#9A7B36] font-semibold">
                Acceso Súper Usuario
              </p>
              <h1 className="font-serif text-2xl font-semibold text-[#18181B]">
                Panel Administrativo Yunzan
              </h1>
            </div>
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4">
            {loginError && (
              <p className="p-3 rounded bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
                {loginError}
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Correo de administrador
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7F2] border border-[#18181B]/20 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7F2] border border-[#18181B]/20 rounded-md"
              />
            </div>

            {isLocalSetupMode && (
              <p className="p-3 rounded bg-[#FAF7F2] border border-[#C9A962]/50 text-xs text-[#18181B]/80">
                Configuración inicial de Vista Previa Local: define tu contraseña de administrador
                para <strong>vectorgestor@gmail.com</strong> (se guarda cifrada en este navegador).
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-3 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] transition-colors cursor-pointer"
            >
              {loginBusy
                ? 'Verificando...'
                : isLocalSetupMode
                ? 'Activar Administrador y Entrar'
                : isSupabaseReady
                ? 'Ingresar con Supabase Auth'
                : 'Ingresar al Panel Admin'}
            </button>
          </form>

          {!isSupabaseReady && (
            <div className="pt-4 border-t border-[#18181B]/10 space-y-2.5">
              <p className="text-xs text-[#18181B]/65">
                Entorno en <strong>Vista Previa Local</strong> (sin variables Supabase conectadas).
                También puedes entrar directamente para probar todas las funciones:
              </p>
              <button
                type="button"
                onClick={() => loginDemoSession('admin')}
                className="w-full py-2.5 px-4 rounded-md border border-[#C9A962] bg-[#FAF7F2] text-[#18181B] text-xs font-semibold hover:bg-[#F3EDE2] cursor-pointer"
              >
                Acceso Rápido Vista Previa Local
              </button>
            </div>
          )}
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

  const handleUploadProductImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setProdMsg('Comprimiendo imágenes a WebP (máx. 800px)...');
    try {
      const uploaded: string[] = [];
      let totalOrig = 0;
      let totalComp = 0;
      for (const file of Array.from(files)) {
        const res = await uploadWebPImage(file, 'product-images', 'products');
        uploaded.push(res.pathOrUrl);
        totalOrig += res.compressed.originalBytes;
        totalComp += res.compressed.compressedBytes;
      }
      setProdForm((prev) => ({ ...prev, images: [...prev.images, ...uploaded] }));
      setProdMsg(
        `${uploaded.length} imagen(es) WebP optimizadas (${formatBytes(totalOrig)} → ${formatBytes(
          totalComp
        )}).`
      );
    } catch (err) {
      setProdMsg(err instanceof Error ? err.message : 'Error subiendo imagen.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug =
      prodForm.slug.trim() ||
      prodForm.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    await saveProduct({
      id: editingProductId,
      name: prodForm.name.trim(),
      slug,
      description: prodForm.description.trim(),
      category_slug: prodForm.category_slug,
      price: Number(prodForm.price),
      sale_price: prodForm.sale_price === '' ? null : Number(prodForm.sale_price),
      stock: Number(prodForm.stock),
      images: prodForm.images,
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
    setProdMsg('Producto guardado correctamente.');
  };

  const startEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setProdForm({
      name: p.name,
      slug: p.slug,
      description: p.description,
      category_slug: p.category_slug,
      price: p.price,
      sale_price: p.sale_price ?? '',
      stock: p.stock,
      images: p.images,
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

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCfgForm((prev) => ({
        ...prev,
        store_lat: Number(pos.coords.latitude.toFixed(6)),
        store_lng: Number(pos.coords.longitude.toFixed(6)),
      }));
    });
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

  const completedRevenue = transactions.reduce((sum, t) => sum + t.total, 0);

  const exportTransactionsCsv = () => {
    const csvCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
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
      csvCell(t.transaction_ref),
      csvCell(t.order_code),
      csvCell(t.partner_code),
      csvCell(t.order_source),
      csvCell(t.customer_name),
      csvCell(t.customer_phone),
      csvCell(t.items.map((i) => `${i.quantity}x ${i.name}`).join(' | ')),
      csvCell(t.subtotal.toFixed(2)),
      csvCell(t.shipping_cost.toFixed(2)),
      csvCell(t.total.toFixed(2)),
      csvCell(t.completed_at),
    ]);
    const csvContent = [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#18181B]/10">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#9A7B36] font-semibold">
            Consola Súper Usuario
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#18181B]">
            Administración · {settings.store_name}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {isSupabaseReady && (
            <button
              type="button"
              onClick={seedDemoCatalogToSupabase}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#C9A962] text-xs font-medium text-[#18181B] hover:bg-[#F3EDE2] cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#9A7B36]" />
              Cargar 12 Productos Demo
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-medium hover:bg-[#27272A] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#C9A962]" />
            Salir
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'productos', label: 'Productos', icon: <Package className="w-4 h-4" /> },
            {
              id: 'catalogos',
              label: 'Categorías y Banners',
              icon: <ImageIcon className="w-4 h-4" />,
            },
            { id: 'pedidos', label: 'Pedidos', icon: <ShoppingBag className="w-4 h-4" /> },
            {
              id: 'transacciones',
              label: 'Transacciones',
              icon: <Receipt className="w-4 h-4" />,
            },
            { id: 'crm', label: 'CRM y KYC', icon: <Users className="w-4 h-4" /> },
            { id: 'config', label: 'Configuración', icon: <Settings className="w-4 h-4" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              if (item.id === 'config') setCfgForm(settings);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#18181B] text-[#FAF7F2]'
                : 'bg-white border border-[#18181B]/10 text-[#18181B]/75 hover:bg-[#F3EDE2]'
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Ventas Totales</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#18181B] mt-1">
                {formatMoney(totalSales, settings.currency_symbol)}
              </p>
            </div>
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Pedidos del Día</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#18181B] mt-1">
                {ordersToday}
              </p>
            </div>
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Productos con Poco Stock</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#9A7B36] mt-1">
                {lowStockProducts.length}
              </p>
            </div>
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Verificaciones KYC Pendientes</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#B91C1C] mt-1">
                {pendingKycCount}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#18181B]/10 rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-5 h-5 text-[#9A7B36]" />
              <h2 className="font-serif text-xl font-semibold">Alertas de Inventario Bajo (≤ 5)</h2>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="text-sm text-[#18181B]/65">Todo el inventario tiene stock saludable.</p>
            ) : (
              <div className="divide-y divide-[#18181B]/10">
                {lowStockProducts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <span className="font-medium text-[#18181B]">{p.name}</span>
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs font-semibold text-[#B91C1C] tabular-nums">
                        {p.stock} uds.
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditProduct(p)}
                        className="text-xs font-medium text-[#9A7B36] hover:underline cursor-pointer"
                      >
                        Reponer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTOS CRUD */}
      {tab === 'productos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create / Edit Form */}
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 bg-white border border-[#18181B]/10 rounded-lg p-6 space-y-4"
          >
            <h2 className="font-serif text-xl font-semibold">
              {editingProductId ? 'Editar Producto' : 'Nuevo Producto'}
            </h2>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Categoría
                </label>
                <select
                  value={prodForm.category_slug}
                  onChange={(e) => setProdForm({ ...prodForm, category_slug: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Stock</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={prodForm.stock}
                  onChange={(e) => setProdForm({ ...prodForm, stock: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Precio ({settings.currency_symbol}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={prodForm.price}
                  onChange={(e) => setProdForm({ ...prodForm, price: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Precio Oferta (opcional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={prodForm.sale_price}
                  onChange={(e) => setProdForm({ ...prodForm, sale_price: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Descripción
              </label>
              <textarea
                rows={3}
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Colores (coma)
                </label>
                <input
                  type="text"
                  value={prodForm.colorsText}
                  onChange={(e) => setProdForm({ ...prodForm, colorsText: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Tamaños (coma)
                </label>
                <input
                  type="text"
                  value={prodForm.sizesText}
                  onChange={(e) => setProdForm({ ...prodForm, sizesText: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
            </div>

            {/* WebP Multi-Image Uploader */}
            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Imágenes (compresión WebP máx. 800px en el navegador)
              </label>
              <label className="flex items-center justify-center gap-2 border border-dashed border-[#18181B]/25 rounded-md p-3 text-xs font-medium cursor-pointer hover:border-[#C9A962] bg-[#FAF7F2]">
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadProductImages(e.target.files)}
                />
                <Upload className="w-4 h-4 text-[#9A7B36]" />
                <span>Subir una o varias fotos (WebP automático)</span>
              </label>

              {prodForm.images.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {prodForm.images.map((img, i) => (
                    <div key={i} className="relative w-14 h-14 rounded overflow-hidden border">
                      <img
                        src={sanitizeUrl(img)}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setProdForm((prev) => ({
                            ...prev,
                            images: prev.images.filter((_, idx) => idx !== i),
                          }))
                        }
                        className="absolute top-0 right-0 bg-black/70 text-white text-[10px] px-1 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {prodMsg && <p className="text-xs text-emerald-700 mt-1.5">{prodMsg}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.featured}
                  onChange={(e) => setProdForm({ ...prodForm, featured: e.target.checked })}
                />
                Destacado
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.best_seller}
                  onChange={(e) => setProdForm({ ...prodForm, best_seller: e.target.checked })}
                />
                Más vendido
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.flash_deal}
                  onChange={(e) => setProdForm({ ...prodForm, flash_deal: e.target.checked })}
                />
                Oferta relámpago
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.active}
                  onChange={(e) => setProdForm({ ...prodForm, active: e.target.checked })}
                />
                Activo en tienda
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold hover:bg-[#9A7B36] cursor-pointer"
              >
                {editingProductId ? 'Actualizar Producto' : 'Crear Producto'}
              </button>
              {editingProductId && (
                <button
                  type="button"
                  onClick={() => setEditingProductId(undefined)}
                  className="px-4 py-2.5 rounded-md border border-[#18181B]/20 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          {/* Product List */}
          <div className="lg:col-span-7 bg-white border border-[#18181B]/10 rounded-lg overflow-hidden">
            <div className="divide-y divide-[#18181B]/10">
              {products.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {p.images[0] && (
                      <img
                        src={sanitizeUrl(p.images[0])}
                        alt={p.name}
                        className="w-12 h-12 rounded object-cover bg-[#F3EDE2] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">{p.name}</p>
                      <p className="text-xs text-[#18181B]/60 tabular-nums">
                        {formatMoney(p.sale_price ?? p.price, settings.currency_symbol)} · Stock:{' '}
                        {p.stock} · {p.active ? 'Activo' : 'Oculto'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditProduct(p)}
                      aria-label={`Editar ${p.name}`}
                      className="p-2 rounded hover:bg-[#F3EDE2] text-[#18181B] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteProduct(p.id)}
                      aria-label={`Eliminar ${p.name}`}
                      className="p-2 rounded hover:bg-red-50 text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIAS Y BANNERS */}
      {tab === 'catalogos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Categories */}
          <div className="bg-white border border-[#18181B]/10 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold">Categorías</h2>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Nombre categoría"
                value={catForm.name}
                onChange={(e) =>
                  setCatForm({
                    ...catForm,
                    name: e.target.value,
                    slug: e.target.value
                      .toLowerCase()
                      .normalize('NFD')
                      .replace(/[\u0300-\u036f]/g, '')
                      .replace(/[^a-z0-9]+/g, '-'),
                  })
                }
                className="flex-1 px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!catForm.name.trim()) return;
                  await saveCategory(catForm);
                  setCatForm({ name: '', slug: '', icon: 'Sparkles', sort_order: 1, active: true });
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Agregar
              </button>
            </div>

            <div className="divide-y divide-[#18181B]/10">
              {categories.map((cat) => (
                <div key={cat.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span>
                    {cat.name} <span className="text-xs text-[#18181B]/50">({cat.slug})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteCategory(cat.id)}
                    className="p-1.5 text-[#B91C1C] hover:bg-red-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Banners */}
          <div className="bg-white border border-[#18181B]/10 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold">Banners Rotativos</h2>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Título del banner"
                value={banForm.title}
                onChange={(e) => setBanForm({ ...banForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
              <input
                type="text"
                placeholder="Subtítulo"
                value={banForm.subtitle}
                onChange={(e) => setBanForm({ ...banForm, subtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
              <label className="flex items-center justify-center gap-2 border border-dashed border-[#18181B]/25 rounded-md p-2.5 text-xs cursor-pointer bg-[#FAF7F2]">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const res = await uploadWebPImage(file, 'product-images', 'banners');
                    setBanForm((prev) => ({ ...prev, image_url: res.pathOrUrl }));
                  }}
                />
                <Upload className="w-4 h-4 text-[#9A7B36]" />
                <span>{banForm.image_url ? 'Imagen WebP lista' : 'Subir imagen banner WebP'}</span>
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
                className="w-full py-2.5 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold cursor-pointer"
              >
                Guardar Banner
              </button>
            </div>

            <div className="divide-y divide-[#18181B]/10 pt-2">
              {banners.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{b.title}</p>
                    <p className="text-xs text-[#18181B]/55 truncate">{b.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBanner(b.id)}
                    className="p-1.5 text-[#B91C1C] hover:bg-red-50 rounded cursor-pointer shrink-0"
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
          <div className="bg-white border border-[#18181B]/10 rounded-lg p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <input
              type="search"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Buscar por código YZ, nombre o teléfono..."
              className="w-full sm:max-w-sm px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
            />
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | OrderStatus)}
              className="px-3 py-2 text-xs font-medium bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
            >
              <option value="all">Todos los estados</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            {filteredOrders.map((ord) => {
              const noteVal = draftNotes[ord.id] ?? ord.internal_notes;
              return (
                <div
                  key={ord.id}
                  className="bg-white border border-[#18181B]/10 rounded-lg p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-base font-bold text-[#18181B]">
                          {ord.order_code}
                        </span>
                        <span className="text-xs text-[#18181B]/60">
                          {new Date(ord.created_at).toLocaleString('es-VE')}
                        </span>
                        <span className="text-xs font-medium text-[#9A7B36]">
                          Socio: <span className="font-mono">{ord.partner_code || settings.partner_code}</span> ·{' '}
                          {ord.order_source || 'Web Oficial'}
                        </span>
                      </div>
                      <p className="text-sm font-medium mt-1">
                        {ord.customer_name} · {ord.customer_phone}
                      </p>
                      <p className="text-xs text-[#18181B]/65">{ord.customer_address}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-base font-bold tabular-nums mr-2">
                        {formatMoney(ord.total, settings.currency_symbol)}
                      </span>

                      <select
                        aria-label={`Estado de pedido ${ord.order_code}`}
                        value={ord.status}
                        onChange={(e) =>
                          updateOrderStatus(ord.id, e.target.value as OrderStatus, noteVal)
                        }
                        className="px-3 py-2 rounded-md border border-[#18181B]/20 bg-[#FAF7F2] text-xs font-semibold"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <a
                        href={buildCustomerWhatsAppUrl(
                          ord.customer_phone,
                          `Hola ${ord.customer_name}, te escribimos de ${settings.store_name} sobre tu pedido ${ord.order_code} (estado: ${ord.status}).`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Escribir al cliente por WhatsApp
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-[#18181B]/10">
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) => setDraftNotes({ ...draftNotes, [ord.id]: e.target.value })}
                      placeholder="Notas internas del pedido (guía de envío, repartidor, etc.)"
                      className="flex-1 px-3 py-1.5 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, ord.status, noteVal)}
                      className="px-3.5 py-1.5 rounded bg-[#18181B] text-[#FAF7F2] text-xs font-medium cursor-pointer"
                    >
                      Guardar Nota
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4B: HISTORIAL DE TRANSACCIONES COMPLETADAS */}
      {tab === 'transacciones' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Transacciones Completadas</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#18181B] mt-1">
                {transactions.length}
              </p>
            </div>
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Ingresos Completados</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-emerald-700 mt-1">
                {formatMoney(completedRevenue, settings.currency_symbol)}
              </p>
            </div>
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5">
              <p className="text-xs text-[#18181B]/60">Código de Socio Activo</p>
              <p className="font-mono text-xl font-bold text-[#9A7B36] mt-1">
                {settings.partner_code}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#18181B]/10 rounded-lg p-4 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
            <input
              type="search"
              value={txnSearch}
              onChange={(e) => setTxnSearch(e.target.value)}
              placeholder="Buscar por TXN, código YZ, cliente o socio..."
              className="w-full sm:max-w-sm px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
            />
            <button
              type="button"
              onClick={exportTransactionsCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold hover:bg-[#9A7B36] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Exportar Historial CSV
            </button>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-[#18181B]/25 mx-auto" />
              <p className="text-sm text-[#18181B]/65">
                No hay transacciones completadas registradas con ese criterio. Cuando marques un pedido como{' '}
                <strong>Entregado</strong> se registrará aquí automáticamente.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#18181B]/10 rounded-lg divide-y divide-[#18181B]/10">
              {filteredTransactions.map((txn) => (
                <div
                  key={txn.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm font-bold text-[#18181B]">
                        {txn.transaction_ref}
                      </span>
                      <span className="font-mono text-xs text-[#18181B]/65">
                        Pedido {txn.order_code}
                      </span>
                      <span className="text-xs font-medium text-[#9A7B36]">
                        Socio: <span className="font-mono">{txn.partner_code}</span> · {txn.order_source}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#18181B]">
                      {txn.customer_name} · {txn.customer_phone}
                    </p>
                    <p className="text-xs text-[#18181B]/65 truncate">
                      {txn.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0 space-y-0.5">
                    <p className="font-mono text-lg font-bold tabular-nums text-emerald-700">
                      {formatMoney(txn.total, settings.currency_symbol)}
                    </p>
                    <p className="text-xs text-[#18181B]/55">
                      Completada: {new Date(txn.completed_at).toLocaleString('es-VE')}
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
            await saveSettings(cfgForm);
            setCfgSaved('Configuración guardada y aplicada en toda la tienda.');
          }}
          className="bg-white border border-[#18181B]/10 rounded-lg p-6 sm:p-8 space-y-6 max-w-4xl"
        >
          <h2 className="font-serif text-2xl font-semibold">Configuración General de la Tienda</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Nombre de la tienda
              </label>
              <input
                type="text"
                value={cfgForm.store_name}
                onChange={(e) => setCfgForm({ ...cfgForm, store_name: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                WhatsApp de la tienda (código país + número)
              </label>
              <input
                type="text"
                value={cfgForm.whatsapp_number}
                onChange={(e) => setCfgForm({ ...cfgForm, whatsapp_number: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Código de Socio (Referencia de órdenes web)
              </label>
              <input
                type="text"
                value={cfgForm.partner_code}
                onChange={(e) => setCfgForm({ ...cfgForm, partner_code: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Moneda</label>
              <input
                type="text"
                value={cfgForm.currency_symbol}
                onChange={(e) => setCfgForm({ ...cfgForm, currency_symbol: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Logo (URL o subir WebP)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cfgForm.logo_url}
                  onChange={(e) => setCfgForm({ ...cfgForm, logo_url: e.target.value })}
                  className="flex-1 px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
                <label className="px-3 py-2 rounded-md border border-[#18181B]/20 text-xs font-medium cursor-pointer hover:bg-[#F3EDE2]">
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
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Costo de envío ({cfgForm.currency_symbol})
              </label>
              <input
                type="number"
                step="0.5"
                value={cfgForm.shipping_cost}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, shipping_cost: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Umbral envío gratis ({cfgForm.currency_symbol})
              </label>
              <input
                type="number"
                step="1"
                value={cfgForm.free_shipping_threshold}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, free_shipping_threshold: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>
          </div>

          {/* Store Location Google Maps HQ */}
          <div className="pt-5 border-t border-[#18181B]/10 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#9A7B36]" />
                <h3 className="font-serif text-lg font-semibold">
                  Sede de la Tienda en Google Maps
                </h3>
              </div>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                className="px-3 py-1.5 rounded border border-[#C9A962] text-xs font-medium text-[#18181B] hover:bg-[#F3EDE2] cursor-pointer"
              >
                Usar mi GPS actual
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Dirección física visible
              </label>
              <input
                type="text"
                value={cfgForm.store_address}
                onChange={(e) => setCfgForm({ ...cfgForm, store_address: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Latitud</label>
                <input
                  type="number"
                  step="0.000001"
                  value={cfgForm.store_lat}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, store_lat: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Longitud</label>
                <input
                  type="number"
                  step="0.000001"
                  value={cfgForm.store_lng}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, store_lng: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Horario</label>
                <input
                  type="text"
                  value={cfgForm.store_hours}
                  onChange={(e) => setCfgForm({ ...cfgForm, store_hours: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>
            </div>
          </div>

          {cfgSaved && <p className="text-xs font-medium text-emerald-700">{cfgSaved}</p>}

          <button
            type="submit"
            className="px-6 py-3 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] cursor-pointer"
          >
            Guardar Configuración
          </button>
        </form>
      )}
    </div>
  );
};
