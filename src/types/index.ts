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
  customer_phone: string;
  customer_address: string;
  customer_notes: string;
  internal_notes: string;
  items: OrderItem[];
  subtotal: number;
  shipping_cost: number;
  total: number;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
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

export interface StoreSettings {
  store_name: string;
  tagline: string;
  logo_url: string;
  whatsapp_number: string;
  partner_code: string;
  currency_symbol: string;
  shipping_cost: number;
  free_shipping_threshold: number;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  store_address: string;
  store_lat: number;
  store_lng: number;
  store_hours: string;
  flash_sale_end: string;
}

export interface AuthSession {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
}
