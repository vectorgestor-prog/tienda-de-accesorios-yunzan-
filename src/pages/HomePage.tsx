import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Crown,
  ExternalLink,
  Gem,
  HeartHandshake,
  LayoutGrid,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import { FlashDeals } from '../components/FlashDeals';
import { HeroBanner } from '../components/HeroBanner';
import { ProductCard } from '../components/ProductCard';
import { StoreLocationMap } from '../components/StoreLocationMap';
import { useStore } from '../context/StoreContext';
import { Product, SortMode } from '../types';
import {
  getSocialPlatformMeta,
  sanitizeExternalSocialUrl,
  SocialPlatformIcon,
} from '../utils/socialLinks';

type CollectionTab = 'todos' | 'mas-vendidos' | 'nuevos';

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
  const [selectedCategory, setSelectedCategory] = useState<string>(
    () => savedOptions.defaultCategory || 'all'
  );
  const [collectionTab, setCollectionTab] = useState<CollectionTab>('todos');
  const [searchQuery, setSearchQuery] = useState('');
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

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!p.active) return false;
      if (selectedCategory !== 'all' && p.category_slug !== selectedCategory) return false;
      if (collectionTab === 'mas-vendidos' && !p.best_seller) return false;
      if (query) {
        const hay = `${p.name} ${p.description} ${categoryMap.get(p.category_slug) || p.category_slug}`.toLowerCase();
        if (!hay.includes(query)) return false;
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
  }, [products, selectedCategory, collectionTab, searchQuery, sortBy, categoryMap]);

  const shouldGroupByCategory =
    savedOptions.catalogView === 'grouped' &&
    selectedCategory === 'all' &&
    collectionTab === 'todos' &&
    !searchQuery.trim();

  const groupedByCategory = useMemo(() => {
    if (!shouldGroupByCategory) return [];

    const activeSlugs = new Set(activeCategories.map((c) => c.slug));
    const sections: { key: string; slug: string; title: string; icon?: string; items: Product[] }[] = [];

    for (const cat of activeCategories) {
      const items = filteredProducts.filter((p) => p.category_slug === cat.slug);
      if (items.length > 0) {
        sections.push({
          key: cat.id,
          slug: cat.slug,
          title: cat.name,
          icon: cat.icon,
          items,
        });
      }
    }

    const uncategorized = filteredProducts.filter((p) => !activeSlugs.has(p.category_slug));
    if (uncategorized.length > 0) {
      sections.push({
        key: 'otros',
        slug: 'otros',
        title: 'Otros Artículos',
        items: uncategorized,
      });
    }

    return sections;
  }, [shouldGroupByCategory, activeCategories, filteredProducts]);

  const effectiveBcvRate = rates.bcv_rate || settings.bcv_rate;
  const effectiveBinanceRate = rates.binance_usdt_rate || settings.binance_usdt_rate;
  const isCompactGrid = savedOptions.gridDensity === 'compact';
  const gridClassName = isCompactGrid
    ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6';

  const handleBannerAction = (ctaLink: string) => {
    if (ctaLink === '#ofertas') {
      document.getElementById('ofertas')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (ctaLink === '#extensiones') {
      setSelectedCategory('extensiones-cabello');
    }
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div>
      {/* 1. Rotating Editorial Hero Banner */}
      <HeroBanner
        banners={banners}
        tagline={settings.tagline}
        onActionClick={handleBannerAction}
      />

      {/* 2. Category Bar with Icons */}
      <section className="bg-white border-b border-[#18181B]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-2.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#18181B] text-[#FAF7F2]'
                : 'bg-[#FAF7F2] text-[#18181B]/80 hover:bg-[#F3EDE2]'
            }`}
          >
            <LayoutGrid className="w-4 h-4 text-[#C9A962]" />
            <span>Todas las Piezas</span>
          </button>

          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.slug);
                document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-[#18181B] text-[#FAF7F2]'
                  : 'bg-[#FAF7F2] text-[#18181B]/80 hover:bg-[#F3EDE2]'
              }`}
            >
              <span className="text-[#9A7B36]">
                {CATEGORY_ICON_MAP[cat.icon] || <Sparkles className="w-4 h-4" />}
              </span>
              <span>{cat.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Flash Deals with Countdown */}
      <FlashDeals products={products} flashSaleEnd={settings.flash_sale_end} />

      {/* 4. Main Catalog Grouped by Category (sin filtro de precio) */}
      <section id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#18181B]/10">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-[#9A7B36]">
              Curaduría Yunzan
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#18181B] mt-1">
              {selectedCategory === 'all'
                ? 'Pelucas, Extensiones y Accesorios'
                : categoryMap.get(selectedCategory) || 'Catálogo por Categoría'}
            </h2>
            <p className="text-xs text-[#18181B]/60 mt-1 tabular-nums">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'artículo disponible' : 'artículos disponibles'}
            </p>
          </div>

          {/* Collection Tabs */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F3EDE2] rounded-lg self-start">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'mas-vendidos', label: 'Más vendidos' },
                { id: 'nuevos', label: 'Nuevos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCollectionTab(tab.id)}
                className={`px-4 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  collectionTab === tab.id
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#18181B]/70 hover:text-[#18181B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search, Sort & Options Sidebar Trigger Toolbar */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center bg-white border border-[#18181B]/10 rounded-lg p-4">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#18181B]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar pelucas, extensiones, pinzas, cepillos o categoría..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md focus:outline-none focus:border-[#9A7B36]"
            />
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-[#18181B]/50 shrink-0" />
            <select
              aria-label="Ordenar productos"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="w-full py-2 px-3 text-xs font-medium bg-[#FAF7F2] border border-[#18181B]/15 rounded-md focus:outline-none focus:border-[#9A7B36]"
            >
              <option value="recientes">Ordenar: Más recientes</option>
              <option value="relevancia">Destacados</option>
              <option value="mas-vendidos">Más vendidos</option>
              <option value="menor-precio">Precio: menor a mayor</option>
              <option value="mayor-precio">Precio: mayor a menor</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-[#18181B]/15 bg-[#FAF7F2] hover:bg-[#F3EDE2] text-xs font-semibold text-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A7B36] shrink-0" />
              <span>Opciones</span>
            </button>
          </div>
        </div>

        {/* Product Display — Todos los artículos agrupados por categoría o filtrados */}
        {filteredProducts.length === 0 ? (
          <div className="mt-10 bg-white border border-[#18181B]/10 rounded-lg p-12 text-center space-y-3">
            <p className="font-serif text-2xl text-[#18181B]">
              No encontramos piezas con ese filtro
            </p>
            <p className="text-sm text-[#18181B]/65">
              Prueba limpiando el buscador o seleccionando todas las categorías.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setCollectionTab('todos');
                setSearchQuery('');
              }}
              className="mt-2 px-5 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-medium cursor-pointer"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : shouldGroupByCategory ? (
          <div className="mt-8 space-y-12">
            {groupedByCategory.map((group) => (
              <div key={group.key} className="space-y-4">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#18181B]/10">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#9A7B36]">
                      {(group.icon && CATEGORY_ICON_MAP[group.icon]) || (
                        <Sparkles className="w-4 h-4" />
                      )}
                    </span>
                    <h3 className="font-serif text-2xl font-semibold text-[#18181B]">
                      {group.title}
                    </h3>
                    <span className="text-xs text-[#18181B]/55 font-mono tabular-nums">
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
                      className="text-xs font-medium text-[#9A7B36] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Solo esta categoría
                    </button>
                  )}
                </div>

                <div className={gridClassName}>
                  {group.items.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      categoryName={categoryMap.get(product.category_slug) || product.category_slug}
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
                categoryName={categoryMap.get(product.category_slug) || product.category_slug}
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
        <section className="bg-[#F3EDE2] border-y border-[#18181B]/10 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-widest text-[#9A7B36]">
                Confianza Verificada
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#18181B] mt-1">
                Lo que opinan nuestros clientes y aliados
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {reviews.map((rev) => (
                <blockquote
                  key={rev.id}
                  className="bg-[#FAF7F2] border border-[#18181B]/10 rounded-lg p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-1 text-[#C9A962]">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-[#C9A962]" />
                      ))}
                    </div>
                    <p className="mt-3 text-sm text-[#18181B]/80 leading-relaxed">
                      “{rev.comment}”
                    </p>
                  </div>
                  <footer className="text-xs text-[#18181B]/60 pt-3 border-t border-[#18181B]/10">
                    <strong className="text-[#18181B] font-semibold">{rev.author_name}</strong>
                    {rev.city && <span> · {rev.city}</span>}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. Store Location Map (Google Maps HQ) */}
      <StoreLocationMap />

      {/* 7. Community & Social Links (only when configured by Admin) */}
      {(() => {
        const activeSocials = (settings.social_links || []).filter(
          (s) => s.active && sanitizeExternalSocialUrl(s.url).url
        );
        if (activeSocials.length === 0) return null;
        return (
          <section className="bg-[#FAF7F2] border-t border-[#18181B]/10 py-14">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-[#9A7B36]">
                    Comunidad Oficial
                  </p>
                  <h2 className="font-serif text-3xl font-semibold text-[#18181B] mt-1">
                    Únete y Síguenos en Redes Sociales
                  </h2>
                  <p className="text-sm text-[#18181B]/70 mt-1">
                    Entérate primero de nuevas reposiciones, lanzamientos, promociones al mayor y asesoría en vivo.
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
                      className="group bg-white border border-[#18181B]/10 hover:border-[#C9A962] rounded-xl p-5 flex items-start justify-between gap-3 transition-colors shadow-2xs"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-[#18181B] text-[#C9A962] flex items-center justify-center shrink-0 group-hover:bg-[#9A7B36] group-hover:text-white transition-colors">
                          <SocialPlatformIcon platform={soc.platform} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-serif text-base font-semibold text-[#18181B] truncate">
                            {soc.label}
                          </p>
                          <p className="text-xs text-[#18181B]/65 truncate mt-0.5">
                            {soc.handle || meta.label}
                          </p>
                          <p className="text-[11px] font-semibold text-[#9A7B36] mt-2 inline-flex items-center gap-1">
                            <span>{meta.actionText}</span>
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#18181B]/40 group-hover:text-[#9A7B36] shrink-0 mt-1 transition-colors" />
                    </a>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })()}
    </div>
  );
};
