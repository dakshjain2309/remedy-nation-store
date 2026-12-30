export type HomepageSectionBase = {
  key: string;
  visible: boolean;
  order: number;
  heading?: string;
  description?: string;
  carousel_group?: string;
};

export type HomepageHeroSection = HomepageSectionBase & {
  type: 'hero';
  button_text?: string | null;
  button_href?: string | null;
  desktop_media_id?: string | null;
  mobile_media_id?: string | null;
};

export type HomepagePromotionSection = HomepageSectionBase & {
  type: 'promotion' | 'poster';
  button_text?: string | null;
  button_href?: string | null;
  media_id?: string | null;
  mobile_media_id?: string | null;
  desktop_aspect_ratio?: BannerAspectRatio;
  mobile_aspect_ratio?: BannerAspectRatio;
  image_fit?: BannerImageFit;
  image_position_x?: number;
  image_position_y?: number;
  banner_width?: BannerWidth;
};

export type BannerAspectRatio =
  | 'original'
  | '3:1'
  | '16:9'
  | '4:3'
  | '1:1'
  | '4:5'
  | '3:4'
  | '9:16';
export type BannerImageFit = 'contain' | 'cover';
export type BannerWidth = 'contained' | 'full_width';

export type HomepageTextSection = HomepageSectionBase & {
  type: 'text';
};

export type HomepageFeaturedProductsSection = HomepageSectionBase & {
  type: 'featured_products';
  product_ids: string[];
  columns_desktop?: number;
  columns_tablet?: number;
  columns_mobile?: number;
  image_fit?: BannerImageFit;
  image_aspect_ratio?: BannerAspectRatio;
  show_prices?: boolean;
};

export type HomepageContentItem = {
  title: string;
  body: string;
  author?: string;
};

export type HomepageAnnouncementSection = HomepageSectionBase & {
  type: 'announcement';
  background_color?: string;
  text_color?: string;
  button_text?: string | null;
  button_href?: string | null;
};

export type HomepageImageTextSection = HomepageSectionBase & {
  type: 'image_text';
  media_id?: string | null;
  image_position?: 'left' | 'right';
  button_text?: string | null;
  button_href?: string | null;
};

export type HomepageListSection = HomepageSectionBase & {
  type: 'trust_highlights' | 'testimonials' | 'faq';
  items: HomepageContentItem[];
};

export type HomepageCategorySection = HomepageSectionBase & {
  type: 'category_showcase';
  category_slugs: string[];
  columns_desktop?: number;
  columns_tablet?: number;
  columns_mobile?: number;
};

export type HomepageSection =
  | HomepageHeroSection
  | HomepagePromotionSection
  | HomepageTextSection
  | HomepageFeaturedProductsSection
  | HomepageAnnouncementSection
  | HomepageImageTextSection
  | HomepageListSection
  | HomepageCategorySection;

export type HomepageDocument = {
  schema_version: 1;
  sections: HomepageSection[];
  header_navigation?: HomepageHeaderNavigation;
  theme_settings?: HomepageThemeSettings;
  footer_settings?: HomepageFooterSettings;
  pages?: HomepageInformationPage[];
};

export type HomepageNavigationItem = {
  key: string;
  label: string;
  href: string;
  visible: boolean;
  order: number;
};

export type HomepageHeaderNavigation = {
  items: HomepageNavigationItem[];
  logo_size: number;
  background_color: string;
  text_color: string;
  sticky: boolean;
  announcement: string;
  nav_spacing: number;
  search_visible: boolean;
  mobile_menu_background: string;
  mobile_menu_text: string;
};

export const DEFAULT_HOMEPAGE_HEADER_SETTINGS: Omit<HomepageHeaderNavigation, 'items'> = {
  logo_size: 36,
  background_color: '#ffffff',
  text_color: '#111827',
  sticky: true,
  announcement: '',
  nav_spacing: 24,
  search_visible: true,
  mobile_menu_background: '#ffffff',
  mobile_menu_text: '#111827',
};

export type HomepageFooterLink = { label: string; href: string; visible: boolean };
export type HomepageFooterColumn = {
  title: string;
  links: HomepageFooterLink[];
  visible: boolean;
};
export type HomepageFooterSocialNetwork =
  | 'facebook'
  | 'instagram'
  | 'twitter'
  | 'youtube'
  | 'pinterest'
  | 'linkedin'
  | 'tiktok'
  | 'other';
export type HomepageFooterSettings = {
  visible: boolean;
  brand_name: string;
  brand_description: string;
  brand_logo_url: string;
  brand_visible: boolean;
  columns: HomepageFooterColumn[];
  contact_email: string;
  contact_phone: string;
  social_visible: boolean;
  social_links: Array<{
    network: HomepageFooterSocialNetwork;
    label: string;
    url: string;
    visible: boolean;
  }>;
  copyright: string;
  payment_text: string;
  background_color: string;
  text_color: string;
  heading_color: string;
  link_color: string;
  link_hover_color: string;
  brand_name_color: string;
  brand_description_color: string;
  social_icon_color: string;
  divider_color: string;
  font_size: number;
  font_weight: 400 | 500 | 600 | 700;
  column_spacing: number;
  padding_top: number;
  padding_bottom: number;
  border_radius: number;
  desktop_columns: number;
  tablet_columns: number;
  mobile_columns: number;
  desktop_alignment: 'left' | 'center';
  tablet_alignment: 'left' | 'center';
  mobile_alignment: 'left' | 'center';
};

