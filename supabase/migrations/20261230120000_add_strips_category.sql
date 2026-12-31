-- Create the "Strips" category if it does not already exist
INSERT INTO public.categories (name, slug, description, is_active)
VALUES (
  'Strips',
  'strips',
  'Copper, brass, iron, steel, and aluminium Vastu correction strips.',
  true
)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    is_active = true;

-- Assign uncategorized Vastu Strip products to the "Strips" category
UPDATE public.products
SET category_id = (
  SELECT id FROM public.categories WHERE slug = 'strips' LIMIT 1
)
WHERE category_id IS NULL
  AND name ILIKE '%strip%';
