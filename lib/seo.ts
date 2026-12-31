export const DEFAULT_SITE_URL = 'https://remedynation.in';

export const SITE_NAME = 'Remedy Nation';
export const LEGAL_COMPANY_NAME = 'Rishabh Trading Company';
export const SITE_PHONE = '+91-90693-15737';
export const SITE_EMAIL = 'remedynationn@gmail.com';
export const SITE_CITY = 'Delhi';
export const SITE_POSTAL_CODE = '110032';
export const SITE_COUNTRY = 'IN';

export const INSTAGRAM_URL = 'https://www.instagram.com/remedynationn/';
export const FACEBOOK_URL =
  'https://www.facebook.com/people/Remedy-Nation/61581710864589/?mibextid=wwXIfr&rdid=4L5BOuOJfmITcsLA&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2F1CDenRKwWE%2F%3Fmibextid%3DwwXIfr';

export const DEFAULT_TITLE = 'Remedy Nation – Authentic Vastu Remedies & Home Decor';
export const DEFAULT_DESCRIPTION =
  'Shop authentic Vastu remedies, brass & copper strips, crystals, idols, and balanced home decor across India from Remedy Nation by Rishabh Trading Company.';

export const DEFAULT_OG_IMAGE = '/images/homepage/brand-story.jpg';
export const SITE_LOGO_PATH = '/images/remedy-nation-logo.png';

export function getSiteUrl(): string {
  const configured = String(process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall back to the canonical production domain.
    }
  }
  return DEFAULT_SITE_URL;
}
