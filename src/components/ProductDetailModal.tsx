import React, { useEffect, useState } from 'react';
import { Check, Heart, Minus, Plus, ShoppingBag, X, ZoomIn } from 'lucide-react';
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
    addToCart,
    settings,
    rates,
    savedOptions,
    toggleSavedProduct,
  } = useStore();
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [qty, setQty] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState('50% 50%');

  useEffect(() => {
    if (!selectedProduct) return;
    setActiveImgIdx(0);
    setSelectedColor(selectedProduct.variants.colors[0] || '');
    setSelectedSize(selectedProduct.variants.sizes[0] || '');
    setQty(1);
    setZoomed(false);
  }, [selectedProduct]);

  if (!selectedProduct) return null;

  const images = selectedProduct.images.length > 0 ? selectedProduct.images : [''];
  const currentImage = sanitizeUrl(images[activeImgIdx] || images[0] || '');
  const activePrice = selectedProduct.sale_price ?? selectedProduct.price;
  const discount = getDiscountPercent(selectedProduct.price, selectedProduct.sale_price);

  const related = products
    .filter(
      (p) =>
        p.id !== selectedProduct.id &&
        p.active &&
        p.category_slug === selectedProduct.category_slug
    )
    .slice(0, 3);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      onClick={() => setSelectedProduct(null)}
    >
      <div
        className="relative w-full max-w-4xl bg-[#FAF7F2] rounded-xl shadow-2xl border border-[#18181B]/10 overflow-hidden my-auto max-h-[90dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setSelectedProduct(null)}
          aria-label="Cerrar detalle de producto"
          className="absolute top-4 right-4 z-20 p-2 rounded-md bg-white/90 text-[#18181B] hover:bg-white shadow-sm cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left: Multi-image Gallery with Zoom */}
          <div className="md:col-span-6 bg-[#F3EDE2] p-5 flex flex-col gap-3">
            <div
              onClick={() => setZoomed((prev) => !prev)}
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setZoomed(false)}
              className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-white cursor-zoom-in border border-[#18181B]/10"
            >
              {currentImage && (
                <img
                  src={currentImage}
                  alt={selectedProduct.name}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  style={{
                    transformOrigin: zoomOrigin,
                    transform: zoomed ? 'scale(1.85)' : 'scale(1)',
                  }}
                  className="w-full h-full object-cover transition-transform duration-200"
                />
              )}
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#18181B]/75 text-[#FAF7F2] text-xs">
                <ZoomIn className="w-3.5 h-3.5" />
                {zoomed ? 'Click para alejar' : 'Click para zoom'}
              </span>
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-4 gap-2.5">
                {images.map((img, i) => {
                  const clean = sanitizeUrl(img);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setActiveImgIdx(i);
                        setZoomed(false);
                      }}
                      className={`aspect-square rounded-md overflow-hidden border-2 transition-all cursor-pointer ${
                        activeImgIdx === i
                          ? 'border-[#9A7B36]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      {clean && (
                        <img
                          src={clean}
                          alt={`${selectedProduct.name} vista ${i + 1}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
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
              <div className="flex items-center gap-2 text-xs text-[#18181B]/60 uppercase tracking-wider pr-8">
                <span>{selectedProduct.category_slug}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {selectedProduct.stock > 0
                    ? `${selectedProduct.stock} disponibles`
                    : 'Sin existencias'}
                </span>
                {selectedProduct.stock > 0 && selectedProduct.stock <= 5 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#9A7B36] font-semibold">¡Últimas unidades!</span>
                  </>
                )}
              </div>

              <div className="mt-2 flex items-start justify-between gap-3">
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B] leading-tight">
                  {selectedProduct.name}
                </h2>
                <button
                  type="button"
                  onClick={() => toggleSavedProduct(selectedProduct.id)}
                  aria-label={isSaved ? 'Quitar de guardados' : 'Guardar producto'}
                  aria-pressed={isSaved}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSaved
                      ? 'bg-[#18181B] text-[#C9A962] border-[#18181B]'
                      : 'bg-white text-[#18181B]/80 border-[#18181B]/15 hover:border-[#C9A962]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#C9A962]' : ''}`} />
                  <span>{isSaved ? 'Guardado' : 'Guardar'}</span>
                </button>
              </div>

              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-2xl font-bold text-[#18181B] tabular-nums">
                  {primaryModalPrice}
                </span>
                {discount > 0 && savedOptions.displayCurrency === 'USD' && (
                  <>
                    <span className="text-sm text-[#18181B]/45 line-through tabular-nums">
                      {formatMoney(selectedProduct.price, settings.currency_symbol)}
                    </span>
                    <span className="text-xs font-semibold text-[#B91C1C]">-{discount}%</span>
                  </>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono tabular-nums text-[#18181B]/65">
                {savedOptions.displayCurrency !== 'USD' && (
                  <>
                    <span>
                      USD: <strong>{formatMoney(activePrice, settings.currency_symbol)}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>
                  BCV: <strong>{formatVes(activePrice, effectiveBcv)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#9A7B36]">
                  Binance: {formatUsdt(activePrice)} ({formatVes(activePrice, effectiveBinance)})
                </span>
              </div>

              <p className="mt-4 text-sm text-[#18181B]/75 leading-relaxed">
                {selectedProduct.description}
              </p>

              {/* Variants: Color */}
              {selectedProduct.variants.colors.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-medium text-[#18181B]/70 mb-2">
                    Color / Acabado: <strong className="text-[#18181B]">{selectedColor}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedProduct.variants.colors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                          selectedColor === color
                            ? 'border-[#18181B] bg-[#18181B] text-[#FAF7F2]'
                            : 'border-[#18181B]/20 bg-white text-[#18181B] hover:border-[#C9A962]'
                        }`}
                      >
                        {selectedColor === color && <Check className="w-3 h-3 text-[#C9A962]" />}
                        {color}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Variants: Size */}
              {selectedProduct.variants.sizes.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-medium text-[#18181B]/70 mb-2">
                    Tamaño: <strong className="text-[#18181B]">{selectedSize}</strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedProduct.variants.sizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                          selectedSize === size
                            ? 'border-[#18181B] bg-[#18181B] text-[#FAF7F2]'
                            : 'border-[#18181B]/20 bg-white text-[#18181B] hover:border-[#C9A962]'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quantity + Add to Cart */}
            <div className="pt-5 border-t border-[#18181B]/10 flex items-center gap-3">
              <div className="flex items-center border border-[#18181B]/20 rounded-md bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Disminuir cantidad"
                  className="p-2.5 text-[#18181B] hover:bg-[#F3EDE2] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-mono tabular-nums font-medium">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(selectedProduct.stock || 99, q + 1))}
                  aria-label="Aumentar cantidad"
                  className="p-2.5 text-[#18181B] hover:bg-[#F3EDE2] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={selectedProduct.stock === 0}
                onClick={() => {
                  addToCart(selectedProduct, qty, selectedColor, selectedSize);
                  setSelectedProduct(null);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 text-[#C9A962]" />
                <span>
                  {selectedProduct.stock === 0 ? 'Producto Agotado' : 'Agregar al Carrito'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <div className="border-t border-[#18181B]/10 bg-white px-6 sm:px-8 py-6">
            <h3 className="font-serif text-lg font-semibold text-[#18181B] mb-4">
              También te puede interesar
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {related.map((item) => {
                const relImg = sanitizeUrl(item.images[0] || '');
                const relPrice = item.sale_price ?? item.price;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedProduct(item)}
                    className="flex items-center gap-3 p-2.5 rounded-lg border border-[#18181B]/10 hover:border-[#C9A962] text-left transition-colors cursor-pointer"
                  >
                    {relImg && (
                      <img
                        src={relImg}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-16 h-16 rounded object-cover shrink-0 bg-[#F3EDE2]"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#18181B] truncate">{item.name}</p>
                      <p className="text-xs font-semibold text-[#9A7B36] tabular-nums mt-1">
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
