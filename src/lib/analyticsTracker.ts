import {
  AnalyticsActionKey,
  AnalyticsEventBatch,
  AnalyticsRouteKey,
  ProductClickStat,
} from '../types';

const ANALYTICS_PENDING_KEY = 'yunzan_web_analytics_pending_v1';

export interface PendingAnalyticsBucket {
  date: string;
  hour: number;
  total_clicks: number;
  action_counts: Record<AnalyticsActionKey, number>;
  route_clicks: Record<AnalyticsRouteKey, number>;
  product_clicks: Record<string, ProductClickStat>;
}

type PendingBucketsMap = Record<string, PendingAnalyticsBucket>;

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeLocalAnalytics(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getCaracasDateAndHour(now = new Date()): { date: string; hour: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    const hourStr = parts.find((p) => p.type === 'hour')?.value;
    const parsedHour = Number(hourStr);

    if (year && month && day) {
      return {
        date: `${year}-${month}-${day}`,
        hour: Number.isFinite(parsedHour) ? parsedHour % 24 : now.getHours(),
      };
    }
  } catch {
    // Fallback below
  }
  return {
    date: now.toISOString().slice(0, 10),
    hour: now.getHours(),
  };
}

function emptyActionCounts(): Record<AnalyticsActionKey, number> {
  return {
    product: 0,
    cart: 0,
    category: 0,
    search: 0,
    social: 0,
    navigation: 0,
    other: 0,
  };
}

function emptyRouteCounts(): Record<AnalyticsRouteKey, number> {
  return {
    home: 0,
    cliente: 0,
    seguir: 0,
    other: 0,
  };
}

function sanitizeSafeId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 128);
}

