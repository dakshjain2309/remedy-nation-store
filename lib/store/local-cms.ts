'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  DEFAULT_HOMEPAGE_HEADER_SETTINGS,
  DEFAULT_HOMEPAGE_THEME_SETTINGS,
  DEFAULT_INFORMATION_PAGES,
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
  contact_email: 'remedynationn@gmail.com',
  contact_phone: '+91 9069315737',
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

export const REMEDY_NATION_DEFAULT_PAGES: HomepageInformationPage[] =
  DEFAULT_INFORMATION_PAGES;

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
