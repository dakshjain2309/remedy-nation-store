import ExcelJS from 'exceljs';

export const MAX_PRODUCT_IMPORT_ROWS = 5000;
export const PRODUCT_IMPORT_BATCH_SIZE = 500;
export const PRODUCT_WORKSHEET_NAME = 'Products';
export const PRODUCT_IMPORT_COLUMNS = [
  'Product ID',
  'Name',
  'SKU',
  'HSN code',
  'Tax rate (%)',
  'Slug',
  'Description',
  'Price',
  'Compare-at price',
  'Stock quantity',
  'Category slug',
  'Type',
  'Digital file URL',
  'Active',
  'Featured',
  'Image URLs',
  'Variants JSON',
] as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HSN_PATTERN = /^\d{2,10}$/;
const PRICE_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const MAX_PRICE = 99999999.99;
const MAX_IMAGES = 10;
const MAX_VARIANTS = 50;

export class ProductWorkbookValidationError extends Error {}

export type ExistingProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
};

export type ImportCategory = {
  id: string;
  slug: string;
};

export type ExistingVariant = {
  id: string;
  product_id: string;
  sku: string | null;
};

export type ProductImportFields = {
  name?: string;
  sku?: string | null;
  hsn_code?: string | null;
  tax_rate?: number | null;
  slug?: string;
  description?: string | null;
  price?: number;
  compare_at_price?: number | null;
  stock_quantity?: number;
  category_id?: string | null;
  type?: 'physical' | 'digital';
  digital_file_url?: string | null;
  is_active?: boolean;
  is_featured?: boolean;
  image_urls?: string[];
  variants?: ImportVariant[];
};

export type ImportVariant = {
  id?: string;
  name: string;
  sku?: string | null;
  price?: number | null;
  stock_quantity: number;
  attributes?: Record<string, string>;
  is_active?: boolean;
};

export type PendingCategory = {
  slug: string;
  name: string;
};

export type PreparedImportRow = {
  row_number: number;
  target_product_id: string | null;
  sku_key: string | null;
  category_slug?: string | null;
  fields: ProductImportFields;
};

export type ImportPreviewRow = {
  rowNumber: number;
  action: 'create' | 'update' | 'conflict' | 'invalid';
  name: string;
  sku: string;
  newCategorySlug?: string;
  errors: string[];
  prepared?: PreparedImportRow;
};

export type ImportPreview = {
  rows: ImportPreviewRow[];
  totalRows: number;
  newProducts: number;
  updatedProducts: number;
  conflictingRows: number;
  invalidRows: number;
  newCategories: PendingCategory[];
  ready: boolean;
  payload: PreparedImportRow[];
};

export type ParseProductWorkbookOptions = {
  autoCreateCategories?: boolean;
};

export type ExportProduct = {
  id: string;
  name: string;
  sku: string | null;
  hsn_code?: string | null;
  tax_rate?: number | null;
  slug: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  category_id: string | null;
  type: 'physical' | 'digital';
  digital_file_url: string | null;
  is_active: boolean;
  is_featured: boolean;
  images: string[];
  variants: ImportVariant[];
};