export const DEFAULT_HOMEPAGE_FOOTER_SETTINGS: HomepageFooterSettings = {
  visible: true,
  brand_name: 'Remedy Nation',
  brand_description: 'Your trusted destination for Vastu remedies and home décor products.',
  brand_logo_url: '',
  brand_visible: true,
  columns: [
    {
      title: 'Shop',
      visible: true,
      links: [
        { label: 'All Products', href: '/products', visible: true },
        { label: 'Featured Products', href: '/products?featured=true', visible: true },
        { label: 'Offers', href: '/products?offers=true', visible: true },
      ],
    },
    {
      title: 'Support',
      visible: true,
      links: [
        { label: 'Contact Us', href: '/contact', visible: false },
        { label: 'FAQs', href: '/faqs', visible: false },
        { label: 'Shipping Information', href: '/shipping-information', visible: false },
        { label: 'Returns & Refunds', href: '/returns-refunds', visible: false },
      ],
    },
    {
      title: 'Information',
      visible: true,
      links: [
        { label: 'About Us', href: '/about', visible: false },
        { label: 'Privacy Policy', href: '/privacy-policy', visible: false },
        { label: 'Terms & Conditions', href: '/terms-conditions', visible: false },
      ],
    },
  ],
  contact_email: '',
  contact_phone: '',
  social_visible: true,
  social_links: [],
  copyright: `© ${new Date().getFullYear()} Remedy Nation. All rights reserved.`,
  payment_text: 'Secure checkout with available payment methods',
  background_color: '#ffffff',
  text_color: '#4b5563',
  heading_color: '#111827',
  link_color: '#4b5563',
  link_hover_color: '#111827',
  brand_name_color: '#111827',
  brand_description_color: '#4b5563',
  social_icon_color: '#4b5563',
  divider_color: '#d1d5db',
  font_size: 14,
  font_weight: 400,
  column_spacing: 32,
  padding_top: 48,
  padding_bottom: 48,
  border_radius: 0,
  desktop_columns: 4,
  tablet_columns: 2,
  mobile_columns: 1,
  desktop_alignment: 'left',
  tablet_alignment: 'left',
  mobile_alignment: 'left',
};

export const INFORMATION_PAGE_SLUGS = [
  'about',
  'contact',
  'faqs',
  'shipping-information',
  'returns-refunds',
  'privacy-policy',
  'terms-conditions',
] as const;
export type InformationPageSlug = (typeof INFORMATION_PAGE_SLUGS)[number];
export type HomepageInformationPage = {
  slug: InformationPageSlug;
  title: string;
  body: string;
  is_published: boolean;
};

