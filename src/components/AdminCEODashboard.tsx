import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Eye,
  Flame,
  Heart,
  MousePointerClick,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import {
  getCaracasDateAndHour,
  getPendingAnalyticsAsBatches,
  getPendingClickCount,
  subscribeLocalAnalytics,
} from '../lib/analyticsTracker';
import { AnalyticsActionKey, AnalyticsEventBatch, AnalyticsRouteKey } from '../types';
import { formatMoney, sanitizeCsvCell, sanitizeUrl } from '../utils/formatters';

type TimeRange = 'today' | '7d' | '30d' | 'all';
type RankingMode = 'sold' | 'popular' | 'combined';

interface ProductPerformanceRow {
  productId: string;
  name: string;
  categoryName: string;
  image: string;
  stock: number;
  price: number;
  clicks: number;
  detailViews: number;
  cartAdds: number;
  saves: number;
  unitsSold: number;
  revenueUsd: number;
  popularityScore: number;
}

const ACTION_COLORS: Record<AnalyticsActionKey, { color: string; bgClass: string }> = {
  product: { color: '#F3D37A', bgClass: 'bg-[#F3D37A]' },
  cart: { color: '#EF4444', bgClass: 'bg-[#EF4444]' },
  category: { color: '#F59E0B', bgClass: 'bg-[#F59E0B]' },
  search: { color: '#E5E7EB', bgClass: 'bg-white/85' },
  social: { color: '#34D399', bgClass: 'bg-emerald-400' },
  navigation: { color: '#FB7185', bgClass: 'bg-rose-400' },
  other: { color: '#9CA3AF', bgClass: 'bg-white/45' },
};

function getLastNDaysCaracas(days: number): string[] {
  const result: string[] = [];
  const now = Date.now();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 86_400_000);
    result.push(getCaracasDateAndHour(d).date);
  }
  return result;
}

function formatShortDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