function readPendingBuckets(): PendingBucketsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ANALYTICS_PENDING_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PendingBucketsMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePendingBuckets(map: PendingBucketsMap): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(ANALYTICS_PENDING_KEY);
    } else {
      localStorage.setItem(ANALYTICS_PENDING_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function getOrCreateCurrentBucket(map: PendingBucketsMap): PendingAnalyticsBucket {
  const { date, hour } = getCaracasDateAndHour();
  const key = `${date}#${hour}`;
  if (!map[key]) {
    map[key] = {
      date,
      hour,
      total_clicks: 0,
      action_counts: emptyActionCounts(),
      route_clicks: emptyRouteCounts(),
      product_clicks: {},
    };
  }
  return map[key];
}

export function getCurrentWebRoute(): AnalyticsRouteKey | 'admin' {
  if (typeof window === 'undefined') return 'home';
  const hashPath = (window.location.hash || '').replace(/^#/, '');
  const path = (hashPath || window.location.pathname || '/').toLowerCase();
  if (path.startsWith('/admin')) return 'admin';
  if (path.startsWith('/cliente')) return 'cliente';
  if (path.startsWith('/seguir')) return 'seguir';
  if (path === '/' || path === '') return 'home';
  return 'other';
}

function classifyClickTarget(target: EventTarget | null): {
  action: AnalyticsActionKey;
  productId?: string;
} {
  if (!(target instanceof Element)) {
    return { action: 'other' };
  }

  const productEl = target.closest<HTMLElement>('[data-analytics-product]');
  const actionEl = target.closest<HTMLElement>('[data-analytics-action]');
  const explicitAction = actionEl?.dataset.analyticsAction as AnalyticsActionKey | undefined;
  const productId = productEl?.dataset.analyticsProduct;

  if (explicitAction && explicitAction in emptyActionCounts()) {
    return { action: explicitAction, productId };
  }

  if (productId) {
    return { action: 'product', productId };
  }

  const linkOrBtn = target.closest<HTMLElement>('a, button, input, select');
  if (!linkOrBtn) {
    return { action: 'other' };
  }

  if (linkOrBtn.tagName === 'INPUT' || linkOrBtn.tagName === 'SELECT') {
    return { action: 'search' };
  }

  if (linkOrBtn instanceof HTMLAnchorElement) {
    const href = linkOrBtn.getAttribute('href') || '';
    if (href.includes('wa.me') || linkOrBtn.target === '_blank') {
      return { action: 'social' };
    }
    return { action: 'navigation' };
  }

  return { action: 'other' };
}

export function recordGlobalWebClick(target: EventTarget | null): void {
  const route = getCurrentWebRoute();
  if (route === 'admin') return;

  const { action, productId } = classifyClickTarget(target);
  const map = readPendingBuckets();
  const bucket = getOrCreateCurrentBucket(map);

  bucket.total_clicks += 1;
  bucket.action_counts[action] = (bucket.action_counts[action] || 0) + 1;
  bucket.route_clicks[route] = (bucket.route_clicks[route] || 0) + 1;

  if (productId) {
    const safeProdId = sanitizeSafeId(productId);
    if (safeProdId) {
      if (!bucket.product_clicks[safeProdId]) {
        bucket.product_clicks[safeProdId] = {
          product_id: safeProdId,
          clicks: 0,
          detail_views: 0,
          cart_adds: 0,
          saves: 0,
        };
      }
      bucket.product_clicks[safeProdId].clicks += 1;
    }
  }

  writePendingBuckets(map);
  notifyListeners();
}

export function recordProductEngagement(
  productId: string,
  kind: 'detail_view' | 'cart_add' | 'save'
): void {
  if (!productId) return;
  const route = getCurrentWebRoute();
  if (route === 'admin') return;

  const safeProdId = sanitizeSafeId(productId);
  if (!safeProdId) return;

  const map = readPendingBuckets();
  const bucket = getOrCreateCurrentBucket(map);

  if (!bucket.product_clicks[safeProdId]) {
    bucket.product_clicks[safeProdId] = {
      product_id: safeProdId,
      clicks: 0,
      detail_views: 0,
      cart_adds: 0,
      saves: 0,
    };
  }

  if (kind === 'detail_view') {
    bucket.product_clicks[safeProdId].detail_views += 1;
  } else if (kind === 'cart_add') {
    bucket.product_clicks[safeProdId].cart_adds += 1;
  } else if (kind === 'save') {
    bucket.product_clicks[safeProdId].saves += 1;
  }

  writePendingBuckets(map);
  notifyListeners();
}

export function getPendingAnalyticsAsBatches(): AnalyticsEventBatch[] {
  const map = readPendingBuckets();
  const out: AnalyticsEventBatch[] = [];
  for (const [key, bucket] of Object.entries(map)) {
    const productList = Object.values(bucket.product_clicks);
    if (bucket.total_clicks <= 0 && productList.length === 0) continue;
    out.push({
      id: `local-${key}`,
      user_id: 'local',
      date: bucket.date,
      hour: bucket.hour,
      total_clicks: Math.max(1, bucket.total_clicks),
      product_clicks: productList,
      action_counts: { ...bucket.action_counts },
      route_clicks: { ...bucket.route_clicks },
      created_at: new Date().toISOString(),
    });
  }
  return out;
}

export function getPendingClickCount(): number {
  const map = readPendingBuckets();
  return Object.values(map).reduce((sum, b) => sum + (b.total_clicks || 0), 0);
}

export function drainPendingAnalyticsBatches(userId: string): {
  batches: AnalyticsEventBatch[];
  rawSnapshot: PendingBucketsMap;
} {
  const safeUid = sanitizeSafeId(userId);
  const rawSnapshot = readPendingBuckets();
  const batches: AnalyticsEventBatch[] = [];
  const nowTs = Date.now();
  let seq = 0;

  for (const bucket of Object.values(rawSnapshot)) {
    const prodStats = Object.values(bucket.product_clicks).filter(
      (s) => s.clicks > 0 || s.detail_views > 0 || s.cart_adds > 0 || s.saves > 0
    );
    const totalClicks = Math.floor(bucket.total_clicks || 0);
    if (totalClicks <= 0 && prodStats.length === 0) continue;

    // Si solo hubo engagement de producto sin total_clicks, asegurar mínimo 1 conforme a regla Firestore
    const baseClicks = Math.max(1, totalClicks);
    const prodChunks: ProductClickStat[][] = [];
    for (let i = 0; i < prodStats.length; i += 40) {
      prodChunks.push(prodStats.slice(i, i + 40));
    }
    if (prodChunks.length === 0) {
      prodChunks.push([]);
    }

    prodChunks.forEach((chunk, chunkIdx) => {
      seq += 1;
      const isPrimaryChunk = chunkIdx === 0;
      const chunkClicks = isPrimaryChunk ? Math.min(5000, baseClicks) : 1;
      batches.push({
        id: `evt-${nowTs}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
        user_id: safeUid,
        date: bucket.date,
        hour: Math.min(23, Math.max(0, Math.floor(bucket.hour))),
        total_clicks: chunkClicks,
        product_clicks: chunk,
        action_counts: isPrimaryChunk ? { ...bucket.action_counts } : emptyActionCounts(),
        route_clicks: isPrimaryChunk ? { ...bucket.route_clicks } : emptyRouteCounts(),
        created_at: new Date().toISOString(),
      });
    });
  }

  if (batches.length > 0) {
    writePendingBuckets({});
    notifyListeners();
  }

  return { batches, rawSnapshot };
}

export function restorePendingAnalyticsBatches(snapshot: PendingBucketsMap): void {
  if (!snapshot || Object.keys(snapshot).length === 0) return;
  const current = readPendingBuckets();
  for (const [key, bucket] of Object.entries(snapshot)) {
    if (!current[key]) {
      current[key] = bucket;
      continue;
    }
    const target = current[key];
    target.total_clicks += bucket.total_clicks;
    for (const k of Object.keys(target.action_counts) as AnalyticsActionKey[]) {
      target.action_counts[k] = (target.action_counts[k] || 0) + (bucket.action_counts[k] || 0);
    }
    for (const r of Object.keys(target.route_clicks) as AnalyticsRouteKey[]) {
      target.route_clicks[r] = (target.route_clicks[r] || 0) + (bucket.route_clicks[r] || 0);
    }
    for (const [pid, stat] of Object.entries(bucket.product_clicks)) {
      if (!target.product_clicks[pid]) {
        target.product_clicks[pid] = { ...stat };
      } else {
        target.product_clicks[pid].clicks += stat.clicks;
        target.product_clicks[pid].detail_views += stat.detail_views;
        target.product_clicks[pid].cart_adds += stat.cart_adds;
        target.product_clicks[pid].saves += stat.saves;
      }
    }
  }
  writePendingBuckets(current);
  notifyListeners();
}
