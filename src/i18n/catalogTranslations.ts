import {
  Banner,
  Category,
  CustomerSegment,
  InvoiceStatus,
  KYCStatus,
  LegalCertificateCategory,
  LegalCertificateConfig,
  LegalCertificateStatus,
  OrderStatus,
  PaymentCurrencyMode,
  Product,
  Review,
  SocialPlatform,
} from '../types';
import { AppLocale } from './types';

interface LocalizedTextPair {
  zh: string;
  en: string;
}

const CATEGORY_MAP: Record<string, LocalizedTextPair> = {
  'pelucas-naturales': { zh: '真人发假发', en: 'Natural Hair Wigs' },
  'pelucas-lace-front': { zh: '前蕾丝隐形假发', en: 'Lace Front Wigs' },
  'extensiones-cabello': { zh: '接发与马尾发片', en: 'Extensions & Ponytails' },
  'tocados-pinzas': { zh: '发夹、皇冠与珍珠头饰', en: 'Hairpins, Tiaras & Pearls' },
  'cuidado-seda': { zh: '真丝、发梳与护发护理', en: 'Silk, Brushes & Care' },
};

const PRODUCT_MAP: Record<string, { name: LocalizedTextPair; description: LocalizedTextPair }> = {
  'prod-01': {
    name: {
      zh: '前蕾丝蜂蜜棕大波浪假发 24英寸',
      en: 'Honey Brown Wavy Lace Front Wig 24"',
    },
    description: {
      zh: '13x4高清隐形前蕾丝假发，180%高密度自然波浪垂坠感。内置可调节固定梳齿，开箱即戴。',
      en: 'Invisible 13x4 HD lace front wig with 180% density, soft waves, and natural drape. Ready to wear with adjustable inner combs.',
    },
  },
  'prod-02': {
    name: {
      zh: '丝滑乌黑职场直发波波头假发',
      en: 'Silky Jet Black Executive Straight Bob Wig',
    },
    description: {
      zh: '不对称镜面直发波波头剪裁，中分仿真头皮设计，搭配超轻透气内网。',
      en: 'Asymmetric mirror-finish bob cut with realistic center scalp part and ultra-light breathable cap.',
    },
  },
  'prod-03': {
    name: {
      zh: '新娘珍珠发梳与香槟金发簪 10件套',
      en: 'Bridal Pearl Comb & Champagne Gold Pins Set',
    },
    description: {
      zh: '10件优雅盘发头饰套装：多面水晶花卉发梳、巴洛克珍珠发夹与香槟镀金发簪。',
      en: '10-piece updo collection: faceted crystal floral comb, baroque pearl clips, and champagne gold-plated hairpins.',
    },
  },
  'prod-04': {
    name: {
      zh: '焦糖挑染七片式无痕卡子接发',
      en: 'Caramel Balayage 7-Piece Clip-In Extensions',
    },
    description: {
      zh: '全套7片丝滑发帘，配防滑硅胶发卡。秒速增加发长与发量，不损伤原生秀发。',
      en: 'Complete 7-weft silky hair extension set with anti-slip silicone clips for instant length and volume without hair damage.',
    },
  },
  'prod-05': {
    name: {
      zh: '桑蚕丝护发套装：缎面睡帽、真丝发圈与金梳',
      en: 'Mulberry Silk Kit: Satin Bonnet, Scrunchies & Gold Brush',
    },
    description: {
      zh: '夜间与日常抗毛躁护理礼盒：双面可调缎面睡帽、2个真丝发圈与镀金板梳，细心呵护假发与真发。',
      en: 'Anti-frizz night and styling ritual for wigs and natural hair: adjustable double-faced satin bonnet, 2 silk scrunchies, and gold paddle brush.',
    },
  },
  'prod-06': {
    name: {
      zh: '巧克力深棕长款层次真人发假发',
      en: 'Deep Chocolate Layered Long Human Hair Wig',
    },
    description: {
      zh: '触感柔顺的Remy真人发，支持最高200°C直发夹板与卷发棒造型。弹性网帽配调节带，舒适贴合。',
      en: 'Soft Remy human hair suitable for flat iron and curling styling up to 200°C. Elastic cap with adjustment straps for maximum comfort.',
    },
  },
  'prod-07': {
    name: {
      zh: '蜂蜜金锁骨短发前蕾丝假发',
      en: 'Honey Blonde Collarbone Lace Front Wig',
    },
    description: {
      zh: '锁骨中长修颜剪裁，蜂蜜金挑染提亮肤色，预修剪自然碎发前额发际线。',
      en: 'Collarbone-length cut with luminous honey blonde highlights and pre-plucked lace with realistic baby hairs.',
    },
  },
  'prod-08': {
    name: {
      zh: '丝滑绑带缠绕长马尾发片 24英寸',
      en: '24" Silky Wrap-Around Long Ponytail Extension',
    },
    description: {
      zh: '内置插梳与隐藏发束绑带设计，数秒遮盖接口。高级哑光纤维材质，不反光更自然。',
      en: 'Wrap-around ponytail with internal comb and concealing hair strand. Premium low-luster fiber with no plastic shine.',
    },
  },
  'prod-09': {
    name: {
      zh: '法式珍珠水晶弹簧发夹（两支装）',
      en: 'French Pearl & Crystal Hair Clips (Duo)',
    },
    description: {
      zh: '加厚弹力自动弹簧发夹，镶嵌珠光珍珠与马眼切割水晶，适合半扎发或低盘发。',
      en: 'Reinforced spring barrettes adorned with lustrous pearls and marquise-cut crystals for half-up styles or low buns.',
    },
  },
  'prod-10': {
    name: {
      zh: '假发专用镀金防静电宽齿气垫板梳',
      en: 'Gold-Plated Anti-Static Wig Paddle Brush',
    },
    description: {
      zh: '圆头柔韧梳齿，专为前蕾丝假发与接发顺滑梳理设计，防止拉扯断丝。',
      en: 'Flexible ball-tipped bristles engineered to detangle Lace Front wigs and extensions gently without pulling fibers.',
    },
  },
  'prod-11': {
    name: {
      zh: '金色树叶水晶轻奢发箍皇冠',
      en: 'Gold Leaf & Crystal Tiara Headband',
    },
    description: {
      zh: '可弯折灵动头饰，搭配金属金叶、仿真珍珠与璀璨水晶，适用于婚礼、毕业礼与晚宴。',
      en: 'Flexible articulated headpiece with golden metal leaves, faux pearls, and crystal sparkles for weddings, graduations, and galas.',
    },
  },
  'prod-12': {
    name: {
      zh: '6支纯真丝发圈与夜间护发睡帽组合',
      en: '6x Pure Silk Scrunchies & Night Cap Pack',
    },
    description: {
      zh: '减少睡眠与扎发过程中的摩擦与断裂。低敏柔滑真丝，香槟米白优雅百搭色调。',
      en: 'Prevents breakage and friction while sleeping or tying extensions. Hypoallergenic smooth silk in neutral champagne and cream tones.',
    },
  },
};