export async function createProductWorkbook(
  products: ExportProduct[] = [],
  categorySlugs: Map<string, string> = new Map()
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Remedy Nation Store';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(PRODUCT_WORKSHEET_NAME);
  sheet.columns = PRODUCT_IMPORT_COLUMNS.map((header) => ({
    header,
    key: header,
    width: Math.min(42, Math.max(16, header.length + 4)),
  }));
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: `${columnName(PRODUCT_IMPORT_COLUMNS.length)}1` };
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };

  for (const product of products) {
    sheet.addRow({
      'Product ID': product.id,
      Name: product.name,
      SKU: product.sku ?? '',
      'HSN code': product.hsn_code ?? '',
      'Tax rate (%)': product.tax_rate ?? '',
      Slug: product.slug,
      Description: product.description ?? '',
      Price: product.price,
      'Compare-at price': product.compare_at_price ?? '',
      'Stock quantity': product.stock_quantity,
      'Category slug': categorySlugs.get(product.category_id ?? '') ?? '',
      Type: product.type,
      'Digital file URL': product.digital_file_url ?? '',
      Active: product.is_active,
      Featured: product.is_featured,
      'Image URLs': product.images.join('\n'),
      'Variants JSON': product.variants.length ? JSON.stringify(product.variants) : '',
    });
  }

  const instructions = workbook.addWorksheet('Instructions');
  instructions.addRows([
    ['Remedy Nation product import'],
    ['Use the Products sheet. Keep headers unchanged and upload an .xlsx workbook.'],
    ['Blank cells on existing products preserve their current values.'],
    ['For new products, Name, Slug, Price, and Stock quantity are required.'],
    ['Use Category slug from the existing categories list, or enter a new slug to auto-create it when enabled. Leave blank for Uncategorized.'],
    ['Separate Image URLs with line breaks; URLs must use HTTPS. Use [] to remove all product images.'],
    ['Variants JSON contains variant objects with name, sku, price, stock_quantity, attributes, and is_active.'],
    ['Variant rows are upserted; omitted variants are preserved. Set is_active to false to disable a variant.'],
    ['Product ID (UUID) or SKU identifies an existing product. Custom non-UUID Product IDs are treated as new-product references.'],
    ['HSN code accepts optional 2 to 10 digit Indian HSN/SAC codes (stored in ERP product metadata).'],
    ['Tax rate (%) accepts optional GST rates from 0 to 100 (e.g. 0, 5, 12, 18, 28) used automatically in GST invoicing.'],
  ]);
  instructions.getRow(1).font = { bold: true, size: 14 };
  instructions.getColumn(1).width = 110;

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function parseProductWorkbook(
  input: ArrayBuffer,
  existingProducts: ExistingProduct[],
  categories: ImportCategory[],
  existingVariants: ExistingVariant[] = [],
  options: ParseProductWorkbookOptions = {}
): Promise<ImportPreview> {
  const autoCreateCategories = Boolean(options.autoCreateCategories);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(input);
  } catch {
    throw new ProductWorkbookValidationError('The uploaded file is not a readable .xlsx workbook.');
  }

  const sheet = workbook.getWorksheet(PRODUCT_WORKSHEET_NAME);
  if (!sheet) {
    throw new ProductWorkbookValidationError(`The workbook must contain a "${PRODUCT_WORKSHEET_NAME}" sheet.`);
  }
  // ExcelJS counts trailing empty styled rows in sheet.rowCount; enforce exact
  // product row limit below after skipping blank rows. Guard runaway files only.
  if (sheet.rowCount > 25000) {
    throw new ProductWorkbookValidationError(
      'The workbook has too many rows. Please remove blank trailing rows and keep up to 5,000 product rows.'
    );
  }

  let headers: Array<[string, number]>;
  try {
    headers = readHeaders(sheet);
  } catch (error) {
    throw new ProductWorkbookValidationError(errorMessage(error));
  }
  const rows: ImportPreviewRow[] = [];
  const seenIds = new Set<string>();
  const seenSkus = new Set<string>();
  const seenSlugs = new Set<string>();
  const pendingCategories = new Map<string, PendingCategory>();
  const categoryBySlug = new Map(categories.map((category) => [category.slug.toLocaleLowerCase(), category]));
  const productById = new Map(existingProducts.map((product) => [product.id.toLowerCase(), product]));
  const productsBySku = groupProducts(existingProducts, (product) => product.sku);
  const productsBySlug = groupProducts(existingProducts, (product) => product.slug);
  let totalRows = 0;

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const worksheetRow = sheet.getRow(rowNumber);
    if (isEmptyRow(worksheetRow, headers)) continue;
    totalRows += 1;
    const errors: string[] = [];
    const failedHeaders = new Set<string>();
    let action: ImportPreviewRow['action'] = 'invalid';
    const values = new Map<string, unknown>();

    for (const [header, column] of headers) {
      try {
        values.set(header, readCellValue(worksheetRow.getCell(column)));
      } catch (error) {
        failedHeaders.add(header);
        values.set(header, '');
        errors.push(`${header}: ${errorMessage(error)}`);
      }
    }

    const productId = readText(values.get('Product ID'), 'Product ID', errors, {
      allowBlank: true,
      skipTypeError: failedHeaders.has('Product ID'),
    });
    const sku = readText(values.get('SKU'), 'SKU', errors, {
      allowBlank: true,
      maxLength: 200,
      skipTypeError: failedHeaders.has('SKU'),
    });
    const slug = readText(values.get('Slug'), 'Slug', errors, {
      allowBlank: true,
      maxLength: 200,
      skipTypeError: failedHeaders.has('Slug'),
    });
    const productName = readText(values.get('Name'), 'Name', errors, {
      allowBlank: true,
      maxLength: 200,
      skipTypeError: failedHeaders.has('Name'),
    });
    const existing = resolveExistingProduct({
      productId,
      sku,
      slug,
      productById,
      productsBySku,
      productsBySlug,
      errors,
    });
    action = errors.length
      ? 'conflict'
      : existing
        ? 'update'
        : 'create';

    const { fields, newCategorySlug } = readFields({
      values,
      failedHeaders,
      categoryBySlug,
      autoCreateCategories,
      isNew: !existing,
      errors,
    });
    if (newCategorySlug) {
      const key = newCategorySlug.toLowerCase();
      if (!pendingCategories.has(key)) {
        pendingCategories.set(key, {
          slug: key,
          name: categoryNameFromSlug(key),
        });
      }
    }
    validateVariantMatches(fields.variants, existing?.id, existingVariants, errors);

    const identityKey = existing?.id.toLowerCase() || (sku ? `sku:${sku.toLocaleLowerCase()}` : '');
    if (identityKey && seenIds.has(identityKey)) errors.push('This product is targeted by more than one spreadsheet row.');
    if (identityKey) seenIds.add(identityKey);
    const normalizedSku = sku.toLocaleLowerCase();
    if (normalizedSku && seenSkus.has(normalizedSku)) errors.push('This SKU appears more than once in the workbook.');
    if (normalizedSku) seenSkus.add(normalizedSku);
    const normalizedSlug = (fields.slug || slug).toLocaleLowerCase();
    if (normalizedSlug && seenSlugs.has(normalizedSlug)) errors.push('This slug appears more than once in the workbook.');
    if (normalizedSlug) seenSlugs.add(normalizedSlug);

    if (existing && fields.slug) {
      const slugMatches = productsBySlug.get(fields.slug.toLocaleLowerCase()) ?? [];
      if (slugMatches.some((product) => product.id !== existing.id)) {
        errors.push(`Slug "${fields.slug}" is already assigned to another product.`);
      }
    }
    if (!existing && fields.slug && (productsBySlug.get(fields.slug.toLocaleLowerCase()) ?? []).length) {
      errors.push(`Slug "${fields.slug}" already belongs to an existing product.`);
    }

    if (errors.length) action = isConflictError(errors) ? 'conflict' : 'invalid';
    const prepared: PreparedImportRow | undefined = errors.length === 0
      ? {
          row_number: rowNumber,
          target_product_id: existing?.id ?? null,
          sku_key: sku || null,
          ...(newCategorySlug ? { category_slug: newCategorySlug.toLowerCase() } : {}),
          fields,
        }
      : undefined;
    rows.push({
      rowNumber,
      action,
      name: productName,
      sku,
      ...(newCategorySlug ? { newCategorySlug: newCategorySlug.toLowerCase() } : {}),
      errors,
      prepared,
    });
  }

  if (totalRows > MAX_PRODUCT_IMPORT_ROWS) {
    throw new ProductWorkbookValidationError(
      `The workbook cannot contain more than ${MAX_PRODUCT_IMPORT_ROWS} product rows.`
    );
  }
  const newProducts = rows.filter((row) => row.action === 'create').length;
  const updatedProducts = rows.filter((row) => row.action === 'update').length;
  const conflictingRows = rows.filter((row) => row.action === 'conflict').length;
  const invalidRows = rows.filter((row) => row.action === 'invalid').length;
  const payload = rows.flatMap((row) => row.prepared ? [row.prepared] : []);
  return {
    rows,
    totalRows,
    newProducts,
    updatedProducts,
    conflictingRows,
    invalidRows,
    newCategories: [...pendingCategories.values()],
    ready: totalRows > 0 && conflictingRows === 0 && invalidRows === 0,
    payload,
  };
}

