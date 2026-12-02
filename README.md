# Adornos Elegantes Yunzan — Tienda Online, CRM con KYC y Panel Súper Usuario

Tienda online responsive (PC, Mac, Android e iPhone), instalable como PWA con modo offline real y lista para desplegar en **Vercel**, **GitHub Pages** y **Firebase Hosting**, respaldada por **Firebase (Firestore + Google Auth)** y **Google Maps Platform**.

---

## 1. Estructura Principal

```text
├── .github/workflows/deploy.yml   # Build y despliegue automático en GitHub Pages
├── .firebaserc / firebase.json    # Configuración de Firebase Hosting y Firestore Rules
├── vercel.json / .nvmrc           # Configuración de despliegue SPA/PWA en Vercel (Node 22)
├── cloudflare/                    # Worker y config para Cloudflare Turnstile anti-bot
├── public/
│   ├── 404.html / robots.txt      # Fallback SPA y directivas de rastreo
│   ├── icon.svg / pwa-*.png       # Íconos PWA multiplataforma (PC, Mac, Android, iOS)
│   └── assets/aistudio/...        # Logo oficial de Adornos Elegantes Yunzan
├── firestore.rules                # Reglas de seguridad Firestore (solo admin borra inventario)
├── firebase-applet-config.json    # Configuración del proyecto Firebase conectado
└── src/
    ├── lib/firebase.ts            # Inicialización Firebase Auth + Firestore persistente
    ├── lib/firestoreStore.ts      # Consultas, suscripción en tiempo real y bootstrap no destructivo
    ├── utils/localDb.ts           # Almacenamiento IndexedDB offline-first
    ├── utils/offlineSync.ts       # Cola offline + registro de eliminaciones explícitas de admin
    ├── utils/storeLocation.ts     # Ubicación GPS actual + Places API (New) para dirección exacta
    └── context/StoreContext.tsx   # Estado global con preservación no destructiva del inventario
```

---

## 2. Preservación de Inventario ante Actualizaciones

- Toda actualización de la aplicación, recarga o sincronización de caché PWA **conserva íntegro el inventario existente** en IndexedDB y Firestore.
- Los nuevos productos agregados por la tienda (en línea o fuera de línea) se fusionan sin reemplazar ni borrar artículos previos.
- **Únicamente el Administrador autenticado** (desde `/admin` y validado en `firestore.rules`) puede eliminar productos del catálogo; dichas eliminaciones quedan registradas para evitar que artículos eliminados reaparezcan al actualizar.

---

## 3. Variables de Entorno

Copia `.env.example` o configura las variables en **Vercel → Project Settings → Environment Variables** y en **GitHub → Settings → Secrets and variables → Actions**:

| Variable | Uso | Obligatoria |
| :--- | :--- | :--- |
| `VITE_GOOGLE_MAPS_API_KEY` | Mapa interactivo y dirección de sede actual (Maps JS + Places API New) | Sí (para mapa) |
| `VITE_BASE_PATH` | `/` en Vercel/Firebase Hosting, `/nombre-repo/` en GitHub Pages | Automática |
| `VITE_TURNSTILE_SITE_KEY` | Site Key pública de Cloudflare Turnstile | Opcional |
| `VITE_TURNSTILE_VERIFY_URL` | URL pública `/verify` del Cloudflare Worker | Opcional |

---

## 4. Despliegue

### Opción A: Vercel (`vercel.json` incluido)
1. Importa el repositorio en [Vercel](https://vercel.com/new).
2. Framework preset: **Vite** (`installCommand: npm ci`, `buildCommand: npm run build`, `outputDirectory: dist`).
3. Agrega las variables `VITE_*` necesarias y despliega.

### Opción B: GitHub Pages (`.github/workflows/deploy.yml` incluido)
1. Ve a **Settings → Pages → Build and deployment → Source** y elige **GitHub Actions**.
2. Agrega los secrets `VITE_GOOGLE_MAPS_API_KEY` (y opcionales de Turnstile) en **Settings → Secrets and variables → Actions**.
3. Cada `push` a `main` valida TypeScript, valida `firestore.rules` y publica `dist/` automáticamente.

### Opción C: Firebase Hosting + Reglas Firestore (`firebase.json` incluido)
```bash
npm ci
npm run build
npx firebase deploy
```

---

**Desarrollado por Carlos Smith Zambrano Gonzalez – Desarrollo de Software | empresaalhadiqainvest@gmail.com | WhatsApp 0422-0273766**
