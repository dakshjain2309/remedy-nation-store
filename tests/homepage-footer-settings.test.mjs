import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  isSafeExternalHttpsUrl,
  isSafeFooterDestination,
  isSafeNavigationDestination,
  parseHomepageDocument,
} from '../lib/cms/homepage-document.ts';

const footerMigrationSql = readFileSync(
  new URL('../supabase/migrations/20261220170000_extend_cms_footer_settings.sql', import.meta.url),
  'utf8',
);
const linkMigrationSql = readFileSync(
  new URL('../supabase/migrations/20261220180000_allow_safe_cms_external_links.sql', import.meta.url),
  'utf8',
);

const legacyFooterSettings = {
  brand_description: 'Legacy brand description',
  columns: [{ title: 'Shop', links: [{ label: 'All Products', href: '/products' }] }],
  contact_email: '',
  contact_phone: '',
  social_links: [{ network: 'facebook', url: 'https://facebook.com/example' }],
  copyright: 'Copyright',
  payment_text: '',
  background_color: '#ffffff',
  text_color: '#4b5563',
};

test('legacy footer documents receive safe defaults for new settings', () => {
  const document = parseHomepageDocument({
    schema_version: 1,
    sections: [],
    footer_settings: legacyFooterSettings,
  });

  assert.ok(document);
  assert.equal(document.footer_settings.brand_name, 'Remedy Nation');
  assert.equal(document.footer_settings.visible, true);
  assert.equal(document.footer_settings.columns[0].visible, true);
  assert.equal(document.footer_settings.columns[0].links[0].visible, true);
  assert.equal(document.footer_settings.social_links[0].visible, true);
  assert.equal(document.footer_settings.social_links[0].label, 'facebook');
});

test('footer accepts valid HTTPS logo and social URLs', () => {
  for (const url of [
    'https://cdn.example.com/logo.svg?size=128#mark',
    'HTTPS://youtube.com/@remedynation',
    'https://example.com:8443/profile',
    'https://example.com:/profile',
    'https://example.com:0000000000000000001/profile',
    'https://@example.com/profile',
    'https://:@example.com/profile',
    'https://example.com/profile?view=grid#featured',
    'https://example.com/file%20name.svg?title=brand%20mark#brand%23logo',
    'https://example.com\\path',
    'https://[2001:db8::1]\\logo.png',
    'https://[2001:db8::1]/logo.png',
    'https://[::ffff:192.0.2.1]:443/logo.png',
    'https://xn--mnich-kva.example/profile',
    'https://127.1/profile',
    'https://0x7f000001/profile',
  ]) {
    const footer = structuredClone(DEFAULT_HOMEPAGE_FOOTER_SETTINGS);
    footer.brand_logo_url = url;
    footer.social_links = [{
      network: 'youtube',
      label: 'YouTube',
      url,
      visible: true,
    }];
    const document = parseHomepageDocument({
      schema_version: 1,
      sections: [],
      footer_settings: footer,
    });

    assert.ok(document, `expected valid HTTPS URL: ${url}`);
    assert.equal(document.footer_settings.brand_logo_url, url);
    assert.equal(document.footer_settings.social_links[0].url, url);
  }
});

test('footer rejects non-HTTPS, malformed, credentialed, and whitespace URLs', () => {
  for (const url of [
    'http://example.com/logo.png',
    'https://',
    'https://:443/logo.png',
    'https://example.com:invalid/logo.png',
    'https://example.com:65536/logo.png',
    'https://example.com/logo file.png',
    'https://example.com/logo\t.png',
    'https://example.com/logo\n.png',
    'https://example.com/logo\u007f.png',
    'https://münich.example/logo.png',
    'https://example.com/café.png',
    'https://a\u206a.example/profile',
    'https://user:pass@example.com/logo.png',
    'https://[not-ip]/logo.png',
    'https://%zz.example/logo.png',
    'https://%2f.example/logo.png',
    'https://%65xample.com/logo.png',
    'https://%C3%BC.example/logo.png',
    'https://%CD%B8.example/logo.png',
    'https://example.com/%zz/logo.png',
    'https://example.com/?q=%a',
    'https://%FF.example/logo.png',
    'https://%C3%28.example/logo.png',
    'https://%CD%B8.example/logo.png',
    'https://<invalid>/logo.png',
    'https://^invalid.example/logo.png',
    'https://|invalid.example/logo.png',
    'https://[:::]/logo.png',
    'https://[1:2:3:4:5:6:7:8:9]/logo.png',
    'https://256.1.1.1/logo.png',
    'https://256.1/logo.png',
    'https://999.999.999.999/logo.png',
    'https://999.999.999.999./logo.png',
    'https://999.1/logo.png',
    'https://0x100000000/logo.png',
    'https://08.0.0.1/logo.png',
    'https://1..2/logo.png',
    'https://a\u202e.example/logo.png',
    'https://a%E2%80%AE.example/logo.png',
    'https://a\u200d.example/logo.png',
    'https://a\u0378.example/logo.png',
  ]) {
    const footer = structuredClone(DEFAULT_HOMEPAGE_FOOTER_SETTINGS);
    footer.brand_logo_url = url;
    assert.equal(parseHomepageDocument({
      schema_version: 1,
      sections: [],
      footer_settings: footer,
    }), null, `expected invalid logo URL to be rejected: ${url}`);

    footer.brand_logo_url = '';
    footer.social_links = [{
      network: 'youtube',
      label: 'YouTube',
      url,
      visible: true,
    }];
    assert.equal(parseHomepageDocument({
      schema_version: 1,
      sections: [],
      footer_settings: footer,
    }), null, `expected invalid social URL to be rejected: ${url}`);
  }
});