const BANNER_MAP: Record<
  string,
  { title: LocalizedTextPair; subtitle: LocalizedTextPair; cta_text: LocalizedTextPair }
> = {
  'ban-1': {
    title: {
      zh: '2026高端前蕾丝假发与精品发饰系列',
      en: 'Lace Front Wigs & Luxury Hair Accessories 2026',
    },
    subtitle: {
      zh: '100% Remy真人发、高清隐形蕾丝网、丝滑接发与香槟珍珠头饰，支持零售与批发。',
      en: '100% Remy human hair, invisible HD lace, silky extensions, and champagne pearl headpieces, retail & wholesale.',
    },
    cta_text: { zh: '探索全系列', en: 'Explore Collection' },
  },
  'ban-2': {
    title: {
      zh: '渐变挑染接发与卡子马尾系列',
      en: 'Balayage Extensions & Clip-In Ponytails',
    },
    subtitle: {
      zh: '即刻打造丰盈长发，耐热仿真发丝，提供蜂蜜金、焦糖与乌黑多种色号。',
      en: 'Instant volume with natural finish, heat-resistant fiber in honey, caramel, and jet black tones.',
    },
    cta_text: { zh: '查看接发', en: 'View Extensions' },
  },
  'ban-3': {
    title: {
      zh: '珍珠发冠发梳与真丝护发护理',
      en: 'Pearl Tiaras, Hair Combs & Silk Care',
    },
    subtitle: {
      zh: '桑蚕丝发圈、缎面睡帽、镀金板梳与新娘头饰，全面呵护并点亮秀发。',
      en: 'Mulberry scrunchies, satin bonnets, gold brushes, and bridal clips to protect and elevate your hair.',
    },
    cta_text: { zh: '查看限时特惠', en: 'View Flash Deals' },
  },
};

