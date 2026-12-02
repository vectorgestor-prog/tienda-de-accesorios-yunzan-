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
    <header className="sticky top-0 z-40 bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#18181B]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark + Logo */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A962] rounded"
        >
          {logoSrc && (
            <img
              src={logoSrc}
              alt={settings.store_name}
              referrerPolicy="no-referrer"
              className="h-9 w-9 object-contain rounded border border-[#C9A962]/30 bg-white p-0.5 shrink-0"
            />
          )}
          <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#18181B] group-hover:text-[#9A7B36] transition-colors">
            {settings.store_name}
          </span>
        </Link>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#18181B]/75">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                isActive(link.to)
                  ? 'text-[#18181B] border-[#C9A962]'
                  : 'border-transparent hover:text-[#18181B] hover:border-[#C9A962]/50'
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
            aria-label="Abrir carrito de compras"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-[#18181B] text-[#FAF7F2] hover:bg-[#27272A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#C9A962]" />
            <span>Carrito</span>
            <span className="font-mono tabular-nums text-[#C9A962] font-semibold">
              ({totalItems})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="md:hidden p-2 rounded-md text-[#18181B] hover:bg-[#F3EDE2] transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <nav className="md:hidden border-t border-[#18181B]/10 bg-[#FAF7F2] px-4 py-3 space-y-1">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                isActive(link.to)
                  ? 'bg-[#F3EDE2] text-[#18181B]'
                  : 'text-[#18181B]/75 hover:bg-[#F3EDE2]/60'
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
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md border border-[#18181B]/15 bg-white text-sm font-medium text-[#18181B] hover:bg-[#F3EDE2] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#9A7B36]" />
                <span>Opciones Guardadas</span>
              </span>
              {savedOptions.savedProductIds.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#9A7B36]">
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
