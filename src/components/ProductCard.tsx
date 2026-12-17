import React, { memo, useEffect, useState } from 'react';
import { Check, Eye, Heart, Plus, Sparkles } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { DisplayCurrency, Product } from '../types';
import {
  formatMoney,
  formatUsdt,
  formatVes,
  getDiscountPercent,
  sanitizeUrl,
} from '../utils/formatters';

interface ProductCardProps {
  product: Product;
  categoryName: string;
  currencySymbol: string;
  bcvRate: number;
  binanceRate?: number;
  displayCurrency?: DisplayCurrency;
  compact?: boolean;
  isSaved?: boolean;
  onToggleSave?: (productId: string) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
  onSelectProduct: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = memo(
  ({
    product,
    categoryName,
    currencySymbol,
    bcvRate,
    binanceRate = bcvRate,
    displayCurrency = 'USD',
    compact = false,
    isSaved = false,
    onToggleSave,
    onAddToCart,
    onSelectProduct,
  }) => {
    const { t, trProductName } = useI18n();
    const displayName = trProductName(product);
    const primaryImage = sanitizeUrl(product.images[0] || '');
    const rawSecondary = sanitizeUrl(product.images[1] || '');
    const secondaryImage =
      rawSecondary && rawSecondary !== primaryImage ? rawSecondary : '';

    const [imgError, setImgError] = useState(false);
    const [secondaryImgError, setSecondaryImgError] = useState(false);
    const [justAdded, setJustAdded] = useState(false);

    useEffect(() => {
      setImgError(false);
    }, [primaryImage]);

    useEffect(() => {
      setSecondaryImgError(false);
    }, [secondaryImage]);

    useEffect(() => {
      if (!justAdded) return;
      const timer = window.setTimeout(() => setJustAdded(false), 950);
      return () => window.clearTimeout(timer);
    }, [justAdded]);

    const discount = getDiscountPercent(product.price, product.sale_price);
    const activePrice = product.sale_price ?? product.price;
    const isLowStock = product.stock > 0 && product.stock <= 5;
    const isOutOfStock = product.stock === 0;
    const colorCount = product.variants?.colors?.length || 0;
    const hasSecondaryReveal = Boolean(secondaryImage && !secondaryImgError && !imgError);

    const mainPriceLabel =
      displayCurrency === 'VES_BCV'
        ? formatVes(activePrice, bcvRate)
        : displayCurrency === 'USDT_BINANCE'
        ? formatUsdt(activePrice)
        : formatMoney(activePrice, currencySymbol);

    const secondaryPriceLabel =
      displayCurrency === 'VES_BCV'
        ? `${formatMoney(activePrice, currencySymbol)} USD`
        : displayCurrency === 'USDT_BINANCE'
        ? `${formatVes(activePrice, binanceRate)} ${t.productCard.binanceSuffix}`
        : `${formatVes(activePrice, bcvRate)} ${t.productCard.bcvSuffix}`;

    const handleQuickAdd = () => {
      if (isOutOfStock) return;
      onAddToCart(product, 1);
      setJustAdded(true);
    };

    return (
      <article
        data-analytics-product={product.id}
        className="crystal-card group flex flex-col h-full rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5"
      >
        {/* Image Canvas (4:3 Boutique Aspect Ratio + Secondary Reveal) */}
        <div
          onClick={() => onSelectProduct(product)}
          className="relative aspect-[4/3] w-full bg-black/50 border-b border-white/10 overflow-hidden cursor-pointer"
        >
          {primaryImage && !imgError ? (
            <>
              <img
                src={primaryImage}
                alt={displayName}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className={`w-full h-full object-cover transition-all duration-500 ${
                  hasSecondaryReveal
                    ? 'group-hover:opacity-0 group-hover:scale-[1.03]'
                    : 'group-hover:scale-[1.04]'
                } ${isOutOfStock ? 'opacity-65 grayscale-[30%]' : ''}`}
              />
              {hasSecondaryReveal && (
                <img
                  src={secondaryImage}
                  alt={`${displayName} ${t.productCard.altView}`}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setSecondaryImgError(true)}
                  className="absolute inset-0 w-full h-full object-cover opacity-0 scale-[1.02] transition-all duration-500 group-hover:opacity-100 group-hover:scale-100 pointer-events-none"
                />
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#7F1D1D]/30 via-black/75 to-[#D4AF37]/15">
              <Sparkles className="w-7 h-7 text-[#F3D37A] mb-2" />
              <span className="font-serif text-sm text-white/85 line-clamp-2">
                {displayName}
              </span>
            </div>
          )}

          {/* Save / Bookmark toggle */}
          {onToggleSave && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(product.id);
              }}
              aria-label={
                isSaved
                  ? `${t.productCard.removeSavedPrefix} ${displayName}`
                  : `${t.productCard.savePrefix} ${displayName}`
              }
              aria-pressed={isSaved}
              className={`absolute top-2.5 left-2.5 p-2 rounded-lg backdrop-blur-md border transition-colors cursor-pointer ${
                isSaved
                  ? 'bg-[#B91C1C]/90 text-[#F3D37A] border-[#D4AF37]/75'
                  : 'bg-black/55 text-white/85 border-white/20 hover:bg-black/80 hover:border-[#D4AF37]/60'
              }`}
            >
              <Heart className={`w-4 h-4 ${isSaved ? 'fill-[#F3D37A]' : ''}`} />
            </button>
          )}

          {/* Quick View trigger */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectProduct(product);
            }}
            aria-label={`${t.productCard.viewDetailsPrefix} ${displayName}`}
            className="absolute top-2.5 right-2.5 p-2 rounded-lg bg-black/55 backdrop-blur-md border border-white/20 text-white opacity-90 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity hover:border-[#D4AF37]/60 hover:bg-black/80 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>

