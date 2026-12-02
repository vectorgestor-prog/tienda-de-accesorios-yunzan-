import React, { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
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

const FLASH_BATCH_SIZE = 12;

function calculateTimeLeft(endIso: string): TimeLeft {
  const diff = Math.max(0, new Date(endIso).getTime() - Date.now());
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

export const FlashDeals: React.FC<FlashDealsProps> = ({ products, flashSaleEnd }) => {
  const { categories, settings, rates, addToCart, setSelectedProduct } = useStore();
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => calculateTimeLeft(flashSaleEnd));
  const [visibleCount, setVisibleCount] = useState(FLASH_BATCH_SIZE);

  useEffect(() => {
    setTimeLeft(calculateTimeLeft(flashSaleEnd));
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft(flashSaleEnd));
    }, 1000);
    return () => clearInterval(timer);
  }, [flashSaleEnd]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.slug, c.name);
    return map;
  }, [categories]);

  const flashItems = useMemo(
    () => products.filter((p) => p.active && p.flash_deal),
    [products]
  );

  if (flashItems.length === 0) return null;

  const visibleFlashItems = flashItems.slice(0, visibleCount);
  const hasMore = visibleFlashItems.length < flashItems.length;
  const effectiveBcvRate = rates.bcv_rate || settings.bcv_rate;

  return (
    <section id="ofertas" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#18181B]/10">
        <div>
          <p className="text-xs font-medium tracking-widest uppercase text-[#9A7B36]">
            Selección por tiempo limitado
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
            Ofertas Relámpago
          </h2>
        </div>

        <div className="flex items-center gap-3 bg-[#18181B] text-[#FAF7F2] px-4 py-2.5 rounded-md self-start sm:self-auto">
          <Clock className="w-4 h-4 text-[#C9A962]" />
          <span className="text-xs text-[#FAF7F2]/75">Finaliza en</span>
          <div className="font-mono tabular-nums text-sm font-semibold tracking-wider text-[#C9A962]">
            {timeLeft.hours}:{timeLeft.minutes}:{timeLeft.seconds}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {visibleFlashItems.map((product) => (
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

      {hasMore && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + FLASH_BATCH_SIZE)}
            className="px-5 py-2.5 rounded-md border border-[#18181B]/20 bg-white text-xs font-semibold text-[#18181B] hover:border-[#C9A962] hover:bg-[#F3EDE2] transition-colors cursor-pointer"
          >
            Mostrar más ofertas ({flashItems.length - visibleFlashItems.length} restantes)
          </button>
        </div>
      )}
    </section>
  );
};
