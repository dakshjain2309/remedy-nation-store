BEGIN;

ALTER FUNCTION public.cms_validate_document(jsonb, boolean)
  RENAME TO cms_validate_document_with_theme_settings;

CREATE OR REPLACE FUNCTION public.cms_validate_document(
  p_document jsonb,
  p_for_publish boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
DECLARE
  allowed_top_level text[] := ARRAY[
    'schema_version', 'sections', 'header_navigation', 'theme_settings',
    'footer_settings', 'pages'
  ];
  allowed_footer_fields text[] := ARRAY[
    'brand_description', 'columns', 'contact_email', 'contact_phone',
    'social_links', 'copyright', 'payment_text', 'background_color', 'text_color'
  ];
  allowed_section text[];
  section jsonb;
  section_item jsonb;
  page_item jsonb;
  footer_column jsonb;
  footer_link jsonb;
  navigation_item jsonb;
  social_item jsonb;
  section_type text;
  field_name text;
  button_href text;
  item_count integer;
  item_index integer;
  expected_order integer;
  seen_keys text[] := ARRAY[]::text[];
  seen_page_slugs text[] := ARRAY[]::text[];
  published_slugs text[] := ARRAY[]::text[];
  page_slug text;
  category_slug text;
  legacy_document jsonb;
  legacy_sections jsonb := '[]'::jsonb;
  legacy_section jsonb;
  route_value text;
  seen_networks text[] := ARRAY[]::text[];
  seen_categories text[] := ARRAY[]::text[];
  seen_product_ids text[] := ARRAY[]::text[];
BEGIN
  IF jsonb_typeof(p_document) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_document->'sections') IS DISTINCT FROM 'array'
     OR p_document->>'schema_version' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'CMS document must use schema version 1 and contain a sections array';
  END IF;

  SELECT count(*) INTO item_count FROM jsonb_object_keys(p_document);
  IF item_count < 2 OR item_count > 6 THEN
    RAISE EXCEPTION 'CMS document contains unsupported top-level fields';
  END IF;
  FOR field_name IN SELECT jsonb_object_keys(p_document)
  LOOP
    IF NOT (field_name = ANY(allowed_top_level)) THEN
      RAISE EXCEPTION 'Unsupported CMS document field: %', field_name;
    END IF;
  END LOOP;

  IF jsonb_array_length(p_document->'sections') > 30 THEN
    RAISE EXCEPTION 'CMS document may contain at most 30 sections';
  END IF;

  IF p_document ? 'pages' THEN
    IF jsonb_typeof(p_document->'pages') IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_document->'pages') > 7 THEN
      RAISE EXCEPTION 'Information pages must be an array of at most seven pages';
    END IF;
    FOR page_item IN SELECT value FROM jsonb_array_elements(p_document->'pages')
    LOOP
      IF jsonb_typeof(page_item) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Information page entries must be objects';
      END IF;
      SELECT count(*) INTO item_count FROM jsonb_object_keys(page_item);
      page_slug := page_item->>'slug';
      IF jsonb_typeof(page_item) IS DISTINCT FROM 'object'
         OR item_count <> 4
         OR page_slug IS NULL
         OR page_slug NOT IN (
           'about', 'contact', 'faqs', 'shipping-information',
           'returns-refunds', 'privacy-policy', 'terms-conditions'
         )
         OR page_slug = ANY(seen_page_slugs)
         OR jsonb_typeof(page_item->'title') IS DISTINCT FROM 'string'
         OR char_length(page_item->>'title') < 1
         OR char_length(page_item->>'title') > 120
         OR jsonb_typeof(page_item->'body') IS DISTINCT FROM 'string'
         OR char_length(page_item->>'body') > 20000
         OR jsonb_typeof(page_item->'is_published') IS DISTINCT FROM 'boolean' THEN
        RAISE EXCEPTION 'Information page fields are invalid';
      END IF;
      seen_page_slugs := array_append(seen_page_slugs, page_slug);
      FOR field_name IN SELECT jsonb_object_keys(page_item)
      LOOP
        IF field_name NOT IN ('slug', 'title', 'body', 'is_published') THEN
          RAISE EXCEPTION 'Unsupported information page field: %', field_name;
        END IF;
      END LOOP;
      IF (page_item->>'is_published')::boolean THEN
        IF char_length(btrim(page_item->>'body')) = 0 THEN
          IF p_for_publish THEN
            RAISE EXCEPTION 'A published information page requires administrator-provided body content';
          END IF;
        ELSE
          published_slugs := array_append(published_slugs, page_slug);
        END IF;
      END IF;
    END LOOP;
  END IF;

  IF p_document ? 'footer_settings' THEN
    IF jsonb_typeof(p_document->'footer_settings') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Footer settings must be an object';
    END IF;
    SELECT count(*) INTO item_count
      FROM jsonb_object_keys(p_document->'footer_settings');
    IF item_count <> 9 THEN
      RAISE EXCEPTION 'Footer settings contain unsupported or missing fields';
    END IF;
    FOR field_name IN SELECT jsonb_object_keys(p_document->'footer_settings')
    LOOP
      IF NOT (field_name = ANY(allowed_footer_fields)) THEN
        RAISE EXCEPTION 'Unsupported footer setting: %', field_name;
      END IF;
    END LOOP;
    IF jsonb_typeof(p_document->'footer_settings'->'brand_description') IS DISTINCT FROM 'string'
       OR char_length(p_document->'footer_settings'->>'brand_description') > 500
       OR jsonb_typeof(p_document->'footer_settings'->'contact_email') IS DISTINCT FROM 'string'
       OR char_length(p_document->'footer_settings'->>'contact_email') > 254
       OR jsonb_typeof(p_document->'footer_settings'->'contact_phone') IS DISTINCT FROM 'string'
       OR char_length(p_document->'footer_settings'->>'contact_phone') > 40
       OR jsonb_typeof(p_document->'footer_settings'->'copyright') IS DISTINCT FROM 'string'
       OR char_length(p_document->'footer_settings'->>'copyright') > 200
       OR jsonb_typeof(p_document->'footer_settings'->'payment_text') IS DISTINCT FROM 'string'
       OR char_length(p_document->'footer_settings'->>'payment_text') > 160 THEN
      RAISE EXCEPTION 'Footer text values exceed their limits';
    END IF;
    IF (p_document->'footer_settings'->>'contact_email') <> ''
       AND (p_document->'footer_settings'->>'contact_email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
      RAISE EXCEPTION 'Footer contact email is invalid';
    END IF;
    IF p_document->'footer_settings'->>'contact_phone' ~ '[^0-9+().[:space:]-]' THEN
      RAISE EXCEPTION 'Footer contact phone contains unsupported characters';
    END IF;
    FOREACH field_name IN ARRAY ARRAY['background_color', 'text_color']
    LOOP
      IF jsonb_typeof(p_document->'footer_settings'->field_name) IS DISTINCT FROM 'string'
         OR p_document->'footer_settings'->>field_name !~ '^#[0-9A-Fa-f]{6}$' THEN
        RAISE EXCEPTION 'Footer colors must be six-digit hexadecimal colors';
      END IF;
    END LOOP;

    IF jsonb_typeof(p_document->'footer_settings'->'columns') IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_document->'footer_settings'->'columns') > 4 THEN
      RAISE EXCEPTION 'Footer may contain at most four columns';
    END IF;
    FOR footer_column IN
      SELECT value FROM jsonb_array_elements(p_document->'footer_settings'->'columns')
    LOOP
      IF jsonb_typeof(footer_column) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Footer columns must be objects';
      END IF;
      SELECT count(*) INTO item_count FROM jsonb_object_keys(footer_column);
      IF jsonb_typeof(footer_column) IS DISTINCT FROM 'object'
         OR item_count <> 2
         OR jsonb_typeof(footer_column->'title') IS DISTINCT FROM 'string'
         OR char_length(footer_column->>'title') > 60
         OR jsonb_typeof(footer_column->'links') IS DISTINCT FROM 'array'
         OR jsonb_array_length(footer_column->'links') > 8 THEN
        RAISE EXCEPTION 'Footer column is invalid';
      END IF;
      FOR footer_link IN SELECT value FROM jsonb_array_elements(footer_column->'links')
      LOOP
        IF jsonb_typeof(footer_link) IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION 'Footer links must be objects';
        END IF;
        SELECT count(*) INTO item_count FROM jsonb_object_keys(footer_link);
        route_value := footer_link->>'href';
        IF jsonb_typeof(footer_link) IS DISTINCT FROM 'object'
           OR item_count <> 2
           OR jsonb_typeof(footer_link->'label') IS DISTINCT FROM 'string'
           OR char_length(footer_link->>'label') < 1
           OR char_length(footer_link->>'label') > 60
           OR jsonb_typeof(footer_link->'href') IS DISTINCT FROM 'string'
           OR char_length(route_value) > 2048
           OR left(route_value, 1) <> '/'
           OR left(route_value, 2) = '//'
           OR route_value ~ '[[:cntrl:]]'
           OR position(':' IN route_value) > 0
           OR position(E'\\' IN route_value) > 0 THEN
          RAISE EXCEPTION 'Footer links must use safe same-site destinations';
        END IF;
        IF route_value NOT IN (
          '/', '/products', '/products?sort=price_asc',
          '/products?sort=price_desc', '/products?sort=name',
          '/cart', '/account', '/login', '/about', '/contact',
          '/faqs', '/shipping-information', '/returns-refunds',
          '/privacy-policy', '/terms-conditions'
        ) AND route_value !~ '^/products[?]category=[a-z0-9]+(-[a-z0-9]+)*$' THEN
          RAISE EXCEPTION 'Footer destination is not a supported storefront route';
        END IF;
        IF route_value IN (
          '/about', '/contact', '/faqs', '/shipping-information',
          '/returns-refunds', '/privacy-policy', '/terms-conditions'
        ) AND NOT (substring(route_value FROM 2) = ANY(published_slugs)) THEN
          RAISE EXCEPTION 'Footer links may only target published information pages';
        END IF;
      END LOOP;
    END LOOP;

    IF jsonb_typeof(p_document->'footer_settings'->'social_links') IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_document->'footer_settings'->'social_links') > 3 THEN
      RAISE EXCEPTION 'Footer may contain at most three social links';
    END IF;
    item_count := 0;
    FOR social_item IN
      SELECT value FROM jsonb_array_elements(p_document->'footer_settings'->'social_links')
    LOOP
      IF jsonb_typeof(social_item) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Social link entries must be objects';
      END IF;
      IF jsonb_typeof(social_item) IS DISTINCT FROM 'object'
         OR (SELECT count(*) FROM jsonb_object_keys(social_item)) <> 2
         OR jsonb_typeof(social_item->'network') IS DISTINCT FROM 'string'
         OR social_item->>'network' NOT IN ('facebook', 'instagram', 'twitter')
         OR jsonb_typeof(social_item->'url') IS DISTINCT FROM 'string'
         OR char_length(social_item->>'url') > 2048
         OR (social_item->>'url') !~ '^https://(@)?[^/@[:space:]]+([/?#][[:print:][:space:][:cntrl:]]*)?$' THEN
        RAISE EXCEPTION 'Footer social links must use HTTPS URLs without credentials';
      END IF;
      IF social_item->>'network' = ANY(seen_networks) THEN
        RAISE EXCEPTION 'Footer social networks may only be configured once';
      END IF;
      seen_networks := array_append(seen_networks, social_item->>'network');
      item_count := item_count + 1;
    END LOOP;
  END IF;

  IF p_document ? 'header_navigation' THEN
    IF jsonb_typeof(p_document->'header_navigation') IS DISTINCT FROM 'object'
       OR jsonb_typeof(p_document->'header_navigation'->'items') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Header navigation must contain an items array';
    END IF;
    FOR field_name IN SELECT jsonb_object_keys(p_document->'header_navigation')
    LOOP
      IF field_name NOT IN (
        'items', 'logo_size', 'background_color', 'text_color', 'sticky',
        'announcement', 'nav_spacing', 'search_visible',
        'mobile_menu_background', 'mobile_menu_text'
      ) THEN
        RAISE EXCEPTION 'Unsupported header setting: %', field_name;
      END IF;
    END LOOP;
    IF jsonb_array_length(p_document->'header_navigation'->'items') > 12 THEN
      RAISE EXCEPTION 'Header navigation may contain at most 12 items';
    END IF;
    IF p_document->'header_navigation' ? 'logo_size'
       AND (jsonb_typeof(p_document->'header_navigation'->'logo_size') IS DISTINCT FROM 'number'
            OR p_document->'header_navigation'->>'logo_size' !~ '^(0|[1-9][0-9]*)$'
            OR (p_document->'header_navigation'->>'logo_size')::numeric < 24
            OR (p_document->'header_navigation'->>'logo_size')::numeric > 80) THEN
      RAISE EXCEPTION 'Header logo size must be from 24 to 80 pixels';
    END IF;
    IF p_document->'header_navigation' ? 'nav_spacing'
       AND (jsonb_typeof(p_document->'header_navigation'->'nav_spacing') IS DISTINCT FROM 'number'
            OR p_document->'header_navigation'->>'nav_spacing' NOT IN ('8', '12', '16', '20', '24', '32', '40')) THEN
      RAISE EXCEPTION 'Header navigation spacing is unsupported';
    END IF;
    FOREACH field_name IN ARRAY ARRAY[
      'background_color', 'text_color', 'mobile_menu_background', 'mobile_menu_text'
    ]
    LOOP
      IF p_document->'header_navigation' ? field_name
         AND (jsonb_typeof(p_document->'header_navigation'->field_name) IS DISTINCT FROM 'string'
              OR p_document->'header_navigation'->>field_name !~ '^#[0-9A-Fa-f]{6}$') THEN
        RAISE EXCEPTION 'Header colors must be six-digit hexadecimal colors';
      END IF;
    END LOOP;
    IF p_document->'header_navigation' ? 'sticky'
       AND jsonb_typeof(p_document->'header_navigation'->'sticky') IS DISTINCT FROM 'boolean' THEN
      RAISE EXCEPTION 'Header sticky setting must be boolean';
    END IF;
    IF p_document->'header_navigation' ? 'search_visible'
       AND jsonb_typeof(p_document->'header_navigation'->'search_visible') IS DISTINCT FROM 'boolean' THEN
      RAISE EXCEPTION 'Header search visibility must be boolean';
    END IF;
    IF p_document->'header_navigation' ? 'announcement'
       AND (jsonb_typeof(p_document->'header_navigation'->'announcement') IS DISTINCT FROM 'string'
            OR char_length(p_document->'header_navigation'->>'announcement') > 160
            OR translate(
              p_document->'header_navigation'->>'announcement',
              E'\t\n\r',
              ''
            ) ~ '[[:cntrl:]]') THEN
      RAISE EXCEPTION 'Header announcement must be 160 characters or fewer';
    END IF;

    expected_order := 0;
    FOR navigation_item IN
      SELECT value FROM jsonb_array_elements(p_document->'header_navigation'->'items')
    LOOP
      route_value := navigation_item->>'href';
      IF route_value IN (
        '/about', '/contact', '/faqs', '/shipping-information',
        '/returns-refunds', '/privacy-policy', '/terms-conditions'
      ) AND NOT (substring(route_value FROM 2) = ANY(published_slugs)) THEN
        RAISE EXCEPTION 'Header navigation may only target published information pages';
      END IF;
      IF jsonb_typeof(navigation_item) IS DISTINCT FROM 'object'
         OR jsonb_typeof(navigation_item->'href') IS DISTINCT FROM 'string'
         OR left(route_value, 1) <> '/'
         OR left(route_value, 2) = '//'
         OR route_value ~ '[[:cntrl:]]'
         OR position(':' IN route_value) > 0
         OR position(E'\\' IN route_value) > 0 THEN
        RAISE EXCEPTION 'Header links must use safe same-site destinations';
      END IF;
      expected_order := expected_order + 1;
    END LOOP;
  END IF;

  FOR section IN SELECT value FROM jsonb_array_elements(p_document->'sections')
  LOOP
    IF jsonb_typeof(section) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Every homepage section must be an object';
    END IF;
    section_type := section->>'type';
    IF section_type IS NULL THEN
      RAISE EXCEPTION 'Homepage section type is required';
    END IF;
    allowed_section := ARRAY[
      'key', 'type', 'visible', 'order', 'heading', 'description', 'carousel_group'
    ];
    CASE section_type
      WHEN 'hero' THEN
        allowed_section := allowed_section || ARRAY[
          'button_text', 'button_href', 'desktop_media_id', 'mobile_media_id'
        ];
      WHEN 'promotion', 'poster' THEN
        allowed_section := allowed_section || ARRAY[
          'button_text', 'button_href', 'media_id', 'mobile_media_id',
          'desktop_aspect_ratio', 'mobile_aspect_ratio', 'image_fit',
          'image_position_x', 'image_position_y', 'banner_width'
        ];
      WHEN 'featured_products' THEN
        allowed_section := allowed_section || ARRAY[
          'product_ids', 'columns_desktop', 'columns_tablet', 'columns_mobile',
          'image_fit', 'image_aspect_ratio', 'show_prices'
        ];
      WHEN 'announcement' THEN
        allowed_section := allowed_section || ARRAY[
          'button_text', 'button_href', 'background_color', 'text_color'
        ];
      WHEN 'image_text' THEN
        allowed_section := allowed_section || ARRAY[
          'media_id', 'image_position', 'button_text', 'button_href'
        ];
      WHEN 'trust_highlights', 'testimonials', 'faq' THEN
        allowed_section := allowed_section || ARRAY['items'];
      WHEN 'category_showcase' THEN
        allowed_section := allowed_section || ARRAY[
          'category_slugs', 'columns_desktop', 'columns_tablet', 'columns_mobile'
        ];
      ELSE
        NULL;
    END CASE;
    FOR field_name IN SELECT jsonb_object_keys(section)
    LOOP
      IF NOT (field_name = ANY(allowed_section)) THEN
        RAISE EXCEPTION 'Unsupported homepage section field: %', field_name;
      END IF;
    END LOOP;
    IF section_type NOT IN (
      'hero', 'promotion', 'poster', 'text', 'featured_products',
      'announcement', 'image_text', 'trust_highlights', 'testimonials',
      'faq', 'category_showcase'
    ) THEN
      RAISE EXCEPTION 'Unsupported homepage section type: %', section_type;
    END IF;
    IF section->>'key' IS NULL
       OR section->>'key' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       OR section->>'key' = ANY(seen_keys) THEN
      RAISE EXCEPTION 'Homepage section keys must be unique lowercase slugs';
    END IF;
    seen_keys := array_append(seen_keys, section->>'key');
    IF jsonb_typeof(section->'key') IS DISTINCT FROM 'string'
       OR char_length(section->>'key') > 100
       OR jsonb_typeof(section->'visible') IS DISTINCT FROM 'boolean'
       OR jsonb_typeof(section->'order') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'Homepage section key, visibility, or order is invalid';
    END IF;
    IF section->>'order' !~ '^(0|[1-9][0-9]{0,3})$'
       OR (section->>'order')::numeric > 1000 THEN
      RAISE EXCEPTION 'Homepage section order must be an integer from 0 to 1000';
    END IF;
    FOREACH field_name IN ARRAY ARRAY['heading', 'description', 'carousel_group', 'button_text', 'button_href']
    LOOP
      IF section ? field_name
         AND jsonb_typeof(section->field_name) NOT IN ('string', 'null') THEN
        RAISE EXCEPTION 'Homepage section text fields must be strings';
      END IF;
    END LOOP;
    IF section ? 'carousel_group'
       AND (jsonb_typeof(section->'carousel_group') IS DISTINCT FROM 'string'
            OR char_length(section->>'carousel_group') > 50
            OR section->>'carousel_group' !~ '^[a-z0-9]+(-[a-z0-9]+)*$') THEN
      RAISE EXCEPTION 'Carousel group must be a lowercase slug of 50 characters or fewer';
    END IF;
    IF char_length(coalesce(section->>'heading', '')) > 300
       OR char_length(coalesce(section->>'description', '')) > 5000 THEN
      RAISE EXCEPTION 'Homepage section heading or description exceeds its limit';
    END IF;
    IF char_length(coalesce(section->>'button_text', '')) > 100
       OR char_length(coalesce(section->>'button_href', '')) > 2048
       OR ((section->>'button_text' IS NULL) <> (section->>'button_href' IS NULL)) THEN
      RAISE EXCEPTION 'Section buttons require matching text and destination values';
    END IF;
    button_href := section->>'button_href';
    IF button_href IS NOT NULL AND (
      left(button_href, 1) <> '/'
      OR left(button_href, 2) = '//'
      OR button_href ~ '[[:cntrl:]]'
      OR position(':' IN button_href) > 0
      OR position(E'\\' IN button_href) > 0
    ) THEN
      RAISE EXCEPTION 'Section destinations must be safe internal paths';
    END IF;

    IF section_type = 'announcement' THEN
      FOREACH field_name IN ARRAY ARRAY['background_color', 'text_color']
      LOOP
        IF jsonb_typeof(section->field_name) IS DISTINCT FROM 'string'
           OR section->>field_name !~ '^#[0-9A-Fa-f]{6}$' THEN
          RAISE EXCEPTION 'Announcement colors must be six-digit hexadecimal colors';
        END IF;
      END LOOP;
    ELSIF section_type = 'image_text' THEN
      IF section ? 'media_id'
         AND jsonb_typeof(section->'media_id') IS DISTINCT FROM 'null'
         AND (jsonb_typeof(section->'media_id') IS DISTINCT FROM 'string'
              OR section->>'media_id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') THEN
        RAISE EXCEPTION 'Image and text media references must be UUIDs';
      END IF;
      IF section ? 'image_position'
         AND section->>'image_position' NOT IN ('left', 'right') THEN
        RAISE EXCEPTION 'Image and text position must be left or right';
      END IF;
    ELSIF section_type IN ('trust_highlights', 'testimonials', 'faq') THEN
      IF jsonb_typeof(section->'items') IS DISTINCT FROM 'array'
         OR jsonb_array_length(section->'items') > 12 THEN
        RAISE EXCEPTION 'Content sections may contain at most 12 items';
      END IF;
      FOR section_item IN SELECT value FROM jsonb_array_elements(section->'items')
      LOOP
        IF jsonb_typeof(section_item) IS DISTINCT FROM 'object'
           OR jsonb_typeof(section_item->'title') IS DISTINCT FROM 'string'
           OR char_length(section_item->>'title') < 1
           OR char_length(section_item->>'title') > 120
           OR jsonb_typeof(section_item->'body') IS DISTINCT FROM 'string'
           OR char_length(section_item->>'body') > 2000
           OR (section_item ? 'author' AND (
             jsonb_typeof(section_item->'author') IS DISTINCT FROM 'string'
             OR char_length(section_item->>'author') > 100
           )) THEN
          RAISE EXCEPTION 'Content item fields are invalid';
        END IF;
        FOR field_name IN SELECT jsonb_object_keys(section_item)
        LOOP
          IF field_name NOT IN ('title', 'body', 'author') THEN
            RAISE EXCEPTION 'Unsupported content item field: %', field_name;
          END IF;
        END LOOP;
      END LOOP;
    ELSIF section_type = 'category_showcase' THEN
      IF jsonb_typeof(section->'category_slugs') IS DISTINCT FROM 'array'
         OR jsonb_array_length(section->'category_slugs') > 20 THEN
        RAISE EXCEPTION 'Category showcase must contain at most 20 categories';
      END IF;
      FOR category_slug IN
        SELECT value FROM jsonb_array_elements_text(section->'category_slugs')
      LOOP
        IF category_slug IS NULL
           OR category_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
           OR category_slug = ANY(seen_categories) THEN
          RAISE EXCEPTION 'Category slugs must be lowercase slugs';
        END IF;
        seen_categories := array_append(seen_categories, category_slug);
      END LOOP;
      seen_categories := ARRAY[]::text[];
    END IF;

    IF section_type IN ('featured_products', 'category_showcase') THEN
      FOREACH field_name IN ARRAY ARRAY['columns_desktop', 'columns_tablet', 'columns_mobile']
      LOOP
        IF section ? field_name
           AND (jsonb_typeof(section->field_name) IS DISTINCT FROM 'number'
                OR section->>field_name !~ '^[1-6]$') THEN
          RAISE EXCEPTION 'Grid columns must be an integer from one to six';
        END IF;
      END LOOP;
    END IF;
    IF section_type = 'featured_products' THEN
      seen_product_ids := ARRAY[]::text[];
      IF jsonb_typeof(section->'product_ids') IS DISTINCT FROM 'array'
         OR jsonb_array_length(section->'product_ids') > 20 THEN
        RAISE EXCEPTION 'Featured products must contain at most 20 product UUIDs';
      END IF;
      FOR field_name IN
        SELECT value FROM jsonb_array_elements_text(section->'product_ids')
      LOOP
        IF field_name IS NULL
           OR field_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           OR field_name = ANY(seen_product_ids) THEN
          RAISE EXCEPTION 'Featured product IDs must be unique UUIDs';
        END IF;
        seen_product_ids := array_append(seen_product_ids, field_name);
      END LOOP;
      IF section ? 'show_prices'
         AND jsonb_typeof(section->'show_prices') IS DISTINCT FROM 'boolean' THEN
        RAISE EXCEPTION 'Product price visibility must be boolean';
      END IF;
      IF section ? 'image_fit'
         AND (jsonb_typeof(section->'image_fit') IS DISTINCT FROM 'string'
              OR section->>'image_fit' NOT IN ('contain', 'cover')) THEN
        RAISE EXCEPTION 'Product image fit must be contain or cover';
      END IF;
      IF section ? 'image_aspect_ratio'
         AND (jsonb_typeof(section->'image_aspect_ratio') IS DISTINCT FROM 'string'
              OR section->>'image_aspect_ratio' NOT IN (
           'original', '3:1', '16:9', '4:3', '1:1', '4:5', '3:4', '9:16'
         )) THEN
        RAISE EXCEPTION 'Product image aspect ratio is unsupported';
      END IF;
    END IF;

    legacy_section := section;
    IF section_type IN ('announcement', 'image_text', 'trust_highlights', 'testimonials', 'faq', 'category_showcase') THEN
      legacy_section := jsonb_build_object(
        'key', section->'key',
        'type', 'text',
        'visible', section->'visible',
        'order', section->'order',
        'heading', section->'heading',
        'description', section->'description'
      );
    ELSIF section_type = 'featured_products' THEN
      legacy_section := section - ARRAY[
        'carousel_group', 'columns_desktop', 'columns_tablet',
        'columns_mobile', 'image_fit', 'image_aspect_ratio', 'show_prices'
      ];
    ELSE
      legacy_section := section - 'carousel_group';
    END IF;
    legacy_sections := legacy_sections || jsonb_build_array(legacy_section);
  END LOOP;

  legacy_document := p_document - 'footer_settings' - 'pages';
  legacy_document := jsonb_set(legacy_document, '{sections}', legacy_sections, false);
  IF p_document ? 'header_navigation' THEN
    SELECT coalesce(jsonb_agg(
      CASE
        WHEN item->>'href' IN (
          '/about', '/contact', '/faqs', '/shipping-information',
          '/returns-refunds', '/privacy-policy', '/terms-conditions'
        ) THEN jsonb_set(item, '{href}', '"/products"'::jsonb, false)
        ELSE item
      END ORDER BY ordinality
    ), '[]'::jsonb)
    INTO legacy_sections
    FROM jsonb_array_elements(p_document->'header_navigation'->'items')
      WITH ORDINALITY AS nav(item, ordinality);
    legacy_document := jsonb_set(
      legacy_document,
      '{header_navigation}',
      jsonb_build_object('items', legacy_sections),
      false
    );
  END IF;
  PERFORM public.cms_validate_document_with_theme_settings(legacy_document, p_for_publish);
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_validate_document(jsonb, boolean)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.cms_get_published_page(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  page_slug text;
  published_version_id uuid;
  page_document jsonb;
  visible_sections jsonb;
  visible_pages jsonb;
  media_assets jsonb;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RETURN NULL;
  END IF;

  SELECT page.slug, page.published_version_id, version.document
  INTO page_slug, published_version_id, page_document
  FROM public.cms_pages AS page
  JOIN public.cms_page_versions AS version
    ON version.id = page.published_version_id
   AND version.page_id = page.id
  WHERE page.slug = p_slug;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(jsonb_agg(sections.section ORDER BY sections.ordinality), '[]'::jsonb)
  INTO visible_sections
  FROM jsonb_array_elements(page_document->'sections')
    WITH ORDINALITY AS sections(section, ordinality)
  WHERE sections.section->'visible' = 'true'::jsonb;
  page_document := jsonb_set(page_document, '{sections}', visible_sections, false);

  IF jsonb_typeof(page_document->'pages') = 'array' THEN
    SELECT coalesce(jsonb_agg(pages.page ORDER BY pages.ordinality), '[]'::jsonb)
    INTO visible_pages
    FROM jsonb_array_elements(page_document->'pages')
      WITH ORDINALITY AS pages(page, ordinality)
    WHERE pages.page->'is_published' = 'true'::jsonb
      AND char_length(btrim(pages.page->>'body')) > 0;
    page_document := jsonb_set(page_document, '{pages}', visible_pages, false);
  END IF;

  SELECT coalesce(jsonb_agg(public_media.media_object), '[]'::jsonb)
  INTO media_assets
  FROM (
    SELECT DISTINCT media.id,
      jsonb_build_object(
        'id', media.id,
        'url', '/api/cms/media/' || media.id::text,
        'content_type', media.content_type,
        'byte_size', media.byte_size,
        'alt_text', media.alt_text
      ) AS media_object
    FROM public.cms_page_version_media AS version_media
    JOIN public.cms_media AS media
      ON media.id = version_media.media_id
    WHERE version_media.version_id = published_version_id
      AND media.published_object_path IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(visible_sections) AS sections(section)
        WHERE sections.section->>'desktop_media_id' = media.id::text
           OR sections.section->>'mobile_media_id' = media.id::text
           OR sections.section->>'media_id' = media.id::text
      )
  ) AS public_media;

  RETURN jsonb_build_object(
    'slug', page_slug,
    'document', page_document,
    'media', media_assets
  );
END;
$function$;

COMMIT;