export const DEFAULT_INFORMATION_PAGES: HomepageInformationPage[] = [
  {
    slug: 'about',
    title: 'About Us',
    is_published: true,
    body: [
      'Welcome to Remedy Nation — your trusted destination for authentic Vastu remedies, brass and metal directional strips, spiritual symbols, and mindful home décor products.',
      'Operated by Rishabh Trading Co in Delhi (110032), Remedy Nation serves homeowners, Vastu consultants, architects, interior designers, and retail partners across India. Every product in our catalogue is carefully selected and inspected before dispatch to ensure dependable finishing, accurate dimensions, and practical value.',
      'What we stand for:',
      '- Authentic Craftsmanship: Quality-checked brass, copper, aluminium, iron, crystal, and decorative remedies made for lasting installation.',
      '- Practical Vastu Guidance: Clearly categorized products and variant options (size, finish, pack) so you can choose the exact remedy recommended for your space.',
      '- Reliable Pan-India Delivery: Protective packaging and timely dispatch from our Delhi facility to homes and project sites nationwide.',
      '- Direct Human Support: Reach our team directly on phone or WhatsApp for product selection, bulk quotes, or order assistance.',
      'Whether you are balancing a single room, setting up a new office, or sourcing remedies in wholesale quantities, Remedy Nation is committed to straightforward pricing, honest communication, and dependable service.',
    ].join('\n\n'),
  },
  {
    slug: 'contact',
    title: 'Contact Us',
    is_published: true,
    body: [
      'We are happy to help with product inquiries, variant recommendations, order tracking, and wholesale or bulk orders.',
      'Remedy Nation (Rishabh Trading Co)',
      'Address: Delhi 110032, India',
      'Phone / WhatsApp: +91 9069313737',
      'Email: sales@remedynation.in',
      'Business Hours: Monday to Saturday, 10:00 AM – 6:30 PM IST (Closed on Sundays and national holidays)',
      'For faster assistance with an existing order, please keep your order number ready when calling, emailing, or messaging us on WhatsApp.',
      'For Vastu consultants, interior studios, and bulk buyers, send your item list and required quantities to sales@remedynation.in or WhatsApp +91 9069313737 for a custom quotation and dispatch timeline.',
    ].join('\n\n'),
  },
  {
    slug: 'faqs',
    title: 'FAQs',
    is_published: true,
    body: [
      '1. Are Remedy Nation products authentic and quality-checked?',
      'Yes. Every Vastu strip, pyramid, idol, figurine, crystal, and remedy is inspected for finish, dimensions, and packaging quality before dispatch from our Delhi facility.',
      '2. Do I need an account to place an order?',
      'You can browse products and add items to your cart as a guest. At checkout, you will be asked to sign in or register using your email address and password (or Email OTP) so you can safely track your orders and delivery details. Adding a mobile number is optional.',
      '3. What payment methods do you accept?',
      'We accept secure online payments (UPI, PhonePe, cards, and net banking) as well as Cash on Delivery (COD) on eligible orders across India.',
      '4. How do I choose the right size or variant?',
      'Products with multiple sizes, metals, or pack options display selectable variation buttons directly on the product page. The price and stock update automatically for the selected variant.',
      '5. How can I track my order after dispatch?',
      'Once your order is dispatched, we update your order with the courier partner name, tracking number (AWB), estimated delivery window, and a direct tracking link inside My Account > Orders.',
      '6. Do you offer bulk or wholesale pricing?',
      'Yes. Vastu practitioners, architects, and retailers can contact us directly at +91 9069313737 or sales@remedynation.in with their product list and quantity requirements.',
      '7. What if my order arrives damaged or incomplete?',
      'Please contact us within 48 hours of delivery with your order number and clear photos or an unboxing video of the package. Our support team will promptly arrange a replacement or refund for verified transit damage.',
    ].join('\n\n'),
  },
  {
    slug: 'shipping-information',
    title: 'Shipping Information',
    is_published: true,
    body: [
      'Dispatch & Processing:',
      'In-stock orders are typically verified, carefully packed, and dispatched within 1–2 business days from our facility in Delhi 110032. Orders placed on Sundays or public holidays are processed on the next working day.',
      'Estimated Delivery Timelines:',
      '- Delhi NCR: 1–3 business days',
      '- Metro cities across India: 3–5 business days',
      '- Other towns & pin codes: 4–7 business days',
      'Delivery estimates may vary slightly due to courier network delays, weather conditions, or remote pin codes.',
      'Shipping Charges:',
      'Applicable shipping charges (or free shipping eligibility) and any Cash on Delivery (COD) fee are displayed transparently at checkout before you confirm your order.',
      'Order Tracking:',
      'As soon as your parcel is handed over to our shipping partner, we record the courier name, tracking number, and tracking link on your order. You can check live dispatch details anytime by signing in and opening My Account > Orders.',
      'Bulk & Urgent Orders:',
      'For express courier dispatch, transport/cargo bookings, or multi-box wholesale shipments, please reach out on WhatsApp or call +91 9069313737 before placing your order.',
    ].join('\n\n'),
  },
  {
    slug: 'returns-refunds',
    title: 'Returns & Refunds',
    is_published: true,
    body: [
      'Your satisfaction matters to us. Because Vastu remedies and metal products are carefully inspected before dispatch, we offer hassle-free support for damaged, defective, or incorrect items.',
      'Reporting an Issue:',
      'If you receive a damaged, defective, missing, or wrong item, please notify us within 48 hours of delivery by emailing sales@remedynation.in or messaging +91 9069313737 on WhatsApp with:',
      '- Your order number',
      '- Clear photos of the outer packaging, shipping label, and product issue (an unboxing video helps us resolve claims even faster)',
      'Eligibility:',
      '- Items must be unused, uninstalled, and returned in their original packaging with all accessories.',
      '- Custom-cut lengths, installed strips/tapes, used remedies, and clearance items are not eligible for return unless defective or damaged on arrival.',
      'Replacements & Refunds:',
      'Once your request is reviewed and approved, we will offer either a replacement dispatch or a refund. Approved prepaid refunds are processed back to the original payment method within 5–7 business days after receipt/verification. For COD orders, refunds are issued via bank transfer or UPI after confirmation.',
      'Order Cancellations:',
      'You can request cancellation of an order before it is dispatched by contacting +91 9069313737 immediately with your order number. Once shipped, orders cannot be cancelled in transit.',
    ].join('\n\n'),
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    is_published: true,
    body: [
      'Remedy Nation (operated by Rishabh Trading Co, Delhi 110032) respects your privacy and is committed to protecting the personal information you share with us.',
      'Information We Collect:',
      'When you register, place an order, or contact support, we may collect your name, mobile number, email address, delivery/billing address, order history, and customer support messages. Payments are processed securely through authorized payment gateways; we do not store your full card details or UPI PINs on our servers.',
      'How We Use Your Information:',
      '- To verify your account, process orders, and deliver products to your address',
      '- To share order confirmations, tracking updates, and customer support responses',
      '- To comply with tax, invoicing, accounting, and legal obligations in India',
      '- To improve our catalogue, website usability, and customer service',
      'Information Sharing:',
      'We do not sell or rent your personal information to third parties. Limited information (such as name, address, and phone number) is shared only with trusted service providers required to fulfill your order — such as courier partners, payment gateways, and OTP verification services.',
      'Data Security & Your Choices:',
      'We use encrypted connections (HTTPS) and access controls to safeguard your account and order data. You may update your saved account details anytime or contact sales@remedynation.in to request access, correction, or deletion of your personal information (subject to statutory record-keeping requirements).',
      'Policy Updates:',
      'We may update this Privacy Policy periodically. Updated versions are published directly on this page.',
    ].join('\n\n'),
  },
  {
    slug: 'terms-conditions',
    title: 'Terms & Conditions',
    is_published: true,
    body: [
      'Welcome to Remedy Nation (operated by Rishabh Trading Co, Delhi 110032). By accessing this website or placing an order, you agree to the terms outlined below.',
      '1. Account & Order Accuracy:',
      'You agree to provide accurate, complete contact, mobile number, and delivery information when registering or checking out. You are responsible for keeping your login credentials secure.',
      '2. Product Information & Pricing:',
      'We make every effort to display accurate product descriptions, dimensions, variants, images, and prices (in INR). Slight natural variations in finish, color, or handcrafted detailing may occur. Prices, offers, and stock availability are subject to change without prior notice.',
      '3. Order Acceptance & Payment:',
      'All orders are subject to availability and verification. In the rare event an item is out of stock or listed with a pricing error, we reserve the right to cancel the order and refund any prepaid amount promptly.',
      '4. Delivery & Risk:',
      'Estimated delivery timelines are provided as good-faith guides and may be affected by courier or external delays. Please ensure someone is available to receive the parcel at the provided address.',
      '5. Intended Use Disclaimer:',
      'Vastu remedies and spiritual décor products offered by Remedy Nation are traditional and decorative items intended to complement your personal beliefs and interior preferences. They are not substitutes for professional medical, legal, engineering, or financial advice.',
      '6. Intellectual Property:',
      'All store branding, logos, photographs, product copy, and page content belong to Remedy Nation / Rishabh Trading Co and may not be reproduced or used commercially without written permission.',
      '7. Governing Law & Support:',
      'These terms are governed by the laws of India, with jurisdiction in Delhi. For any questions regarding these terms, contact us at sales@remedynation.in or +91 9069313737.',
    ].join('\n\n'),
  },
];

export type HomepageThemeSettings = {
  primary_color: string;
  secondary_color: string;
  background_color: string;
  text_color: string;
  button_color: string;
  button_text_color: string;
  border_radius: number;
  card_border_radius: number;
  heading_font: 'Inter' | 'Arial' | 'Georgia';
  body_font: 'Inter' | 'Arial' | 'Georgia';
  section_spacing: number;
  container_width: number;
};