const REVIEW_MAP: Record<string, { comment: LocalizedTextPair; city: LocalizedTextPair }> = {
  'rev-1': {
    comment: {
      zh: '蜂蜜棕前蕾丝假发的蕾丝非常细腻隐形，完全看不出是假发。搭配真丝套装和金梳非常保护发梢。',
      en: 'The honey brown Lace Front wig has such a fine lace hairline nobody can tell it is a wig. The silk kit and gold brush protect the ends wonderfully.',
    },
    city: { zh: '加拉加斯', en: 'Caracas' },
  },
  'rev-2': {
    comment: {
      zh: '我们完成KYC认证后一直批发采购接发、波波头假发和头饰。WhatsApp +58 424-5088648 客服与发货都非常高效。',
      en: 'After verifying our KYC we buy extensions, bob wigs, and headpieces wholesale. Support on WhatsApp +58 424-5088648 and shipping are super fast.',
    },
    city: { zh: '瓦伦西亚', en: 'Valencia' },
  },
  'rev-3': {
    comment: {
      zh: '订购了新娘珍珠发梳和法式发夹套装，收到时用独立保护盒装得很好，YZ订单追踪代码也是实时生成的。',
      en: 'I ordered the bridal pearl comb set and French clips. Everything arrived in a protective box with my YZ tracking code right away.',
    },
    city: { zh: '巴基西梅托', en: 'Barquisimeto' },
  },
};

const CERT_MAP: Record<
  string,
  { title: LocalizedTextPair; issuer: LocalizedTextPair; summary: LocalizedTextPair }
