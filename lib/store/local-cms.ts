'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  DEFAULT_HOMEPAGE_HEADER_SETTINGS,
  DEFAULT_HOMEPAGE_THEME_SETTINGS,
  type HomepageFooterSettings,
  type HomepageHeaderNavigation,
  type HomepageInformationPage,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';

export const REMEDY_NATION_DEFAULT_FOOTER: HomepageFooterSettings = {
  ...DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  visible: true,
  brand_name: 'Remedy Nation',
  brand_description: 'Your trusted destination for Vastu remedies and home décor products.',
  brand_visible: true,
  contact_email: 'sales@remedynation.in',
  contact_phone: '+91 9069313737',
  social_visible: true,
  social_links: [
    {
      network: 'facebook',
      label: 'Facebook',
      url: 'https://www.facebook.com/people/Remedy-Nation/61581710864589/?mibextid=wwXIfr&rdid=4L5BOuOJfmITcsLA&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2F1CDenRKwWE%2F%3Fmibextid%3DwwXIfr',
      visible: true,
    },
    {
      network: 'instagram',
      label: 'Instagram',
      url: 'https://www.instagram.com/remedynationn/',
      visible: true,
    },
  ],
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
        { label: 'Contact Us', href: '/contact', visible: true },
        { label: 'FAQs', href: '/faqs', visible: true },
        { label: 'Shipping Information', href: '/shipping-information', visible: true },
        { label: 'Returns & Refunds', href: '/returns-refunds', visible: true },
      ],
    },
    {
      title: 'Information',
      visible: true,
      links: [
        { label: 'About Us', href: '/about', visible: true },
        { label: 'Privacy Policy', href: '/privacy-policy', visible: true },
        { label: 'Terms & Conditions', href: '/terms-conditions', visible: true },
      ],
    },
  ],
  background_color: '#f3efe7',
  text_color: '#464b44',
  heading_color: '#1c4532',
  link_color: '#464b44',
  link_hover_color: '#b08941',
  brand_name_color: '#1c4532',
  brand_description_color: '#595e56',
  social_icon_color: '#1c4532',
  divider_color: '#d9cfb8',
};

export const REMEDY_NATION_DEFAULT_HEADER: HomepageHeaderNavigation = {
  ...DEFAULT_HOMEPAGE_HEADER_SETTINGS,
  items: [
    { key: 'all-products', label: 'All Products', href: '/products', visible: true, order: 0 },
    { key: 'featured', label: 'Featured', href: '/products?featured=true', visible: true, order: 1 },
    { key: 'offers', label: 'Offers', href: '/products?offers=true', visible: true, order: 2 },
    { key: 'contact', label: 'Contact', href: '/contact', visible: true, order: 3 },
  ],
};

export const REMEDY_NATION_DEFAULT_PAGES: HomepageInformationPage[] = [
  {
    slug: 'contact',
    title: 'Contact Us',
    body: 'Contact Sales\nRishabh Trading Co\nDELHI 110032\nPhone: 9069313737\n\nFor wholesale inquiries, order assistance, or Vastu product guidance, reach out during business hours (Monday to Saturday, 10:00 AM – 6:30 PM IST).',
    is_published: true,
  },
  {
    slug: 'faqs',
    title: 'FAQs',
    body: '1. Are your Vastu strips and remedies authentic?\nYes. Every Remedy Nation product is manufactured and quality-checked before dispatch.\n\n2. How do I place a bulk or wholesale order?\nContact our sales desk directly at 9069313737 with your product list and quantity.\n\n3. How can I track my order?\nOnce your order ships, tracking details are shared with you by phone or email.',
    is_published: true,
  },
  {
    slug: 'shipping-information',
    title: 'Shipping Information',
    body: 'Orders are typically processed and dispatched within 1–2 business days from Delhi 110032.\n\nStandard delivery across India takes 3–7 business days depending on your location. Express and bulk courier options are available on request—contact us at 9069313737 for urgent dispatch timelines.',
    is_published: true,
  },
  {
    slug: 'returns-refunds',
    title: 'Returns & Refunds',
    body: 'If an item arrives damaged or incorrect, please notify us within 48 hours of delivery with your order number and photos of the package.\n\nEligible items may be replaced or refunded after inspection. Custom-cut or used products are not eligible for return unless defective on arrival.',
    is_published: true,
  },
  {
    slug: 'about',
    title: 'About Us',
    body: 'Remedy Nation is your trusted destination for Vastu remedies and home décor products.\n\nOperated by Rishabh Trading Co in Delhi, we focus on dependable quality, practical Vastu solutions, and attentive customer support for homes, offices, and practitioners across India.',
    is_published: true,
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    body: 'We collect only the information needed to process orders, arrange delivery, and provide customer support (such as your name, contact number, email address, and shipping address).\n\nWe do not sell your personal information to third parties. For privacy requests, contact Rishabh Trading Co, Delhi 110032.',
    is_published: true,
  },
  {
    slug: 'terms-conditions',
    title: 'Terms & Conditions',
    body: 'By placing an order on Remedy Nation, you agree to provide accurate delivery and contact information.\n\nProduct prices and availability are subject to change without prior notice. All orders are subject to confirmation and stock availability at dispatch. For questions regarding these terms, contact us at 9069313737.',
    is_published: true,
  },
];

interface LocalCmsState {
  hasCustomFooter: boolean;
  hasCustomTheme: boolean;
  hasCustomHeader: boolean;
  hasCustomPages: boolean;
  footerSettings: HomepageFooterSettings;
  themeSettings: HomepageThemeSettings;
  headerSettings: HomepageHeaderNavigation;
  pages: HomepageInformationPage[];
  setFooterSettings: (settings: HomepageFooterSettings) => void;
  setThemeSettings: (settings: HomepageThemeSettings) => void;
  setHeaderSettings: (settings: HomepageHeaderNavigation) => void;
  setPages: (pages: HomepageInformationPage[]) => void;
  resetAll: () => void;
}

export const useLocalCmsStore = create<LocalCmsState>()(
  persist(
    (set) => ({
      hasCustomFooter: false,
      hasCustomTheme: false,
      hasCustomHeader: false,
      hasCustomPages: false,
      footerSettings: REMEDY_NATION_DEFAULT_FOOTER,
      themeSettings: DEFAULT_HOMEPAGE_THEME_SETTINGS,
      headerSettings: REMEDY_NATION_DEFAULT_HEADER,
      pages: REMEDY_NATION_DEFAULT_PAGES,

      setFooterSettings: (footerSettings) => set({ footerSettings, hasCustomFooter: true }),
      setThemeSettings: (themeSettings) => set({ themeSettings, hasCustomTheme: true }),
      setHeaderSettings: (headerSettings) => set({ headerSettings, hasCustomHeader: true }),
      setPages: (pages) => set({ pages, hasCustomPages: true }),
      resetAll: () =>
        set({
          hasCustomFooter: false,
          hasCustomTheme: false,
          hasCustomHeader: false,
          hasCustomPages: false,
          footerSettings: REMEDY_NATION_DEFAULT_FOOTER,
          themeSettings: DEFAULT_HOMEPAGE_THEME_SETTINGS,
          headerSettings: REMEDY_NATION_DEFAULT_HEADER,
          pages: REMEDY_NATION_DEFAULT_PAGES,
        }),
    }),
    {
      name: 'rn-local-cms-v1',
    }
  )
);