        {/* Product Metadata & Actions */}
        <div
          className={`flex-1 flex flex-col justify-between ${
            compact ? 'p-3 gap-2.5' : 'p-4 gap-3'
          }`}
        >
          <div>
            <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-white/60">
              <span className="uppercase tracking-wider truncate max-w-[130px]">
                {categoryName}
              </span>
              {colorCount > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-white/70">
                    {colorCount} {t.productCard.tonesLabel}
                  </span>
                </>
              )}
              {discount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#FCA5A5] tabular-nums">-{discount}%</span>
                </>
              )}
              {isLowStock && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#F3D37A]">{t.productCard.lastUnits}</span>
                </>
              )}
            </div>

            <h3
              onClick={() => onSelectProduct(product)}
              className={`mt-1.5 font-serif font-semibold text-white leading-snug line-clamp-2 cursor-pointer hover:text-[#F3D37A] transition-colors ${
                compact ? 'text-base min-h-[2.6rem]' : 'text-lg min-h-[3.1rem]'
              }`}
            >
              {displayName}
            </h3>
          </div>

          <div className="pt-2.5 border-t border-white/12 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span
                  className={`font-semibold text-white tabular-nums ${
                    compact ? 'text-sm' : 'text-base'
                  }`}
                >
                  {mainPriceLabel}
                </span>
                {discount > 0 && displayCurrency === 'USD' && (
                  <span className="text-xs text-white/45 line-through tabular-nums">
                    {formatMoney(product.price, currencySymbol)}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono tabular-nums text-[#F3D37A]/80 truncate">
                {secondaryPriceLabel}
              </p>
            </div>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleQuickAdd}
              data-analytics-action="cart"
              className={`inline-flex items-center gap-1 rounded-lg text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                justAdded
                  ? 'crystal-gold text-black'
                  : 'crystal-crimson text-white'
              } ${compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2'}`}
            >
              {justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 text-black" />
                  <span>{t.productCard.added}</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 text-[#F3D37A]" />
                  <span>{isOutOfStock ? t.productCard.outOfStock : t.productCard.add}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  }
);

ProductCard.displayName = 'ProductCard';
