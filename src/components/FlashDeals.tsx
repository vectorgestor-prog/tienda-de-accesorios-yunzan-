import React, { memo, useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';
import { ProductCard } from './ProductCard';

interface FlashDealsProps {
  products: Product[];
  flashSaleEnd: string;
}

interface TimeLeft {
  hours: string;
  minutes: string;
  seconds: string;
}

function calculateTimeLeft(endIso: string): TimeLeft {
  const targetMs = new Date(endIso).getTime();
  const diff = Number.isFinite(targetMs) ? Math.max(0, targetMs - Date.now()) : 0;
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

const FlashCountdown: React.FC<{ endIso: string }> = memo(({ endIso }) => {
  const { t } = useI18n();
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => calculateTimeLeft(endIso));

  useEffect(() => {
    setTimeLeft(calculateTimeLeft(endIso));
    const timer = window.setInterval(() => {
      setTimeLeft(calculateTimeLeft(endIso));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [endIso]);

  return (
    <div className="crystal-panel flex items-center gap-3 px-4 py-2.5 rounded-xl border-[#D4AF37]/40 self-start sm:self-auto">
      <Clock className="w-4 h-4 text-[#F3D37A] shrink-0" />
      <span className="text-xs text-white/80 whitespace-nowrap">{t.flashDeals.endsIn}</span>
      <div className="font-mono tabular-nums text-sm font-semibold tracking-wider text-[#F3D37A] whitespace-nowrap">
        {timeLeft.hours}:{timeLeft.minutes}:{timeLeft.seconds}
      </div>
    </div>
  );
});

FlashCountdown.displayName = 'FlashCountdown';

export const FlashDeals: React.FC<FlashDealsProps> = memo(({ products, flashSaleEnd }) => {
  const {
    categories,
    settings,
    rates,
    addToCart,
    setSelectedProduct,
    savedOptions,
    toggleSavedProduct,
  } = useStore();
  const { t, trCategory } = useI18n();

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.slug, c.name);
    return map;
  }, [categories]);

  const savedSet = useMemo(
    () => new Set(savedOptions.savedProductIds),
    [savedOptions.savedProductIds]
  );

  const flashItems = useMemo(
    () => products.filter((p) => p.active && p.flash_deal),
    [products]
  );

  if (flashItems.length === 0) return null;

  const effectiveBcvRate = rates.bcv_rate || settings.bcv_rate;
  const effectiveBinanceRate = rates.binance_usdt_rate || settings.binance_usdt_rate;
  const isCompactGrid = savedOptions.gridDensity === 'compact';

  return (
    <section id="ofertas" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/15">
        <div>
          <p className="text-xs font-semibold tracking-widest uppercase text-[#F3D37A]">
            {t.flashDeals.eyebrowPrefix} · {flashItems.length}{' '}
            {flashItems.length === 1 ? t.flashDeals.pieceSingular : t.flashDeals.piecePlural}
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
            {t.flashDeals.title}
          </h2>
        </div>

        <FlashCountdown endIso={flashSaleEnd} />
      </div>

      <div
        className={
          isCompactGrid
            ? 'mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4'
            : 'mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6'
        }
      >
        {flashItems.map((product) => (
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
    </section>
  );
});

FlashDeals.displayName = 'FlashDeals';
