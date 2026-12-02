import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Crown,
  Gem,
  HeartHandshake,
  LayoutGrid,
  Scissors,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { FlashDeals } from '../components/FlashDeals';
import { HeroBanner } from '../components/HeroBanner';
import { ProductCard } from '../components/ProductCard';
import { StoreLocationMap } from '../components/StoreLocationMap';
import { useStore } from '../context/StoreContext';
import { formatMoney } from '../utils/formatters';

type CollectionTab = 'todos' | 'mas-vendidos' | 'nuevos';
type SortMode = 'recientes' | 'relevancia' | 'menor-precio' | 'mayor-precio' | 'mas-vendidos';

const CATALOG_BATCH_SIZE = 24;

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
  } = useStore();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [collectionTab, setCollectionTab] = useState<CollectionTab>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortMode>('recientes');
  const [visibleCount, setVisibleCount] = useState(CATALOG_BATCH_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const sliderMax = useMemo(() => {
    const highest = products.reduce((maxVal, p) => {
      const effective = p.sale_price ?? p.price;
      return effective > maxVal ? effective : maxVal;
    }, 150);
    return Math.max(150, Math.ceil(highest / 10) * 10);
  }, [products]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories]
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
      const effectivePrice = p.sale_price ?? p.price;
      if (maxPrice !== null && effectivePrice > maxPrice) return false;
      if (query) {
        const hay = `${p.name} ${p.description} ${p.category_slug}`.toLowerCase();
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
        const ta = a.created_at ? Date.parse(a.created_at) : 0;
        const tb = b.created_at ? Date.parse(b.created_at) : 0;
        return tb - ta;
      });
    } else {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return sorted;
  }, [products, selectedCategory, collectionTab, maxPrice, searchQuery, sortBy]);

  useEffect(() => {
    setVisibleCount(CATALOG_BATCH_SIZE);
  }, [selectedCategory, collectionTab, maxPrice, searchQuery, sortBy]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target) return;
    if (visibleCount >= filteredProducts.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(filteredProducts.length, prev + CATALOG_BATCH_SIZE));
        }
      },
      { rootMargin: '400px 0px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [filteredProducts.length, visibleCount]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  const effectiveBcvRate = rates.bcv_rate || settings.bcv_rate;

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

      {/* 4. Main Catalog with Search, Tabs, Price & Sort Filters */}
      <section id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#18181B]/10">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-[#9A7B36]">
              Curaduría Yunzan
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#18181B] mt-1">
              Pelucas, Extensiones y Accesorios
            </h2>
            <p className="text-xs text-[#18181B]/60 mt-1 tabular-nums">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'producto disponible' : 'productos disponibles'}
              {visibleProducts.length < filteredProducts.length && (
                <span> · mostrando {visibleProducts.length}</span>
              )}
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

        {/* Search & Filter Toolbar */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-[#18181B]/10 rounded-lg p-4">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#18181B]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar pelucas, extensiones, pinzas, cepillos..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md focus:outline-none focus:border-[#9A7B36]"
            />
          </div>

          <div className="md:col-span-4 flex items-center gap-3">
            <label htmlFor="price-filter" className="text-xs text-[#18181B]/70 whitespace-nowrap">
              {maxPrice === null ? (
                <span>
                  Precio: <strong className="text-[#18181B]">Sin límite</strong>
                </span>
              ) : (
                <>
                  Hasta{' '}
                  <strong className="tabular-nums text-[#18181B]">
                    {formatMoney(maxPrice, settings.currency_symbol)}
                  </strong>
                </>
              )}
            </label>
            <input
              id="price-filter"
              type="range"
              min={15}
              max={sliderMax}
              step={5}
              value={maxPrice ?? sliderMax}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxPrice(val >= sliderMax ? null : val);
              }}
              className="w-full accent-[#9A7B36] cursor-pointer"
            />
            {maxPrice !== null && (
              <button
                type="button"
                onClick={() => setMaxPrice(null)}
                className="text-[11px] font-medium text-[#9A7B36] hover:underline whitespace-nowrap cursor-pointer"
              >
                Todos
              </button>
            )}
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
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
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="mt-10 bg-white border border-[#18181B]/10 rounded-lg p-12 text-center space-y-3">
            <p className="font-serif text-2xl text-[#18181B]">
              No encontramos piezas con ese filtro
            </p>
            <p className="text-sm text-[#18181B]/65">
              Prueba ajustando el rango de precio o seleccionando todas las categorías.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setCollectionTab('todos');
                setSearchQuery('');
                setMaxPrice(null);
              }}
              className="mt-2 px-5 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-medium cursor-pointer"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categoryName={categoryMap.get(product.category_slug) || product.category_slug}
                  currencySymbol={settings.currency_symbol}
                  bcvRate={effectiveBcvRate}
                  onAddToCart={addToCart}
                  onSelectProduct={setSelectedProduct}
                />
              ))}
            </div>

            {visibleProducts.length < filteredProducts.length && (
              <div ref={loadMoreRef} className="mt-8 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) =>
                      Math.min(filteredProducts.length, prev + CATALOG_BATCH_SIZE)
                    )
                  }
                  className="px-6 py-2.5 rounded-md border border-[#18181B]/20 bg-white text-xs font-semibold text-[#18181B] hover:border-[#C9A962] hover:bg-[#F3EDE2] transition-colors cursor-pointer"
                >
                  Cargar más productos ({filteredProducts.length - visibleProducts.length}{' '}
                  restantes)
                </button>
              </div>
            )}
          </>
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
    </div>
  );
};