test('SQL applies the shared printable-ASCII and percent rules to both URL fields', () => {
  assert.match(footerMigrationSql, /strpos\(authority, '%'\) > 0/);
  assert.match(
    footerMigrationSql,
    /footer_settings->>'brand_logo_url'[\s\S]{0,500}COLLATE "C"[\s\S]{0,100}printable_ascii_url_pattern[\s\S]{0,100}malformed_percent_escape_pattern/,
  );
  assert.match(
    footerMigrationSql,
    /social_item->>'url'[\s\S]{0,500}COLLATE "C"[\s\S]{0,100}printable_ascii_url_pattern[\s\S]{0,100}malformed_percent_escape_pattern/,
  );
});

test('null optional footer settings use the same defaults as omitted settings', () => {
  const footer = {
    ...structuredClone(DEFAULT_HOMEPAGE_FOOTER_SETTINGS),
    visible: null,
    brand_name: null,
    brand_logo_url: null,
    brand_visible: null,
    social_visible: null,
    heading_color: null,
    link_color: null,
    link_hover_color: null,
    brand_name_color: null,
    brand_description_color: null,
    social_icon_color: null,
    divider_color: null,
    font_size: null,
    font_weight: null,
    column_spacing: null,
    padding_top: null,
    padding_bottom: null,
    border_radius: null,
    desktop_columns: null,
    tablet_columns: null,
    mobile_columns: null,
    desktop_alignment: null,
    tablet_alignment: null,
    mobile_alignment: null,
  };
  const document = parseHomepageDocument({
    schema_version: 1,
    sections: [],
    footer_settings: footer,
  });

  assert.ok(document);
  assert.equal(document.footer_settings.visible, true);
  assert.equal(document.footer_settings.brand_name, 'Remedy Nation');
  assert.equal(document.footer_settings.brand_logo_url, '');
  assert.equal(document.footer_settings.font_size, 14);
});

test('empty footer columns and social links remain valid', () => {
  const footer = {
    ...structuredClone(DEFAULT_HOMEPAGE_FOOTER_SETTINGS),
    columns: [],
    social_links: [],
  };
  const document = parseHomepageDocument({
    schema_version: 1,
    sections: [],
    footer_settings: footer,
  });

  assert.ok(document);
  assert.deepEqual(document.footer_settings.columns, []);
  assert.deepEqual(document.footer_settings.social_links, []);
});

test('footer links accept supported local routes and safe external HTTPS destinations', () => {
  assert.equal(isSafeExternalHttpsUrl('https://example.com/about'), true);
  assert.equal(isSafeExternalHttpsUrl('http://example.com/about'), false);
  assert.equal(isSafeNavigationDestination('/products?featured=true'), true);
  assert.equal(isSafeNavigationDestination('/products?offers=true'), true);
  assert.equal(isSafeNavigationDestination('/product/blue-lotus'), true);
  assert.equal(isSafeNavigationDestination('/products?redirect=https://example.com'), false);
  assert.equal(isSafeFooterDestination('https://example.com/about'), true);
  assert.equal(isSafeFooterDestination('http://example.com/about'), false);

  const footer = structuredClone(DEFAULT_HOMEPAGE_FOOTER_SETTINGS);
  footer.columns[0].links[0].href = 'https://example.com';
  const document = parseHomepageDocument({
    schema_version: 1,
    sections: [],
    footer_settings: footer,
  });
  assert.ok(document);
  assert.equal(document.footer_settings.columns[0].links[0].href, 'https://example.com');
  footer.columns[0].links[0].href = 'javascript:alert(1)';
  assert.equal(parseHomepageDocument({
    schema_version: 1,
    sections: [],
    footer_settings: footer,
  }), null);
});

test('external homepage links use the same safe HTTPS policy and remain SQL-validated', () => {
  for (const href of [
    'https://example.com/product/blue-lotus?campaign=spring#details',
    '/product/blue-lotus',
    '/products?category=home-decor',
    '/about',
  ]) {
    const document = parseHomepageDocument({
      schema_version: 1,
      sections: [{
        key: 'hero-main',
        type: 'hero',
        visible: true,
        order: 0,
        button_text: 'Explore',
        button_href: href,
      }],
    });
    assert.ok(document, `expected safe homepage destination: ${href}`);
  }

  for (const href of [
    'http://example.com',
    'javascript:alert(1)',
    '//example.com/path',
  ]) {
    assert.equal(parseHomepageDocument({
      schema_version: 1,
      sections: [{
        key: 'hero-main',
        type: 'hero',
        visible: true,
        order: 0,
        button_text: 'Explore',
        button_href: href,
      }],
    }), null, `expected unsafe homepage destination to be rejected: ${href}`);
  }

  assert.match(linkMigrationSql, /cms_external_https_url_is_valid/);
  assert.match(linkMigrationSql, /cms_validate_document_with_internal_link_support/);
  assert.match(linkMigrationSql, /Homepage tile destinations must be safe HTTPS URLs/);
  assert.match(linkMigrationSql, /Footer destinations must be safe HTTPS URLs/);
  assert.match(linkMigrationSql, /REVOKE ALL ON FUNCTION public\.cms_validate_document\(jsonb, boolean\)/);
});
