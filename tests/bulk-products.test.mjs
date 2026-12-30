import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ExcelJS from 'exceljs';
import {
  createProductWorkbook,
  parseProductWorkbook,
  PRODUCT_IMPORT_COLUMNS,
} from '../lib/admin/bulk-products.ts';

const existingProduct = {
  id: 'a7f810c3-8cb1-49f7-99d7-0fd77a28e236',
  name: 'Existing balm',
  slug: 'existing-balm',
  sku: 'BALM-01',
};
const categories = [{ id: '27f50812-6f7a-43c2-a02e-85838417123e', slug: 'balms' }];

async function workbookWithRows(rows) {
  const buffer = await createProductWorkbook();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet('Products');
  for (const row of rows) {
    sheet.addRow(PRODUCT_IMPORT_COLUMNS.map((column) => row[column] ?? ''));
  }
  const output = await workbook.xlsx.writeBuffer();
  return output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength);
}

function validNewProduct(overrides = {}) {
  return {
    Name: 'Herbal balm',
    SKU: 'BALM-NEW',
    'HSN code': '8306',
    'Tax rate (%)': 12,
    Slug: 'herbal-balm',
    Description: 'A herbal balm',
    Price: 249.5,
    'Compare-at price': 299,
    'Stock quantity': 12,
    'Category slug': 'balms',
    Type: 'physical',
    Active: true,
    Featured: false,
    'Image URLs': 'https://cdn.example/images/balm.png',
    'Variants JSON': '',
    ...overrides,
  };
}

test('template includes the supported product columns including HSN code', async () => {
  const buffer = await createProductWorkbook();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const headers = workbook.getWorksheet('Products').getRow(1).values.slice(1);
  assert.deepEqual(headers, [...PRODUCT_IMPORT_COLUMNS]);
  assert.ok(headers.includes('HSN code'));
  assert.ok(headers.includes('Tax rate (%)'));
  assert.ok(workbook.getWorksheet('Instructions'));
});

test('validates a new product and preserves supported image, HSN, and tax rate values', async () => {
  const buffer = await workbookWithRows([validNewProduct()]);
  const preview = await parseProductWorkbook(buffer, [], categories);

  assert.equal(preview.ready, true);
  assert.equal(preview.newProducts, 1);
  assert.equal(preview.payload[0].fields.category_id, categories[0].id);
  assert.equal(preview.payload[0].fields.hsn_code, '8306');
  assert.equal(preview.payload[0].fields.tax_rate, 12);
  assert.deepEqual(preview.payload[0].fields.image_urls, ['https://cdn.example/images/balm.png']);
});

test('accepts numeric HSN code cells and rejects invalid HSN codes', async () => {
  const buffer = await workbookWithRows([
    validNewProduct({ SKU: 'HSN-NUM', Slug: 'hsn-num', 'HSN code': 7103, 'Tax rate (%)': '18%' }),
    validNewProduct({ SKU: 'HSN-BAD', Slug: 'hsn-bad', 'HSN code': 'AB12', 'Tax rate (%)': 150 }),
    validNewProduct({ SKU: 'HSN-SHORT', Slug: 'hsn-short', 'HSN code': '8', 'Tax rate (%)': 'abc' }),
  ]);
  const preview = await parseProductWorkbook(buffer, [], categories);

  assert.equal(preview.ready, false);
  assert.equal(preview.rows[0].action, 'create');
  assert.equal(preview.rows[0].prepared.fields.hsn_code, '7103');
  assert.equal(preview.rows[0].prepared.fields.tax_rate, 18);
  assert.match(preview.rows[1].errors.join(' '), /HSN code must be 2 to 10 digits/);
  assert.match(preview.rows[1].errors.join(' '), /Tax rate \(%\) must be a number between 0 and 100/);
  assert.match(preview.rows[2].errors.join(' '), /HSN code must be 2 to 10 digits/);
  assert.match(preview.rows[2].errors.join(' '), /Tax rate \(%\) must be a number between 0 and 100/);
});

test('matches existing products by SKU and omits blank cells from the update patch', async () => {
  const buffer = await workbookWithRows([{
    'Product ID': '',
    Name: 'Updated balm',
    SKU: 'BALM-01',
    Slug: '',
    Description: '',
    Price: '',
    'Compare-at price': '',
    'Stock quantity': '',
    'Category slug': '',
    Type: '',
    'Digital file URL': '',
    Active: '',
    Featured: '',
    'Image URLs': '',
    'Variants JSON': '',
  }]);
  const preview = await parseProductWorkbook(buffer, [existingProduct], categories);

  assert.equal(preview.ready, true);
  assert.equal(preview.updatedProducts, 1);
  assert.equal(preview.payload[0].target_product_id, existingProduct.id);
  assert.deepEqual(preview.payload[0].fields, { name: 'Updated balm', sku: 'BALM-01' });
});

test('rejects duplicate SKUs in the workbook rather than silently creating products', async () => {
  const buffer = await workbookWithRows([
    validNewProduct(),
    validNewProduct({ Name: 'Duplicate row', Slug: 'duplicate-row' }),
  ]);
  const preview = await parseProductWorkbook(buffer, [], categories);

  assert.equal(preview.ready, false);
  assert.equal(preview.conflictingRows, 1);
  assert.match(preview.rows[1].errors.join(' '), /SKU appears more than once/);
});

