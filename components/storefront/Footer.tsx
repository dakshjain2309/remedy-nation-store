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
} from '@mui/icons-material';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  DEFAULT_HOMEPAGE_THEME_SETTINGS,
  isSafeExternalHttpsUrl,
  parseHomepageDocument,
  type HomepageFooterSettings,
  type HomepageFooterSocialNetwork,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';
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
  const [publishedSettings, setPublishedSettings] = useState<HomepageFooterSettings | null>(null);
  const [publishedTheme, setPublishedTheme] = useState<HomepageThemeSettings | null>(null);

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

  const footer = settings ?? publishedSettings ?? DEFAULT_HOMEPAGE_FOOTER_SETTINGS;
  const theme = themeSettings ?? publishedTheme ?? DEFAULT_HOMEPAGE_THEME_SETTINGS;
  if (!footer.visible) return null;

  const responsiveStyle = {
    '--footer-desktop-columns': footer.desktop_columns,
    '--footer-tablet-columns': footer.tablet_columns,
    '--footer-mobile-columns': footer.mobile_columns,
    '--footer-column-spacing': `${footer.column_spacing}px`,
    '--footer-desktop-alignment': footer.desktop_alignment,
    '--footer-tablet-alignment': footer.tablet_alignment,
    '--footer-mobile-alignment': footer.mobile_alignment,
    '--footer-link-hover-color': footer.link_hover_color,
  } as CSSProperties;

  return (
    <Box
      component="footer"
      className={styles.footer}
      style={responsiveStyle}
      sx={{
        bgcolor: footer.background_color,
        color: footer.text_color,
        fontFamily: theme.body_font,
        fontSize: `${footer.font_size}px`,
        fontWeight: footer.font_weight,
        borderTop: 1,
        borderColor: footer.divider_color,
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
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1.5,
                  mb: 1.5,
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
                    color: footer.brand_name_color,
                    fontFamily: theme.heading_font,
                    fontSize: `${footer.font_size + 4}px`,
                    fontWeight: 600,
                  }}
                >
                  {footer.brand_name}
                </Typography>
              </Box>
              <Typography
                component="p"
                sx={{
                  color: footer.brand_description_color,
                  fontSize: `${footer.font_size}px`,
                  fontWeight: footer.font_weight,
                  lineHeight: 1.6,
                }}
              >
                {footer.brand_description}
              </Typography>
              {footer.social_visible && (
                <Box sx={{ mt: 1.5 }}>
                  {footer.social_links.filter((social) => social.visible).map((social) => (
                    <IconButton
                      key={social.network}
                      component="a"
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      sx={{
                        color: footer.social_icon_color,
                        fontSize: 14,
                        fontWeight: 700,
                      }}
                    >
                      {socialIcon(social.network)}
                    </IconButton>
                  ))}
                </Box>
              )}
            </section>
          )}

          {footer.columns.filter((column) => column.visible).map((column, index) => (
            <section key={`${column.title}-${index}`}>
              <Typography
                component="h2"
                sx={{
                  color: footer.heading_color,
                  fontFamily: theme.heading_font,
                  fontSize: `${footer.font_size + 2}px`,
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
                    color: footer.link_color,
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
                  color: footer.heading_color,
                  fontFamily: theme.heading_font,
                  fontSize: `${footer.font_size + 2}px`,
                  fontWeight: 600,
                  mb: 1.5,
                }}
              >
                Contact
              </Typography>
              {footer.contact_email && <Typography component="p" sx={{ fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>{footer.contact_email}</Typography>}
              {footer.contact_phone && <Typography component="p" sx={{ fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>{footer.contact_phone}</Typography>}
            </section>
          )}
        </Box>

        <Divider sx={{ my: 4, borderColor: footer.divider_color }} />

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
          <Typography component="p" sx={{ color: footer.text_color, fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>
            {footer.copyright}
          </Typography>
          {footer.payment_text && (
            <Typography component="p" sx={{ color: footer.text_color, fontSize: `${footer.font_size}px`, fontWeight: footer.font_weight }}>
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