function readHeaders(sheet: ExcelJS.Worksheet) {
  const headerRow = sheet.getRow(1);
  const headerMap = new Map<string, number>();
  const known = new Set<string>(PRODUCT_IMPORT_COLUMNS);
  for (let column = 1; column <= headerRow.cellCount; column += 1) {
    const value = readCellValue(headerRow.getCell(column));
    if (value === '') continue;
    if (typeof value !== 'string') throw new Error('Product column headers must be text.');
    const header = value.trim();
    if (!known.has(header)) throw new Error(`Unknown product column "${header}".`);
    if (headerMap.has(header)) throw new Error(`Duplicate product column "${header}".`);
    headerMap.set(header, column);
  }
  const missing = PRODUCT_IMPORT_COLUMNS.filter((header) => !headerMap.has(header));
  if (missing.length) throw new Error(`Missing required column headers: ${missing.join(', ')}.`);
  return [...headerMap.entries()];
}

function isEmptyRow(row: ExcelJS.Row, headers: Array<[string, number]>) {
  return headers.every(([, column]) => {
    try {
      const value = readCellValue(row.getCell(column));
      return value === '' || value === null || value === undefined;
    } catch {
      return false;
    }
  });
}

function readCellValue(cell: ExcelJS.Cell): unknown {
  return unwrapExcelValue(cell.value);
}

