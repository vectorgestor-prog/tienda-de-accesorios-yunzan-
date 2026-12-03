import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Heart,
  LayoutGrid,
  Layers,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  CatalogViewMode,
  DisplayCurrency,
  GridDensity,
  Product,
  SortMode,
  UserSavedOptions,
} from '../types';
import { formatMoney, formatUsdt, formatVes, sanitizeUrl } from '../utils/formatters';
import { sanitizeExternalSocialUrl, SocialPlatformIcon } from '../utils/socialLinks';

function formatPriceByCurrency(
  product: Product,
  currency: DisplayCurrency,
  currencySymbol: string,
  bcvRate: number,
  binanceRate: number
): string {
  const activePrice = product.sale_price ?? product.price;
  if (currency === 'VES_BCV') {
    return formatVes(activePrice, bcvRate);
  }
  if (currency === 'USDT_BINANCE') {
    return `${formatUsdt(activePrice)} · ${formatVes(activePrice, binanceRate)}`;
  }
  return formatMoney(activePrice, currencySymbol);
}

interface SidebarBodyProps {
  isPinnedDesktop?: boolean;
  onClose: () => void;
}

const SidebarBody: React.FC<SidebarBodyProps> = ({ isPinnedDesktop = false, onClose }) => {
  const {
    products,
    categories,
    settings,
    rates,
    savedOptions,
    saveUserOptions,
    resetUserOptions,
    toggleSavedProduct,
    setSelectedProduct,
    addToCart,
    isOnline,
    offlineModeEnabled,
    effectiveOffline,
    pendingSyncCount,
    isSyncing,
    toggleOfflineMode,
    syncPendingChanges,
  } = useStore();

  const [draft, setDraft] = useState<UserSavedOptions>(savedOptions);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setDraft(savedOptions);
  }, [savedOptions]);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.active)
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const savedProducts = useMemo(() => {
    const byId = new Map<string, Product>();
    for (const p of products) {
      if (p.active) byId.set(p.id, p);
    }
    return savedOptions.savedProductIds
      .map((id) => byId.get(id))
      .filter((p): p is Product => Boolean(p));
  }, [products, savedOptions.savedProductIds]);

  const effectiveBcv = rates.bcv_rate || settings.bcv_rate;
  const effectiveBinance = rates.binance_usdt_rate || settings.binance_usdt_rate;

  const hasUnsavedChanges =
    draft.displayCurrency !== savedOptions.displayCurrency ||
    draft.defaultCategory !== savedOptions.defaultCategory ||
    draft.defaultSort !== savedOptions.defaultSort ||
    draft.catalogView !== savedOptions.catalogView ||
    draft.gridDensity !== savedOptions.gridDensity ||
    draft.sidebarPinned !== savedOptions.sidebarPinned;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveUserOptions({
      ...draft,
      savedProductIds: savedOptions.savedProductIds,
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2600);
  };

  const handleReset = () => {
    resetUserOptions();
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2600);
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col h-full min-h-0 bg-[#FAF7F2]">
      {/* Header */}
      <div className="px-4 py-4 border-b border-[#18181B]/10 bg-white flex items-start justify-between gap-3 shrink-0">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-[#9A7B36]">
            Preferencias de Tienda
          </p>
          <h2 className="font-serif text-xl font-semibold text-[#18181B] leading-tight mt-0.5">
            Opciones Guardadas
          </h2>
        </div>

        {isPinnedDesktop ? (
          <button
            type="button"
            onClick={() => saveUserOptions({ sidebarPinned: false })}
            aria-label="Desfijar barra lateral"
            title="Desfijar barra lateral"
            className="p-2 rounded-md text-[#18181B]/65 hover:text-[#18181B] hover:bg-[#F3EDE2] transition-colors cursor-pointer"
          >
            <PinOff className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú de opciones"
            className="p-2 rounded-md text-[#18181B]/70 hover:text-[#18181B] hover:bg-[#F3EDE2] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Options Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* 1. Moneda Principal */}
        <section className="space-y-2">
          <label className="block text-xs font-semibold text-[#18181B]">
            Moneda principal en catálogo
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'USD', label: '$ USD' },
                { id: 'VES_BCV', label: 'Bs. BCV' },
                { id: 'USDT_BINANCE', label: 'USDT' },
              ] as { id: DisplayCurrency; label: string }[]
            ).map((opt) => {
              const active = draft.displayCurrency === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, displayCurrency: opt.id }))}
                  className={`px-2 py-2.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-[#FAF7F2] border-[#18181B]'
                      : 'bg-white text-[#18181B]/80 border-[#18181B]/15 hover:bg-[#F3EDE2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Categoría Inicial */}
        <section className="space-y-1.5">
          <label
            htmlFor="sidebar-default-category"
            className="block text-xs font-semibold text-[#18181B]"
          >
            Categoría predeterminada
          </label>
          <select
            id="sidebar-default-category"
            value={draft.defaultCategory}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, defaultCategory: e.target.value }))
            }
            className="w-full px-3 py-2.5 text-xs font-medium bg-white border border-[#18181B]/15 rounded-md text-[#18181B] focus:outline-none focus:border-[#9A7B36]"
          >
            <option value="all">Todas las categorías</option>
            {activeCategories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </section>

        {/* 3. Vista del Catálogo */}
        <section className="space-y-2">
          <span className="block text-xs font-semibold text-[#18181B]">
            Diseño del catálogo
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'grouped', label: 'Por categoría', icon: Layers },
                { id: 'grid', label: 'Cuadrícula', icon: LayoutGrid },
              ] as { id: CatalogViewMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map(({ id, label, icon: Icon }) => {
              const active = draft.catalogView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, catalogView: id }))}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-[#FAF7F2] border-[#18181B]'
                      : 'bg-white text-[#18181B]/80 border-[#18181B]/15 hover:bg-[#F3EDE2]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#C9A962]" />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Densidad */}
        <section className="space-y-2">
          <span className="block text-xs font-semibold text-[#18181B]">
            Tamaño de tarjetas
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'comfortable', label: 'Cómoda' },
                { id: 'compact', label: 'Compacta' },
              ] as { id: GridDensity; label: string }[]
            ).map((opt) => {
              const active = draft.gridDensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, gridDensity: opt.id }))}
                  className={`px-3 py-2 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-[#FAF7F2] border-[#18181B]'
                      : 'bg-white text-[#18181B]/80 border-[#18181B]/15 hover:bg-[#F3EDE2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Orden Automático */}
        <section className="space-y-1.5">
          <label
            htmlFor="sidebar-default-sort"
            className="block text-xs font-semibold text-[#18181B]"
          >
            Orden automático de artículos
          </label>
          <select
            id="sidebar-default-sort"
            value={draft.defaultSort}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, defaultSort: e.target.value as SortMode }))
            }
            className="w-full px-3 py-2.5 text-xs font-medium bg-white border border-[#18181B]/15 rounded-md text-[#18181B] focus:outline-none focus:border-[#9A7B36]"
          >
            <option value="recientes">Más recientes primero</option>
            <option value="relevancia">Destacados</option>
            <option value="mas-vendidos">Más vendidos</option>
            <option value="menor-precio">Precio: menor a mayor</option>
            <option value="mayor-precio">Precio: mayor a menor</option>
          </select>
        </section>

        {/* 6. Pin Sidebar on Desktop (lg+) */}
        <section className="hidden lg:block">
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({ ...prev, sidebarPinned: !prev.sidebarPinned }))
            }
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md bg-white border border-[#18181B]/15 text-xs font-medium text-[#18181B] hover:border-[#C9A962] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Pin className="w-3.5 h-3.5 text-[#9A7B36]" />
              <span>Fijar barra en escritorio</span>
            </span>
            <span
              className={`text-[11px] font-semibold ${
                draft.sidebarPinned ? 'text-[#9A7B36]' : 'text-[#18181B]/50'
              }`}
            >
              {draft.sidebarPinned ? 'Fija' : 'Oculta'}
            </span>
          </button>
        </section>

        {/* 7. Modo Offline */}
        <section className="p-3 rounded-lg bg-white border border-[#18181B]/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {effectiveOffline ? (
                <WifiOff className="w-4 h-4 text-[#9A7B36] shrink-0" />
              ) : (
                <Wifi className="w-4 h-4 text-[#9A7B36] shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#18181B]">Modo Offline</p>
                <p className="text-[11px] text-[#18181B]/60">
                  {!isOnline
                    ? 'Sin red, usando catálogo guardado'
                    : offlineModeEnabled
                    ? 'Activado manualmente'
                    : 'Catálogo en línea automático'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void toggleOfflineMode(!offlineModeEnabled)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                offlineModeEnabled
                  ? 'bg-[#18181B] text-[#FAF7F2]'
                  : 'bg-[#F3EDE2] text-[#18181B] hover:bg-[#e8dfcf]'
              }`}
            >
              {offlineModeEnabled ? 'Desactivar' : 'Activar'}
            </button>
          </div>

          {pendingSyncCount > 0 && isOnline && !effectiveOffline && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void syncPendingChanges()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#F3EDE2] text-[#18181B] text-xs font-semibold hover:bg-[#e8dfcf] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>
                {isSyncing
                  ? 'Sincronizando...'
                  : `Sincronizar pendientes (${pendingSyncCount})`}
              </span>
            </button>
          )}
        </section>

        {/* 7B. Redes Sociales y Comunidad */}
        {(() => {
          const activeSocials = (settings.social_links || []).filter(
            (s) => s.active && sanitizeExternalSocialUrl(s.url).url
          );
          if (activeSocials.length === 0) return null;
          return (
            <section className="pt-2 border-t border-[#18181B]/10 space-y-2">
              <span className="block text-xs font-semibold text-[#18181B]">
                Únete y síguenos
              </span>
              <div className="space-y-1.5">
                {activeSocials.map((soc) => {
                  const safeHref = sanitizeExternalSocialUrl(soc.url).url;
                  if (!safeHref) return null;
                  return (
                    <a
                      key={soc.id}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-white border border-[#18181B]/12 hover:border-[#C9A962] text-xs transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <SocialPlatformIcon
                          platform={soc.platform}
                          className="w-3.5 h-3.5 text-[#9A7B36] shrink-0"
                        />
                        <span className="font-medium text-[#18181B] truncate">{soc.label}</span>
                        {soc.handle && (
                          <span className="text-[11px] text-[#18181B]/55 truncate">
                            {soc.handle}
                          </span>
                        )}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[#18181B]/45 shrink-0" />
                    </a>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {/* 8. Artículos Guardados */}
        <section className="pt-2 border-t border-[#18181B]/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
              <Heart className="w-3.5 h-3.5 text-[#9A7B36] fill-[#C9A962]" />
              <span>Artículos guardados</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-[#18181B]/60">
              {savedProducts.length}
            </span>
          </div>

          {savedProducts.length === 0 ? (
            <p className="text-xs text-[#18181B]/60 bg-white border border-[#18181B]/10 rounded-md p-3 leading-relaxed">
              Toca el ícono de corazón en cualquier producto del catálogo para guardarlo aquí.
            </p>
          ) : (
            <ul className="space-y-2">
              {savedProducts.map((prod) => {
                const thumb = sanitizeUrl(prod.images[0] || '');
                return (
                  <li
                    key={prod.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-white border border-[#18181B]/10"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(prod);
                        if (!isPinnedDesktop) onClose();
                      }}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded object-cover shrink-0 bg-[#F3EDE2]"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded bg-[#F3EDE2] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#18181B] truncate">
                          {prod.name}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[#9A7B36] mt-0.5 truncate">
                          {formatPriceByCurrency(
                            prod,
                            draft.displayCurrency,
                            settings.currency_symbol,
                            effectiveBcv,
                            effectiveBinance
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={prod.stock <= 0}
                        onClick={() => addToCart(prod, 1)}
                        aria-label={`Agregar ${prod.name} al carrito`}
                        title="Agregar al carrito"
                        className="p-1.5 rounded bg-[#18181B] text-[#FAF7F2] hover:bg-[#9A7B36] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSavedProduct(prod.id)}
                        aria-label={`Quitar ${prod.name} de guardados`}
                        title="Quitar de guardados"
                        className="p-1.5 rounded text-[#18181B]/55 hover:text-[#B91C1C] hover:bg-[#F3EDE2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Footer Save / Reset Actions */}
      <div className="px-4 py-3.5 border-t border-[#18181B]/10 bg-white space-y-2 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        {savedFeedback && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Opciones guardadas correctamente.</span>
          </p>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold hover:bg-[#9A7B36] transition-colors cursor-pointer"
        >
          <Save className="w-3.5 h-3.5 text-[#C9A962]" />
          <span>{hasUnsavedChanges ? 'Guardar Opciones' : 'Opciones Guardadas'}</span>
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[#18181B]/15 text-xs font-medium text-[#18181B]/75 hover:bg-[#F3EDE2] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restablecer predeterminados</span>
        </button>
      </div>
    </form>
  );
};

export const OptionsSidebar: React.FC = () => {
  const { sidebarOpen, setSidebarOpen, savedOptions } = useStore();

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen, setSidebarOpen]);

  return (
    <>
      {/* Pinned Desktop Sidebar (lg+ only when pinned) */}
      {savedOptions.sidebarPinned && (
        <aside
          aria-label="Barra lateral de opciones guardadas"
          className="hidden lg:flex lg:flex-col lg:w-76 xl:w-80 lg:shrink-0 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] border-r border-[#18181B]/10 bg-[#FAF7F2]"
        >
          <SidebarBody isPinnedDesktop onClose={() => setSidebarOpen(false)} />
        </aside>
      )}

      {/* Slide-over Drawer (Mobile / Tablet / PWA / Unpinned Desktop) */}
      {sidebarOpen && (
        <div
          className={`fixed inset-0 z-50 flex ${
            savedOptions.sidebarPinned ? 'lg:hidden' : ''
          }`}
        >
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menú de opciones guardadas"
            className="relative z-10 w-80 max-w-[88vw] h-full border-r border-[#18181B]/12 shadow-2xl flex flex-col bg-[#FAF7F2]"
          >
            <SidebarBody onClose={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
};

export const SidebarEdgeTab: React.FC = () => {
  const { sidebarOpen, setSidebarOpen, savedOptions } = useStore();

  if (sidebarOpen || savedOptions.sidebarPinned) return null;

  return (
    <button
      type="button"
      onClick={() => setSidebarOpen(true)}
      aria-label="Abrir menú lateral de opciones"
      className="hidden lg:inline-flex fixed left-0 top-1/2 -translate-y-1/2 z-30 items-center gap-2 px-3 py-2.5 rounded-r-lg bg-[#18181B] text-[#FAF7F2] hover:bg-[#9A7B36] border border-l-0 border-[#C9A962]/50 shadow-lg text-xs font-medium transition-colors cursor-pointer"
    >
      <SlidersHorizontal className="w-3.5 h-3.5 text-[#C9A962] shrink-0" />
      <span className="whitespace-nowrap">Opciones</span>
    </button>
  );
};