> = {
  'cert-fiscal-seniat': {
    title: {
      zh: '数字税务开票合规认证（IVA / IGTF / BCV汇率）',
      en: 'Digital Fiscal Issuance Certificate (IVA / IGTF / BCV)',
    },
    issuer: {
      zh: 'SENIAT 税务规范 · 委内瑞拉玻利瓦尔共和国',
      en: 'SENIAT Tax Regulations · Bolivarian Republic of Venezuela',
    },
    summary: {
      zh: '证明平台处理的每笔订单均开具带控制号的数字发票，明晰列示16%增值税、外币3% IGTF及央行BCV法定汇率折算。',
      en: 'Certifies that every sale issues a numbered digital invoice with Control Number, itemized IVA (16%), IGTF (3% when applicable), and official BCV conversion.',
    },
  },
  'cert-comercio-electronico': {
    title: {
      zh: '电子合同缔约与数据电文签章合规证书',
      en: 'E-Commerce Contracting & Data Message Signature Certificate',
    },
    issuer: {
      zh: '遵循《数据电文与电子签名法》（第1.204号法令）',
      en: 'Law on Data Messages and Electronic Signatures (Decree No. 1,204)',
    },
    summary: {
      zh: '通过唯一YZ订单编码、下单前明示勾选条款及服务器时间戳，保障每笔交易具备完整可追溯的法律举证效力。',
      en: 'Ensures evidential traceability of every order via unique YZ codes, explicit pre-checkout consent, and server-generated timestamps.',
    },
  },
  'cert-origen-zhujai': {
    title: {
      zh: 'Zhu Jai 国际商业战略合作与原产地品质认证',
      en: 'Zhu Jai Commercial Alliance & Origin Quality Certificate',
    },
    issuer: {
      zh: 'Zhu Jai 国际商业合作伙伴（中国珠海）',
      en: 'Zhu Jai International Commercial Partner (Zhuhai, China)',
    },
    summary: {
      zh: '背书中国原厂直供链与出厂质检标准，涵盖100% Remy真人发假发、HD蕾丝网、接发及高端发饰的零售与批发供应。',
      en: 'Backs the direct supply chain and factory quality inspection for 100% Remy human hair wigs, HD lace, extensions, and luxury accessories.',
    },
  },
  'cert-privacidad-kyc': {
    title: {
      zh: '个人隐私保护、PII数据隔离与KYC尽职调查认证',
      en: 'Privacy, PII Isolation & KYC Due Diligence Certificate',
    },
    issuer: {
      zh: '合规与数据保护部门 · Adornos Elegantes Yunzan',
      en: 'Compliance & Data Protection Unit · Adornos Elegantes Yunzan',
    },
    summary: {
      zh: '采用按用户UID严格隔离的权限机制保护身份证件、自拍及KYC凭证，审核通过后不可篡改锁定，防范欺诈与反洗钱风险。',
      en: 'Protects personal identity files (ID/RIF, selfies, KYC docs) with UID-scoped access and immutable lock after approval against fraud and AML/CFT risks.',
    },
  },
  'cert-seguridad-tecnica': {
    title: {
      zh: 'TLS传输加密、零信任架构与防机器人安全认证',
      en: 'TLS Transport Security, Zero-Trust & Anti-Bot Certificate',
    },
    issuer: {
      zh: '云端 TLS + Google OAuth + Cloudflare Turnstile 安全架构',
      en: 'Cloud TLS + Google OAuth + Cloudflare Turnstile Infrastructure',
    },
    summary: {
      zh: '全站通信全程采用HTTPS/TLS加密传输，结合身份校验、数据库零信任访问控制、防XSS过滤与可配置的Cloudflare人机验证。',
      en: 'All communications run over encrypted HTTPS/TLS with verified auth, Zero-Trust database rules, anti-XSS sanitization, and Cloudflare Turnstile validation.',
    },
  },
  'cert-garantia-calidad': {
    title: {
      zh: '商业质量保修、发品卫生规范与消费者权益保障书',
      en: 'Commercial Warranty, Hair Hygiene & Consumer Protection Certificate',
    },
    issuer: {
      zh: '企业质量与售后规范部 · 加拉加斯首都区',
      en: 'Corporate Quality & After-Sales Policy · Caracas, Capital District',
    },
    summary: {
      zh: '确立发货前质检流程、签收后48个工作小时出厂瑕疵保修期、贴身发品卫生密封拆封规定及正式客服受理渠道。',
      en: 'Establishes pre-dispatch inspection, 48-business-hour factory defect coverage, strict hygiene seal rules on hairpieces, and formal support channels.',
    },
  },
};

const ORDER_STATUS_MAP: Record<OrderStatus, LocalizedTextPair> = {
  Recibido: { zh: '已接单', en: 'Received' },
  Confirmado: { zh: '已确认', en: 'Confirmed' },
  Preparando: { zh: '备货打包中', en: 'Preparing' },
  Enviado: { zh: '已发货', en: 'Shipped' },
  Entregado: { zh: '已送达', en: 'Delivered' },
  Cancelado: { zh: '已取消', en: 'Cancelled' },
};

