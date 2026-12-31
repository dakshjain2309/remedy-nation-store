-- Update existing ERP business settings to use the exact legal name and phone number
UPDATE public.erp_business_settings
SET legal_name = 'Rishabh Trading Company'
WHERE legal_name = 'Rishabh Trading Co'
   OR legal_name IS NULL
   OR btrim(legal_name) = '';

UPDATE public.erp_business_settings
SET phone = '9069315737'
WHERE phone = '9069313737'
   OR phone = '+91 9069313737'
   OR phone = '+91 90693 13737'
   OR phone IS NULL
   OR btrim(phone) = '';

UPDATE public.erp_business_settings
SET email = 'remedynationn@gmail.com'
WHERE email = 'sales@remedynation.in'
   OR email IS NULL
   OR btrim(email) = '';