export const DEFAULT_HOMEPAGE_THEME_SETTINGS: HomepageThemeSettings = {
  primary_color: '#111827',
  secondary_color: '#4b5563',
  background_color: '#ffffff',
  text_color: '#111827',
  button_color: '#111827',
  button_text_color: '#ffffff',
  border_radius: 8,
  card_border_radius: 12,
  heading_font: 'Inter',
  body_font: 'Inter',
  section_spacing: 32,
  container_width: 1152,
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRODUCT_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECTION_KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const INTERNAL_ORIGIN = 'https://remedy-nation.invalid';
const NAVIGATION_DESTINATIONS = new Set([
  '/',
  '/products',
  '/products?featured=true',
  '/products?offers=true',
  '/products?sort=price_asc',
  '/products?sort=price_desc',
  '/products?sort=name',
  '/cart',
  '/account',
  '/login',
]);
const NAVIGATION_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
// Footer URLs use printable ASCII only; any percent escapes must be complete.
const PRINTABLE_ASCII_URL_PATTERN = /^[\x21-\x7e]+$/;
const MALFORMED_PERCENT_ESCAPE_PATTERN = /%(?![0-9a-f]{2})/i;
const FONT_FAMILIES = new Set(['Inter', 'Arial', 'Georgia']);
const BORDER_RADII = new Set([0, 4, 8, 12, 16, 20, 24]);
const SECTION_SPACINGS = new Set([16, 24, 32, 40, 48, 56, 64]);
const CONTAINER_WIDTHS = new Set([1024, 1152, 1280, 1440]);
const GRID_COLUMNS = new Set([1, 2, 3, 4, 5, 6]);
const INFO_PAGE_PATHS = new Set(INFORMATION_PAGE_SLUGS.map((slug) => `/${slug}`));
export const BANNER_ASPECT_RATIOS: ReadonlySet<BannerAspectRatio> = new Set([
  'original', '3:1', '16:9', '4:3', '1:1', '4:5', '3:4', '9:16',
]);
export const BANNER_IMAGE_FITS: ReadonlySet<BannerImageFit> = new Set(['contain', 'cover']);
export const BANNER_WIDTHS: ReadonlySet<BannerWidth> = new Set(['contained', 'full_width']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function optionalText(
  value: unknown,
  maximum: number
): { valid: true; value?: string } | { valid: false } {
  if (value === undefined || value === null) return { valid: true };
  if (value === '') return { valid: true };
  return typeof value === 'string' && value.length <= maximum
    ? { valid: true, value }
    : { valid: false };
}

function optionalUuid(
  value: unknown
): { valid: true; value?: string | null } | { valid: false } {
  if (value === undefined) return { valid: true };
  if (value === null || value === '') return { valid: true, value: null };
  return typeof value === 'string' && UUID_PATTERN.test(value)
    ? { valid: true, value }
    : { valid: false };
}

function optionalEnum<T extends string>(
  value: unknown,
  allowed: ReadonlySet<T>
): { valid: true; value?: T } | { valid: false } {
  if (value === undefined) return { valid: true };
  return typeof value === 'string' && allowed.has(value as T)
    ? { valid: true, value: value as T }
    : { valid: false };
}

function optionalPosition(value: unknown): { valid: true; value?: number } | { valid: false } {
  if (value === undefined) return { valid: true };
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
    ? { valid: true, value }
    : { valid: false };
}

function safeInternalDestination(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes(':') ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return false;
  }

  try {
    return new URL(value, INTERNAL_ORIGIN).origin === INTERNAL_ORIGIN;
  } catch {
    return false;
  }
}

export function isSafeExternalHttpsUrl(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !PRINTABLE_ASCII_URL_PATTERN.test(value) ||
    MALFORMED_PERCENT_ESCAPE_PATTERN.test(value)
  ) return false;

  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      !url.hostname ||
      url.username ||
      url.password
    ) return false;

    const authority = value
      .slice(8)
      .replace(/^\\+/, '')
      .split(/[/?#\\]/, 1)[0];
    return !authority.includes('%');
  } catch {
    return false;
  }
}

export function isSafeNavigationDestination(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes(':') ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return false;
  }
  if (NAVIGATION_DESTINATIONS.has(value)) return true;
  const categoryMatch = /^\/products\?category=([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(value);
  if (categoryMatch) return CATEGORY_SLUG_PATTERN.test(categoryMatch[1]);
  if (/^\/product\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return true;
  return INFO_PAGE_PATHS.has(value);
}

export function isSafeHomepageDestination(value: unknown): value is string {
  return safeInternalDestination(value) || isSafeExternalHttpsUrl(value);
}

export function isSafeFooterDestination(value: unknown): value is string {
  return isSafeNavigationDestination(value) || isSafeExternalHttpsUrl(value);
}

function parseHeaderNavigation(value: unknown): HomepageHeaderNavigation | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    value.items.length > 12 ||
    Object.keys(value).some((field) => ![
      'items', 'logo_size', 'background_color', 'text_color', 'sticky',
      'announcement', 'nav_spacing', 'search_visible',
      'mobile_menu_background', 'mobile_menu_text',
    ].includes(field))
  ) {
    return null;
  }

  const keys = new Set<string>();
  const items: HomepageNavigationItem[] = [];
  for (const [index, rawItem] of value.items.entries()) {
    if (!isRecord(rawItem) || Object.keys(rawItem).length !== 5) return null;
    const { key, label, href, visible, order } = rawItem;
    if (
      typeof key !== 'string' ||
      key.length > 100 ||
      !NAVIGATION_KEY_PATTERN.test(key) ||
      keys.has(key) ||
      typeof label !== 'string' ||
      label.trim() !== label ||
      label.length < 1 ||
      label.length > 40 ||
      /[\u0000-\u001f\u007f]/.test(label) ||
      !isSafeNavigationDestination(href) ||
      typeof visible !== 'boolean' ||
      order !== index
    ) {
      return null;
    }
    if (Object.keys(rawItem).some((field) =>
      !['key', 'label', 'href', 'visible', 'order'].includes(field)
    )) {
      return null;
    }
    keys.add(key);
    items.push({ key, label, href, visible, order });
  }
  const logoSize = value.logo_size ?? 36;
  const navSpacing = value.nav_spacing ?? 24;
  const backgroundColor = value.background_color ?? '#ffffff';
  const textColor = value.text_color ?? '#111827';
  const mobileBackground = value.mobile_menu_background ?? '#ffffff';
  const mobileText = value.mobile_menu_text ?? '#111827';
  const announcement = value.announcement ?? '';
  const sticky = value.sticky ?? true;
  const searchVisible = value.search_visible ?? true;
  if (
    typeof logoSize !== 'number' || !Number.isInteger(logoSize) || logoSize < 24 || logoSize > 80 ||
    typeof navSpacing !== 'number' || ![8, 12, 16, 20, 24, 32, 40].includes(navSpacing) ||
    typeof backgroundColor !== 'string' || !HEX_COLOR_PATTERN.test(backgroundColor) ||
    typeof textColor !== 'string' || !HEX_COLOR_PATTERN.test(textColor) ||
    typeof mobileBackground !== 'string' || !HEX_COLOR_PATTERN.test(mobileBackground) ||
    typeof mobileText !== 'string' || !HEX_COLOR_PATTERN.test(mobileText) ||
    typeof announcement !== 'string' || announcement.length > 160 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(announcement) ||
    typeof sticky !== 'boolean' || typeof searchVisible !== 'boolean'
  ) return null;
  return {
    items, logo_size: logoSize, background_color: backgroundColor,
    text_color: textColor, sticky, announcement, nav_spacing: navSpacing,
    search_visible: searchVisible, mobile_menu_background: mobileBackground,
    mobile_menu_text: mobileText,
  };
}