function unwrapExcelValue(value: unknown): unknown {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    throw new Error('Date values are not accepted. Use plain text or numbers.');
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.richText)) {
      return record.richText
        .map((part) => (isRecord(part) && typeof part.text === 'string' ? part.text : ''))
        .join('');
    }
    if ('hyperlink' in record && 'text' in record) {
      return unwrapExcelValue(record.text);
    }
    if ('formula' in record || 'sharedFormula' in record) {
      if (!('result' in record) || record.result === undefined || record.result === null) {
        return '';
      }
      if (isRecord(record.result) && 'error' in record.result) {
        throw new Error('Formula cell contains an error value. Paste plain values instead.');
      }
      return unwrapExcelValue(record.result);
    }
    if ('error' in record) {
      throw new Error('Spreadsheet error value is not accepted.');
    }
  }
  throw new Error('Unsupported cell value. Paste plain text or numbers.');
}

function readText(
  value: unknown,
  label: string,
  errors: string[],
  options: { allowBlank?: boolean; maxLength?: number; skipTypeError?: boolean } = {}
) {
  if (options.skipTypeError) return '';
  if (value === '' && options.allowBlank) return '';
  if (typeof value !== 'string') {
    errors.push(`${label} must be text.`);
    return '';
  }
  const text = value.trim();
  if (!text && !options.allowBlank) errors.push(`${label} is required.`);
  if (options.maxLength && text.length > options.maxLength) {
    errors.push(`${label} must be ${options.maxLength} characters or fewer.`);
  }
  return text;
}

function normalizeCategorySlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function categoryNameFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveExistingProduct({
  productId,
  sku,
  slug,
  productById,
  productsBySku,
  productsBySlug,
  errors,
}: {
  productId: string;
  sku: string;
  slug: string;
  productById: Map<string, ExistingProduct>;
  productsBySku: Map<string, ExistingProduct[]>;
  productsBySlug: Map<string, ExistingProduct[]>;
  errors: string[];
}) {
  let productByIdMatch: ExistingProduct | undefined;
  if (productId && UUID_PATTERN.test(productId)) {
    productByIdMatch = productById.get(productId.toLowerCase());
    if (!productByIdMatch) errors.push('Product ID does not match an existing product.');
  }
  // Non-UUID Product IDs (e.g. external codes like RN-IR-STD1) are treated as
  // catalog reference codes rather than database UUIDs so new products can be
  // imported cleanly and existing ones still match by SKU.

  let skuMatch: ExistingProduct | undefined;
  if (sku) {
    const matches = productsBySku.get(sku.toLocaleLowerCase()) ?? [];
    if (matches.length > 1) {
      errors.push(`SKU "${sku}" matches multiple existing products.`);
    } else {
      skuMatch = matches[0];
    }
  }

  if (productByIdMatch && skuMatch && productByIdMatch.id !== skuMatch.id) {
    errors.push('Product ID and SKU identify different existing products.');
  }
  const existing = productByIdMatch || skuMatch;
  if (!existing && slug) {
    const slugMatches = productsBySlug.get(slug.toLocaleLowerCase()) ?? [];
    if (slugMatches.length > 1) errors.push(`Slug "${slug}" matches multiple existing products.`);
  }
  return existing;
}

