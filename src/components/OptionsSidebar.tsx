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
import { useI18n } from '../context/I18nContext';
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
import { LanguageSelector } from './LanguageSelector';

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
  const { t, trCategory, trProductName, trSocialLabel } = useI18n();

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
    <form
      onSubmit={handleSave}
      className="flex flex-col h-full min-h-0 bg-[#0B090E]/80 backdrop-blur-2xl text-white"
    >
      {/* Header */}
      <div className="px-4 py-4 border-b border-white/15 bg-black/40 flex items-start justify-between gap-3 shrink-0">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F3D37A]">
            {t.sidebar.eyebrow}
          </p>
          <h2 className="font-serif text-xl font-semibold text-white leading-tight mt-0.5">
            {t.sidebar.title}
          </h2>
        </div>

        {isPinnedDesktop ? (
          <button
            type="button"
            onClick={() => saveUserOptions({ sidebarPinned: false })}
            aria-label={t.sidebar.unpinAria}
            title={t.sidebar.unpinAria}
            className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <PinOff className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.sidebar.closeAria}
            className="p-2 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Options Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* 0. Idioma de la plataforma (exclusivo de este navegador) */}
        <section className="space-y-2 pb-4 border-b border-white/12">
          <label className="block text-xs font-semibold text-white/90">
            {t.sidebar.languageTitle}
          </label>
          <LanguageSelector variant="full" />
        </section>

        {/* 1. Moneda Principal */}
        <section className="space-y-2">
          <label className="block text-xs font-semibold text-white/90">
            {t.sidebar.currencyTitle}
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'USD', label: t.sidebar.currencyUsd },
                { id: 'VES_BCV', label: t.sidebar.currencyBcv },
                { id: 'USDT_BINANCE', label: t.sidebar.currencyUsdt },
              ] as { id: DisplayCurrency; label: string }[]
            ).map((opt) => {
              const active = draft.displayCurrency === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, displayCurrency: opt.id }))}
                  className={`px-2 py-2.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'crystal-crimson text-white border-[#D4AF37]'
                      : 'bg-white/10 text-white/80 border-white/15 hover:border-[#D4AF37]/50'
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
            className="block text-xs font-semibold text-white/90"
          >
            {t.sidebar.defaultCategoryLabel}
          </label>
          <select
            id="sidebar-default-category"
            value={draft.defaultCategory}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, defaultCategory: e.target.value }))
            }
            className="crystal-input w-full px-3 py-2.5 text-xs font-medium rounded-lg"
          >
            <option value="all">{t.sidebar.allCategories}</option>
            {activeCategories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {trCategory(cat)}
              </option>
            ))}
          </select>
        </section>

        {/* 3. Vista del Catálogo */}
        <section className="space-y-2">
          <span className="block text-xs font-semibold text-white/90">
            {t.sidebar.catalogLayoutLabel}
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'grouped', label: t.sidebar.viewGrouped, icon: Layers },
                { id: 'grid', label: t.sidebar.viewGrid, icon: LayoutGrid },
              ] as { id: CatalogViewMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map(({ id, label, icon: Icon }) => {
              const active = draft.catalogView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, catalogView: id }))}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'crystal-crimson text-white border-[#D4AF37]'
                      : 'bg-white/10 text-white/80 border-white/15 hover:border-[#D4AF37]/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#F3D37A]" />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Densidad */}
        <section className="space-y-2">
          <span className="block text-xs font-semibold text-white/90">
            {t.sidebar.cardSizeLabel}
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'comfortable', label: t.sidebar.densityComfortable },
                { id: 'compact', label: t.sidebar.densityCompact },
              ] as { id: GridDensity; label: string }[]
            ).map((opt) => {
              const active = draft.gridDensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, gridDensity: opt.id }))}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'crystal-crimson text-white border-[#D4AF37]'
                      : 'bg-white/10 text-white/80 border-white/15 hover:border-[#D4AF37]/50'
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
            className="block text-xs font-semibold text-white/90"
          >
            {t.sidebar.defaultSortLabel}
          </label>
          <select
            id="sidebar-default-sort"
            value={draft.defaultSort}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, defaultSort: e.target.value as SortMode }))
            }
            className="crystal-input w-full px-3 py-2.5 text-xs font-medium rounded-lg"
          >
            <option value="recientes">{t.sidebar.sortRecent}</option>
            <option value="relevancia">{t.sidebar.sortFeatured}</option>
            <option value="mas-vendidos">{t.sidebar.sortBestSellers}</option>
            <option value="menor-precio">{t.sidebar.sortPriceLow}</option>
            <option value="mayor-precio">{t.sidebar.sortPriceHigh}</option>
          </select>
        </section>

        {/* 6. Pin Sidebar on Desktop (lg+) */}
        <section className="hidden lg:block">
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({ ...prev, sidebarPinned: !prev.sidebarPinned }))
            }
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-white hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Pin className="w-3.5 h-3.5 text-[#F3D37A]" />
              <span>{t.sidebar.pinDesktop}</span>
            </span>
            <span
              className={`text-[11px] font-semibold ${
                draft.sidebarPinned ? 'text-[#F3D37A]' : 'text-white/55'
              }`}
            >
              {draft.sidebarPinned ? t.sidebar.pinned : t.sidebar.unpinned}
            </span>
          </button>
        </section>

        {/* 7. Modo Offline */}
        <section className="crystal-card p-3 rounded-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {effectiveOffline ? (
                <WifiOff className="w-4 h-4 text-[#F3D37A] shrink-0" />
              ) : (
                <Wifi className="w-4 h-4 text-[#F3D37A] shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">{t.sidebar.offlineTitle}</p>
                <p className="text-[11px] text-white/60">
                  {!isOnline
                    ? t.sidebar.offlineNoNetwork
                    : offlineModeEnabled
                    ? t.sidebar.offlineManual
                    : t.sidebar.offlineAuto}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void toggleOfflineMode(!offlineModeEnabled)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                offlineModeEnabled
                  ? 'crystal-gold'
                  : 'bg-white/10 text-white border border-white/20 hover:border-[#D4AF37]'
              }`}
            >
              {offlineModeEnabled ? t.sidebar.deactivate : t.sidebar.activate}
            </button>
          </div>

          {pendingSyncCount > 0 && isOnline && !effectiveOffline && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void syncPendingChanges()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 border border-[#D4AF37]/40 text-white text-xs font-semibold hover:bg-white/15 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#F3D37A] ${isSyncing ? 'animate-spin' : ''}`} />
              <span>
                {isSyncing
                  ? t.sidebar.syncing
                  : `${t.sidebar.syncPendingPrefix} (${pendingSyncCount})`}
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
            <section className="pt-2 border-t border-white/12 space-y-2">
              <span className="block text-xs font-semibold text-white/90">
                {t.sidebar.followUsTitle}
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
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.07] border border-white/15 hover:border-[#D4AF37] text-xs transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <SocialPlatformIcon
                          platform={soc.platform}
                          className="w-3.5 h-3.5 text-[#F3D37A] shrink-0"
                        />
                        <span className="font-medium text-white truncate">
                          {trSocialLabel(soc.platform, soc.label)}
                        </span>
                        {soc.handle && (
                          <span className="text-[11px] text-white/55 truncate">
                            {soc.handle}
                          </span>
                        )}
                      </span>
                      <ExternalLink className="w-3 h-3 text-white/45 shrink-0" />
                    </a>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {/* 8. Artículos Guardados */}
        <section className="pt-2 border-t border-white/12 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/90">
              <Heart className="w-3.5 h-3.5 text-[#F3D37A] fill-[#F3D37A]" />
              <span>{t.sidebar.savedItemsTitle}</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-white/60">
              {savedProducts.length}
            </span>
          </div>

          {savedProducts.length === 0 ? (
            <p className="text-xs text-white/65 bg-white/[0.06] border border-white/12 rounded-lg p-3 leading-relaxed">
              {t.sidebar.savedEmptyHint}
            </p>
          ) : (
            <ul className="space-y-2">
              {savedProducts.map((prod) => {
                const thumb = sanitizeUrl(prod.images[0] || '');
                const prodName = trProductName(prod);
                return (
                  <li
                    key={prod.id}
                    className="crystal-card flex items-center gap-2.5 p-2 rounded-xl"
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
                          alt={prodName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover shrink-0 bg-black/40"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-black/40 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {prodName}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[#F3D37A] mt-0.5 truncate">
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
                        aria-label={`${t.sidebar.addToCartTitle}: ${prodName}`}
                        title={t.sidebar.addToCartTitle}
                        className="crystal-crimson p-1.5 rounded-lg text-white disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSavedProduct(prod.id)}
                        aria-label={`${t.sidebar.removeSavedTitle}: ${prodName}`}
                        title={t.sidebar.removeSavedTitle}
                        className="p-1.5 rounded-lg text-white/60 hover:text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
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
      <div className="px-4 py-3.5 border-t border-white/15 bg-black/45 space-y-2 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        {savedFeedback && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-200 bg-emerald-950/60 border border-emerald-500/40 rounded-lg px-3 py-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{t.sidebar.savedToast}</span>
          </p>
        )}

        <button
          type="submit"
          className="crystal-crimson w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-xs font-semibold transition-all cursor-pointer"
        >
          <Save className="w-3.5 h-3.5 text-[#F3D37A]" />
          <span>{hasUnsavedChanges ? t.sidebar.saveBtn : t.sidebar.savedBtn}</span>
        </button>

        <button
          type="button"
          onClick={handleReset}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/20 bg-white/[0.06] text-xs font-medium text-white/80 hover:bg-white/12 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.sidebar.resetBtn}</span>
        </button>
      </div>
    </form>
  );
};

export const OptionsSidebar: React.FC = () => {
  const { sidebarOpen, setSidebarOpen, savedOptions } = useStore();
  const { t } = useI18n();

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
          aria-label={t.sidebar.title}
          className="hidden lg:flex lg:flex-col lg:w-76 xl:w-80 lg:shrink-0 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] border-r border-white/15"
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
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t.sidebar.title}
            className="relative z-10 w-80 max-w-[88vw] h-full border-r border-[#D4AF37]/30 shadow-2xl flex flex-col"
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
  const { t } = useI18n();

  if (sidebarOpen || savedOptions.sidebarPinned) return null;

  return (
    <button
      type="button"
      onClick={() => setSidebarOpen(true)}
      aria-label={t.sidebar.openEdgeAria}
      className="crystal-crimson hidden lg:inline-flex fixed left-0 top-1/2 -translate-y-1/2 z-30 items-center gap-2 px-3 py-2.5 rounded-r-xl border-l-0 text-white shadow-lg text-xs font-semibold transition-all cursor-pointer"
    >
      <SlidersHorizontal className="w-3.5 h-3.5 text-[#F3D37A] shrink-0" />
      <span className="whitespace-nowrap">{t.sidebar.edgeTabLabel}</span>
    </button>
  );
};