function parseFooterSettings(value: unknown): HomepageFooterSettings | null {
  const allowed = new Set([
    'brand_description', 'columns', 'contact_email', 'contact_phone',
    'social_links', 'copyright', 'payment_text', 'background_color', 'text_color',
    'visible', 'brand_name', 'brand_logo_url', 'brand_visible', 'social_visible',
    'heading_color', 'link_color', 'link_hover_color', 'brand_name_color',
    'brand_description_color', 'social_icon_color', 'divider_color', 'font_size',
    'font_weight', 'column_spacing', 'padding_top', 'padding_bottom',
    'border_radius', 'desktop_columns', 'tablet_columns', 'mobile_columns',
    'desktop_alignment', 'tablet_alignment', 'mobile_alignment',
  ]);
  const required = [
    'brand_description', 'columns', 'contact_email', 'contact_phone',
    'social_links', 'copyright', 'payment_text', 'background_color', 'text_color',
  ];
  if (!isRecord(value) || required.some((field) => !(field in value)) ||
      Object.keys(value).some((field) => !allowed.has(field)) ||
      typeof value.brand_description !== 'string' || value.brand_description.length > 500 ||
      typeof value.contact_email !== 'string' || value.contact_email.length > 254 ||
      (value.contact_email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.contact_email)) ||
      typeof value.contact_phone !== 'string' || value.contact_phone.length > 40 ||
      /[^\d+().\-\s]/.test(value.contact_phone) ||
      typeof value.copyright !== 'string' || value.copyright.length > 200 ||
      typeof value.payment_text !== 'string' || value.payment_text.length > 160 ||
      typeof value.background_color !== 'string' || !HEX_COLOR_PATTERN.test(value.background_color) ||
      typeof value.text_color !== 'string' || !HEX_COLOR_PATTERN.test(value.text_color) ||
      !Array.isArray(value.columns) || value.columns.length > 4 ||
      !Array.isArray(value.social_links) || value.social_links.length > 8) return null;

  const textSettings = {
    visible: value.visible ?? true,
    brand_name: value.brand_name ?? 'Remedy Nation',
    brand_logo_url: value.brand_logo_url ?? '',
    brand_visible: value.brand_visible ?? true,
    social_visible: value.social_visible ?? true,
    heading_color: value.heading_color ?? '#111827',
    link_color: value.link_color ?? value.text_color,
    link_hover_color: value.link_hover_color ?? '#111827',
    brand_name_color: value.brand_name_color ?? '#111827',
    brand_description_color: value.brand_description_color ?? value.text_color,
    social_icon_color: value.social_icon_color ?? value.text_color,
    divider_color: value.divider_color ?? '#d1d5db',
    font_size: value.font_size ?? 14,
    font_weight: value.font_weight ?? 400,
    column_spacing: value.column_spacing ?? 32,
    padding_top: value.padding_top ?? 48,
    padding_bottom: value.padding_bottom ?? 48,
    border_radius: value.border_radius ?? 0,
    desktop_columns: value.desktop_columns ?? 4,
    tablet_columns: value.tablet_columns ?? 2,
    mobile_columns: value.mobile_columns ?? 1,
    desktop_alignment: value.desktop_alignment ?? 'left',
    tablet_alignment: value.tablet_alignment ?? 'left',
    mobile_alignment: value.mobile_alignment ?? 'left',
  };
  if (
    typeof textSettings.visible !== 'boolean' ||
    typeof textSettings.brand_name !== 'string' ||
    textSettings.brand_name.length < 1 || textSettings.brand_name.length > 120 ||
    typeof textSettings.brand_logo_url !== 'string' ||
    textSettings.brand_logo_url.length > 2048 ||
    typeof textSettings.brand_visible !== 'boolean' ||
    typeof textSettings.social_visible !== 'boolean' ||
    typeof textSettings.font_size !== 'number' ||
    ![12, 14, 16, 18, 20, 22, 24].includes(textSettings.font_size) ||
    typeof textSettings.font_weight !== 'number' ||
    ![400, 500, 600, 700].includes(textSettings.font_weight) ||
    typeof textSettings.column_spacing !== 'number' ||
    ![8, 12, 16, 20, 24, 32, 40, 48, 56, 64].includes(textSettings.column_spacing) ||
    typeof textSettings.padding_top !== 'number' ||
    ![16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96].includes(textSettings.padding_top) ||
    typeof textSettings.padding_bottom !== 'number' ||
    ![16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96].includes(textSettings.padding_bottom) ||
    typeof textSettings.border_radius !== 'number' ||
    ![0, 4, 8, 12, 16, 20, 24].includes(textSettings.border_radius) ||
    typeof textSettings.desktop_columns !== 'number' ||
    ![1, 2, 3, 4, 5].includes(textSettings.desktop_columns) ||
    typeof textSettings.tablet_columns !== 'number' ||
    ![1, 2, 3, 4, 5].includes(textSettings.tablet_columns) ||
    typeof textSettings.mobile_columns !== 'number' ||
    ![1, 2, 3, 4, 5].includes(textSettings.mobile_columns) ||
    !['left', 'center'].includes(String(textSettings.desktop_alignment)) ||
    !['left', 'center'].includes(String(textSettings.tablet_alignment)) ||
    !['left', 'center'].includes(String(textSettings.mobile_alignment))
  ) return null;
  for (const field of [
    'heading_color', 'link_color', 'link_hover_color', 'brand_name_color',
    'brand_description_color', 'social_icon_color', 'divider_color',
  ] as const) {
    if (typeof textSettings[field] !== 'string' || !HEX_COLOR_PATTERN.test(textSettings[field])) {
      return null;
    }
  }
  if (textSettings.brand_logo_url !== '') {
    if (!isSafeExternalHttpsUrl(textSettings.brand_logo_url)) return null;
  }

  const validTextSettings = textSettings as Pick<
    HomepageFooterSettings,
    | 'visible'
    | 'brand_name'
    | 'brand_logo_url'
    | 'brand_visible'
    | 'social_visible'
    | 'heading_color'
    | 'link_color'
    | 'link_hover_color'
    | 'brand_name_color'
    | 'brand_description_color'
    | 'social_icon_color'
    | 'divider_color'
    | 'font_size'
    | 'font_weight'
    | 'column_spacing'
    | 'padding_top'
    | 'padding_bottom'
    | 'border_radius'
    | 'desktop_columns'
    | 'tablet_columns'
    | 'mobile_columns'
    | 'desktop_alignment'
    | 'tablet_alignment'
    | 'mobile_alignment'
  >;

  const columns: HomepageFooterColumn[] = [];
  for (const column of value.columns) {
    if (!isRecord(column) ||
        Object.keys(column).some((field) => !['title', 'links', 'visible'].includes(field)) ||
        typeof column.title !== 'string' || column.title.length > 60 ||
        (column.visible !== undefined && typeof column.visible !== 'boolean') ||
        !Array.isArray(column.links) || column.links.length > 8) return null;
    const links: HomepageFooterLink[] = [];
    for (const link of column.links) {
      if (!isRecord(link) ||
          Object.keys(link).some((field) => !['label', 'href', 'visible'].includes(field)) ||
          typeof link.label !== 'string' || link.label.length < 1 || link.label.length > 60 ||
          (link.visible !== undefined && typeof link.visible !== 'boolean') ||
          !isSafeFooterDestination(link.href)) return null;
      links.push({ label: link.label, href: link.href, visible: link.visible ?? true });
    }
    columns.push({ title: column.title, links, visible: column.visible ?? true });
  }
  const socialLinks: HomepageFooterSettings['social_links'] = [];
  const networks = new Set<string>();
  for (const social of value.social_links) {
    if (!isRecord(social) ||
        Object.keys(social).some((field) => !['network', 'label', 'url', 'visible'].includes(field)) ||
        ![
          'facebook', 'instagram', 'twitter', 'youtube',
          'pinterest', 'linkedin', 'tiktok', 'other',
        ].includes(String(social.network)) ||
        networks.has(String(social.network)) || typeof social.url !== 'string' ||
        social.url.length > 2048 ||
        (social.label !== undefined &&
          (typeof social.label !== 'string' || social.label.length < 1 || social.label.length > 40)) ||
        (social.visible !== undefined && typeof social.visible !== 'boolean') ||
        !isSafeExternalHttpsUrl(social.url)) return null;
    networks.add(String(social.network));
    socialLinks.push({
      network: social.network as HomepageFooterSettings['social_links'][number]['network'],
      label: typeof social.label === 'string' ? social.label : String(social.network),
      url: social.url,
      visible: social.visible ?? true,
    });
  }
  return {
    ...validTextSettings,
    brand_description: value.brand_description,
    columns,
    contact_email: value.contact_email,
    contact_phone: value.contact_phone,
    social_links: socialLinks,
    copyright: value.copyright,
    payment_text: value.payment_text,
    background_color: value.background_color,
    text_color: value.text_color,
  };
}

