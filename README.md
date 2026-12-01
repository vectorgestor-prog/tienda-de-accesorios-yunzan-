# Adornos Elegantes Yunzan — Tienda Online, CRM con KYC y Panel Súper Usuario

Tienda online estática, responsive (mobile-first), instalable como PWA y lista para desplegar gratuitamente en **GitHub Pages**, respaldada por **Supabase** (PostgreSQL + Auth + Storage con RLS) y **Google Maps Platform**.

---

## 1. Estructura de Carpetas

```text
├── .github/workflows/deploy.yml   # Build y despliegue automático en GitHub Pages
├── public/
│   ├── assets/aistudio/...        # Logo oficial de Adornos Elegantes Yunzan
│   ├── icon.svg                   # Ícono vectorial PWA / Favicon
│   ├── pwa-192x192.png            # Ícono PWA estándar 192px
│   ├── pwa-512x512.png            # Ícono PWA estándar 512px
│   ├── pwa-maskable-512x512.png   # Ícono PWA maskable con margen seguro
│   └── apple-touch-icon.png       # Ícono iOS Safari 180px
├── supabase/
│   └── schema.sql                 # Tablas, secuencias YZ, funciones RPC, buckets y RLS
├── src/
│   ├── assets/images/             # Fotografías de estudio del catálogo inicial
│   ├── components/
│   │   ├── AdminCRMPanel.tsx      # Control personalizado por cliente y revisión KYC
│   │   ├── CartDrawer.tsx         # Carrito lateral, barra de envío gratis y checkout WhatsApp
│   │   ├── FlashDeals.tsx         # Ofertas relámpago con cuenta regresiva
│   │   ├── Footer.tsx             # Sellos de confianza, botón PWA y firma
│   │   ├── HeroBanner.tsx         # Banner rotativo editorial
│   │   ├── InvoiceModal.tsx       # Factura Digital imprimible (normativa Venezuela SENIAT)
│   │   ├── Navbar.tsx             # Barra de navegación principal
│   │   ├── ProductCard.tsx        # Tarjeta de producto con % descuento, stock bajo y precio Bs. BCV
│   │   ├── ProductDetailModal.tsx # Galería multi-imagen con zoom, variantes y tasas BCV/Binance
│   │   ├── PWAInstallButton.tsx   # Prompt de instalación PWA y detector offline
│   │   ├── RatesBar.tsx           # Ticker diario oficial BCV y Binance P2P USDT/Bs
│   │   ├── StoreLocationMap.tsx   # Ubicación de la sede en Google Maps
│   │   └── WhatsAppFab.tsx        # Botón flotante de WhatsApp
│   ├── context/StoreContext.tsx   # Estado global sincronizado con Supabase + fallback local
│   ├── data/seedData.ts           # 12 productos de ejemplo, métodos de pago y facturas demo
│   ├── hooks/                     # usePWAInstall, useOnlineStatus
│   ├── lib/supabase.ts            # Cliente Supabase seguro (solo clave anon pública)
│   ├── pages/
│   │   ├── HomePage.tsx           # Tienda pública con buscador, filtros y sede en mapa
│   │   ├── TrackOrderPage.tsx     # Seguimiento de pedido con línea de tiempo (YZ-XXXXX)
│   │   ├── ClientPortalPage.tsx   # Registro CRM, carga KYC WebP y facturas digitales del cliente
│   │   └── AdminPage.tsx          # Panel Súper Usuario (/admin) con libro de ventas y tasas
│   ├── types/index.ts             # Tipos TypeScript
│   └── utils/
│       ├── exchangeRates.ts       # Sincronización diaria automática BCV Oficial y Binance P2P USDT
│       ├── formatters.ts          # Desglose fiscal IVA/IGTF, moneda USD/Bs/USDT y enlaces WhatsApp
│       └── imageCompressor.ts     # Compresión automática en navegador a WebP (máx. 800px)
├── .env.example
├── index.html
├── package.json
├── package-lock.json          # Versiones exactas para builds reproducibles (npm ci)
└── vite.config.ts
```

---

## 2. Configuración Inicial de Supabase (100% Gratis)