const INVOICE_STATUS_MAP: Record<InvoiceStatus, LocalizedTextPair> = {
  Emitida: { zh: '已开具', en: 'Issued' },
  Pagada: { zh: '已付款', en: 'Paid' },
  Anulada: { zh: '已作废', en: 'Voided' },
};

const KYC_STATUS_MAP: Record<KYCStatus, LocalizedTextPair> = {
  unsubmitted: { zh: '未提交认证', en: 'Unsubmitted' },
  pending: { zh: 'KYC审核中', en: 'Under Review' },
  verified: { zh: 'KYC已认证', en: 'Verified (KYC)' },
  rejected: { zh: '需要修改', en: 'Needs Revision' },
};

const SEGMENT_MAP: Record<CustomerSegment, LocalizedTextPair> = {
  Minorista: { zh: '零售客户', en: 'Retail' },
  Mayorista: { zh: '批发商', en: 'Wholesale' },
  VIP: { zh: 'VIP贵宾', en: 'VIP' },
};

const CERT_CATEGORY_MAP: Record<LegalCertificateCategory, LocalizedTextPair> = {
  fiscal: { zh: '财税合规', en: 'Fiscal & Tax' },
  comercial: { zh: '电子商务与商事', en: 'E-Commerce & Registry' },
  origen: { zh: 'Zhu Jai 原厂品质', en: 'Zhu Jai Origin & Quality' },
  privacidad: { zh: '隐私与 KYC (反洗钱)', en: 'Privacy & KYC (AML)' },
  seguridad: { zh: '网络安全与加密', en: 'Security & Encryption' },
  calidad: { zh: '质量保修与卫生', en: 'Warranty & Hygiene' },
};

const CERT_STATUS_MAP: Record<LegalCertificateStatus, LocalizedTextPair> = {
  vigente: { zh: '有效生效中', en: 'Active / Valid' },
  verificado: { zh: '已核验', en: 'Verified' },
  en_tramite: { zh: '更新中', en: 'Updating' },
};

const PAYMENT_MODE_MAP: Record<PaymentCurrencyMode, LocalizedTextPair> = {
  VES_BCV: { zh: '玻利瓦尔 (BCV官方汇率)', en: 'Bs. (Official BCV Rate)' },
  USDT_BINANCE: { zh: 'Binance Pay / USDT', en: 'Binance Pay / USDT' },
  USD: { zh: '美元外汇 (USD / Zelle / 现金)', en: 'USD (Zelle / Cash)' },
};

const SOCIAL_LABEL_MAP: Record<SocialPlatform, LocalizedTextPair> = {
  instagram: { zh: 'Instagram', en: 'Instagram' },
  tiktok: { zh: 'TikTok', en: 'TikTok' },
  facebook: { zh: 'Facebook', en: 'Facebook' },
  whatsapp: { zh: 'WhatsApp 社群/频道', en: 'WhatsApp Group / Channel' },
  telegram: { zh: 'Telegram 频道', en: 'Telegram Channel' },
  youtube: { zh: 'YouTube 频道', en: 'YouTube' },
  threads: { zh: 'Threads', en: 'Threads' },
  x: { zh: 'X (Twitter)', en: 'X (Twitter)' },
  pinterest: { zh: 'Pinterest', en: 'Pinterest' },
  other: { zh: '其他官方链接', en: 'Other Social Link' },
};

