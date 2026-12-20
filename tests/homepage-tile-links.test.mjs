import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  isSafeExternalHttpsUrl,
  isSafeNavigationDestination,
  parseHomepageDocument,
} from '../lib/cms/homepage-document.ts';

const linkMigrationSql = readFileSync(
  new URL('../supabase/migrations/20261220180000_allow_safe_cms_external_links.sql', import.meta.url),
  'utf8',
);

function documentWithDestination(href, type = 'hero') {
  return parseHomepageDocument({
    schema_version: 1,
    sections: [{
      key: 'main-tile',
      type,
      visible: true,
      order: 0,
      button_text: 'Explore',
      button_href: href,
      ...(type === 'poster' ? { media_id: null } : {}),
    }],
  });
}

test('homepage tile destinations support active-route shapes and external HTTPS', () => {
  for (const href of [
    '/',
    '/products',
    '/products?category=home-decor',
    '/product/blue-lotus',
    '/about',
    'https://store.example/promo?campaign=spring#shop',
  ]) {
    assert.ok(documentWithDestination(href), `expected destination to parse: ${href}`);
  }
  assert.equal(isSafeNavigationDestination('/product/blue-lotus'), true);
  assert.equal(isSafeExternalHttpsUrl('https://store.example/promo'), true);
});

test('homepage tiles reject unsafe external destinations and mismatched labels', () => {
  for (const href of [
    'http://store.example/promo',
    'javascript:alert(1)',
    '//store.example/promo',
    'https://store.example/a path',
  ]) {
    assert.equal(documentWithDestination(href), null, `expected destination to reject: ${href}`);
  }

  assert.equal(parseHomepageDocument({
    schema_version: 1,
    sections: [{
      key: 'main-tile',
      type: 'hero',
      visible: true,
      order: 0,
      button_href: '/products',
    }],
  }), null);
});

test('SQL validates external links then delegates all remaining CMS validation', () => {
  assert.match(linkMigrationSql, /COLLATE "C"\) !~ '\^\[!-~\]\+\$'/);
  assert.match(linkMigrationSql, /malformed_percent_escape_pattern/);
  assert.match(linkMigrationSql, /cms_footer_url_authority_is_valid/);
  assert.match(linkMigrationSql, /cms_validate_document_with_internal_link_support/);
  assert.match(linkMigrationSql, /REVOKE ALL ON FUNCTION public\.cms_validate_document\(jsonb, boolean\)/);
  assert.doesNotMatch(linkMigrationSql, /GRANT\s+EXECUTE/i);
});
