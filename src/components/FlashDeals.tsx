import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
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
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => calculateTimeLeft(flashSaleEnd));

  useEffect(() => {
    setTimeLeft(calculateTimeLeft(flashSaleEnd));
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft(flashSaleEnd));
    }, 1000);
    return () => clearInterval(timer);
  }, [flashSaleEnd]);

  const flashItems = products.filter((p) => p.active && p.flash_deal).slice(0, 4);
  if (flashItems.length === 0) return null;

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
        {flashItems.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
};
