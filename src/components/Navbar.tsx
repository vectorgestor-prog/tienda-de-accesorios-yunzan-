import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, ShoppingBag, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { sanitizeUrl } from '../utils/formatters';
import { PWAInstallButton } from './PWAInstallButton';

export const Navbar: React.FC = () => {
  const { cart, setCartOpen, settings, savedOptions, setSidebarOpen } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const logoSrc = sanitizeUrl(settings.logo_url);

  const navLinks = [
    { label: 'Catálogo', to: '/' },
    { label: 'Seguir Pedido', to: '/seguir' },
    { label: 'Mi Cuenta', to: '/cliente' },
    { label: 'Admin', to: '/admin' },
  ];

  const isActive = (to: string) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <header className="sticky top-0 z-40 bg-black/55 backdrop-blur-2xl border-b border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark + Circular Emblem Logo */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-lg"
        >
          {logoSrc && (
            <span className="h-10 w-10 rounded-full overflow-hidden ring-1 ring-[#D4AF37]/80 shadow-[0_0_18px_rgba(220,38,38,0.4)] bg-[#991B1B] shrink-0">
              <img
                src={logoSrc}
                alt={settings.store_name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover scale-[1.07]"
              />
            </span>
          )}
          <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-white group-hover:text-[#F3D37A] transition-colors">
            {settings.store_name}
          </span>
        </Link>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          data-analytics-action="navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-white/75"
        >
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                isActive(link.to)
                  ? 'text-white border-[#D4AF37]'
                  : 'border-transparent hover:text-[#F3D37A] hover:border-[#DC2626]/80'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Install App + Primary Action (Cart) + Mobile Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <PWAInstallButton variant="navbar" />
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            data-analytics-action="cart"
            aria-label="Abrir carrito de compras"
            className="crystal-crimson inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#F3D37A]" />
            <span>Carrito</span>
            <span className="font-mono tabular-nums text-[#F3D37A] font-semibold">
              ({totalItems})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="md:hidden p-2 rounded-lg text-white hover:bg-white/10 border border-white/15 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <nav className="md:hidden border-t border-white/15 bg-[#0A080C]/92 backdrop-blur-2xl px-4 py-3 space-y-1.5">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors border ${
                isActive(link.to)
                  ? 'bg-[#B91C1C]/35 text-white border-[#D4AF37]/50'
                  : 'text-white/80 border-transparent hover:bg-white/10'
              }`}
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setSidebarOpen(true);
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-white/20 bg-white/10 text-sm font-medium text-white hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#F3D37A]" />
                <span>Opciones Guardadas</span>
              </span>
              {savedOptions.savedProductIds.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#F3D37A]">
                  ({savedOptions.savedProductIds.length})
                </span>
              )}
            </button>
            <PWAInstallButton
              variant="mobile-menu"
              onAction={() => setMobileOpen(false)}
            />
          </div>
        </nav>
      )}
    </header>
  );
};
