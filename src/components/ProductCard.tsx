import React, { memo, useEffect, useState } from 'react';
import { Eye, Plus, Sparkles } from 'lucide-react';
import { Product } from '../types';
import { formatMoney, formatVes, getDiscountPercent, sanitizeUrl } from '../utils/formatters';

interface ProductCardProps {
  product: Product;
  categoryName: string;
  currencySymbol: string;
  bcvRate: number;
  onAddToCart: (product: Product, quantity?: number) => void;
  onSelectProduct: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = memo(
  ({ product, categoryName, currencySymbol, bcvRate, onAddToCart, onSelectProduct }) => {
    const primaryImage = sanitizeUrl(product.images[0] || '');
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
      setImgError(false);
    }, [primaryImage]);

    const discount = getDiscountPercent(product.price, product.sale_price);
    const activePrice = product.sale_price ?? product.price;
    const isLowStock = product.stock > 0 && product.stock <= 5;
    const isOutOfStock = product.stock === 0;

    return (
      <article className="group flex flex-col bg-white border border-[#18181B]/10 rounded-lg overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md [content-visibility:auto] [contain-intrinsic-size:360px]">
        {/* Image Canvas */}
        <div
          onClick={() => onSelectProduct(product)}
          className="relative aspect-[4/3] w-full bg-[#F3EDE2] overflow-hidden cursor-pointer"
        >
          {primaryImage && !imgError ? (
            <img
              src={primaryImage}
              alt={product.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#F3EDE2] to-[#FAF7F2]">
              <Sparkles className="w-7 h-7 text-[#9A7B36] mb-2" />
              <span className="font-serif text-sm text-[#18181B]/70 line-clamp-2">
                {product.name}
              </span>
            </div>
          )}

          {/* Quick View subtle trigger on hover */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectProduct(product);
            }}
            aria-label={`Ver detalles de ${product.name}`}
            className="absolute top-3 right-3 p-2 rounded-md bg-white/90 text-[#18181B] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shadow-sm hover:bg-white cursor-pointer"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>

        {/* Product Metadata & Actions */}
        <div className="flex-1 p-4 flex flex-col justify-between gap-3">
          <div>
            {/* Unboxed clean metadata line (zero-pill discipline) */}
            <div className="flex items-center flex-wrap gap-1.5 text-xs text-[#18181B]/60">
              <span className="uppercase tracking-wider">{categoryName}</span>
              {discount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#B91C1C]">-{discount}% dto.</span>
                </>
              )}
              {isLowStock && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#9A7B36]">¡Últimas unidades!</span>
                </>
              )}
            </div>

            <h3
              onClick={() => onSelectProduct(product)}
              className="mt-1.5 font-serif text-lg font-semibold text-[#18181B] leading-snug line-clamp-2 cursor-pointer hover:text-[#9A7B36] transition-colors"
            >
              {product.name}
            </h3>
          </div>

          <div className="pt-2 border-t border-[#18181B]/8 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-semibold text-[#18181B] tabular-nums">
                  {formatMoney(activePrice, currencySymbol)}
                </span>
                {discount > 0 && (
                  <span className="text-xs text-[#18181B]/45 line-through tabular-nums">
                    {formatMoney(product.price, currencySymbol)}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono tabular-nums text-[#18181B]/55">
                {formatVes(activePrice, bcvRate)} BCV
              </p>
            </div>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={() => onAddToCart(product, 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-medium hover:bg-[#9A7B36] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isOutOfStock ? 'Agotado' : 'Agregar'}</span>
            </button>
          </div>
        </div>
      </article>
    );
  }
);

ProductCard.displayName = 'ProductCard';