function parseInformationPages(value: unknown): HomepageInformationPage[] | null {
  if (!Array.isArray(value) || value.length > INFORMATION_PAGE_SLUGS.length) return null;
  const seen = new Set<string>();
  const pages: HomepageInformationPage[] = [];
  for (const page of value) {
    if (!isRecord(page) || Object.keys(page).length !== 4 ||
        typeof page.slug !== 'string' || !INFORMATION_PAGE_SLUGS.includes(page.slug as InformationPageSlug) ||
        seen.has(page.slug) || typeof page.title !== 'string' ||
        page.title.length < 1 || page.title.length > 120 ||
        typeof page.body !== 'string' || page.body.length > 20000 ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(page.body) ||
        typeof page.is_published !== 'boolean') return null;
    seen.add(page.slug);
    pages.push({
      slug: page.slug as InformationPageSlug,
      title: page.title,
      body: page.body,
      is_published: page.is_published,
    });
  }
  return pages;
}

function parseThemeSettings(value: unknown): HomepageThemeSettings | null {
  if (!isRecord(value) || Object.keys(value).length !== 12) return null;
  const colorFields = [
    'primary_color', 'secondary_color', 'background_color',
    'text_color', 'button_color', 'button_text_color',
  ] as const;
  if (colorFields.some((field) =>
    typeof value[field] !== 'string' || !HEX_COLOR_PATTERN.test(value[field] as string)
  )) return null;
  if (
    typeof value.border_radius !== 'number' || !BORDER_RADII.has(value.border_radius) ||
    typeof value.card_border_radius !== 'number' || !BORDER_RADII.has(value.card_border_radius) ||
    typeof value.heading_font !== 'string' || !FONT_FAMILIES.has(value.heading_font) ||
    typeof value.body_font !== 'string' || !FONT_FAMILIES.has(value.body_font) ||
    typeof value.section_spacing !== 'number' || !SECTION_SPACINGS.has(value.section_spacing) ||
    typeof value.container_width !== 'number' || !CONTAINER_WIDTHS.has(value.container_width)
  ) return null;
  const fields = [
    ...colorFields, 'border_radius', 'card_border_radius', 'heading_font',
    'body_font', 'section_spacing', 'container_width',
  ];
  if (Object.keys(value).some((field) => !fields.includes(field as typeof fields[number]))) return null;
  return value as HomepageThemeSettings;
}

