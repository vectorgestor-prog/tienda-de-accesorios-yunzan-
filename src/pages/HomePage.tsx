import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Crown,
  ExternalLink,
  Gem,
  Heart,
  HeartHandshake,
  LayoutGrid,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { FlashDeals } from '../components/FlashDeals';
import { HeroBanner } from '../components/HeroBanner';
import { ProductCard } from '../components/ProductCard';
import { StoreLocationMap } from '../components/StoreLocationMap';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { getProductSearchableTerms } from '../i18n/catalogTranslations';
import { Product, SortMode } from '../types';
import { normalizeSearchText } from '../utils/formatters';
import {
  getSocialPlatformMeta,
  sanitizeExternalSocialUrl,
  SocialPlatformIcon,
} from '../utils/socialLinks';

type CollectionTab = 'todos' | 'mas-vendidos' | 'nuevos' | 'guardados';

const CATEGORY_ICON_MAP: Record<string, React.ReactNode> = {
  Crown: <Crown className="w-4 h-4" />,
  Sparkles: <Sparkles className="w-4 h-4" />,
  Scissors: <Scissors className="w-4 h-4" />,
  Gem: <Gem className="w-4 h-4" />,
  HeartHandshake: <HeartHandshake className="w-4 h-4" />,
};

export const HomePage: React.FC = () => {
  const {
    products,
    categories,
    banners,
    reviews,
    settings,
    rates,
    addToCart,
    setSelectedProduct,
    savedOptions,
    setSidebarOpen,
    toggleSavedProduct,
  } = useStore();
  const {
    t,
    trCategory,
    trReview,
    trSocialLabel,
    trSocialAction,
  } = useI18n();
  const [selectedCategory, setSelectedCategory] = useState<string>(
    () => savedOptions.defaultCategory || 'all'
  );
  const [collectionTab, setCollectionTab] = useState<CollectionTab>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [sortBy, setSortBy] = useState<SortMode>(() => savedOptions.defaultSort || 'recientes');
  const prevDefaultCategoryRef = useRef(savedOptions.defaultCategory);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.active)
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  // Sincronizar categoría al guardar/restablecer opciones o si la categoría actual deja de estar activa
  useEffect(() => {
    const preferred = savedOptions.defaultCategory || 'all';
    if (prevDefaultCategoryRef.current !== preferred) {
      prevDefaultCategoryRef.current = preferred;
      if (preferred === 'all' || activeCategories.some((c) => c.slug === preferred)) {
        setSelectedCategory(preferred);
      } else {
        setSelectedCategory('all');
      }
      return;
    }

    setSelectedCategory((current) => {
      if (current === 'all' || activeCategories.some((c) => c.slug === current)) {
        return current;
      }
      return 'all';
    });
  }, [savedOptions.defaultCategory, activeCategories]);

  useEffect(() => {
    setSortBy(savedOptions.defaultSort || 'recientes');
  }, [savedOptions.defaultSort]);

  const savedSet = useMemo(
    () => new Set(savedOptions.savedProductIds),
    [savedOptions.savedProductIds]
  );

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.slug, c.name);
    return map;
  }, [categories]);

  const { activeProducts, categoryCounts } = useMemo(() => {
    const activeList: Product[] = [];
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.active) continue;
      activeList.push(p);
      counts.set(p.category_slug, (counts.get(p.category_slug) || 0) + 1);
    }
    return { activeProducts: activeList, categoryCounts: counts };
  }, [products]);

  const searchIndexById = useMemo(() => {
    const index = new Map<string, string>();
    for (const p of activeProducts) {
      const catName = categoryMap.get(p.category_slug) || p.category_slug;
      index.set(p.id, normalizeSearchText(getProductSearchableTerms(p, catName)));
    }
    return index;
  }, [activeProducts, categoryMap]);

  const normalizedQuery = useMemo(
    () => normalizeSearchText(deferredSearchQuery),
    [deferredSearchQuery]
  );

  const filteredProducts = useMemo(() => {
    const tokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
    const list = activeProducts.filter((p) => {
      if (selectedCategory !== 'all' && p.category_slug !== selectedCategory) return false;
      if (collectionTab === 'mas-vendidos' && !p.best_seller) return false;
      if (collectionTab === 'guardados' && !savedSet.has(p.id)) return false;
      if (tokens.length > 0) {
        const hay = searchIndexById.get(p.id) || '';
        for (const token of tokens) {
          if (!hay.includes(token)) return false;
        }
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'menor-precio') {
      sorted.sort((a, b) => (a.sale_price ?? a.price) - (b.sale_price ?? b.price));
    } else if (sortBy === 'mayor-precio') {
      sorted.sort((a, b) => (b.sale_price ?? b.price) - (a.sale_price ?? a.price));
    } else if (sortBy === 'mas-vendidos') {
      sorted.sort((a, b) => b.sales_count - a.sales_count);
    } else if (collectionTab === 'nuevos' || sortBy === 'recientes') {
      sorted.sort((a, b) => {
        const ca = a.created_at ? Date.parse(a.created_at) : 0;
        const cb = b.created_at ? Date.parse(b.created_at) : 0;
        const safeCa = Number.isFinite(ca) ? ca : 0;
        const safeCb = Number.isFinite(cb) ? cb : 0;
        if (safeCb !== safeCa) return safeCb - safeCa;
        const ua = a.updated_at ? Date.parse(a.updated_at) : 0;
        const ub = b.updated_at ? Date.parse(b.updated_at) : 0;
        return (Number.isFinite(ub) ? ub : 0) - (Number.isFinite(ua) ? ua : 0);
      });
    } else {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return sorted;
  }, [activeProducts, selectedCategory, collectionTab, normalizedQuery, searchIndexById, savedSet, sortBy]);

  const hasActiveFilters =
    selectedCategory !== 'all' || collectionTab !== 'todos' || Boolean(searchQuery.trim());

  const shouldGroupByCategory =
    savedOptions.catalogView === 'grouped' && !hasActiveFilters;

  const groupedByCategory = useMemo(() => {
    if (!shouldGroupByCategory) return [];

    const activeSlugs = new Set(activeCategories.map((c) => c.slug));
    const bySlug = new Map<string, Product[]>();
    const uncategorized: Product[] = [];

    for (const p of filteredProducts) {
      if (activeSlugs.has(p.category_slug)) {
        const bucket = bySlug.get(p.category_slug);
        if (bucket) {
          bucket.push(p);
        } else {
          bySlug.set(p.category_slug, [p]);
        }
      } else {
        uncategorized.push(p);
      }
    }

    const sections: { key: string; slug: string; title: string; icon?: string; items: Product[] }[] =
      [];

    for (const cat of activeCategories) {
      const items = bySlug.get(cat.slug);
      if (items && items.length > 0) {
        sections.push({
          key: cat.id,
          slug: cat.slug,
          title: trCategory(cat),
          icon: cat.icon,
          items,
        });
      }
    }

    if (uncategorized.length > 0) {
      sections.push({
        key: 'otros',
        slug: 'otros',
        title: t.home.otherItemsTitle,
        items: uncategorized,
      });
    }

    return sections;
  }, [shouldGroupByCategory, activeCategories, filteredProducts, trCategory, t.home.otherItemsTitle]);

  const activeSocials = useMemo(
    () =>
      (settings.social_links || []).filter(
        (s) => s.active && sanitizeExternalSocialUrl(s.url).url
      ),
    [settings.social_links]
  );

  const effectiveBcvRate = rates.bcv_rate || settings.bcv_rate;
  const effectiveBinanceRate = rates.binance_usdt_rate || settings.binance_usdt_rate;
  const isCompactGrid = savedOptions.gridDensity === 'compact';
  const gridClassName = isCompactGrid
    ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6';

  const handleBannerAction = useCallback((ctaLink: string) => {
    if (ctaLink === '#ofertas') {
      document.getElementById('ofertas')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (ctaLink === '#extensiones') {
      setSelectedCategory('extensiones-cabello');
    }
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const clearAllFilters = useCallback(() => {
    setSelectedCategory('all');
    setCollectionTab('todos');
    setSearchQuery('');
  }, []);

  return (
    <div>
      {/* 1. Rotating Editorial Hero Banner */}
      <HeroBanner
        banners={banners}
        tagline={settings.tagline}
        onActionClick={handleBannerAction}
      />

      {/* 2. Category Bar with Icons & Counts */}
      <section
        aria-label={t.home.categoriesAria}
        data-analytics-action="category"
        className="bg-black/40 backdrop-blur-xl border-b border-white/15"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-2.5 overflow-x-auto snap-x">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`snap-start inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
              selectedCategory === 'all'
                ? 'crystal-crimson text-white border-[#D4AF37]'
                : 'bg-white/[0.08] text-white/85 border-white/15 hover:bg-white/[0.14] hover:border-[#D4AF37]/50'
            }`}
          >
            <LayoutGrid className="w-4 h-4 text-[#F3D37A]" />
            <span>{t.home.allPieces}</span>
            <span className="font-mono tabular-nums text-[11px] text-[#F3D37A]/85">
              ({activeProducts.length})
            </span>
          </button>

          {activeCategories.map((cat) => {
            const count = categoryCounts.get(cat.slug) || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.slug);
                  document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`snap-start inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                  selectedCategory === cat.slug
                    ? 'crystal-crimson text-white border-[#D4AF37]'
                    : 'bg-white/[0.08] text-white/85 border-white/15 hover:bg-white/[0.14] hover:border-[#D4AF37]/50'
                }`}
              >
                <span className="text-[#F3D37A]">
                  {CATEGORY_ICON_MAP[cat.icon] || <Sparkles className="w-4 h-4" />}
                </span>
                <span>{trCategory(cat)}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    selectedCategory === cat.slug ? 'text-[#F3D37A]' : 'text-white/50'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Flash Deals with Isolated Countdown */}
      <FlashDeals products={products} flashSaleEnd={settings.flash_sale_end} />

      {/* 4. Main Catalog Grouped by Category */}
      <section id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/15">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
              {t.home.curationEyebrow}
            </p>
            <h2 className="font-serif text-3xl font-semibold text-white mt-1 text-balance">
              {selectedCategory === 'all'
                ? t.home.catalogDefaultTitle
                : trCategory({
                    slug: selectedCategory,
                    name: categoryMap.get(selectedCategory) || t.home.catalogCategoryFallback,
                  })}
            </h2>
            <p className="text-xs text-white/65 mt-1 tabular-nums">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? t.home.articleSingular : t.home.articlePlural}
            </p>
          </div>

          {/* Collection Tabs */}
          <div
            data-analytics-action="search"
            className="inline-flex items-center gap-1 p-1 bg-white/[0.07] backdrop-blur-xl border border-white/15 rounded-xl self-start overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'todos', label: t.home.tabAll },
                { id: 'mas-vendidos', label: t.home.tabBestSellers },
                { id: 'nuevos', label: t.home.tabNew },
                {
                  id: 'guardados',
                  label:
                    savedSet.size > 0
                      ? `${t.home.tabSaved} (${savedSet.size})`
                      : t.home.tabSaved,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCollectionTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  collectionTab === tab.id
                    ? 'crystal-crimson text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.id === 'guardados' && (
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      collectionTab === 'guardados' || savedSet.size > 0
                        ? 'text-[#F3D37A]'
                        : ''
                    }`}
                  />
                )}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Search, Sort & Options Sidebar Trigger Toolbar */}
        <div className="mt-6 crystal-panel rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-white/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.home.searchPlaceholder}
                aria-label={t.home.searchAria}
                className="crystal-input w-full pl-9 pr-9 py-2 text-sm rounded-lg"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.home.clearSearchAria}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-white/60 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="md:col-span-4 flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-[#F3D37A] shrink-0" />
              <select
                aria-label={t.home.sortAria}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="crystal-input w-full py-2 px-3 text-xs font-medium rounded-lg"
              >
                <option value="recientes">{t.home.sortRecent}</option>
                <option value="relevancia">{t.home.sortFeatured}</option>
                <option value="mas-vendidos">{t.home.sortBestSellers}</option>
                <option value="menor-precio">{t.home.sortPriceLow}</option>
                <option value="mayor-precio">{t.home.sortPriceHigh}</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 hover:border-[#D4AF37] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#F3D37A] shrink-0" />
                <span>{t.home.optionsButton}</span>
              </button>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-white/75 tabular-nums">
                {t.home.activeFilterLabel}{' '}
                <strong className="text-white">{filteredProducts.length}</strong>{' '}
                {filteredProducts.length === 1 ? t.home.resultSingular : t.home.resultPlural}
                {selectedCategory !== 'all' && (
                  <span className="text-[#F3D37A]">
                    {' '}
                    ·{' '}
                    {trCategory({
                      slug: selectedCategory,
                      name: categoryMap.get(selectedCategory) || selectedCategory,
                    })}
                  </span>
                )}
                {collectionTab !== 'todos' && (
                  <span className="text-[#F3D37A]">
                    {' '}
                    ·{' '}
                    {collectionTab === 'mas-vendidos'
                      ? t.home.tabBestSellers
                      : collectionTab === 'nuevos'
                      ? t.home.tabNew
                      : t.home.tabSaved}
                  </span>
                )}
                {searchQuery.trim() && (
                  <span className="text-white/90"> · “{searchQuery.trim()}”</span>
                )}
              </p>

              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#F3D37A] hover:underline whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t.home.clearFilters}</span>
              </button>
            </div>
          )}
        </div>

        {/* Product Display */}
        {filteredProducts.length === 0 ? (
          <div className="mt-10 crystal-panel rounded-2xl p-12 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-[#F3D37A] mx-auto" />
            <p className="font-serif text-2xl text-white">
              {collectionTab === 'guardados'
                ? t.home.emptySavedTitle
                : t.home.emptyFilterTitle}
            </p>
            <p className="text-sm text-white/70 max-w-md mx-auto">
              {collectionTab === 'guardados'
                ? t.home.emptySavedDesc
                : t.home.emptyFilterDesc}
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="crystal-crimson mt-2 px-5 py-2.5 rounded-lg text-white text-xs font-semibold cursor-pointer"
            >
              {t.home.viewAllCatalog}
            </button>
          </div>
        ) : shouldGroupByCategory ? (
          <div className="mt-8 space-y-12">
            {groupedByCategory.map((group) => (
              <div key={group.key} className="space-y-5">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/15">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="crystal-panel w-8 h-8 rounded-lg flex items-center justify-center text-[#F3D37A] shrink-0">
                      {(group.icon && CATEGORY_ICON_MAP[group.icon]) || (
                        <Sparkles className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-serif text-2xl font-semibold text-white truncate">
                        {group.title}
                      </h3>
                    </div>
                    <span className="text-xs text-[#F3D37A]/80 font-mono tabular-nums shrink-0">
                      ({group.items.length})
                    </span>
                  </div>

                  {group.slug !== 'otros' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(group.slug);
                        document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#F3D37A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{t.home.viewCategory}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className={gridClassName}>
                  {group.items.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      categoryName={trCategory({
                        slug: product.category_slug,
                        name: categoryMap.get(product.category_slug) || product.category_slug,
                      })}
                      currencySymbol={settings.currency_symbol}
                      bcvRate={effectiveBcvRate}
                      binanceRate={effectiveBinanceRate}
                      displayCurrency={savedOptions.displayCurrency}
                      compact={isCompactGrid}
                      isSaved={savedSet.has(product.id)}
                      onToggleSave={toggleSavedProduct}
                      onAddToCart={addToCart}
                      onSelectProduct={setSelectedProduct}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={`mt-6 ${gridClassName}`}>
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryName={trCategory({
                  slug: product.category_slug,
                  name: categoryMap.get(product.category_slug) || product.category_slug,
                })}
                currencySymbol={settings.currency_symbol}
                bcvRate={effectiveBcvRate}
                binanceRate={effectiveBinanceRate}
                displayCurrency={savedOptions.displayCurrency}
                compact={isCompactGrid}
                isSaved={savedSet.has(product.id)}
                onToggleSave={toggleSavedProduct}
                onAddToCart={addToCart}
                onSelectProduct={setSelectedProduct}
              />
            ))}
          </div>
        )}
      </section>

      {/* 5. Featured Customer Reviews */}
      {reviews.length > 0 && (
        <section className="bg-black/35 backdrop-blur-xl border-y border-white/12 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
                {t.home.reviewsEyebrow}
              </p>
              <h2 className="font-serif text-3xl font-semibold text-white mt-1">
                {t.home.reviewsTitle}
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {reviews.map((rawRev) => {
                const rev = trReview(rawRev);
                return (
                  <blockquote
                    key={rev.id}
                    className="crystal-card rounded-xl p-6 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-1 text-[#F3D37A]">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-4 h-4 fill-[#F3D37A]" />
                        ))}
                      </div>
                      <p className="mt-3 text-sm text-white/85 leading-relaxed">
                        “{rev.comment}”
                      </p>
                    </div>
                    <footer className="text-xs text-white/60 pt-3 border-t border-white/12">
                      <strong className="text-white font-semibold">{rev.author_name}</strong>
                      {rev.city && <span> · {rev.city}</span>}
                    </footer>
                  </blockquote>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 6. Store Location Map (Google Maps HQ) */}
      <StoreLocationMap />

      {/* 7. Community & Social Links (only when configured by Admin) */}
      {activeSocials.length > 0 && (
        <section
          data-analytics-action="social"
          className="bg-black/30 backdrop-blur-xl border-t border-white/12 py-14"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
                  {t.home.socialEyebrow}
                </p>
                <h2 className="font-serif text-3xl font-semibold text-white mt-1">
                  {t.home.socialTitle}
                </h2>
                <p className="text-sm text-white/70 mt-1">
                  {t.home.socialDesc}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {activeSocials.map((soc) => {
                const safeHref = sanitizeExternalSocialUrl(soc.url).url;
                if (!safeHref) return null;
                const meta = getSocialPlatformMeta(soc.platform);
                return (
                  <a
                    key={soc.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="crystal-card group rounded-xl p-5 flex items-start justify-between gap-3 transition-all"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="crystal-crimson w-10 h-10 rounded-lg text-[#F3D37A] flex items-center justify-center shrink-0">
                        <SocialPlatformIcon platform={soc.platform} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-serif text-base font-semibold text-white truncate">
                          {trSocialLabel(soc.platform, soc.label)}
                        </p>
                        <p className="text-xs text-white/65 truncate mt-0.5">
                          {soc.handle || trSocialLabel(soc.platform, meta.label)}
                        </p>
                        <p className="text-[11px] font-semibold text-[#F3D37A] mt-2 inline-flex items-center gap-1">
                          <span>{trSocialAction(soc.platform, meta.actionText)}</span>
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-white/45 group-hover:text-[#F3D37A] shrink-0 mt-1 transition-colors" />
                  </a>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
