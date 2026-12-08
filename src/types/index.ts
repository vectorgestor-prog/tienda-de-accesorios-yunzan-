export type OrderStatus =
  | 'Recibido'
  | 'Confirmado'
  | 'Preparando'
  | 'Enviado'
  | 'Entregado'
  | 'Cancelado';

export type KYCStatus = 'unsubmitted' | 'pending' | 'verified' | 'rejected';

export type CustomerSegment = 'Minorista' | 'Mayorista' | 'VIP';

export type UserRole = 'customer' | 'admin';

export type PaymentMethodId = string;

export type PaymentCurrencyMode = 'VES_BCV' | 'USDT_BINANCE' | 'USD';

export interface PaymentMethodConfig {
  id: PaymentMethodId;
  name: string;
  currency_mode: PaymentCurrencyMode;
  details: string;
  apply_igtf: boolean;
  active: boolean;
}

export interface ExchangeRatesSnapshot {
  bcv_rate: number;
  binance_usdt_rate: number;
  parallel_rate: number;
  bcv_updated_at: string;
  binance_updated_at: string;
  fetched_date: string; // YYYY-MM-DD in America/Caracas
  source_bcv: string;
  source_binance: string;
}

export interface ProductVariants {
  colors: string[];
  sizes: string[];
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  category_slug: string;
  price: number;
  sale_price: number | null;
  stock: number;
  images: string[];
  variants: ProductVariants;
  featured: boolean;
  best_seller: boolean;
  flash_deal: boolean;
  active: boolean;
  sales_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sort_order: number;
  active: boolean;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  image_url: string;
  sort_order: number;
  active: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
}

export interface OrderItem {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  color?: string;
  size?: string;
  image?: string;
}

export interface Order {
  id: string;
  order_code: string;
  partner_code: string;
  order_source: string;
  customer_user_id?: string | null;
  customer_name: string;
  customer_document?: string;
  customer_phone: string;
  customer_address: string;
  customer_notes: string;
  internal_notes: string;
  payment_method?: PaymentMethodId;
  payment_method_label?: string;
  payment_reference?: string;
  bcv_rate?: number;
  binance_rate?: number;
  igtf_amount?: number;
  total_ves?: number;
  items: OrderItem[];
  subtotal: number;
  shipping_cost: number;
  total: number;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
}

export type InvoiceStatus = 'Emitida' | 'Pagada' | 'Anulada';

export interface Invoice {
  id: string;
  invoice_number: string; // Ej. 00000123
  control_number: string; // Ej. 00-00000123
  order_id?: string | null;
  order_code: string;
  partner_code: string;
  order_source: string;
  issuer_razon_social: string;
  issuer_rif: string;
  issuer_address: string;
  issuer_phone: string;
  customer_user_id?: string | null;
  customer_name: string;
  customer_document: string; // Ej. V-00.000.001 o J-...
  customer_phone: string;
  customer_address: string;
  items: OrderItem[];
  taxable_base_usd: number;
  iva_percent: number;
  iva_amount_usd: number;
  exempt_amount_usd: number;
  shipping_cost_usd: number;
  igtf_percent: number;
  igtf_amount_usd: number;
  total_usd: number;
  bcv_rate: number;
  binance_rate: number;
  iva_amount_ves: number;
  total_ves_bcv: number;
  total_ves_binance: number;
  payment_method: PaymentMethodId;
  payment_method_label: string;
  payment_reference: string;
  status: InvoiceStatus;
  issued_at: string;
}

export interface CompletedTransaction {
  id: string;
  transaction_ref: string;
  order_code: string;
  partner_code: string;
  order_source: string;
  customer_user_id?: string | null;
  customer_name: string;
  customer_phone: string;
  items: OrderItem[];
  subtotal: number;
  shipping_cost: number;
  total: number;
  completed_at: string;
}

