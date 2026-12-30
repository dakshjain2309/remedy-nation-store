'use client';

import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Box,
  Container,
  Divider,
  IconButton,
  Typography,
} from '@mui/material';
import {
  Facebook as FacebookIcon,
  Instagram as InstagramIcon,
  Twitter as TwitterIcon,
  WhatsApp as WhatsAppIcon,
} from '@mui/icons-material';
import {
  DEFAULT_HOMEPAGE_THEME_SETTINGS,
  isSafeExternalHttpsUrl,
  parseHomepageDocument,
  type HomepageFooterSettings,
  type HomepageFooterSocialNetwork,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';
import {
  REMEDY_NATION_DEFAULT_FOOTER,
  useLocalCmsStore,
} from '@/lib/store/local-cms';
import styles from './Footer.module.css';

export default function Footer({
  settings,
  themeSettings,
  usePublishedSettings = true,
}: {
  settings?: HomepageFooterSettings;
  themeSettings?: HomepageThemeSettings;
  usePublishedSettings?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [publishedSettings, setPublishedSettings] = useState<HomepageFooterSettings | null>(null);
  const [publishedTheme, setPublishedTheme] = useState<HomepageThemeSettings | null>(null);

  const localHasCustomFooter = useLocalCmsStore((state) => state.hasCustomFooter);
  const localFooterSettings = useLocalCmsStore((state) => state.footerSettings);
  const localHasCustomTheme = useLocalCmsStore((state) => state.hasCustomTheme);
  const localThemeSettings = useLocalCmsStore((state) => state.themeSettings);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!usePublishedSettings || settings) return;
    const controller = new AbortController();
    fetch('/api/cms/homepage', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => response.ok
        ? await response.json() as { document?: unknown }
        : null)
      .then((response) => {
        if (!response) return;
        const document = parseHomepageDocument(response.document);
        setPublishedSettings(document?.footer_settings ?? null);
        setPublishedTheme(document?.theme_settings ?? null);
      })
      .catch((cause: unknown) => {
        if (cause instanceof Error && cause.name !== 'AbortError') {
          console.error('Published footer settings could not be loaded');
        }
      });
    return () => controller.abort();
  }, [settings, usePublishedSettings]);

  const mergedPublishedFooter: HomepageFooterSettings | null = publishedSettings
    ? {
        ...publishedSettings,
        // Ensure default Remedy Nation social icons are clickable if upstream has none configured.
        social_links: publishedSettings.social_links.length > 0
          ? publishedSettings.social_links
          : REMEDY_NATION_DEFAULT_FOOTER.social_links,
        // Ensure Support & Information footer links shown in the store remain visible & clickable.
        columns: publishedSettings.columns.map((column) => ({
          ...column,
          links: column.links.map((link) => ({ ...link, visible: true })),
        })),
      }
    : null;

  const footer = settings
    ?? (mounted && usePublishedSettings && localHasCustomFooter ? localFooterSettings : null)
    ?? mergedPublishedFooter
    ?? REMEDY_NATION_DEFAULT_FOOTER;
  const theme = themeSettings
    ?? (mounted && usePublishedSettings && localHasCustomTheme ? localThemeSettings : null)
    ?? publishedTheme
    ?? DEFAULT_HOMEPAGE_THEME_SETTINGS;
  if (!footer.visible) return null;

  const pickColor = (value: string | undefined, oldDefault: string, fallback: string) =>
    !value || value.toLowerCase() === oldDefault.toLowerCase() ? fallback : value;

  const bgColor = pickColor(footer.background_color, '#ffffff', '#f3efe7');
  const textColor = pickColor(footer.text_color, '#4b5563', '#464b44');
  const headingColor = pickColor(footer.heading_color, '#111827', '#1c4532');
  const linkColor = pickColor(footer.link_color, '#4b5563', '#464b44');
  const linkHoverColor = pickColor(footer.link_hover_color, '#111827', '#b08941');
  const brandNameColor = pickColor(footer.brand_name_color, '#111827', '#1c4532');
  const brandDescColor = pickColor(footer.brand_description_color, '#4b5563', '#595e56');
  const socialIconColor = pickColor(footer.social_icon_color, '#4b5563', '#1c4532');
  const dividerColor = pickColor(footer.divider_color, '#d1d5db', '#d9cfb8');
  const rawPhoneDigits = (footer.contact_phone || '9069313737').replace(/\D/g, '');
  const whatsappDigits =
    rawPhoneDigits.length === 10
      ? `91${rawPhoneDigits}`
      : rawPhoneDigits.length >= 11
        ? rawPhoneDigits
        : '919069313737';
  const whatsappHref = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    'Hello Remedy Nation, I have a question about your products.'
  )}`;
  const headingFont =
    !theme.heading_font || theme.heading_font === 'Inter'
      ? 'var(--font-cormorant), Georgia, serif'
      : theme.heading_font;
  const bodyFont =
    !theme.body_font || theme.body_font === 'Inter'
      ? 'var(--font-plus-jakarta), system-ui, sans-serif'
      : theme.body_font;

  const responsiveStyle = {
    '--footer-desktop-columns': footer.desktop_columns,
    '--footer-tablet-columns': footer.tablet_columns,
    '--footer-mobile-columns': footer.mobile_columns,
    '--footer-column-spacing': `${footer.column_spacing}px`,
    '--footer-desktop-alignment': footer.desktop_alignment,
    '--footer-tablet-alignment': footer.tablet_alignment,
    '--footer-mobile-alignment': footer.mobile_alignment,
    '--footer-link-hover-color': linkHoverColor,
  } as CSSProperties;

  return (
    <Box
      component="footer"
      className={styles.footer}
      style={responsiveStyle}
      sx={{
        bgcolor: bgColor,
        color: textColor,
        fontFamily: bodyFont,
        fontSize: `${footer.font_size}px`,
        fontWeight: footer.font_weight,
        borderTop: 1,
        borderColor: dividerColor,
        borderRadius: `${footer.border_radius}px ${footer.border_radius}px 0 0`,
        mt: 'auto',
        pt: `${footer.padding_top}px`,
        pb: `${footer.padding_bottom}px`,
      }}
    >
      <Container
        maxWidth={false}
        sx={{ maxWidth: `${theme.container_width}px`, mx: 'auto', px: { xs: 2, sm: 3 } }}
      >
        <Box className={styles.columns}>
          {footer.brand_visible && (
            <section>
              <Link
                href="/"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 12,
                  marginBottom: 12,
                  textDecoration: 'none',
                }}
              >
                {footer.brand_logo_url && (
                  <Image
                    src={footer.brand_logo_url}
                    alt=""
                    width={160}
                    height={64}
                    unoptimized
                    style={{
                      width: 'auto',
                      maxWidth: 160,
                      height: 48,
                      objectFit: 'contain',
                    }}
                  />
                )}
                <Typography
                  component="h2"
                  sx={{
                    color: brandNameColor,
                    fontFamily: headingFont,
                    fontSize: `${footer.font_size + 10}px`,
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  {footer.brand_name}
                </Typography>
              </Link>
              <Typography
                component="p"
                sx={{
                  color: brandDescColor,
                  fontSize: `${footer.font_size}px`,
                  fontWeight: footer.font_weight,
                  lineHeight: 1.6,
                }}
              >
                {footer.brand_description}
              </Typography>
              {footer.social_visible && (
                <Box sx={{ mt: 1.5 }}>
                  {footer.social_links
                    .filter((social) => social.visible && social.network !== 'twitter')
                    .map((social) => {
                      const trimmedUrl = social.url.trim();
                      const href =
                        social.network === 'instagram' &&
                        /^https:\/\/(www\.)?instagram\.com\/remedynation\/?$/i.test(trimmedUrl)
                          ? 'https://www.instagram.com/remedynationn/'
                          : social.network === 'facebook' &&
                            /^https:\/\/(www\.)?facebook\.com\/remedynation\/?$/i.test(trimmedUrl)
                            ? 'https://www.facebook.com/people/Remedy-Nation/61581710864589/?mibextid=wwXIfr&rdid=4L5BOuOJfmITcsLA&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2F1CDenRKwWE%2F%3Fmibextid%3DwwXIfr'
                            : social.url;
                      return (
                    <IconButton
                      key={social.network}
                      component="a"
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      sx={{
                        color: socialIconColor,
                        fontSize: 14,
                        fontWeight: 700,
                        '&:hover': { color: linkHoverColor },
                      }}
                    >
                      {socialIcon(social.network)}
                    </IconButton>
                      );
                    })}
                  <IconButton
                    component="a"
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp"
                    sx={{
                      color: socialIconColor,
                      '&:hover': { color: '#15803d' },
                    }}
                  >
                    <WhatsAppIcon />
                  </IconButton>
                </Box>
              )}
            </section>
          )}

          {footer.columns.filter((column) => column.visible).map((column, index) => (
            <section key={`${column.title}-${index}`}>
              <Typography
                component="h2"
                sx={{
                  color: headingColor,
                  fontFamily: headingFont,
                  fontSize: `${footer.font_size + 6}px`,
                  fontWeight: 600,
                  mb: 1.5,
                }}
              >
                {column.title}
              </Typography>
              <Box>
                {column.links.filter((item) => item.visible).map((item) => {
                  const linkStyle = {
                    display: 'block',
                    marginBottom: 8,
                    color: linkColor,
                    fontSize: `${footer.font_size}px`,
                    fontWeight: footer.font_weight,
                  };
                  return isSafeExternalHttpsUrl(item.href) ? (
                    <a
                      key={`${item.href}-${item.label}`}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.link}
                      style={linkStyle}
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={`${item.href}-${item.label}`}
                      href={item.href}
                      className={styles.link}
                      style={linkStyle}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </Box>
            </section>
          ))}

          {(footer.contact_email || footer.contact_phone) && (
            <section>
              <Typography
                component="h2"
                sx={{
                  color: headingColor,
                  fontFamily: headingFont,
                  fontSize: `${footer.font_size + 6}px`,
                  fontWeight: 600,
                  mb: 1.5,
                }}
              >
                Contact
              </Typography>
              {footer.contact_email && <Typography component="p" sx={{ fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>{footer.contact_email}</Typography>}
              {footer.contact_phone && <Typography component="p" sx={{ fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>{footer.contact_phone}</Typography>}
              <Box sx={{ mt: 1.5 }}>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 14px',
                    borderRadius: 8,
                    backgroundColor: '#1c4532',
                    color: '#faf8f4',
                    fontSize: 13,
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  <WhatsAppIcon sx={{ fontSize: 18 }} />
                  Chat on WhatsApp
                </a>
              </Box>
            </section>
          )}
        </Box>

        <Divider sx={{ my: 4, borderColor: dividerColor }} />

        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 2,
            textAlign: 'center',
          }}
        >
          <Typography component="p" sx={{ color: textColor, fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>
            {footer.copyright}
          </Typography>
          {footer.payment_text && (
            <Typography component="p" sx={{ color: textColor, fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>
              {footer.payment_text}
            </Typography>
          )}
        </Box>
      </Container>
    </Box>
  );
}

function socialIcon(network: HomepageFooterSocialNetwork) {
  switch (network) {
    case 'facebook':
      return <FacebookIcon />;
    case 'instagram':
      return <InstagramIcon />;
    case 'twitter':
      return <TwitterIcon />;
    case 'youtube':
      return 'YT';
    case 'pinterest':
      return 'P';
    case 'linkedin':
      return 'in';
    case 'tiktok':
      return 'TT';
    case 'other':
      return 'URL';
  }
}