1. Crea una cuenta y un nuevo proyecto en [Supabase](https://supabase.com).
2. Ve a **SQL Editor** → **New Query**, pega el contenido completo de `supabase/schema.sql` y haz clic en **Run**.
   - Esto crea todas las tablas (`profiles`, `store_settings`, `categories`, `banners`, `products`, `crm_customers`, `orders`, `invoices`, `completed_transactions`, `reviews`).
   - Crea las funciones RPC seguras `place_store_order` (genera códigos secuenciales `YZ-00123`, emite la Factura Digital SENIAT con `N° Factura` y `N° de Control`, código de socio `smith solutions` y origen `Web Oficial`), `track_store_order` y el trigger automático que registra cada pedido marcado como `Entregado` en `completed_transactions`.
   - Configura **Row Level Security (RLS)** para que **solo el rol `admin`** pueda modificar productos, banners, categorías, pedidos, aprobación KYC y configuración de tienda.
   - Crea los buckets de Storage `product-images` (lectura pública) y `kyc-docs` (privado: solo el cliente dueño y el administrador acceden mediante URLs firmadas).
3. Copia tus credenciales públicas en **Project Settings → API**:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public key` → `VITE_SUPABASE_ANON_KEY`
   - *(Nunca uses la `service_role` key en el frontend.)*

---

## 3. Cómo Crear el Primer Usuario Súper Administrador (`admin`)

El archivo `supabase/schema.sql` asigna automáticamente el rol `admin` al correo **`vectorgestor@gmail.com`** al registrarse o crearse en Supabase Auth.

1. En tu panel de Supabase ve a **Authentication → Users → Add user → Create new user** (o regístrate desde la tienda en `#/cliente`) usando el correo **`vectorgestor@gmail.com`** y tu contraseña elegida.
2. Si el usuario ya existía antes de ejecutar `schema.sql`, promuévelo en **SQL Editor**:

```sql
update public.profiles
set role = 'admin'
where lower(email) = 'vectorgestor@gmail.com';
```

3. Inicia sesión en `#/admin` con ese correo y tu contraseña. Desde el botón **Cargar 12 Productos Demo** en el Dashboard podrás poblar inmediatamente el catálogo inicial en tu base de datos.

---

## 4. Configuración de Google Maps Platform (Sede de la Tienda)

1. Habilita **Maps JavaScript API** en tu proyecto de Google Cloud.
2. Restringe tu clave API por **Referentes HTTP** (por ejemplo `https://tu-usuario.github.io/*` y `http://localhost:3000/*`) y limita la clave únicamente a **Maps JavaScript API**.
3. Configura la variable `VITE_GOOGLE_MAPS_API_KEY`.
4. Desde `#/admin → Configuración`, puedes editar la dirección, horario y coordenadas GPS exactas de tu sede (o usar el botón **Usar mi GPS actual**).

---

## 5. Despliegue Automático en GitHub Pages

1. Sube este repositorio a GitHub en la rama `main`:
   ```bash
   git init
   git add .
   git commit -m "Lanzamiento inicial Adornos Elegantes Yunzan"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/adornos-elegantes-yunzan.git
   git push -u origin main
   ```
2. En GitHub ve a **Settings → Secrets and variables → Actions → New repository secret** y agrega:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GOOGLE_MAPS_API_KEY`
3. Ve a **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
4. Cada `push` a `main` ejecutará `.github/workflows/deploy.yml`, configurará `VITE_BASE_PATH` automáticamente y publicará tu tienda en `https://TU-USUARIO.github.io/adornos-elegantes-yunzan/`.
5. **Despliegue manual alternativo:** también puedes compilar y publicar manualmente ejecutando `npm run deploy` (usa `gh-pages -d dist`).

---

## 6. Seguridad Anti-Bot con Cloudflare Turnstile

1. La carpeta `cloudflare/` incluye `turnstile-worker.js` y `wrangler.toml` ya configurados con CORS restringido a **`https://vectorgestor-prog.github.io`**.
2. Despliega el Worker en Cloudflare:
   ```bash
   cd cloudflare
   npx wrangler secret put TURNSTILE_SECRET_KEY
   npx wrangler deploy
   ```
3. Configura la **Site Key pública** y la **URL del Worker (`/verify`)** desde `#/admin → Configuración → Seguridad de Pedidos (Cloudflare Turnstile)` o mediante los secretos `VITE_TURNSTILE_SITE_KEY` y `VITE_TURNSTILE_VERIFY_URL` en GitHub Actions.

---

**Desarrollado por Carlos Smith Zambrano Gonzalez – Desarrollo de Software | empresaalhadiqainvest@gmail.com | WhatsApp 0422-0273766**