function readFields({
  values,
  failedHeaders,
  categoryBySlug,
  autoCreateCategories,
  isNew,
  errors,
}: {
  values: Map<string, unknown>;
  failedHeaders: Set<string>;
  categoryBySlug: Map<string, ImportCategory>;
  autoCreateCategories: boolean;
  isNew: boolean;
  errors: string[];
}): { fields: ProductImportFields; newCategorySlug?: string } {
  const fields: ProductImportFields = {};
  let newCategorySlug: string | undefined;
  const name = readText(values.get('Name'), 'Name', errors, {
    allowBlank: true,
    maxLength: 200,
    skipTypeError: failedHeaders.has('Name'),
  });
  const sku = readText(values.get('SKU'), 'SKU', errors, {
    allowBlank: true,
    maxLength: 200,
    skipTypeError: failedHeaders.has('SKU'),
  });
  const slug = readText(values.get('Slug'), 'Slug', errors, {
    allowBlank: true,
    maxLength: 200,
    skipTypeError: failedHeaders.has('Slug'),
  });
  const description = readText(values.get('Description'), 'Description', errors, {
    allowBlank: true,
    maxLength: 10000,
    skipTypeError: failedHeaders.has('Description'),
  });
  const hsnCode = failedHeaders.has('HSN code') ? '' : readHsnCode(values.get('HSN code'), errors);
  const taxRate = failedHeaders.has('Tax rate (%)') ? undefined : readTaxRate(values.get('Tax rate (%)'), errors);
  if (name) fields.name = name;
  if (sku) fields.sku = sku;
  if (hsnCode) fields.hsn_code = hsnCode;
  if (taxRate !== undefined) fields.tax_rate = taxRate;
  if (slug) {
    if (!SLUG_PATTERN.test(slug)) errors.push('Slug must use lowercase letters, numbers, and hyphens.');
    else fields.slug = slug;
  }
  if (description) fields.description = description;

  const priceValue = values.get('Price');
  if (failedHeaders.has('Price')) {
    // Error already reported while reading the cell.
  } else if (isBlank(priceValue)) {
    if (isNew) errors.push('Price is required for a new product.');
  } else {
    const price = parsePrice(priceValue, 'Price', errors);
    if (price !== undefined) fields.price = price;
  }

  const compareValue = values.get('Compare-at price');
  if (!failedHeaders.has('Compare-at price') && !isBlank(compareValue)) {
    const comparePrice = parsePrice(compareValue, 'Compare-at price', errors);
    if (comparePrice !== undefined) fields.compare_at_price = comparePrice;
  }

  const stockValue = values.get('Stock quantity');
  if (failedHeaders.has('Stock quantity')) {
    // Error already reported while reading the cell.
  } else if (isBlank(stockValue)) {
    if (isNew) errors.push('Stock quantity is required for a new product.');
  } else {
    const stock = parseStock(stockValue, 'Stock quantity', errors);
    if (stock !== undefined) fields.stock_quantity = stock;
  }

  const categorySlug = readText(values.get('Category slug'), 'Category slug', errors, {
    allowBlank: true,
    maxLength: 200,
    skipTypeError: failedHeaders.has('Category slug'),
  });
  if (categorySlug) {
    const normalizedCategorySlug = normalizeCategorySlug(categorySlug);
    const category =
      categoryBySlug.get(categorySlug.toLocaleLowerCase()) ??
      categoryBySlug.get(normalizedCategorySlug);
    if (category) {
      fields.category_id = category.id;
    } else if (autoCreateCategories) {
      if (!normalizedCategorySlug || !SLUG_PATTERN.test(normalizedCategorySlug) || normalizedCategorySlug.length > 200) {
        errors.push(`Category slug "${categorySlug}" cannot be converted to a valid category slug.`);
      } else {
        newCategorySlug = normalizedCategorySlug;
      }
    } else {
      errors.push(`Category slug "${categorySlug}" does not match an existing category.`);
    }
  }

  const typeValue = readText(values.get('Type'), 'Type', errors, {
    allowBlank: true,
    skipTypeError: failedHeaders.has('Type'),
  });
  if (typeValue) {
    if (typeValue !== 'physical' && typeValue !== 'digital') errors.push('Type must be physical or digital.');
    else fields.type = typeValue;
  }

  const digitalUrl = readText(values.get('Digital file URL'), 'Digital file URL', errors, {
    allowBlank: true,
    maxLength: 2048,
    skipTypeError: failedHeaders.has('Digital file URL'),
  });
  if (digitalUrl) {
    if (!isSafeHttpsUrl(digitalUrl)) errors.push('Digital file URL must be a valid HTTPS URL without credentials.');
    else fields.digital_file_url = digitalUrl;
  }

  for (const [label, field] of [['Active', 'is_active'], ['Featured', 'is_featured']] as const) {
    if (failedHeaders.has(label)) continue;
    const booleanValue = values.get(label);
    if (isBlank(booleanValue)) continue;
    const parsed = parseBoolean(booleanValue);
    if (parsed === undefined) errors.push(`${label} must be true or false.`);
    else fields[field] = parsed;
  }

  const imagesValue = values.get('Image URLs');
  if (!failedHeaders.has('Image URLs') && !isBlank(imagesValue)) {
    const images = parseImageUrls(imagesValue, errors);
    if (images) fields.image_urls = images;
  }

  const variantsValue = values.get('Variants JSON');
  if (!failedHeaders.has('Variants JSON') && !isBlank(variantsValue)) {
    const variants = parseVariants(variantsValue, errors);
    if (variants) fields.variants = variants;
  }

  if (isNew) {
    if (!fields.name && !failedHeaders.has('Name')) errors.push('Name is required for a new product.');
    if (!fields.slug && !failedHeaders.has('Slug')) errors.push('Slug is required for a new product.');
    if (fields.price === undefined && !failedHeaders.has('Price')) errors.push('Price is required for a new product.');
    if (fields.stock_quantity === undefined && !failedHeaders.has('Stock quantity')) {
      errors.push('Stock quantity is required for a new product.');
    }
    fields.description ??= null;
    fields.sku ??= null;
    fields.compare_at_price ??= null;
    fields.category_id ??= null;
    fields.type ??= 'physical';
    fields.digital_file_url ??= null;
    fields.is_active ??= true;
    fields.is_featured ??= false;
    fields.image_urls ??= [];
    fields.variants ??= [];
    if (fields.type === 'digital' && !fields.digital_file_url) {
      errors.push('Digital products require a Digital file URL.');
    }
  }

  if (Object.keys(fields).length === 0 && !newCategorySlug) {
    errors.push('Provide at least one product field to import.');
  }
  return { fields, newCategorySlug };
}

