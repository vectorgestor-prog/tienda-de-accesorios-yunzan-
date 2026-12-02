import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Banner } from '../types';
import { sanitizeUrl } from '../utils/formatters';

interface HeroBannerProps {
  banners: Banner[];
  tagline: string;
  onActionClick: (ctaLink: string) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ banners, tagline, onActionClick }) => {
  const activeBanners = banners.filter((b) => b.active);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % activeBanners.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [activeBanners.length]);

  if (activeBanners.length === 0) return null;

  const current = activeBanners[index % activeBanners.length];
  const imgUrl = sanitizeUrl(current.image_url);

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % activeBanners.length);
  };

  return (
    <section className="relative overflow-hidden bg-[#18181B] text-[#FAF7F2]">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[420px] lg:min-h-[500px]">
        {/* Left Editorial Copy */}
        <div className="lg:col-span-6 flex flex-col justify-center px-6 sm:px-10 lg:px-12 py-12 lg:py-16 z-10 bg-[#18181B]">
          <p className="text-xs font-medium tracking-widest uppercase text-[#C9A962] mb-3">
            {tagline}
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-balance text-[#FAF7F2]">
            {current.title}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#FAF7F2]/80 max-w-xl leading-relaxed">
            {current.subtitle}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onActionClick(current.cta_link)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#C9A962] text-[#18181B] text-sm font-semibold hover:bg-[#d8b973] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{current.cta_text}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {activeBanners.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Banner anterior"
                  className="p-2 rounded-md border border-[#FAF7F2]/20 text-[#FAF7F2]/80 hover:border-[#C9A962] hover:text-[#C9A962] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Banner siguiente"
                  className="p-2 rounded-md border border-[#FAF7F2]/20 text-[#FAF7F2]/80 hover:border-[#C9A962] hover:text-[#C9A962] transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {activeBanners.length > 1 && (
            <div className="mt-8 flex items-center gap-2">
              {activeBanners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Ver banner ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    i === index % activeBanners.length
                      ? 'w-8 bg-[#C9A962]'
                      : 'w-2.5 bg-[#FAF7F2]/30 hover:bg-[#FAF7F2]/50'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Full-Height Studio Image */}
        <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-full bg-[#27272A]">
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={current.title}
              referrerPolicy="no-referrer"
              decoding="async"
              fetchPriority="high"
              className="w-full h-full object-cover lg:absolute lg:inset-0 transition-opacity duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#27272A] to-[#18181B] text-[#C9A962] font-serif text-2xl">
              Adornos Elegantes Yunzan
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#18181B]/60 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#18181B] lg:via-[#18181B]/20 lg:to-transparent pointer-events-none" />
        </div>
      </div>
    </section>
  );
};