const SOCIAL_ACTION_MAP: Record<SocialPlatform, LocalizedTextPair> = {
  instagram: { zh: '关注 Instagram', en: 'Follow on Instagram' },
  tiktok: { zh: '关注 TikTok', en: 'Follow on TikTok' },
  facebook: { zh: '关注 Facebook', en: 'Follow on Facebook' },
  whatsapp: { zh: '加入 WhatsApp', en: 'Join on WhatsApp' },
  telegram: { zh: '加入频道', en: 'Join Channel' },
  youtube: { zh: '订阅频道', en: 'Subscribe' },
  threads: { zh: '关注 Threads', en: 'Follow on Threads' },
  x: { zh: '关注 X', en: 'Follow on X' },
  pinterest: { zh: '关注 Pinterest', en: 'Follow on Pinterest' },
  other: { zh: '立即关注 / 加入', en: 'Join / Follow' },
};

const ATTRIBUTE_PHRASES: [RegExp, LocalizedTextPair][] = [
  [/Castaño Chocolate/gi, { zh: '巧克力深棕', en: 'Chocolate Brown' }],
  [/Castaño Oscuro/gi, { zh: '深栗棕色', en: 'Dark Brown' }],
  [/Castaño Profundo/gi, { zh: '浓郁深棕', en: 'Deep Brown' }],
  [/Castaño Cenizo/gi, { zh: '冷亚麻棕', en: 'Ash Brown' }],
  [/Castaño Miel/gi, { zh: '蜂蜜棕', en: 'Honey Brown' }],
  [/Castaño/gi, { zh: '棕色', en: 'Brown' }],
  [/Miel Iluminado/gi, { zh: '高光蜂蜜金', en: 'Illuminated Honey' }],
  [/Rubio Miel \/ Caramelo/gi, { zh: '蜂蜜金 / 焦糖色', en: 'Honey Blonde / Caramel' }],
  [/Rubio Miel/gi, { zh: '蜂蜜金', en: 'Honey Blonde' }],
  [/Rubio Dorado/gi, { zh: '香槟金色', en: 'Golden Blonde' }],
  [/Caramelo Dorado/gi, { zh: '金焦糖色', en: 'Golden Caramel' }],
  [/Negro Azabache/gi, { zh: '亮乌黑色', en: 'Jet Black' }],
  [/Negro Natural/gi, { zh: '自然黑', en: 'Natural Black' }],
  [/Negro \/ Oro/gi, { zh: '黑金配色', en: 'Black / Gold' }],
  [/Negro/gi, { zh: '黑色', en: 'Black' }],
  [/Oro Champagne \/ Perla/gi, { zh: '香槟金 / 珍珠色', en: 'Champagne Gold / Pearl' }],
  [/Dorado Champagne/gi, { zh: '香槟金色', en: 'Champagne Gold' }],
  [/Champagne \/ Marfil/gi, { zh: '香槟色 / 象牙白', en: 'Champagne / Ivory' }],
  [/Rosa Empolvado \/ Crema/gi, { zh: '烟粉色 / 奶油白', en: 'Dusty Rose / Cream' }],
  [/Perla \/ Oro/gi, { zh: '珍珠 / 金色', en: 'Pearl / Gold' }],
  [/Blanco Nacarado/gi, { zh: '珠光白', en: 'Pearlescent White' }],
  [/Plata Cristal/gi, { zh: '银色水晶', en: 'Crystal Silver' }],
  [/Oro Cepillado/gi, { zh: '拉丝金', en: 'Brushed Gold' }],
  [/Avellana/gi, { zh: '榛子棕', en: 'Hazelnut' }],
  [/(\d+)\s*pulgadas/gi, { zh: '$1 英寸', en: '$1 inches' }],
  [/Set x(\d+)\s*Piezas/gi, { zh: '$1件套装', en: 'Set of $1 pcs' }],
  [/Kit x(\d+)\s*Piezas/gi, { zh: '$1件套盒', en: 'Kit of $1 pcs' }],
  [/Pack x(\d+)\s*Piezas/gi, { zh: '$1件组合装', en: 'Pack of $1 pcs' }],
  [/Estándar/gi, { zh: '标准均码', en: 'Standard' }],
  [/Ajustable/gi, { zh: '可调节尺寸', en: 'Adjustable' }],
  [/Mayorista de Pelucas, Extensiones y Accesorios para el Cabello/gi, {
    zh: '高端假发、接发与发饰批发及零售专家',
    en: 'Wholesale & Retail Wigs, Hair Extensions & Accessories',
  }],
  [/Mayorista de Pelucas y Accesorios/gi, {
    zh: '假发与高端发饰批发',
    en: 'Wigs & Hair Accessories Wholesale',
  }],
  [/Lunes a Sábado: 9:00 AM – 6:30 PM/gi, {
    zh: '周一至周六：上午 9:00 – 下午 6:30',
    en: 'Mon - Sat: 9:00 AM – 6:30 PM',
  }],
  [/Web Oficial/gi, { zh: '官方网站', en: 'Official Web' }],
];

