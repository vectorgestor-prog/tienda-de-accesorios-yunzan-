import React, { memo, useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { Banner } from '../types';
import { sanitizeUrl } from '../utils/formatters';

interface HeroBannerProps {
  banners: Banner[];
  tagline: string;
  onActionClick: (ctaLink: string) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = memo(
  ({ banners, tagline, onActionClick }) => {
    const { t, trBanner, trAttr } = useI18n();
    const activeBanners = useMemo(
      () =>
        banners
          .filter((b) => b.active)
          .slice()
          .sort((a, b) => a.sort_order - b.sort_order),
      [banners]
    );

    const [index, setIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
      if (index >= activeBanners.length && activeBanners.length > 0) {
        setIndex(0);
      }
    }, [activeBanners.length, index]);

    useEffect(() => {
      if (activeBanners.length <= 1 || isPaused) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      const timer = window.setInterval(() => {
        setIndex((prev) => (prev + 1) % activeBanners.length);
      }, 6000);
      return () => window.clearInterval(timer);
    }, [activeBanners.length, isPaused]);

    const currentRaw = activeBanners[index % Math.max(1, activeBanners.length)];
    const current = currentRaw ? trBanner(currentRaw) : undefined;
    const imgUrl = current ? sanitizeUrl(current.image_url) : '';

    useEffect(() => {
      setImgError(false);
    }, [imgUrl]);

    if (!current) return null;

    const handlePrev = () => {
      setIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
    };

    const handleNext = () => {
      setIndex((prev) => (prev + 1) % activeBanners.length);
    };

    return (
      <section className="relative overflow-hidden border-b border-white/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            className="crystal-dark rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[420px] lg:min-h-[490px]"
          >
            {/* Left Editorial Crystal Copy */}
            <div className="lg:col-span-6 flex flex-col justify-center px-6 sm:px-10 lg:px-12 py-10 lg:py-14 z-10 relative bg-gradient-to-br from-white/[0.06] via-black/40 to-[#7F1D1D]/25 backdrop-blur-xl">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#F3D37A] mb-3">
                {trAttr(tagline)}
              </p>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-balance text-white">
                {current.title}
              </h1>
              <p className="mt-4 text-sm sm:text-base text-white/80 max-w-xl leading-relaxed">
                {current.subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onActionClick(current.cta_link)}
                  className="crystal-crimson inline-flex items-center gap-2 px-6 py-3 rounded-lg text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{current.cta_text}</span>
                  <ArrowRight className="w-4 h-4 text-[#F3D37A]" />
                </button>

                {activeBanners.length > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label={t.hero.prevBannerAria}
                      className="p-2.5 rounded-lg bg-white/10 backdrop-blur-md border border-white/20 text-white hover:border-[#D4AF37] hover:text-[#F3D37A] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label={t.hero.nextBannerAria}
                      className="p-2.5 rounded-lg bg-white/10 backdrop-blur-md border border-white/20 text-white hover:border-[#D4AF37] hover:text-[#F3D37A] transition-colors cursor-pointer"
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
                      aria-label={`${t.hero.viewBannerAria} ${i + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === index % activeBanners.length
                          ? 'w-8 bg-[#D4AF37]'
                          : 'w-2.5 bg-white/30 hover:bg-white/55'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right Full-Height Studio Image */}
            <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-full bg-black/50">
              {imgUrl && !imgError ? (
                <img
                  src={imgUrl}
                  alt={current.title}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  fetchPriority="high"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover lg:absolute lg:inset-0 transition-opacity duration-500"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#7F1D1D]/40 via-black/80 to-[#D4AF37]/15">
                  <Sparkles className="w-10 h-10 text-[#F3D37A] mb-3" />
                  <span className="text-[#F3D37A] font-serif text-2xl">
                    Adornos Elegantes Yunzan
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent lg:bg-gradient-to-r lg:from-black/75 lg:via-black/15 lg:to-transparent pointer-events-none" />
            </div>
          </div>
        </div>
      </section>
    );
  }
);

HeroBanner.displayName = 'HeroBanner';