function parseSection(value: unknown): HomepageSection | null {
  if (!isRecord(value)) return null;

  const { key, type, visible, order } = value;
  if (
    typeof key !== 'string' ||
    key.length > 100 ||
    !SECTION_KEY_PATTERN.test(key) ||
    typeof visible !== 'boolean' ||
    typeof order !== 'number' ||
    !Number.isInteger(order) ||
    order < 0 ||
    order > 1000
  ) {
    return null;
  }

  const heading = optionalText(value.heading, 300);
  const description = optionalText(value.description, 5000);
  if (!heading.valid || !description.valid) return null;

  const base: HomepageSectionBase = { key, visible, order };
  if (heading.value !== undefined) base.heading = heading.value;
  if (description.value !== undefined) base.description = description.value;
  const carouselGroup = optionalText(value.carousel_group, 50);
  if (!carouselGroup.valid ||
      (carouselGroup.value !== undefined && !NAVIGATION_KEY_PATTERN.test(carouselGroup.value))) return null;
  if (carouselGroup.value !== undefined) base.carousel_group = carouselGroup.value;

  const buttonText = optionalText(value.button_text, 100);
  const buttonHref = optionalText(value.button_href, 2048);
  if (!buttonText.valid || !buttonHref.valid) return null;
  if (
    (buttonText.value === undefined) !== (buttonHref.value === undefined) ||
    (buttonHref.value !== undefined && !isSafeHomepageDestination(buttonHref.value))
  ) {
    return null;
  }

  if (type === 'hero') {
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description',
      'button_text', 'button_href', 'desktop_media_id', 'mobile_media_id',
      'carousel_group',
    ]);
    if (Object.keys(value).some((field) => !allowed.has(field))) return null;
    const desktopMediaId = optionalUuid(value.desktop_media_id);
    const mobileMediaId = optionalUuid(value.mobile_media_id);
    if (!desktopMediaId.valid || !mobileMediaId.valid) return null;
    return {
      ...base,
      type,
      button_text: buttonText.value ?? null,
      button_href: buttonHref.value ?? null,
      desktop_media_id: desktopMediaId.value,
      mobile_media_id: mobileMediaId.value,
    };
  }

  if (type === 'promotion' || type === 'poster') {
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description',
      'button_text', 'button_href', 'media_id', 'mobile_media_id',
      'desktop_aspect_ratio', 'mobile_aspect_ratio', 'image_fit',
      'image_position_x', 'image_position_y', 'banner_width',
      'carousel_group',
    ]);
    if (Object.keys(value).some((field) => !allowed.has(field))) return null;
    const mediaId = optionalUuid(value.media_id);
    const mobileMediaId = optionalUuid(value.mobile_media_id);
    const desktopAspectRatio = optionalEnum(value.desktop_aspect_ratio, BANNER_ASPECT_RATIOS);
    const mobileAspectRatio = optionalEnum(value.mobile_aspect_ratio, BANNER_ASPECT_RATIOS);
    const imageFit = optionalEnum(value.image_fit, BANNER_IMAGE_FITS);
    const imagePositionX = optionalPosition(value.image_position_x);
    const imagePositionY = optionalPosition(value.image_position_y);
    const bannerWidth = optionalEnum(value.banner_width, BANNER_WIDTHS);
    if (
      !mediaId.valid ||
      !mobileMediaId.valid ||
      !desktopAspectRatio.valid ||
      !mobileAspectRatio.valid ||
      !imageFit.valid ||
      !imagePositionX.valid ||
      !imagePositionY.valid ||
      !bannerWidth.valid
    ) return null;
    return {
      ...base,
      type,
      button_text: buttonText.value ?? null,
      button_href: buttonHref.value ?? null,
      media_id: mediaId.value,
      mobile_media_id: mobileMediaId.value,
      desktop_aspect_ratio: desktopAspectRatio.value,
      mobile_aspect_ratio: mobileAspectRatio.value,
      image_fit: imageFit.value,
      image_position_x: imagePositionX.value,
      image_position_y: imagePositionY.value,
      banner_width: bannerWidth.value,
    };
  }

  if (type === 'text') {
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description',
      'carousel_group',
    ]);
    if (Object.keys(value).some((field) => !allowed.has(field))) return null;
    return { ...base, type };
  }

  if (type === 'featured_products') {
    const columns = (name: string, defaultValue: number): number | undefined => {
      const current = value[name] ?? defaultValue;
      return typeof current === 'number' && GRID_COLUMNS.has(current) ? current : undefined;
    };
    const desktopColumns = columns('columns_desktop', 4);
    const tabletColumns = columns('columns_tablet', 3);
    const mobileColumns = columns('columns_mobile', 2);
    const imageFit = optionalEnum(value.image_fit, BANNER_IMAGE_FITS);
    const imageRatio = optionalEnum(value.image_aspect_ratio, BANNER_ASPECT_RATIOS);
    const showPrices = value.show_prices ?? true;
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description', 'product_ids',
      'columns_desktop', 'columns_tablet', 'columns_mobile', 'image_fit',
      'image_aspect_ratio', 'show_prices', 'carousel_group',
    ]);
    if (
      Object.keys(value).some((field) => !allowed.has(field)) ||
      !Array.isArray(value.product_ids) ||
      value.product_ids.length > 20 ||
      !value.product_ids.every(
        (id) => typeof id === 'string' && PRODUCT_UUID_PATTERN.test(id)
      ) ||
      new Set(value.product_ids).size !== value.product_ids.length ||
      desktopColumns === undefined || tabletColumns === undefined || mobileColumns === undefined ||
      !imageFit.valid || !imageRatio.valid || typeof showPrices !== 'boolean'
    ) {
      return null;
    }
    return {
      ...base, type, product_ids: value.product_ids,
      columns_desktop: desktopColumns, columns_tablet: tabletColumns,
      columns_mobile: mobileColumns, image_fit: imageFit.value ?? 'cover',
      image_aspect_ratio: imageRatio.value ?? '1:1', show_prices: showPrices,
    };
  }

  if (type === 'announcement') {
    const backgroundColor = value.background_color ?? '#111827';
    const textColor = value.text_color ?? '#ffffff';
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description',
      'button_text', 'button_href', 'background_color', 'text_color', 'carousel_group',
    ]);
    if (Object.keys(value).some((field) => !allowed.has(field)) ||
        typeof backgroundColor !== 'string' || !HEX_COLOR_PATTERN.test(backgroundColor) ||
        typeof textColor !== 'string' || !HEX_COLOR_PATTERN.test(textColor)) return null;
    return { ...base, type, background_color: backgroundColor, text_color: textColor,
      button_text: buttonText.value ?? null, button_href: buttonHref.value ?? null };
  }

  if (type === 'image_text') {
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description',
      'media_id', 'image_position', 'button_text', 'button_href', 'carousel_group',
    ]);
    const mediaId = optionalUuid(value.media_id);
    const position = value.image_position ?? 'left';
    if (Object.keys(value).some((field) => !allowed.has(field)) ||
        !mediaId.valid || !['left', 'right'].includes(String(position))) return null;
    return {
      ...base, type, media_id: mediaId.value,
      image_position: position as 'left' | 'right',
      button_text: buttonText.value ?? null, button_href: buttonHref.value ?? null,
    };
  }

  if (type === 'trust_highlights' || type === 'testimonials' || type === 'faq') {
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description', 'items', 'carousel_group',
    ]);
    if (Object.keys(value).some((field) => !allowed.has(field)) ||
        !Array.isArray(value.items) || value.items.length > 12) return null;
    const items: HomepageContentItem[] = [];
    for (const item of value.items) {
      if (!isRecord(item) || Object.keys(item).some((field) => !['title', 'body', 'author'].includes(field)) ||
          typeof item.title !== 'string' || item.title.length < 1 || item.title.length > 120 ||
          typeof item.body !== 'string' || item.body.length > 2000 ||
          (item.author !== undefined && (typeof item.author !== 'string' || item.author.length > 100))) return null;
      items.push({
        title: item.title,
        body: item.body,
        ...(typeof item.author === 'string' ? { author: item.author } : {}),
      });
    }
    return { ...base, type, items };
  }

  if (type === 'category_showcase') {
    const allowed = new Set([
      'key', 'type', 'visible', 'order', 'heading', 'description', 'category_slugs',
      'columns_desktop', 'columns_tablet', 'columns_mobile', 'carousel_group',
    ]);
    const validColumns = (name: string, fallback: number): number | undefined => {
      const current = value[name] ?? fallback;
      return typeof current === 'number' && GRID_COLUMNS.has(current) ? current : undefined;
    };
    const desktop = validColumns('columns_desktop', 4);
    const tablet = validColumns('columns_tablet', 3);
    const mobile = validColumns('columns_mobile', 2);
    if (Object.keys(value).some((field) => !allowed.has(field)) ||
        !Array.isArray(value.category_slugs) || value.category_slugs.length > 20 ||
        !value.category_slugs.every((slug) => typeof slug === 'string' && CATEGORY_SLUG_PATTERN.test(slug)) ||
        new Set(value.category_slugs).size !== value.category_slugs.length ||
        desktop === undefined || tablet === undefined || mobile === undefined) return null;
    return {
      ...base, type, category_slugs: value.category_slugs,
      columns_desktop: desktop, columns_tablet: tablet, columns_mobile: mobile,
    };
  }

  return null;
}