export function translateAttributeText(value: string, locale: AppLocale): string {
  if (!value || locale === 'es') return value;
  let result = value;
  for (const [pattern, target] of ATTRIBUTE_PHRASES) {
    result = result.replace(pattern, target[locale]);
  }
  return result;
}

export function translateCategoryName(
  categoryOrSlug: Pick<Category, 'slug' | 'name'> | string,
  locale: AppLocale
): string {
  const slug = typeof categoryOrSlug === 'string' ? categoryOrSlug : categoryOrSlug.slug;
  const fallback = typeof categoryOrSlug === 'string' ? categoryOrSlug : categoryOrSlug.name;
  if (locale === 'es') return fallback;
  const mapped = CATEGORY_MAP[slug];
  if (mapped) return mapped[locale];
  return translateAttributeText(fallback, locale);
}

export function translateProductName(
  product: Pick<Product, 'id' | 'slug' | 'name'>,
  locale: AppLocale
): string {
  if (locale === 'es') return product.name;
  const byId = PRODUCT_MAP[product.id];
  if (byId) return byId.name[locale];
  const bySlug = Object.values(PRODUCT_MAP).find(
    (_, idx) => Object.keys(PRODUCT_MAP)[idx] === product.id
  );
  if (bySlug) return bySlug.name[locale];
  return translateAttributeText(product.name, locale);
}

export function translateProductDescription(
  product: Pick<Product, 'id' | 'description'>,
  locale: AppLocale
): string {
  if (locale === 'es') return product.description;
  const byId = PRODUCT_MAP[product.id];
  if (byId) return byId.description[locale];
  return product.description;
}

export function translateOrderItemName(
  item: { product_id?: string; name: string },
  locale: AppLocale
): string {
  if (locale === 'es') return item.name;
  if (item.product_id && PRODUCT_MAP[item.product_id]) {
    return PRODUCT_MAP[item.product_id].name[locale];
  }
  return translateAttributeText(item.name, locale);
}

export function translateBanner(banner: Banner, locale: AppLocale): Banner {
  if (locale === 'es') return banner;
  const mapped = BANNER_MAP[banner.id];
  if (!mapped) return banner;
  return {
    ...banner,
    title: mapped.title[locale],
    subtitle: mapped.subtitle[locale],
    cta_text: mapped.cta_text[locale],
  };
}

export function translateReview(review: Review, locale: AppLocale): Review {
  if (locale === 'es') return review;
  const mapped = REVIEW_MAP[review.id];
  if (!mapped) return review;
  return {
    ...review,
    comment: mapped.comment[locale],
    city: mapped.city[locale],
  };
}

export function translateLegalCertificate(
  cert: LegalCertificateConfig,
  locale: AppLocale
): LegalCertificateConfig {
  if (locale === 'es') return cert;
  const mapped = CERT_MAP[cert.id];
  if (!mapped) return cert;
  return {
    ...cert,
    title: mapped.title[locale],
    issuer: mapped.issuer[locale],
    summary: mapped.summary[locale],
  };
}