test('reports invalid prices, stock, categories, and required fields before import', async () => {
  const buffer = await workbookWithRows([
    validNewProduct({ SKU: 'ERR-PRICE', Slug: 'err-price', Price: '-1', 'Stock quantity': 1 }),
    validNewProduct({ SKU: 'ERR-STOCK', Slug: 'err-stock', Price: 10, 'Stock quantity': 1.5 }),
    validNewProduct({ SKU: 'ERR-CATEGORY', Slug: 'err-category', Price: 10, 'Stock quantity': 1, 'Category slug': 'missing' }),
    validNewProduct({ SKU: 'ERR-REQUIRED', Slug: '', Name: '', Price: '', 'Stock quantity': '' }),
  ]);
  const preview = await parseProductWorkbook(buffer, [], categories);

  assert.equal(preview.ready, false);
  assert.equal(preview.invalidRows, 4);
  assert.equal(preview.payload.length, 0);
  assert.match(preview.rows[0].errors.join(' '), /Price must be a non-negative amount/);
  assert.match(preview.rows[1].errors.join(' '), /Stock quantity must be a non-negative whole number/);
  assert.match(preview.rows[2].errors.join(' '), /does not match an existing category/);
  assert.match(preview.rows[3].errors.join(' '), /Name is required for a new product/);
});

test('validates variant fields and keeps variant rows importable', async () => {
  const buffer = await workbookWithRows([validNewProduct({
    'Variants JSON': JSON.stringify([{
      name: 'Small',
      sku: 'BALM-S',
      price: 249,
      stock_quantity: 4,
      attributes: { size: 'Small' },
      is_active: true,
    }]),
  })]);
  const preview = await parseProductWorkbook(buffer, [], categories);

  assert.equal(preview.ready, true);
  assert.equal(preview.payload[0].fields.variants[0].name, 'Small');
});

test('reports variant IDs that belong to a different product during preview', async () => {
  const buffer = await workbookWithRows([{
    'Product ID': existingProduct.id,
    Name: '',
    SKU: 'BALM-01',
    Slug: '',
    Description: '',
    Price: '',
    'Compare-at price': '',
    'Stock quantity': '',
    'Category slug': '',
    Type: '',
    'Digital file URL': '',
    Active: '',
    Featured: '',
    'Image URLs': '',
    'Variants JSON': JSON.stringify([{
      id: 'b8f810c3-8cb1-49f7-99d7-0fd77a28e236',
      name: 'Small',
      stock_quantity: 4,
    }]),
  }]);
  const preview = await parseProductWorkbook(buffer, [existingProduct], categories, [{
    id: 'b8f810c3-8cb1-49f7-99d7-0fd77a28e236',
    product_id: 'c9f810c3-8cb1-49f7-99d7-0fd77a28e236',
    sku: null,
  }]);

  assert.equal(preview.ready, false);
  assert.match(preview.rows[0].errors.join(' '), /does not belong to the matched product/);
});

test('rejects malformed or non-HTTPS image URLs', async () => {
  const buffer = await workbookWithRows([validNewProduct({
    'Image URLs': 'http://cdn.example/images/balm.png',
  })]);
  const preview = await parseProductWorkbook(buffer, [], categories);

  assert.equal(preview.ready, false);
  assert.match(preview.rows[0].errors.join(' '), /valid HTTPS URL/);
});

test('bulk import migration is admin-only and rejects cross-product SKU duplicates', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261220191000_add_admin_bulk_product_import.sql', import.meta.url),
    'utf8'
  );
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.admin_import_products\(p_rows JSONB\)[\s\S]*?SECURITY DEFINER/);
  assert.match(migration, /IF NOT public\.is_store_admin\(\) THEN/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.admin_import_products\(JSONB\) TO authenticated/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.admin_import_products\(JSONB\) FROM PUBLIC, anon/);
  assert.match(migration, /CREATE TRIGGER reject_duplicate_product_sku/);
  assert.match(migration, /pg_advisory_xact_lock\(2081945123, hashtext\(lower\(BTRIM\(NEW\.sku\)\)\)\)/);
});

test('accepts rich-text, hyperlink, formula cached results, non-UUID Product IDs, and auto-creates categories', async () => {
  const buffer = await workbookWithRows([
    validNewProduct({
      'Product ID': 'RN-IR-STD1',
      Name: 'Iron Stud 1.5"',
      SKU: 'IR-STD-1.5',
      Slug: { richText: [{ text: 'iron-stud-1-5' }] },
      'Category slug': 'studs',
    }),
    validNewProduct({
      'Product ID': 'RN-BR-STD2',
      Name: 'Brass Stud 3"',
      SKU: 'BR-STD-3',
      Slug: { text: 'brass-stud-3', hyperlink: 'https://example.com/brass-stud-3' },
      'Category slug': 'brass idols',
    }),
    validNewProduct({
      'Product ID': 'RN-CP-STD3',
      Name: 'Copper Stud 3"',
      SKU: 'CP-STD-3',
      Slug: { formula: 'LOWER(B4)', result: 'copper-stud-3' },
      'Category slug': 'studs',
    }),
  ]);
  const preview = await parseProductWorkbook(buffer, [], categories, [], {
    autoCreateCategories: true,
  });

  assert.equal(preview.ready, true);
  assert.equal(preview.newProducts, 3);
  assert.equal(preview.invalidRows, 0);
  assert.equal(preview.payload[0].fields.slug, 'iron-stud-1-5');
  assert.equal(preview.payload[0].category_slug, 'studs');
  assert.equal(preview.payload[1].fields.slug, 'brass-stud-3');
  assert.equal(preview.payload[1].category_slug, 'brass-idols');
  assert.equal(preview.payload[2].fields.slug, 'copper-stud-3');
  assert.deepEqual(preview.newCategories, [
    { slug: 'studs', name: 'Studs' },
    { slug: 'brass-idols', name: 'Brass Idols' },
  ]);
});