export function parseHomepageDocument(value: unknown): HomepageDocument | null {
  if (
    !isRecord(value) ||
    Object.keys(value).length < 2 ||
    Object.keys(value).length > 6 ||
    value.schema_version !== 1 ||
    !Array.isArray(value.sections) ||
    Object.keys(value).some((field) =>
      ![
        'schema_version', 'sections', 'header_navigation', 'theme_settings',
        'footer_settings', 'pages',
      ].includes(field)
    ) ||
    value.sections.length > 30
  ) {
    return null;
  }

  const headerNavigation = value.header_navigation === undefined
    ? undefined
    : parseHeaderNavigation(value.header_navigation);
  if (value.header_navigation !== undefined && !headerNavigation) return null;
  const themeSettings = value.theme_settings === undefined
    ? undefined
    : parseThemeSettings(value.theme_settings);
  if (value.theme_settings !== undefined && !themeSettings) return null;
  const footerSettings = value.footer_settings === undefined
    ? undefined
    : parseFooterSettings(value.footer_settings);
  if (value.footer_settings !== undefined && !footerSettings) return null;
  const pages = value.pages === undefined ? undefined : parseInformationPages(value.pages);
  if (value.pages !== undefined && !pages) return null;

  const sections: HomepageSection[] = [];
  const keys = new Set<string>();
  for (const valueSection of value.sections) {
    const section = parseSection(valueSection);
    if (!section || keys.has(section.key)) return null;
    keys.add(section.key);
    sections.push(section);
  }
  return {
    schema_version: 1,
    sections,
    ...(headerNavigation ? { header_navigation: headerNavigation } : {}),
    ...(themeSettings ? { theme_settings: themeSettings } : {}),
    ...(footerSettings ? { footer_settings: footerSettings } : {}),
    ...(pages ? { pages } : {}),
  };
}

export function getVisibleSectionMediaIds(document: HomepageDocument): string[] {
  const ids = new Set<string>();
  for (const section of document.sections) {
    if (!section.visible) continue;
    if (section.type === 'hero') {
      if (section.desktop_media_id) ids.add(section.desktop_media_id);
      if (section.mobile_media_id) ids.add(section.mobile_media_id);
    } else if (
      section.type === 'promotion' || section.type === 'poster' ||
      section.type === 'image_text'
    ) {
      if (section.media_id) ids.add(section.media_id);
      if ('mobile_media_id' in section && section.mobile_media_id) ids.add(section.mobile_media_id);
    }
  }
  return [...ids];
}

export function getReferencedSectionMediaIds(document: HomepageDocument): string[] {
  const ids = new Set<string>();
  for (const section of document.sections) {
    if (section.type === 'hero') {
      if (section.desktop_media_id) ids.add(section.desktop_media_id);
      if (section.mobile_media_id) ids.add(section.mobile_media_id);
    } else if (
      section.type === 'promotion' || section.type === 'poster' ||
      section.type === 'image_text'
    ) {
      if (section.media_id) ids.add(section.media_id);
      if ('mobile_media_id' in section && section.mobile_media_id) ids.add(section.mobile_media_id);
    }
  }
  return [...ids];
}

export function getVisibleFeaturedProductIds(document: HomepageDocument): string[] {
  const ids = new Set<string>();
  for (const section of document.sections) {
    if (section.visible && section.type === 'featured_products') {
      section.product_ids.forEach((id) => ids.add(id));
    }
  }
  return [...ids];
}