export function translateOrderStatus(status: OrderStatus, locale: AppLocale): string {
  if (locale === 'es') return status;
  return ORDER_STATUS_MAP[status]?.[locale] || status;
}

export function translateInvoiceStatus(status: InvoiceStatus, locale: AppLocale): string {
  if (locale === 'es') return status;
  return INVOICE_STATUS_MAP[status]?.[locale] || status;
}

export function translateKycStatusLabel(status: KYCStatus, locale: AppLocale): string {
  if (locale === 'es') {
    const esMap: Record<KYCStatus, string> = {
      unsubmitted: 'Sin enviar',
      pending: 'Pendiente',
      verified: 'Verificado',
      rejected: 'Rechazado',
    };
    return esMap[status] || status;
  }
  return KYC_STATUS_MAP[status]?.[locale] || status;
}

export function translateSegment(segment: CustomerSegment, locale: AppLocale): string {
  if (locale === 'es') return segment;
  return SEGMENT_MAP[segment]?.[locale] || segment;
}

export function translateCertCategory(
  category: LegalCertificateCategory,
  locale: AppLocale
): string {
  if (locale === 'es') {
    const esMap: Record<LegalCertificateCategory, string> = {
      fiscal: 'Fiscal y Tributario',
      comercial: 'Comercio Electrónico',
      origen: 'Origen y Calidad Zhu Jai',
      privacidad: 'Privacidad y KYC (AML)',
      seguridad: 'Seguridad y Cifrado',
      calidad: 'Garantía e Higiene',
    };
    return esMap[category] || category;
  }
  return CERT_CATEGORY_MAP[category]?.[locale] || category;
}

export function translateCertStatus(
  status: LegalCertificateStatus,
  locale: AppLocale
): string {
  if (locale === 'es') {
    const esMap: Record<LegalCertificateStatus, string> = {
      vigente: 'Vigente',
      verificado: 'Verificado',
      en_tramite: 'En actualización',
    };
    return esMap[status] || status;
  }
  return CERT_STATUS_MAP[status]?.[locale] || status;
}

export function translatePaymentModeLabel(
  mode: PaymentCurrencyMode,
  locale: AppLocale
): string {
  if (locale === 'es') {
    return mode === 'USDT_BINANCE'
      ? 'Binance USDT'
      : mode === 'USD'
      ? 'Divisas USD'
      : 'Bs. BCV';
  }
  return PAYMENT_MODE_MAP[mode]?.[locale] || mode;
}

export function translateSocialPlatformLabel(
  platform: SocialPlatform,
  locale: AppLocale,
  esFallback: string
): string {
  if (locale === 'es') return esFallback;
  return SOCIAL_LABEL_MAP[platform]?.[locale] || esFallback;
}

export function translateSocialActionText(
  platform: SocialPlatform,
  locale: AppLocale,
  esFallback: string
): string {
  if (locale === 'es') return esFallback;
  return SOCIAL_ACTION_MAP[platform]?.[locale] || esFallback;
}

export function getProductSearchableTerms(product: Product, categoryNameEs: string): string {
  const parts = [
    product.name,
    product.description,
    categoryNameEs,
    product.slug,
    ...(product.variants?.colors || []),
    ...(product.variants?.sizes || []),
    translateProductName(product, 'zh'),
    translateProductDescription(product, 'zh'),
    translateCategoryName(product.category_slug, 'zh'),
    translateProductName(product, 'en'),
    translateProductDescription(product, 'en'),
    translateCategoryName(product.category_slug, 'en'),
    ...(product.variants?.colors || []).map((c) => translateAttributeText(c, 'zh')),
    ...(product.variants?.colors || []).map((c) => translateAttributeText(c, 'en')),
    ...(product.variants?.sizes || []).map((s) => translateAttributeText(s, 'zh')),
    ...(product.variants?.sizes || []).map((s) => translateAttributeText(s, 'en')),
  ];
  return parts.join(' ');
}