function parsePrice(value: unknown, label: string, errors: string[]) {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!PRICE_PATTERN.test(text)) {
    errors.push(`${label} must be a non-negative amount with up to two decimal places.`);
    return undefined;
  }
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount > MAX_PRICE) {
    errors.push(`${label} is outside the allowed range.`);
    return undefined;
  }
  return amount;
}

function readHsnCode(value: unknown, errors: string[]) {
  if (isBlank(value)) return '';
  let text = '';
  if (typeof value === 'string') {
    text = value.trim();
  } else if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    text = String(value);
  } else {
    errors.push('HSN code must be 2 to 10 digits.');
    return '';
  }
  if (!text) return '';
  if (!HSN_PATTERN.test(text)) {
    errors.push('HSN code must be 2 to 10 digits.');
    return '';
  }
  return text;
}

function readTaxRate(value: unknown, errors: string[]): number | undefined {
  if (isBlank(value)) return undefined;
  let text = '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    text = String(value);
  } else if (typeof value === 'string') {
    text = value.trim().replace(/%$/, '').trim();
  } else {
    errors.push('Tax rate (%) must be a number between 0 and 100.');
    return undefined;
  }
  if (!text) return undefined;
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    errors.push('Tax rate (%) must be a number between 0 and 100.');
    return undefined;
  }
  const rate = Number(text);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    errors.push('Tax rate (%) must be a number between 0 and 100.');
    return undefined;
  }
  return rate;
}