export interface CRMCustomer {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  business_name: string;
  phone: string;
  address: string;
  city: string;
  document_type: 'V' | 'E' | 'J' | 'Pasaporte';
  document_number: string;
  segment: CustomerSegment;
  kyc_status: KYCStatus;
  kyc_rejection_reason: string;
  kyc_id_front_path: string;
  kyc_selfie_path: string;
  kyc_submitted_at?: string | null;
  kyc_verified_at?: string | null;
  credit_limit: number;
  discount_percent: number;
  tags: string[];
  internal_notes: string;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  author_name: string;
  city: string;
  rating: number;
  comment: string;
  featured: boolean;
}

export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'youtube'
  | 'whatsapp'
  | 'telegram'
  | 'x'
  | 'threads'
  | 'pinterest'
  | 'other';

export interface SocialLinkConfig {
  id: string;
  platform: SocialPlatform;
  label: string;
  handle?: string;
  url: string;
  active: boolean;
}

export type LegalCertificateCategory =
  | 'fiscal'
  | 'comercial'
  | 'calidad'
  | 'privacidad'
  | 'seguridad'
  | 'origen';

export type LegalCertificateStatus = 'vigente' | 'en_tramite' | 'verificado';

export interface LegalCertificateConfig {
  id: string;
  code: string;
  title: string;
  issuer: string;
  category: LegalCertificateCategory;
  status: LegalCertificateStatus;
  issued_at: string;
  expires_at?: string;
  document_url?: string;
  summary: string;
  active: boolean;
}

export interface StoreSettings {
  store_name: string;
  tagline: string;
  logo_url: string;
  whatsapp_number: string;
  partner_code: string;
  currency_symbol: string;
  shipping_cost: number;
  free_shipping_enabled: boolean;
  free_shipping_threshold: number;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  store_address: string;
  store_lat: number;
  store_lng: number;
  store_hours: string;
  flash_sale_end: string;
  // Fiscal Venezuela (SENIAT)
  fiscal_razon_social: string;
  fiscal_rif: string;
  iva_percent: number;
  igtf_percent: number;
  enable_igtf: boolean;
  // Tasas diarias BCV & Binance
  bcv_rate: number;
  binance_usdt_rate: number;
  rates_updated_at: string;
  auto_update_rates: boolean;
  // Métodos de pago
  payment_methods: PaymentMethodConfig[];
  // Redes sociales y comunidades
  social_links: SocialLinkConfig[];
  // Certificados legales, fiscales, calidad y origen comercial
  legal_certificates: LegalCertificateConfig[];
  // Verificación Cloudflare Turnstile (solo clave pública y URL del Worker)
  turnstile_enabled: boolean;
  turnstile_site_key: string;
  turnstile_verify_url: string;
  turnstile_theme: 'dark' | 'light' | 'auto';
}

export interface AuthSession {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export type DisplayCurrency = 'USD' | 'VES_BCV' | 'USDT_BINANCE';
export type CatalogViewMode = 'grouped' | 'grid';
export type GridDensity = 'comfortable' | 'compact';
export type SortMode =
  | 'recientes'
  | 'relevancia'
  | 'menor-precio'
  | 'mayor-precio'
  | 'mas-vendidos';

export interface UserSavedOptions {
  displayCurrency: DisplayCurrency;
  defaultCategory: string;
  defaultSort: SortMode;
  catalogView: CatalogViewMode;
  gridDensity: GridDensity;
  sidebarPinned: boolean;
  savedProductIds: string[];
  updatedAt?: string;
}

export type AnalyticsActionKey =
  | 'product'
  | 'cart'
  | 'category'
  | 'search'
  | 'social'
  | 'navigation'
  | 'other';

export type AnalyticsRouteKey = 'home' | 'cliente' | 'seguir' | 'other';

export interface ProductClickStat {
  product_id: string;
  clicks: number;
  detail_views: number;
  cart_adds: number;
  saves: number;
}

export interface AnalyticsEventBatch {
  id: string;
  user_id: string;
  date: string;
  hour: number;
  total_clicks: number;
  product_clicks: ProductClickStat[];
  action_counts: Record<AnalyticsActionKey, number>;
  route_clicks: Record<AnalyticsRouteKey, number>;
  created_at?: string;
}


