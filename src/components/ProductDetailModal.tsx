import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import {
  formatMoney,
  formatUsdt,
  formatVes,
  getDiscountPercent,
  sanitizeUrl,
} from '../utils/formatters';

export const ProductDetailModal: React.FC = () => {
  const {
    selectedProduct,
    setSelectedProduct,
    products,
    categories,
    addToCart,
    settings,
    rates,
    savedOptions,
    toggleSavedProduct,
  } = useStore();
  const { t, trCategory, trProductName, trProductDesc, trAttr } = useI18n();
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [qty, setQty] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState('50% 50%');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!selectedProduct) return;
    setActiveImgIdx(0);
    setSelectedColor(selectedProduct.variants.colors[0] || '');
    setSelectedSize(selectedProduct.variants.sizes[0] || '');
    setQty(1);
    setZoomed(false);
    setFailedImages({});
  }, [selectedProduct?.id]);

  const images = useMemo(() => {
    if (!selectedProduct) return [''];
    return selectedProduct.images.length > 0 ? selectedProduct.images : [''];
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedProduct(null);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveImgIdx((prev) => (prev + 1) % images.length);
        setZoomed(false);
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProduct, images.length, setSelectedProduct]);

  const categoryName = useMemo(() => {
    if (!selectedProduct) return '';
    const raw =
      categories.find((c) => c.slug === selectedProduct.category_slug)?.name ||
      selectedProduct.category_slug;
    return trCategory({ slug: selectedProduct.category_slug, name: raw });
  }, [categories, selectedProduct, trCategory]);

  const related = useMemo(() => {
    if (!selectedProduct) return [];
    return products
      .filter(
        (p) =>
          p.id !== selectedProduct.id &&
          p.active &&
          p.category_slug === selectedProduct.category_slug
      )
      .slice(0, 3);
  }, [products, selectedProduct]);

  if (!selectedProduct) return null;

  const safeIdx = activeImgIdx < images.length ? activeImgIdx : 0;
  const currentImage = sanitizeUrl(images[safeIdx] || images[0] || '');
  const currentImgFailed = !currentImage || Boolean(failedImages[currentImage]);
  const activePrice = selectedProduct.sale_price ?? selectedProduct.price;
  const discount = getDiscountPercent(selectedProduct.price, selectedProduct.sale_price);
  const clampedQty =
    selectedProduct.stock > 0 ? Math.min(selectedProduct.stock, Math.max(1, qty)) : 1;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed || currentImgFailed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
  };

  const markImageFailed = (url: string) => {
    if (!url) return;
    setFailedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const effectiveBcv = rates.bcv_rate || settings.bcv_rate;
  const effectiveBinance = rates.binance_usdt_rate || settings.binance_usdt_rate;
  const isSaved = savedOptions.savedProductIds.includes(selectedProduct.id);

  const primaryModalPrice =
    savedOptions.displayCurrency === 'VES_BCV'
      ? formatVes(activePrice, effectiveBcv)
      : savedOptions.displayCurrency === 'USDT_BINANCE'
      ? formatUsdt(activePrice)
      : formatMoney(activePrice, settings.currency_symbol);

  const displayName = trProductName(selectedProduct);
  const displayDesc = trProductDesc(selectedProduct);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayName}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      onClick={() => setSelectedProduct(null)}
    >
      <div
        className="crystal-dark relative w-full max-w-4xl rounded-2xl overflow-hidden my-auto max-h-[90dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)] text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setSelectedProduct(null)}
          aria-label={t.productModal.closeAria}
          className="absolute top-4 right-4 z-20 p-2 rounded-lg bg-black/65 backdrop-blur-md border border-white/20 text-white hover:border-[#D4AF37] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left: Multi-image Gallery with Zoom & Keyboard Controls */}
          <div className="md:col-span-6 bg-black/35 border-b md:border-b-0 md:border-r border-white/12 p-5 flex flex-col gap-3">
            <div
              onClick={() => {
                if (!currentImgFailed) setZoomed((prev) => !prev);
              }}
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setZoomed(false)}
              className={`relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black/50 border border-white/20 ${
                currentImgFailed ? 'cursor-default' : 'cursor-zoom-in'
              }`}
            >
              {!currentImgFailed ? (
                <img
                  src={currentImage}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() => markImageFailed(currentImage)}
                  style={{
                    transformOrigin: zoomOrigin,
                    transform: zoomed ? 'scale(1.85)' : 'scale(1)',
                  }}
                  className="w-full h-full object-cover transition-transform duration-200"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#7F1D1D]/30 via-black/75 to-[#D4AF37]/15">
                  <Sparkles className="w-9 h-9 text-[#F3D37A] mb-2" />
                  <p className="font-serif text-lg text-white/90">{displayName}</p>
                  <p className="text-xs text-white/55 mt-1">{categoryName}</p>
                </div>
              )}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
                      setZoomed(false);
                    }}
                    aria-label={t.productModal.prevImgAria}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-black/65 backdrop-blur-md border border-white/20 text-white hover:border-[#D4AF37] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImgIdx((prev) => (prev + 1) % images.length);
                      setZoomed(false);
                    }}
                    aria-label={t.productModal.nextImgAria}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-black/65 backdrop-blur-md border border-white/20 text-white hover:border-[#D4AF37] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-white/20 text-[#F3D37A] text-xs font-mono tabular-nums">
                    {safeIdx + 1} / {images.length}
                  </span>
                </>
              )}

              {!currentImgFailed && (
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-white/20 text-white text-xs">
                  <ZoomIn className="w-3.5 h-3.5 text-[#F3D37A]" />
                  {zoomed ? t.productModal.zoomOut : t.productModal.zoomIn}
                </span>
              )}
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-4 gap-2.5">
                {images.map((img, i) => {
                  const clean = sanitizeUrl(img);
                  const thumbBroken = !clean || Boolean(failedImages[clean]);
                  return (
                    <button
                      key={`${clean}-${i}`}
                      type="button"
                      onClick={() => {
                        setActiveImgIdx(i);
                        setZoomed(false);
                      }}
                      aria-label={`${t.productModal.viewPhotoAria} ${i + 1}`}
                      className={`aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-black/50 ${
                        safeIdx === i
                          ? 'border-[#D4AF37]'
                          : 'border-white/15 opacity-70 hover:opacity-100'
                      }`}
                    >
                      {!thumbBroken ? (
                        <img
                          src={clean}
                          alt={`${displayName} ${i + 1}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          onError={() => markImageFailed(clean)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7F1D1D]/25 to-black/75">
                          <Sparkles className="w-4 h-4 text-[#F3D37A]/70" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Purchase Module */}
          <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/65 uppercase tracking-wider pr-8">
                <span className="text-[#F3D37A] font-semibold">{categoryName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {selectedProduct.stock > 0
                    ? `${selectedProduct.stock} ${t.productModal.availableSuffix}`
                    : t.productModal.noStock}
                </span>
                {selectedProduct.stock > 0 && selectedProduct.stock <= 5 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#F3D37A] font-semibold">{t.productModal.lastUnits}</span>
                  </>
                )}
              </div>

              <div className="mt-2 flex items-start justify-between gap-3">
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white leading-tight text-balance">
                  {displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => toggleSavedProduct(selectedProduct.id)}
                  aria-label={isSaved ? t.productModal.removeSavedAria : t.productModal.saveAria}
                  aria-pressed={isSaved}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSaved
                      ? 'bg-[#B91C1C]/85 text-[#F3D37A] border-[#D4AF37]/70'
                      : 'bg-white/10 text-white/85 border-white/20 hover:border-[#D4AF37]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#F3D37A]' : ''}`} />
                  <span>{isSaved ? t.productModal.savedBtn : t.productModal.saveBtn}</span>
                </button>
              </div>

              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-2xl font-bold text-white tabular-nums">
                  {primaryModalPrice}
                </span>
                {discount > 0 && savedOptions.displayCurrency === 'USD' && (
                  <>
                    <span className="text-sm text-white/45 line-through tabular-nums">
                      {formatMoney(selectedProduct.price, settings.currency_symbol)}
                    </span>
                    <span className="text-xs font-semibold text-[#FCA5A5] tabular-nums">
                      -{discount}% {t.productModal.discountSuffix}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono tabular-nums text-white/70">
                {savedOptions.displayCurrency !== 'USD' && (
                  <>
                    <span>
                      USD:{' '}
                      <strong className="text-white">
                        {formatMoney(activePrice, settings.currency_symbol)}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>
                  BCV: <strong className="text-white">{formatVes(activePrice, effectiveBcv)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#F3D37A]">
                  Binance: {formatUsdt(activePrice)} ({formatVes(activePrice, effectiveBinance)})
                </span>
              </div>

              <p className="mt-4 text-sm text-white/80 leading-relaxed whitespace-pre-line">
                {displayDesc}
              </p>

              {/* Variants: Color */}
              {selectedProduct.variants.colors.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-medium text-white/70 mb-2">
                    {t.productModal.colorLabel} <strong className="text-white">{trAttr(selectedColor)}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedProduct.variants.colors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          selectedColor === color
                            ? 'crystal-crimson text-white border-[#D4AF37]'
                            : 'border-white/20 bg-white/10 text-white hover:border-[#D4AF37]/60'
                        }`}
                      >
                        {selectedColor === color && <Check className="w-3 h-3 text-[#F3D37A]" />}
                        {trAttr(color)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Variants: Size */}
              {selectedProduct.variants.sizes.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-medium text-white/70 mb-2">
                    {t.productModal.sizeLabel} <strong className="text-white">{trAttr(selectedSize)}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedProduct.variants.sizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          selectedSize === size
                            ? 'crystal-crimson text-white border-[#D4AF37]'
                            : 'border-white/20 bg-white/10 text-white hover:border-[#D4AF37]/60'
                        }`}
                      >
                        {trAttr(size)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quantity + Add to Cart */}
            <div className="pt-5 border-t border-white/12 flex items-center gap-3">
              <div className="flex items-center border border-white/20 rounded-lg bg-white/10 backdrop-blur-md">
                <button
                  type="button"
                  disabled={selectedProduct.stock === 0 || clampedQty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label={t.productModal.decreaseQtyAria}
                  className="p-2.5 text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-mono tabular-nums font-medium text-white">
                  {clampedQty}
                </span>
                <button
                  type="button"
                  disabled={selectedProduct.stock === 0 || clampedQty >= selectedProduct.stock}
                  onClick={() =>
                    setQty((q) => Math.min(Math.max(1, selectedProduct.stock), q + 1))
                  }
                  aria-label={t.productModal.increaseQtyAria}
                  className="p-2.5 text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={selectedProduct.stock === 0}
                onClick={() => {
                  addToCart(selectedProduct, clampedQty, selectedColor, selectedSize);
                  setSelectedProduct(null);
                }}
                className="crystal-crimson flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-white text-sm font-semibold disabled:opacity-40 transition-all cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4 text-[#F3D37A]" />
                <span>
                  {selectedProduct.stock === 0
                    ? t.productModal.outOfStockBtn
                    : t.productModal.addToCartBtn}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <div className="border-t border-white/12 bg-black/35 px-6 sm:px-8 py-6">
            <h3 className="font-serif text-lg font-semibold text-white mb-4">
              {t.productModal.relatedTitle}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {related.map((item) => {
                const relImg = sanitizeUrl(item.images[0] || '');
                const relBroken = !relImg || Boolean(failedImages[relImg]);
                const relPrice = item.sale_price ?? item.price;
                const relName = trProductName(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedProduct(item)}
                    className="crystal-card flex items-center gap-3 p-2.5 rounded-xl text-left transition-all cursor-pointer"
                  >
                    {!relBroken ? (
                      <img
                        src={relImg}
                        alt={relName}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        onError={() => markImageFailed(relImg)}
                        className="w-16 h-16 rounded-lg object-cover shrink-0 bg-black/40"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-lg shrink-0 bg-gradient-to-br from-[#7F1D1D]/30 to-black/75 flex items-center justify-center border border-white/10">
                        <Sparkles className="w-5 h-5 text-[#F3D37A]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{relName}</p>
                      <p className="text-xs font-semibold text-[#F3D37A] tabular-nums mt-1">
                        {formatMoney(relPrice, settings.currency_symbol)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