function parseStock(value: unknown, label: string, errors: string[]) {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!/^\d+$/.test(text)) {
    errors.push(`${label} must be a non-negative whole number.`);
    return undefined;
  }
  const stock = Number(text);
  if (!Number.isSafeInteger(stock) || stock > 2147483647) {
    errors.push(`${label} is outside the allowed range.`);
    return undefined;
  }
  return stock;
}

function parseBoolean(value: unknown) {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  if (['true', 'yes', '1'].includes(normalized)) return true;
  if (['false', 'no', '0'].includes(normalized)) return false;
  return undefined;
}

function parseImageUrls(value: unknown, errors: string[]) {
  if (typeof value !== 'string') {
    errors.push('Image URLs must be newline-separated text or a JSON array.');
    return undefined;
  }
  const text = value.trim();
  let urls: unknown[];
  if (text.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error();
      urls = parsed;
    } catch {
      errors.push('Image URLs must be a valid JSON array when using bracket notation.');
      return undefined;
    }
  } else {
    urls = text.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  }
  if (urls.length > MAX_IMAGES) {
    errors.push(`A product can have at most ${MAX_IMAGES} images.`);
    return undefined;
  }
  const cleanUrls: string[] = [];
  for (const url of urls) {
    if (typeof url !== 'string' || !isSafeHttpsUrl(url)) {
      errors.push('Every image URL must be a valid HTTPS URL without credentials.');
      return undefined;
    }
    cleanUrls.push(url);
  }
  return cleanUrls;
}

function parseVariants(value: unknown, errors: string[]) {
  if (typeof value !== 'string') {
    errors.push('Variants JSON must be a JSON array.');
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    errors.push('Variants JSON is not valid JSON.');
    return undefined;
  }
  if (!Array.isArray(parsed) || parsed.length > MAX_VARIANTS) {
    errors.push(`Variants JSON must be an array with at most ${MAX_VARIANTS} entries.`);
    return undefined;
  }
  const variants: ImportVariant[] = [];
  const seenVariantSkus = new Set<string>();
  for (const [index, raw] of parsed.entries()) {
    if (!isRecord(raw)) {
      errors.push(`Variant ${index + 1} must be an object.`);
      continue;
    }
    const variantId = raw.id;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const hasSku = Object.hasOwn(raw, 'sku');
    const sku = typeof raw.sku === 'string' ? raw.sku.trim() : '';
    if (hasSku && raw.sku !== null && typeof raw.sku !== 'string') {
      errors.push(`Variant ${index + 1} SKU must be text or null.`);
    }
    const hasPrice = Object.hasOwn(raw, 'price');
    const price = !hasPrice
      ? undefined
      : raw.price === null || raw.price === ''
        ? null
        : parsePrice(raw.price, `Variant ${index + 1} price`, errors);
    const stock = parseStock(raw.stock_quantity, `Variant ${index + 1} stock quantity`, errors);
    const hasAttributes = Object.hasOwn(raw, 'attributes');
    const attributes = hasAttributes ? parseAttributes(raw.attributes, index + 1, errors) : undefined;
    const isActive = raw.is_active === undefined ? undefined : parseBoolean(raw.is_active);
    if (variantId !== undefined && (typeof variantId !== 'string' || !UUID_PATTERN.test(variantId))) {
      errors.push(`Variant ${index + 1} ID must be a valid UUID.`);
    }
    if (!name || name.length > 200) errors.push(`Variant ${index + 1} name is required and must be 200 characters or fewer.`);
    if (sku.length > 200) errors.push(`Variant ${index + 1} SKU must be 200 characters or fewer.`);
    if (sku && seenVariantSkus.has(sku.toLocaleLowerCase())) errors.push(`Variant SKU "${sku}" appears more than once.`);
    if (sku) seenVariantSkus.add(sku.toLocaleLowerCase());
    if (raw.is_active !== undefined && isActive === undefined) errors.push(`Variant ${index + 1} active must be true or false.`);
    if (stock === undefined) continue;
    if (hasPrice && price === undefined && raw.price !== null && raw.price !== '') continue;
    if (!name || name.length > 200 || (variantId !== undefined && (typeof variantId !== 'string' || !UUID_PATTERN.test(variantId)))) continue;
    variants.push({
      ...(typeof variantId === 'string' ? { id: variantId } : {}),
      name,
      ...(hasSku ? { sku: sku || null } : {}),
      ...(hasPrice ? { price: price ?? null } : {}),
      stock_quantity: stock,
      ...(attributes === undefined ? {} : { attributes }),
      ...(isActive === undefined ? {} : { is_active: isActive }),
    });
  }
  return errors.length ? undefined : variants;
}