export const AdminCEODashboard: React.FC = () => {
  const {
    products,
    categories,
    orders,
    analyticsEvents,
    settings,
    flushPendingAnalytics,
    refreshData,
  } = useStore();
  const { t, dateLocale, trProductName, trCategory } = useI18n();

  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [rankingMode, setRankingMode] = useState<RankingMode>('combined');
  const [localTick, setLocalTick] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [hoveredAction, setHoveredAction] = useState<AnalyticsActionKey | null>(null);

  const actionMeta = useMemo<
    Record<AnalyticsActionKey, { label: string; color: string; bgClass: string }>
  >(
    () => ({
      product: { label: t.ceo.actionProduct, ...ACTION_COLORS.product },
      cart: { label: t.ceo.actionCart, ...ACTION_COLORS.cart },
      category: { label: t.ceo.actionCategory, ...ACTION_COLORS.category },
      search: { label: t.ceo.actionSearch, ...ACTION_COLORS.search },
      social: { label: t.ceo.actionSocial, ...ACTION_COLORS.social },
      navigation: { label: t.ceo.actionNavigation, ...ACTION_COLORS.navigation },
      other: { label: t.ceo.actionOther, ...ACTION_COLORS.other },
    }),
    [t]
  );

  const routeLabels = useMemo<Record<AnalyticsRouteKey, string>>(
    () => ({
      home: t.ceo.routeHome,
      cliente: t.ceo.routeCliente,
      seguir: t.ceo.routeSeguir,
      other: t.ceo.routeOther,
    }),
    [t]
  );

  useEffect(() => {
    return subscribeLocalAnalytics(() => setLocalTick((v) => v + 1));
  }, []);

  const pendingBatches = useMemo(() => {
    void localTick;
    return getPendingAnalyticsAsBatches();
  }, [localTick]);

  const pendingClickCount = useMemo(() => {
    void localTick;
    return getPendingClickCount();
  }, [localTick]);

  const allBatches: AnalyticsEventBatch[] = useMemo(
    () => [...analyticsEvents, ...pendingBatches],
    [analyticsEvents, pendingBatches]
  );

  const todayCaracas = useMemo(() => {
    void localTick;
    return getCaracasDateAndHour().date;
  }, [localTick]);

  const cutoffDate = useMemo(() => {
    if (timeRange === 'today') return todayCaracas;
    if (timeRange === '7d') return getLastNDaysCaracas(7)[0];
    if (timeRange === '30d') return getLastNDaysCaracas(30)[0];
    return '';
  }, [timeRange, todayCaracas]);

  const filteredBatches = useMemo(() => {
    if (timeRange === 'all') return allBatches;
    if (timeRange === 'today') return allBatches.filter((b) => b.date === todayCaracas);
    return allBatches.filter((b) => b.date >= cutoffDate);
  }, [allBatches, timeRange, todayCaracas, cutoffDate]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'Cancelado') return false;
      if (timeRange === 'all') return true;
      const orderDate = getCaracasDateAndHour(new Date(o.created_at)).date;
      if (timeRange === 'today') return orderDate === todayCaracas;
      return orderDate >= cutoffDate;
    });
  }, [orders, timeRange, todayCaracas, cutoffDate]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.slug, trCategory(c));
    return map;
  }, [categories, trCategory]);

  const {
    totalClicks,
    todayClicks,
    actionTotals,
    routeTotals,
    hourlyTotals,
    dailyClicksMap,
    productPerformance,
  } = useMemo(() => {
    let clicksSum = 0;
    let todaySum = 0;
    const actions: Record<AnalyticsActionKey, number> = {
      product: 0,
      cart: 0,
      category: 0,
      search: 0,
      social: 0,
      navigation: 0,
      other: 0,
    };
    const routes: Record<AnalyticsRouteKey, number> = {
      home: 0,
      cliente: 0,
      seguir: 0,
      other: 0,
    };
    const hours = Array.from({ length: 24 }, () => 0);
    const dailyMap = new Map<string, number>();

    const prodAgg = new Map<
      string,
      {
        clicks: number;
        detailViews: number;
        cartAdds: number;
        saves: number;
        orderUnits: number;
        orderRevenue: number;
      }
    >();

    const ensureProd = (pid: string) => {
      let cur = prodAgg.get(pid);
      if (!cur) {
        cur = {
          clicks: 0,
          detailViews: 0,
          cartAdds: 0,
          saves: 0,
          orderUnits: 0,
          orderRevenue: 0,
        };
        prodAgg.set(pid, cur);
      }
      return cur;
    };

    for (const batch of allBatches) {
      if (batch.date === todayCaracas) {
        todaySum += batch.total_clicks;
      }
    }

    for (const batch of filteredBatches) {
      clicksSum += batch.total_clicks;
      if (batch.date) {
        dailyMap.set(batch.date, (dailyMap.get(batch.date) || 0) + batch.total_clicks);
      }
      const h = Math.min(23, Math.max(0, Math.floor(batch.hour || 0)));
      hours[h] += batch.total_clicks;

      for (const key of Object.keys(actions) as AnalyticsActionKey[]) {
        actions[key] += batch.action_counts?.[key] || 0;
      }
      for (const rKey of Object.keys(routes) as AnalyticsRouteKey[]) {
        routes[rKey] += batch.route_clicks?.[rKey] || 0;
      }
      for (const pc of batch.product_clicks || []) {
        const entry = ensureProd(pc.product_id);
        entry.clicks += pc.clicks || 0;
        entry.detailViews += pc.detail_views || 0;
        entry.cartAdds += pc.cart_adds || 0;
        entry.saves += pc.saves || 0;
      }
    }

    for (const ord of filteredOrders) {
      for (const item of ord.items || []) {
        const entry = ensureProd(item.product_id);
        entry.orderUnits += Math.max(0, Number(item.quantity) || 0);
        entry.orderRevenue +=
          Math.max(0, Number(item.unit_price) || 0) * Math.max(0, Number(item.quantity) || 0);
      }
    }

    const rows: ProductPerformanceRow[] = [];
    const seenIds = new Set<string>();

    for (const p of products) {
      seenIds.add(p.id);
      const agg = prodAgg.get(p.id);
      const unitPrice = p.sale_price ?? p.price;
      const unitsSold =
        timeRange === 'all'
          ? Math.max(p.sales_count || 0, agg?.orderUnits || 0)
          : agg?.orderUnits || 0;
      const revenueUsd =
        agg && agg.orderRevenue > 0
          ? agg.orderRevenue
          : unitsSold * Math.max(0, unitPrice);
      const clicks = agg?.clicks || 0;
      const detailViews = agg?.detailViews || 0;
      const cartAdds = agg?.cartAdds || 0;
      const saves = agg?.saves || 0;
      const popularityScore =
        clicks * 1 + detailViews * 2 + saves * 3 + cartAdds * 4 + unitsSold * 6;

      rows.push({
        productId: p.id,
        name: trProductName(p),
        categoryName: categoryMap.get(p.category_slug) || trCategory(p.category_slug),
        image: sanitizeUrl(p.images[0] || ''),
        stock: p.stock,
        price: unitPrice,
        clicks,
        detailViews,
        cartAdds,
        saves,
        unitsSold,
        revenueUsd,
        popularityScore,
      });
    }

    for (const [pid, agg] of prodAgg.entries()) {
      if (seenIds.has(pid)) continue;
      const unitsSold = agg.orderUnits;
      const popularityScore =
        agg.clicks * 1 +
        agg.detailViews * 2 +
        agg.saves * 3 +
        agg.cartAdds * 4 +
        unitsSold * 6;
      if (popularityScore === 0) continue;
      rows.push({
        productId: pid,
        name: `ID (${pid.slice(0, 12)})`,
        categoryName: '—',
        image: '',
        stock: 0,
        price: 0,
        clicks: agg.clicks,
        detailViews: agg.detailViews,
        cartAdds: agg.cartAdds,
        saves: agg.saves,
        unitsSold,
        revenueUsd: agg.orderRevenue,
        popularityScore,
      });
    }

    return {
      totalClicks: clicksSum,
      todayClicks: todaySum,
      actionTotals: actions,
      routeTotals: routes,
      hourlyTotals: hours,
      dailyClicksMap: dailyMap,
      productPerformance: rows,
    };
  }, [
    allBatches,
    filteredBatches,
    filteredOrders,
    products,
    categoryMap,
    timeRange,
    todayCaracas,
    trProductName,
    trCategory,
  ]);

  const rankedProducts = useMemo(() => {
    const copy = [...productPerformance];
    if (rankingMode === 'sold') {
      copy.sort(
        (a, b) =>
          b.unitsSold - a.unitsSold ||
          b.revenueUsd - a.revenueUsd ||
          b.popularityScore - a.popularityScore
      );
    } else if (rankingMode === 'popular') {
      copy.sort(
        (a, b) =>
          b.clicks +
          b.detailViews * 2 +
          b.cartAdds * 3 +
          b.saves * 2 -
          (a.clicks + a.detailViews * 2 + a.cartAdds * 3 + a.saves * 2) ||
          b.unitsSold - a.unitsSold
      );
    } else {
      copy.sort(
        (a, b) =>
          b.popularityScore - a.popularityScore ||
          b.unitsSold - a.unitsSold ||
          b.clicks - a.clicks
      );
    }
    return copy;
  }, [productPerformance, rankingMode]);

  const topSeller = useMemo(() => {
    return [...productPerformance].sort(
      (a, b) => b.unitsSold - a.unitsSold || b.revenueUsd - a.revenueUsd
    )[0];
  }, [productPerformance]);

  const topPopular = useMemo(() => {
    return [...productPerformance].sort(
      (a, b) =>
        b.clicks +
        b.detailViews +
        b.cartAdds +
        b.saves -
        (a.clicks + a.detailViews + a.cartAdds + a.saves)
    )[0];
  }, [productPerformance]);

  const totalUnitsSold = useMemo(
    () => productPerformance.reduce((sum, r) => sum + r.unitsSold, 0),
    [productPerformance]
  );
  const totalRevenueUsd = useMemo(
    () => productPerformance.reduce((sum, r) => sum + r.revenueUsd, 0),
    [productPerformance]
  );
  const totalCartAdds = useMemo(
    () => productPerformance.reduce((sum, r) => sum + r.cartAdds, 0),
    [productPerformance]
  );
  const engagementToCartPct =
    totalClicks > 0 ? Math.min(100, (totalCartAdds / totalClicks) * 100) : 0;

  const trendPoints = useMemo(() => {
    if (timeRange === 'today') {
      return hourlyTotals.map((clicks, h) => ({
        key: String(h),
        label: `${String(h).padStart(2, '0')}h`,
        fullLabel: `${String(h).padStart(2, '0')}:00`,
        clicks,
        salesUsd: 0,
      }));
    }

    const numDays = timeRange === '7d' ? 7 : 14;
    const days = getLastNDaysCaracas(numDays);
    const salesByDay = new Map<string, number>();
    for (const ord of filteredOrders) {
      const d = getCaracasDateAndHour(new Date(ord.created_at)).date;
      salesByDay.set(d, (salesByDay.get(d) || 0) + ord.total);
    }

    return days.map((dateStr) => ({
      key: dateStr,
      label: formatShortDate(dateStr),
      fullLabel: dateStr,
      clicks: dailyClicksMap.get(dateStr) || 0,
      salesUsd: salesByDay.get(dateStr) || 0,
    }));
  }, [timeRange, hourlyTotals, dailyClicksMap, filteredOrders]);

  const maxTrendClicks = useMemo(
    () => Math.max(1, ...trendPoints.map((p) => p.clicks)),
    [trendPoints]
  );

  const actionBreakdown = useMemo(() => {
    const entries = (Object.keys(actionMeta) as AnalyticsActionKey[]).map((key) => ({
      key,
      label: actionMeta[key].label,
      color: actionMeta[key].color,
      bgClass: actionMeta[key].bgClass,
      value: actionTotals[key] || 0,
    }));
    const sum = entries.reduce((acc, e) => acc + e.value, 0);
    return {
      total: sum,
      items: entries.sort((a, b) => b.value - a.value),
    };
  }, [actionMeta, actionTotals]);

  const routeBreakdown = useMemo(() => {
    const entries = (Object.keys(routeLabels) as AnalyticsRouteKey[]).map((key) => ({
      key,
      label: routeLabels[key],
      value: routeTotals[key] || 0,
    }));
    const maxVal = Math.max(1, ...entries.map((e) => e.value));
    return { maxVal, items: entries.sort((a, b) => b.value - a.value) };
  }, [routeLabels, routeTotals]);

  const topChartBars = useMemo(() => rankedProducts.slice(0, 8), [rankedProducts]);

  const maxBarValue = useMemo(() => {
    if (topChartBars.length === 0) return 1;
    const values = topChartBars.map((r) =>
      rankingMode === 'sold'
        ? r.unitsSold
        : rankingMode === 'popular'
        ? r.clicks + r.detailViews * 2 + r.cartAdds * 3 + r.saves * 2
        : r.popularityScore
    );
    return Math.max(1, ...values);
  }, [topChartBars, rankingMode]);

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      await flushPendingAnalytics();
      await refreshData();
    } finally {
      setSyncing(false);
    }
  };

  const handleExportCeoCsv = () => {
    const headers = [
      'Producto',
      'Categoria',
      'Clics Web',
      'Vistas Detalle',
      'Agregados Carrito',
      'Guardados Favoritos',
      'Unidades Vendidas',
      'Ingresos USD',
      'Indice Popularidad CEO',
      'Stock Actual',
    ];
    const rows = rankedProducts.map((r) => [
      sanitizeCsvCell(r.name),
      sanitizeCsvCell(r.categoryName),
      sanitizeCsvCell(r.clicks),
      sanitizeCsvCell(r.detailViews),
      sanitizeCsvCell(r.cartAdds),
      sanitizeCsvCell(r.saves),
      sanitizeCsvCell(r.unitsSold),
      sanitizeCsvCell(r.revenueUsd.toFixed(2)),
      sanitizeCsvCell(r.popularityScore),
      sanitizeCsvCell(r.stock),
    ]);
    const summaryRow = [
      sanitizeCsvCell('RESUMEN TOTAL WEB'),
      sanitizeCsvCell(`Periodo: ${timeRange}`),
      sanitizeCsvCell(totalClicks),
      sanitizeCsvCell('-'),
      sanitizeCsvCell(totalCartAdds),
      sanitizeCsvCell('-'),
      sanitizeCsvCell(totalUnitsSold),
      sanitizeCsvCell(totalRevenueUsd.toFixed(2)),
      sanitizeCsvCell('-'),
      sanitizeCsvCell('-'),
    ];
    const csvContent = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((r) => r.join(',')),
      summaryRow.join(','),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `yunzan-panel-ceo-${todayCaracas}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const chartW = 640;
  const chartH = 210;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const polylinePoints = trendPoints.map((pt, idx) => {
    const x =
      trendPoints.length <= 1
        ? padL + innerW / 2
        : padL + (idx / (trendPoints.length - 1)) * innerW;
    const y = padT + innerH - (pt.clicks / maxTrendClicks) * innerH;
    return { x, y, pt };
  });

  const linePath =
    polylinePoints.length > 0
      ? polylinePoints
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')
      : '';

  const areaPath =
    polylinePoints.length > 1
      ? `${linePath} L ${polylinePoints[polylinePoints.length - 1].x.toFixed(1)} ${(
          padT + innerH
        ).toFixed(1)} L ${polylinePoints[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const donutSize = 156;
  const donutStroke = 20;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  let cumulativeFraction = 0;

  const rangeLabelText =
    timeRange === 'today'
      ? t.ceo.rangeToday
      : timeRange === '7d'
      ? t.ceo.range7d
      : timeRange === '30d'
      ? t.ceo.range30d
      : t.ceo.rangeAll;

  return (
    <div className="space-y-6">
      {/* CEO Header & Controls */}
      <div className="crystal-dark rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A] flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" />
            <span>{t.ceo.eyebrow}</span>
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
            {t.ceo.title}
          </h2>
          <p className="text-xs text-white/70 mt-1">{t.ceo.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-black/45 border border-white/15">
            {(
              [
                { id: 'today', label: t.ceo.rangeToday },
                { id: '7d', label: t.ceo.range7d },
                { id: '30d', label: t.ceo.range30d },
                { id: 'all', label: t.ceo.rangeAll },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                  timeRange === opt.id
                    ? 'crystal-crimson text-white'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={handleForceSync}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:border-[#D4AF37] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#F3D37A] ${syncing ? 'animate-spin' : ''}`} />
            <span>
              {pendingClickCount > 0
                ? `${t.ceo.syncBtnPrefix} (${pendingClickCount})`
                : t.ceo.refreshBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportCeoCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg crystal-gold text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.ceo.exportCsvBtn}</span>
          </button>
        </div>
      </div>

      {/* 4 CEO KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crystal-card rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/65 font-medium">{t.ceo.kpiClicksTitle}</span>
            <span className="w-8 h-8 rounded-lg crystal-crimson flex items-center justify-center text-[#F3D37A]">
              <MousePointerClick className="w-4 h-4" />
            </span>
          </div>
          <p className="font-mono text-3xl font-bold tabular-nums text-white">
            {totalClicks.toLocaleString(dateLocale)}
          </p>
          <p className="text-[11px] text-white/60 tabular-nums">
            {t.ceo.kpiTodayPrefix}{' '}
            <strong className="text-[#F3D37A]">{todayClicks.toLocaleString(dateLocale)}</strong>{' '}
            {t.ceo.clicksWord} ·{' '}
            {pendingClickCount > 0
              ? `${pendingClickCount} ${t.ceo.localPendingSuffix}`
              : t.ceo.syncedWord}
          </p>
        </div>

        <div className="crystal-card rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/65 font-medium">{t.ceo.kpiTopSellerTitle}</span>
            <span className="w-8 h-8 rounded-lg crystal-panel flex items-center justify-center text-[#F3D37A]">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="font-serif text-lg font-semibold text-white truncate">
            {topSeller && topSeller.unitsSold > 0 ? topSeller.name : t.ceo.noSalesInPeriod}
          </p>
          <p className="text-[11px] text-white/65 font-mono tabular-nums">
            {topSeller && topSeller.unitsSold > 0
              ? `${topSeller.unitsSold} ${t.common.unitsShort} · ${formatMoney(
                  topSeller.revenueUsd,
                  settings.currency_symbol
                )}`
              : `${totalUnitsSold} ${t.ceo.totalSoldSuffix}`}
          </p>
        </div>

        <div className="crystal-card rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/65 font-medium">{t.ceo.kpiTopPopularTitle}</span>
            <span className="w-8 h-8 rounded-lg crystal-panel flex items-center justify-center text-[#FCA5A5]">
              <Flame className="w-4 h-4" />
            </span>
          </div>
          <p className="font-serif text-lg font-semibold text-white truncate">
            {topPopular && topPopular.clicks + topPopular.detailViews + topPopular.cartAdds > 0
              ? topPopular.name
              : t.ceo.awaitingClicks}
          </p>
          <p className="text-[11px] text-white/65 font-mono tabular-nums">
            {topPopular && topPopular.clicks + topPopular.detailViews + topPopular.cartAdds > 0
              ? `${topPopular.clicks} ${t.ceo.clicksWord} · ${topPopular.detailViews} ${t.ceo.viewsShort} · ${topPopular.cartAdds} ${t.ceo.cartShort}`
              : t.ceo.noClicksYetHint}
          </p>
        </div>

        <div className="crystal-card rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/65 font-medium">{t.ceo.kpiRevenueTitle}</span>
            <span className="w-8 h-8 rounded-lg crystal-panel flex items-center justify-center text-[#F3D37A]">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="font-mono text-3xl font-bold tabular-nums text-[#F3D37A]">
            {formatMoney(totalRevenueUsd, settings.currency_symbol)}
          </p>
          <p className="text-[11px] text-white/65 font-mono tabular-nums">
            {totalCartAdds} {t.ceo.toCartLabel} · {engagementToCartPct.toFixed(1)}% {t.ceo.perClickSuffix}
          </p>
        </div>
      </div>

      {/* Row 1 Charts: Trend + Click Map Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 crystal-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#F3D37A]" />
                <span>
                  {timeRange === 'today'
                    ? t.ceo.trendTodayTitle
                    : `${t.ceo.trendDailyPrefix} (${
                        timeRange === '7d' ? t.ceo.range7d : '14d'
                      })`}
                </span>
              </h3>
              <p className="text-xs text-white/60 mt-0.5">{t.ceo.trendHint}</p>
            </div>
            {hoveredTrendIdx !== null && polylinePoints[hoveredTrendIdx] && (
              <div className="crystal-dark px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums">
                <span className="text-[#F3D37A] font-semibold">
                  {polylinePoints[hoveredTrendIdx].pt.fullLabel}:
                </span>{' '}
                <strong className="text-white">
                  {polylinePoints[hoveredTrendIdx].pt.clicks} {t.ceo.clicksWord}
                </strong>
                {timeRange !== 'today' && polylinePoints[hoveredTrendIdx].pt.salesUsd > 0 && (
                  <span className="text-emerald-300">
                    {' '}
                    ·{' '}
                    {formatMoney(
                      polylinePoints[hoveredTrendIdx].pt.salesUsd,
                      settings.currency_symbol
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full min-w-[460px] h-52 select-none"
              role="img"
              aria-label={t.ceo.kpiClicksTitle}
            >
              <defs>
                <linearGradient id="yunzanClicksArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#DC2626" stopOpacity="0.55" />
                  <stop offset="65%" stopColor="#D4AF37" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#070709" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="yunzanClicksStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#EF4444" />
                  <stop offset="50%" stopColor="#F3D37A" />
                  <stop offset="100%" stopColor="#DC2626" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + innerH - ratio * innerH;
                const val = Math.round(ratio * maxTrendClicks);
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="rgba(255,255,255,0.10)"
                      strokeDasharray={ratio === 0 ? undefined : '3 4'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="rgba(255,255,255,0.55)"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#yunzanClicksArea)" />}

              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="url(#yunzanClicksStroke)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {polylinePoints.map((item, idx) => {
                const showLabel =
                  trendPoints.length <= 14 || idx % 3 === 0 || idx === trendPoints.length - 1;
                const barH = Math.max(0, padT + innerH - item.y);
                const isHovered = hoveredTrendIdx === idx;
                return (
                  <g
                    key={item.pt.key}
                    onMouseEnter={() => setHoveredTrendIdx(idx)}
                    onMouseLeave={() => setHoveredTrendIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={item.x - (innerW / Math.max(1, trendPoints.length)) * 0.45}
                      y={padT}
                      width={Math.max(12, (innerW / Math.max(1, trendPoints.length)) * 0.9)}
                      height={innerH}
                      fill="transparent"
                    />
                    <rect
                      x={item.x - 4}
                      y={item.y}
                      width="8"
                      height={barH}
                      rx="3"
                      fill={isHovered ? 'rgba(243,211,122,0.55)' : 'rgba(220,38,38,0.28)'}
                    />
                    <circle
                      cx={item.x}
                      cy={item.y}
                      r={isHovered ? 5.5 : 3.2}
                      fill={isHovered ? '#F3D37A' : '#FFFFFF'}
                      stroke="#991B1B"
                      strokeWidth="1.5"
                    />
                    {showLabel && (
                      <text
                        x={item.x}
                        y={chartH - 8}
                        textAnchor="middle"
                        fill={isHovered ? '#F3D37A' : 'rgba(255,255,255,0.6)'}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {item.pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Click Map Donut */}
        <div className="lg:col-span-4 crystal-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-serif text-xl font-semibold text-white">{t.ceo.clickMapTitle}</h3>
            <p className="text-xs text-white/60 mt-0.5">{t.ceo.clickMapSubtitle}</p>
          </div>

          <div className="flex items-center justify-center py-1">
            <div className="relative flex items-center justify-center">
              <svg width={donutSize} height={donutSize} className="-rotate-90">
                <circle
                  cx={donutSize / 2}
                  cy={donutSize / 2}
                  r={donutRadius}
                  fill="transparent"
                  stroke="rgba(255,255,255,0.10)"
                  strokeWidth={donutStroke}
                />
                {actionBreakdown.total > 0 &&
                  actionBreakdown.items
                    .filter((item) => item.value > 0)
                    .map((item) => {
                      const fraction = item.value / actionBreakdown.total;
                      const dashLen = fraction * donutCircumference;
                      const offset = -cumulativeFraction * donutCircumference;
                      cumulativeFraction += fraction;
                      const active = hoveredAction === item.key;
                      return (
                        <circle
                          key={item.key}
                          cx={donutSize / 2}
                          cy={donutSize / 2}
                          r={donutRadius}
                          fill="transparent"
                          stroke={item.color}
                          strokeWidth={active ? donutStroke + 4 : donutStroke}
                          strokeDasharray={`${dashLen} ${donutCircumference}`}
                          strokeDashoffset={offset}
                          onMouseEnter={() => setHoveredAction(item.key)}
                          onMouseLeave={() => setHoveredAction(null)}
                          className="transition-all duration-150 cursor-pointer"
                        />
                      );
                    })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                <span className="font-mono text-2xl font-bold tabular-nums text-white">
                  {hoveredAction
                    ? actionTotals[hoveredAction].toLocaleString(dateLocale)
                    : totalClicks.toLocaleString(dateLocale)}
                </span>
                <span className="text-[11px] text-[#F3D37A] truncate max-w-[110px]">
                  {hoveredAction ? actionMeta[hoveredAction].label : t.ceo.totalClicksCenter}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {actionBreakdown.items.slice(0, 5).map((item) => {
              const pct =
                actionBreakdown.total > 0
                  ? Math.round((item.value / actionBreakdown.total) * 100)
                  : 0;
              return (
                <div
                  key={item.key}
                  onMouseEnter={() => setHoveredAction(item.key)}
                  onMouseLeave={() => setHoveredAction(null)}
                  className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg hover:bg-white/[0.06] transition-colors cursor-default"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.bgClass}`} />
                    <span className="text-white/85 truncate">{item.label}</span>
                  </div>
                  <span className="font-mono tabular-nums text-white/75 shrink-0">
                    {item.value} <span className="text-white/45">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Ranking Chart + Route & Funnel */}
      <div className="crystal-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/15">
          <div>
            <h3 className="font-serif text-xl sm:text-2xl font-semibold text-white">
              {t.ceo.rankingTitle}
            </h3>
            <p className="text-xs text-white/65 mt-0.5">{t.ceo.rankingSubtitle}</p>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-black/45 border border-white/15 self-start">
            {(
              [
                { id: 'combined', label: t.ceo.modeCombined },
                { id: 'sold', label: t.ceo.modeSold },
                { id: 'popular', label: t.ceo.modePopular },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setRankingMode(mode.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                  rankingMode === mode.id
                    ? 'crystal-crimson text-white'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {topChartBars.length === 0 ? (
          <div className="py-10 text-center text-sm text-white/65">{t.ceo.emptyRanking}</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              {topChartBars.map((row, idx) => {
                const metricVal =
                  rankingMode === 'sold'
                    ? row.unitsSold
                    : rankingMode === 'popular'
                    ? row.clicks + row.detailViews * 2 + row.cartAdds * 3 + row.saves * 2
                    : row.popularityScore;
                const widthPct = Math.max(4, Math.round((metricVal / maxBarValue) * 100));

                return (
                  <div
                    key={row.productId}
                    className="p-3 rounded-xl bg-black/35 border border-white/10 hover:border-[#D4AF37]/50 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-md text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'crystal-gold text-black'
                              : idx < 3
                              ? 'crystal-crimson text-white'
                              : 'bg-white/10 text-white/75'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        {row.image ? (
                          <img
                            src={row.image}
                            alt=""
                            className="w-8 h-8 rounded object-cover shrink-0 bg-black/50"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded bg-white/10 flex items-center justify-center shrink-0">
                            <Sparkles className="w-3.5 h-3.5 text-[#F3D37A]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{row.name}</p>
                          <p className="text-[11px] text-white/55 truncate">{row.categoryName}</p>
                        </div>
                      </div>

                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <p className="text-xs font-bold text-[#F3D37A]">
                          {rankingMode === 'sold'
                            ? `${row.unitsSold} ${t.common.unitsShort}`
                            : rankingMode === 'popular'
                            ? `${metricVal} ${t.ceo.ptsInterest}`
                            : `${row.popularityScore} ${t.ceo.ptsCeo}`}
                        </p>
                        <p className="text-[11px] text-white/60">
                          {formatMoney(row.revenueUsd, settings.currency_symbol)}
                        </p>
                      </div>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#F3D37A] transition-all duration-500"
                        style={{ width: `${metricVal === 0 ? 2 : widthPct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/70 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <MousePointerClick className="w-3 h-3 text-[#F3D37A]" />
                        {row.clicks} {t.ceo.clicksWord}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3 h-3 text-white/70" />
                        {row.detailViews} {t.ceo.viewsShort}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShoppingBag className="w-3 h-3 text-emerald-300" />
                        {row.cartAdds} {t.ceo.cartShort}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3 h-3 text-[#FCA5A5]" />
                        {row.saves} {t.ceo.savesShort}
                      </span>
                      <span className="inline-flex items-center gap-1 text-white font-semibold">
                        {t.ceo.soldShort} {row.unitsSold}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="p-4 rounded-xl bg-black/40 border border-white/12 space-y-3">
                <h4 className="font-serif text-lg font-semibold text-white">
                  {t.ceo.routeClicksTitle}
                </h4>
                <div className="space-y-3">
                  {routeBreakdown.items.map((rt) => {
                    const pct = Math.max(
                      rt.value > 0 ? 4 : 0,
                      Math.round((rt.value / routeBreakdown.maxVal) * 100)
                    );
                    return (
                      <div key={rt.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/85">{rt.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#F3D37A]">
                            {rt.value.toLocaleString(dateLocale)} {t.ceo.clicksWord}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#991B1B] to-[#D4AF37]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-black/40 border border-white/12 space-y-3">
                <h4 className="font-serif text-lg font-semibold text-white">
                  {t.ceo.funnelTitle}
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1.5 border-b border-white/10">
                    <span className="text-white/75">{t.ceo.funnelSiteClicks}</span>
                    <strong className="font-mono tabular-nums text-white">
                      {totalClicks.toLocaleString(dateLocale)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/10">
                    <span className="text-white/75">{t.ceo.funnelDetailViews}</span>
                    <strong className="font-mono tabular-nums text-white">
                      {productPerformance
                        .reduce((s, r) => s + r.detailViews, 0)
                        .toLocaleString(dateLocale)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/10">
                    <span className="text-white/75">{t.ceo.funnelCartAdds}</span>
                    <strong className="font-mono tabular-nums text-[#F3D37A]">
                      {totalCartAdds.toLocaleString(dateLocale)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-white/75">
                      {t.ceo.funnelUnitsSold} ({rangeLabelText})
                    </span>
                    <strong className="font-mono tabular-nums text-emerald-300">
                      {totalUnitsSold.toLocaleString(dateLocale)} {t.common.unitsShort}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
