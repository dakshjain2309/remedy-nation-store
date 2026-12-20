CREATE OR REPLACE FUNCTION public.reject_duplicate_product_sku()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.sku IS NULL OR BTRIM(NEW.sku) = '' THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(2081945123, hashtext(lower(BTRIM(NEW.sku))));
  IF TG_OP = 'UPDATE' AND lower(BTRIM(OLD.sku)) = lower(BTRIM(NEW.sku)) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.products AS products
    WHERE lower(BTRIM(products.sku)) = lower(BTRIM(NEW.sku))
      AND products.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'SKU is already assigned to another product.'
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_duplicate_product_sku() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reject_duplicate_product_sku
  BEFORE INSERT OR UPDATE OF sku ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_duplicate_product_sku();

CREATE OR REPLACE FUNCTION public.admin_import_products(p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  row_value JSONB;
  fields JSONB;
  target_id UUID;
  sku_key TEXT;
  sku_match_id UUID;
  match_count INTEGER;
  existing_product public.products%ROWTYPE;
  is_new BOOLEAN;
  row_number_value INTEGER;
  slug_value TEXT;
  category_id_value UUID;
  image_url_value TEXT;
  image_index INTEGER;
  old_images JSONB;
  variant_value JSONB;
  variant_id_value UUID;
  variant_match_id UUID;
  variant_match_count INTEGER;
  existing_variant public.product_variants%ROWTYPE;
  variant_sku TEXT;
  variant_name TEXT;
  variant_stock INTEGER;
  variant_price NUMERIC;
  variant_attributes JSONB;
  variant_active BOOLEAN;
  variant_is_new BOOLEAN;
  seen_skus TEXT[] := ARRAY[]::TEXT[];
  seen_slugs TEXT[] := ARRAY[]::TEXT[];
  seen_target_ids UUID[] := ARRAY[]::UUID[];
  seen_variant_skus TEXT[];
  result_rows JSONB := '[]'::JSONB;
  operation_name TEXT;
BEGIN
  IF NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Store administrator access is required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Provide between 1 and 500 validated product rows.';
  END IF;
  IF jsonb_array_length(p_rows) < 1 OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Provide between 1 and 500 validated product rows.';
  END IF;

  PERFORM pg_advisory_xact_lock(2081945123, 5);

  FOR row_value IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    IF jsonb_typeof(row_value) IS DISTINCT FROM 'object'
       OR jsonb_typeof(row_value->'fields') IS DISTINCT FROM 'object'
       OR jsonb_typeof(row_value->'row_number') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'An import row has an invalid structure.';
    END IF;
    IF (row_value->>'row_number') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'An import row has an invalid row number.';
    END IF;
    IF (row_value->>'row_number')::NUMERIC > 2147483647 THEN
      RAISE EXCEPTION 'An import row number is outside the allowed range.';
    END IF;

    row_number_value := (row_value->>'row_number')::INTEGER;
    fields := row_value->'fields';
    IF row_value ? 'sku_key'
       AND jsonb_typeof(row_value->'sku_key') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'Row % contains an invalid SKU match key.', row_number_value;
    END IF;
    sku_key := NULLIF(BTRIM(row_value->>'sku_key'), '');
    target_id := NULL;
    sku_match_id := NULL;
    is_new := FALSE;

    IF row_value->'target_product_id' IS NOT NULL
       AND jsonb_typeof(row_value->'target_product_id') <> 'null' THEN
      IF jsonb_typeof(row_value->'target_product_id') <> 'string'
         OR row_value->>'target_product_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RAISE EXCEPTION 'Row % contains an invalid product ID.', row_number_value;
      END IF;
      target_id := (row_value->>'target_product_id')::UUID;
      SELECT * INTO existing_product
      FROM public.products
      WHERE id = target_id
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Row % targets a product that no longer exists.', row_number_value;
      END IF;
    END IF;

    IF sku_key IS NOT NULL THEN
      IF length(sku_key) > 200 THEN
        RAISE EXCEPTION 'Row % has an SKU longer than 200 characters.', row_number_value;
      END IF;
      IF lower(sku_key) = ANY (seen_skus) THEN
        RAISE EXCEPTION 'Row % repeats an SKU from another row.', row_number_value;
      END IF;
      seen_skus := array_append(seen_skus, lower(sku_key));

      SELECT count(*) INTO match_count
      FROM public.products
      WHERE lower(BTRIM(sku)) = lower(BTRIM(sku_key));
      IF match_count > 1 THEN
        RAISE EXCEPTION 'Row % SKU matches multiple existing products.', row_number_value;
      ELSIF match_count = 1 THEN
        SELECT id INTO sku_match_id
        FROM public.products
        WHERE lower(BTRIM(sku)) = lower(BTRIM(sku_key))
        FOR UPDATE;
      END IF;
      IF target_id IS NOT NULL AND sku_match_id IS NOT NULL AND target_id <> sku_match_id THEN
        RAISE EXCEPTION 'Row % product ID and SKU identify different products.', row_number_value;
      END IF;
      IF target_id IS NULL AND sku_match_id IS NOT NULL THEN
        target_id := sku_match_id;
        SELECT * INTO existing_product
        FROM public.products
        WHERE id = target_id
        FOR UPDATE;
      END IF;
    END IF;

    is_new := target_id IS NULL;
    IF target_id IS NOT NULL THEN
      IF target_id = ANY (seen_target_ids) THEN
        RAISE EXCEPTION 'Row % targets a product already used by another row.', row_number_value;
      END IF;
      seen_target_ids := array_append(seen_target_ids, target_id);
    END IF;

    IF EXISTS (
      SELECT 1
      FROM jsonb_object_keys(fields) AS keys(field_name)
      WHERE field_name NOT IN (
        'name', 'sku', 'slug', 'description', 'price', 'compare_at_price',
        'stock_quantity', 'category_id', 'type', 'digital_file_url',
        'is_active', 'is_featured', 'image_urls', 'variants'
      )
    ) THEN
      RAISE EXCEPTION 'Row % contains unsupported product fields.', row_number_value;
    END IF;

    IF fields ? 'name'
       AND (jsonb_typeof(fields->'name') <> 'string'
            OR length(BTRIM(fields->>'name')) = 0
            OR length(fields->>'name') > 200) THEN
      RAISE EXCEPTION 'Row % has an invalid product name.', row_number_value;
    END IF;
    IF fields ? 'sku'
       AND jsonb_typeof(fields->'sku') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'Row % has an invalid SKU.', row_number_value;
    END IF;
    IF fields ? 'sku' AND jsonb_typeof(fields->'sku') = 'string'
       AND length(fields->>'sku') > 200 THEN
      RAISE EXCEPTION 'Row % has an SKU longer than 200 characters.', row_number_value;
    END IF;
    IF fields ? 'sku' AND (
      (jsonb_typeof(fields->'sku') = 'string'
        AND NULLIF(BTRIM(fields->>'sku'), '') IS DISTINCT FROM sku_key)
      OR (jsonb_typeof(fields->'sku') = 'null' AND sku_key IS NOT NULL)
    ) THEN
      RAISE EXCEPTION 'Row % SKU does not match its product match key.', row_number_value;
    END IF;
    IF fields ? 'slug'
       AND (jsonb_typeof(fields->'slug') <> 'string'
            OR fields->>'slug' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
            OR length(fields->>'slug') > 200) THEN
      RAISE EXCEPTION 'Row % has an invalid product slug.', row_number_value;
    END IF;
    IF fields ? 'description'
       AND jsonb_typeof(fields->'description') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'Row % has an invalid product description.', row_number_value;
    END IF;
    IF fields ? 'description' AND jsonb_typeof(fields->'description') = 'string'
       AND length(fields->>'description') > 10000 THEN
      RAISE EXCEPTION 'Row % has a description longer than 10000 characters.', row_number_value;
    END IF;
    IF fields ? 'price' THEN
      IF jsonb_typeof(fields->'price') IS DISTINCT FROM 'number' THEN
        RAISE EXCEPTION 'Row % has an invalid price.', row_number_value;
      END IF;
      IF (fields->>'price')::NUMERIC < 0
         OR (fields->>'price')::NUMERIC > 99999999.99
         OR scale((fields->>'price')::NUMERIC) > 2 THEN
        RAISE EXCEPTION 'Row % has an invalid price.', row_number_value;
      END IF;
    END IF;
    IF fields ? 'compare_at_price'
       AND jsonb_typeof(fields->'compare_at_price') NOT IN ('number', 'null') THEN
      RAISE EXCEPTION 'Row % has an invalid compare-at price.', row_number_value;
    END IF;
    IF fields ? 'compare_at_price' AND jsonb_typeof(fields->'compare_at_price') = 'number' THEN
      IF (fields->>'compare_at_price')::NUMERIC < 0
         OR (fields->>'compare_at_price')::NUMERIC > 99999999.99
         OR scale((fields->>'compare_at_price')::NUMERIC) > 2 THEN
        RAISE EXCEPTION 'Row % has an invalid compare-at price.', row_number_value;
      END IF;
    END IF;
    IF fields ? 'stock_quantity' THEN
      IF jsonb_typeof(fields->'stock_quantity') IS DISTINCT FROM 'number' THEN
        RAISE EXCEPTION 'Row % has an invalid stock quantity.', row_number_value;
      END IF;
      IF (fields->>'stock_quantity') !~ '^[0-9]+$' THEN
        RAISE EXCEPTION 'Row % has an invalid stock quantity.', row_number_value;
      END IF;
      IF (fields->>'stock_quantity')::NUMERIC > 2147483647 THEN
        RAISE EXCEPTION 'Row % has an invalid stock quantity.', row_number_value;
      END IF;
    END IF;
    IF fields ? 'category_id' THEN
      IF jsonb_typeof(fields->'category_id') NOT IN ('string', 'null') THEN
        RAISE EXCEPTION 'Row % has an invalid category reference.', row_number_value;
      ELSIF jsonb_typeof(fields->'category_id') = 'string' THEN
        IF fields->>'category_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
          RAISE EXCEPTION 'Row % has an invalid category reference.', row_number_value;
        END IF;
        category_id_value := (fields->>'category_id')::UUID;
        IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = category_id_value) THEN
          RAISE EXCEPTION 'Row % references a category that no longer exists.', row_number_value;
        END IF;
      END IF;
    END IF;
    IF fields ? 'type'
       AND (jsonb_typeof(fields->'type') <> 'string'
            OR fields->>'type' NOT IN ('physical', 'digital')) THEN
      RAISE EXCEPTION 'Row % has an unsupported product type.', row_number_value;
    END IF;
    IF fields ? 'digital_file_url'
       AND jsonb_typeof(fields->'digital_file_url') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'Row % has an invalid digital file URL.', row_number_value;
    END IF;
    IF fields ? 'digital_file_url' AND jsonb_typeof(fields->'digital_file_url') = 'string'
       AND (
         fields->>'digital_file_url' !~* '^https://[^[:space:][:cntrl:]]+$'
         OR length(fields->>'digital_file_url') > 2048
         OR substring(lower(fields->>'digital_file_url') from '^https://([^/?#]+)') IS NULL
         OR substring(lower(fields->>'digital_file_url') from '^https://([^/?#]+)') = ''
         OR position('@' IN substring(lower(fields->>'digital_file_url') from '^https://([^/?#]+)')) > 0
         OR position('%' IN substring(lower(fields->>'digital_file_url') from '^https://([^/?#]+)')) > 0
         OR substring(lower(fields->>'digital_file_url') from '^https://([^/?#]+)') ~ '[<>]'
       ) THEN
      RAISE EXCEPTION 'Row % digital file URL must be a safe HTTPS URL.', row_number_value;
    END IF;
    IF fields ? 'is_active' AND jsonb_typeof(fields->'is_active') <> 'boolean' THEN
      RAISE EXCEPTION 'Row % has an invalid active flag.', row_number_value;
    END IF;
    IF fields ? 'is_featured' AND jsonb_typeof(fields->'is_featured') <> 'boolean' THEN
      RAISE EXCEPTION 'Row % has an invalid featured flag.', row_number_value;
    END IF;

    slug_value := fields->>'slug';
    IF slug_value IS NOT NULL THEN
      IF lower(slug_value) = ANY (seen_slugs) THEN
        RAISE EXCEPTION 'Row % repeats a product slug from another row.', row_number_value;
      END IF;
      seen_slugs := array_append(seen_slugs, lower(slug_value));
      IF EXISTS (
        SELECT 1 FROM public.products
        WHERE lower(slug) = lower(slug_value)
          AND (target_id IS NULL OR id <> target_id)
      ) THEN
        RAISE EXCEPTION 'Row % slug is already assigned to another product.', row_number_value;
      END IF;
    END IF;

    IF is_new AND (
      NOT (fields ? 'name')
      OR NOT (fields ? 'slug')
      OR NOT (fields ? 'price')
      OR NOT (fields ? 'stock_quantity')
    ) THEN
      RAISE EXCEPTION 'Row % is missing required fields for a new product.', row_number_value;
    END IF;

    IF fields ? 'image_urls' THEN
      IF jsonb_typeof(fields->'image_urls') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Row % must have an array of image URLs.', row_number_value;
      END IF;
      IF jsonb_array_length(fields->'image_urls') > 10 THEN
        RAISE EXCEPTION 'Row % must have at most 10 image URLs.', row_number_value;
      END IF;
      FOR image_url_value IN SELECT value #>> '{}' FROM jsonb_array_elements(fields->'image_urls') AS image(value)
      LOOP
        IF image_url_value IS NULL
           OR image_url_value !~* '^https://[^[:space:][:cntrl:]]+$'
           OR length(image_url_value) > 2048
           OR substring(lower(image_url_value) from '^https://([^/?#]+)') IS NULL
           OR substring(lower(image_url_value) from '^https://([^/?#]+)') = ''
           OR position('@' IN substring(lower(image_url_value) from '^https://([^/?#]+)')) > 0
           OR position('%' IN substring(lower(image_url_value) from '^https://([^/?#]+)')) > 0
           OR substring(lower(image_url_value) from '^https://([^/?#]+)') ~ '[<>]' THEN
          RAISE EXCEPTION 'Row % contains an unsafe image URL.', row_number_value;
        END IF;
      END LOOP;
    END IF;
    IF fields ? 'variants' THEN
      IF jsonb_typeof(fields->'variants') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Row % has an invalid variants list.', row_number_value;
      END IF;
      IF jsonb_array_length(fields->'variants') > 50 THEN
        RAISE EXCEPTION 'Row % has an invalid variants list.', row_number_value;
      END IF;
    END IF;

    IF is_new AND fields->>'type' = 'digital'
       AND NULLIF(fields->>'digital_file_url', '') IS NULL THEN
      RAISE EXCEPTION 'Row % digital products require a digital file URL.', row_number_value;
    END IF;

    IF is_new THEN
      INSERT INTO public.products (
        name, slug, description, price, compare_at_price, type, category_id,
        sku, stock_quantity, is_active, is_featured, digital_file_url
      ) VALUES (
        fields->>'name',
        fields->>'slug',
        CASE WHEN fields ? 'description' AND jsonb_typeof(fields->'description') <> 'null'
          THEN fields->>'description' ELSE NULL END,
        (fields->>'price')::NUMERIC,
        CASE WHEN fields ? 'compare_at_price' AND jsonb_typeof(fields->'compare_at_price') <> 'null'
          THEN (fields->>'compare_at_price')::NUMERIC ELSE NULL END,
        COALESCE(fields->>'type', 'physical'),
        CASE WHEN fields ? 'category_id' AND jsonb_typeof(fields->'category_id') <> 'null'
          THEN (fields->>'category_id')::UUID ELSE NULL END,
        CASE WHEN fields ? 'sku' AND jsonb_typeof(fields->'sku') <> 'null'
          THEN NULLIF(BTRIM(fields->>'sku'), '') ELSE NULL END,
        (fields->>'stock_quantity')::INTEGER,
        COALESCE((fields->>'is_active')::BOOLEAN, TRUE),
        COALESCE((fields->>'is_featured')::BOOLEAN, FALSE),
        CASE WHEN fields ? 'digital_file_url' AND jsonb_typeof(fields->'digital_file_url') <> 'null'
          THEN NULLIF(fields->>'digital_file_url', '') ELSE NULL END
      )
      RETURNING id INTO target_id;
      operation_name := 'created';
    ELSE
      IF fields ? 'sku' AND jsonb_typeof(fields->'sku') = 'string' THEN
        SELECT count(*) INTO match_count
        FROM public.products
        WHERE lower(BTRIM(sku)) = lower(BTRIM(fields->>'sku'))
          AND id <> target_id;
        IF match_count > 0 THEN
          RAISE EXCEPTION 'Row % SKU is already assigned to another product.', row_number_value;
        END IF;
      END IF;
      UPDATE public.products
      SET name = CASE WHEN fields ? 'name' THEN fields->>'name' ELSE name END,
          slug = CASE WHEN fields ? 'slug' THEN fields->>'slug' ELSE slug END,
          description = CASE WHEN fields ? 'description'
            THEN CASE WHEN jsonb_typeof(fields->'description') = 'null' THEN NULL ELSE fields->>'description' END
            ELSE description END,
          price = CASE WHEN fields ? 'price' THEN (fields->>'price')::NUMERIC ELSE price END,
          compare_at_price = CASE WHEN fields ? 'compare_at_price'
            THEN CASE WHEN jsonb_typeof(fields->'compare_at_price') = 'null' THEN NULL ELSE (fields->>'compare_at_price')::NUMERIC END
            ELSE compare_at_price END,
          type = CASE WHEN fields ? 'type' THEN fields->>'type' ELSE type END,
          category_id = CASE WHEN fields ? 'category_id'
            THEN CASE WHEN jsonb_typeof(fields->'category_id') = 'null' THEN NULL ELSE (fields->>'category_id')::UUID END
            ELSE category_id END,
          sku = CASE WHEN fields ? 'sku'
            THEN CASE WHEN jsonb_typeof(fields->'sku') = 'null' THEN NULL ELSE NULLIF(BTRIM(fields->>'sku'), '') END
            ELSE sku END,
          stock_quantity = CASE WHEN fields ? 'stock_quantity' THEN (fields->>'stock_quantity')::INTEGER ELSE stock_quantity END,
          is_active = CASE WHEN fields ? 'is_active' THEN (fields->>'is_active')::BOOLEAN ELSE is_active END,
          is_featured = CASE WHEN fields ? 'is_featured' THEN (fields->>'is_featured')::BOOLEAN ELSE is_featured END,
          digital_file_url = CASE WHEN fields ? 'digital_file_url'
            THEN CASE WHEN jsonb_typeof(fields->'digital_file_url') = 'null' THEN NULL ELSE NULLIF(fields->>'digital_file_url', '') END
            ELSE digital_file_url END
      WHERE id = target_id;
      operation_name := 'updated';
    END IF;

    IF fields ? 'image_urls' THEN
      SELECT COALESCE(
        jsonb_agg(jsonb_build_object('url', url, 'alt_text', alt_text)),
        '[]'::JSONB
      )
      INTO old_images
      FROM public.product_images
      WHERE product_id = target_id;
      DELETE FROM public.product_images WHERE product_id = target_id;
      image_index := 0;
      FOR image_url_value IN SELECT value #>> '{}' FROM jsonb_array_elements(fields->'image_urls') AS image(value)
      LOOP
        INSERT INTO public.product_images (product_id, url, alt_text, position)
        VALUES (
          target_id,
          image_url_value,
          (
            SELECT previous_image->>'alt_text'
            FROM jsonb_array_elements(old_images) AS previous(previous_image)
            WHERE previous_image->>'url' = image_url_value
            LIMIT 1
          ),
          image_index
        );
        image_index := image_index + 1;
      END LOOP;
    END IF;

    IF fields ? 'variants' THEN
      seen_variant_skus := ARRAY[]::TEXT[];
      FOR variant_value IN SELECT value FROM jsonb_array_elements(fields->'variants')
      LOOP
        IF jsonb_typeof(variant_value) IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION 'Row % contains an invalid variant.', row_number_value;
        END IF;
        IF jsonb_typeof(variant_value->'name') IS DISTINCT FROM 'string'
           OR length(BTRIM(variant_value->>'name')) = 0
           OR length(variant_value->>'name') > 200 THEN
          RAISE EXCEPTION 'Row % contains an invalid variant.', row_number_value;
        END IF;
        IF jsonb_typeof(variant_value->'stock_quantity') IS DISTINCT FROM 'number' THEN
          RAISE EXCEPTION 'Row % contains an invalid variant stock quantity.', row_number_value;
        END IF;
        IF (variant_value->>'stock_quantity') !~ '^[0-9]+$' THEN
          RAISE EXCEPTION 'Row % contains an invalid variant stock quantity.', row_number_value;
        END IF;
        IF (variant_value->>'stock_quantity')::NUMERIC > 2147483647 THEN
          RAISE EXCEPTION 'Row % contains an invalid variant stock quantity.', row_number_value;
        END IF;

        IF variant_value ? 'id' THEN
          IF jsonb_typeof(variant_value->'id') <> 'string'
             OR variant_value->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'Row % contains an invalid variant ID.', row_number_value;
          END IF;
          variant_id_value := (variant_value->>'id')::UUID;
          SELECT * INTO existing_variant
          FROM public.product_variants
          WHERE id = variant_id_value AND product_id = target_id
          FOR UPDATE;
          IF NOT FOUND THEN
            RAISE EXCEPTION 'Row % variant ID does not belong to the matched product.', row_number_value;
          END IF;
          variant_is_new := FALSE;
        ELSE
          variant_id_value := NULL;
          variant_is_new := TRUE;
        END IF;

        variant_sku := NULLIF(BTRIM(variant_value->>'sku'), '');
        IF variant_value ? 'sku' THEN
          IF jsonb_typeof(variant_value->'sku') NOT IN ('string', 'null') THEN
            RAISE EXCEPTION 'Row % contains an invalid variant SKU.', row_number_value;
          END IF;
          IF length(COALESCE(variant_value->>'sku', '')) > 200 THEN
            RAISE EXCEPTION 'Row % contains an invalid variant SKU.', row_number_value;
          END IF;
        END IF;
        IF variant_sku IS NOT NULL THEN
          IF lower(variant_sku) = ANY (seen_variant_skus) THEN
            RAISE EXCEPTION 'Row % repeats a variant SKU.', row_number_value;
          END IF;
          seen_variant_skus := array_append(seen_variant_skus, lower(variant_sku));
          variant_match_id := NULL;
          SELECT count(*) INTO variant_match_count
          FROM public.product_variants
          WHERE product_id = target_id
            AND lower(BTRIM(sku)) = lower(BTRIM(variant_sku));
          IF variant_match_count > 1 THEN
            RAISE EXCEPTION 'Row % variant SKU matches multiple variants.', row_number_value;
          ELSIF variant_match_count = 1 THEN
            SELECT id INTO variant_match_id
            FROM public.product_variants
            WHERE product_id = target_id
              AND lower(BTRIM(sku)) = lower(BTRIM(variant_sku))
            FOR UPDATE;
            IF variant_id_value IS NOT NULL AND variant_match_id <> variant_id_value THEN
              RAISE EXCEPTION 'Row % variant ID and SKU identify different variants.', row_number_value;
            END IF;
            IF variant_id_value IS NULL THEN
              variant_id_value := variant_match_id;
              SELECT * INTO existing_variant
              FROM public.product_variants
              WHERE id = variant_id_value
              FOR UPDATE;
              variant_is_new := FALSE;
            END IF;
          END IF;
        END IF;

        IF variant_value ? 'price' THEN
          IF jsonb_typeof(variant_value->'price') NOT IN ('number', 'null') THEN
            RAISE EXCEPTION 'Row % contains an invalid variant price.', row_number_value;
          END IF;
          IF jsonb_typeof(variant_value->'price') = 'number'
             AND ((variant_value->>'price')::NUMERIC < 0
                  OR (variant_value->>'price')::NUMERIC > 99999999.99
                  OR scale((variant_value->>'price')::NUMERIC) > 2) THEN
            RAISE EXCEPTION 'Row % contains an invalid variant price.', row_number_value;
          END IF;
        END IF;
        IF variant_value ? 'attributes' THEN
          IF jsonb_typeof(variant_value->'attributes') IS DISTINCT FROM 'object' THEN
            RAISE EXCEPTION 'Row % contains invalid variant attributes.', row_number_value;
          END IF;
          IF (SELECT count(*) FROM jsonb_object_keys(variant_value->'attributes')) > 20 THEN
            RAISE EXCEPTION 'Row % contains invalid variant attributes.', row_number_value;
          END IF;
        END IF;
        IF variant_value ? 'attributes' AND EXISTS (
          SELECT 1
          FROM jsonb_each(variant_value->'attributes') AS attribute(key, value)
          WHERE length(attribute.key) = 0
             OR length(attribute.key) > 100
             OR attribute.key IN ('__proto__', 'constructor', 'prototype')
             OR jsonb_typeof(attribute.value) <> 'string'
             OR length(attribute.value #>> '{}') > 200
        ) THEN
          RAISE EXCEPTION 'Row % contains invalid variant attributes.', row_number_value;
        END IF;
        IF variant_value ? 'is_active' AND jsonb_typeof(variant_value->'is_active') <> 'boolean' THEN
          RAISE EXCEPTION 'Row % contains an invalid variant active flag.', row_number_value;
        END IF;

        variant_name := variant_value->>'name';
        variant_stock := (variant_value->>'stock_quantity')::INTEGER;
        variant_price := CASE WHEN variant_value ? 'price' AND jsonb_typeof(variant_value->'price') <> 'null'
          THEN (variant_value->>'price')::NUMERIC ELSE NULL END;
        variant_attributes := COALESCE(variant_value->'attributes', '{}'::JSONB);
        variant_active := COALESCE((variant_value->>'is_active')::BOOLEAN, TRUE);

        IF variant_is_new THEN
          INSERT INTO public.product_variants (
            product_id, name, sku, price, stock_quantity, attributes, is_active
          ) VALUES (
            target_id, variant_name, variant_sku, variant_price,
            variant_stock, variant_attributes, variant_active
          );
        ELSE
          UPDATE public.product_variants
          SET name = variant_name,
              sku = CASE WHEN variant_value ? 'sku' THEN variant_sku ELSE sku END,
              price = CASE WHEN variant_value ? 'price' THEN variant_price ELSE price END,
              stock_quantity = variant_stock,
              attributes = CASE WHEN variant_value ? 'attributes' THEN variant_attributes ELSE attributes END,
              is_active = COALESCE((variant_value->>'is_active')::BOOLEAN, is_active)
          WHERE id = variant_id_value AND product_id = target_id;
        END IF;
      END LOOP;
    END IF;

    result_rows := result_rows || jsonb_build_array(jsonb_build_object(
      'row_number', row_number_value,
      'product_id', target_id,
      'operation', operation_name
    ));
  END LOOP;

  RETURN result_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_import_products(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_import_products(JSONB) TO authenticated;