function validateVariantMatches(
  variants: ImportVariant[] | undefined,
  productId: string | undefined,
  existingVariants: ExistingVariant[],
  errors: string[]
) {
  if (!variants?.length) return;
  const variantsForProduct = existingVariants.filter((variant) => variant.product_id === productId);
  for (const [index, variant] of variants.entries()) {
    const idMatch = variant.id
      ? existingVariants.find((candidate) => candidate.id.toLowerCase() === variant.id?.toLowerCase())
      : undefined;
    if (variant.id && (!productId || !idMatch || idMatch.product_id !== productId)) {
      errors.push(`Variant ${index + 1} ID does not belong to the matched product.`);
    }
    if (!variant.sku) continue;
    const skuMatches = variantsForProduct.filter((candidate) =>
      candidate.sku?.trim().toLocaleLowerCase() === variant.sku?.trim().toLocaleLowerCase()
    );
    if (skuMatches.length > 1) {
      errors.push(`Variant ${index + 1} SKU matches multiple variants.`);
    } else if (idMatch && skuMatches[0] && idMatch.id !== skuMatches[0].id) {
      errors.push(`Variant ${index + 1} ID and SKU identify different variants.`);
    }
  }
}

function parseAttributes(value: unknown, index: number, errors: string[]) {
  if (value === undefined || value === null) return {};
  if (!isRecord(value) || Object.keys(value).length > 20) {
    errors.push(`Variant ${index} attributes must be an object with at most 20 string values.`);
    return {};
  }
  const attributes: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = rawKey.trim();
    if (!key || key.length > 100 || ['__proto__', 'constructor', 'prototype'].includes(key) ||
      typeof rawValue !== 'string' || rawValue.length > 200) {
      errors.push(`Variant ${index} attributes must be an object with at most 20 string values.`);
      return {};
    }
    attributes[key] = rawValue.trim();
  }
  return attributes;
}

function isSafeHttpsUrl(value: string) {
  if (value.length > 2048 || !/^[\x21-\x7e]+$/.test(value)) return false;
  const authority = value.match(/^https:\/\/([^/?#]*)/i)?.[1];
  if (!authority || /[%<>]/.test(authority)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function groupProducts<T extends { sku?: string | null; slug?: string }>(
  products: T[],
  property: (product: T) => string | null | undefined
) {
  const map = new Map<string, T[]>();
  for (const product of products) {
    const value = property(product)?.trim().toLocaleLowerCase();
    if (!value) continue;
    map.set(value, [...(map.get(value) ?? []), product]);
  }
  return map;
}

function isBlank(value: unknown) {
  return value === '' || value === null || value === undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isConflictError(errors: string[]) {
  return errors.some((error) =>
    error.includes('matches multiple') ||
    error.includes('identify different') ||
    error.includes('more than one spreadsheet') ||
    error.includes('appears more than once') ||
    error.includes('already belongs') ||
    error.includes('already assigned') ||
    error.includes('already belongs') ||
    error.includes('does not match an existing product')
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Invalid cell value.';
}

function columnName(column: number) {
  let result = '';
  let index = column;
  while (index > 0) {
    const remainder = (index - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    index = Math.floor((index - 1) / 26);
  }
  return result;
}
