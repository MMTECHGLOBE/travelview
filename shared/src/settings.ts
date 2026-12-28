import { z } from 'zod';

// =============================================================================
// WEBSITE & BRAND CMS TYPES + ZOD VALIDATION (SUPER ADMIN LIVE EDITOR)
// =============================================================================

export interface HighlightCardConfig {
  title: string;
  description: string;
}

export interface EditorialShowcaseItem {
  title: string;
  subtitle: string;
  href: string;
  image: string;
}

export interface StayFeatureSlide {
  src: string;
  caption: string;
}

export interface StayFeatureConfig {
  heading: string;
  subtitle: string;
  description: string;
  ctaText: string;
  ctaHref: string;
  slides: StayFeatureSlide[];
}

export interface ShowroomGalleryItem {
  src: string;
  alt: string;
}

export interface BusinessEventItem {
  title: string;
  img: string;
}

export interface BusinessEventsConfig {
  heading: string;
  subtitle: string;
  items: BusinessEventItem[];
}

export interface SiteSettingsConfig {
  websiteName: string;
  tagline: string;
  monogram: string;
  logoUrl: string | null;
  heroBadge: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroImageUrl: string;
  heroCtaText: string;
  branchesEyebrow: string;
  branchesHeading: string;
  highlights: HighlightCardConfig[];
  editorialShowcase: EditorialShowcaseItem[];
  stayFeature: StayFeatureConfig;
  showroomGallery: ShowroomGalleryItem[];
  businessEvents: BusinessEventsConfig;
  hqLocation: string;
  contactPhone: string;
  whatsappNumber: string;
  contactEmail: string;
  footerAbout: string;
  copyrightText: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettingsConfig = {
  websiteName: 'Travel View Hotel',
  tagline: 'Multi-Branch Hospitality',
  monogram: 'TV',
  logoUrl: null,
  heroBadge: 'Damaturu • Gombe • Expanding Nationwide',
  heroHeadline: 'Luxury Hospitality, Built for Effortless Stays.',
  heroSubheadline:
    'Select your destination branch and dates to view live room category availability with instant online confirmation or pay-at-hotel flexibility.',
  heroImageUrl: '',
  heroCtaText: 'Check Availability',
  branchesEyebrow: 'Our Locations',
  branchesHeading: 'Explore Travel View Hotel Properties',
  highlights: [
    {
      title: '24/7 Armed Security',
      description: 'Controlled perimeter access at every branch.',
    },
    {
      title: 'Uninterrupted Power',
      description: 'Grid, solar & backup standby generators.',
    },
    {
      title: 'High-Speed Fiber Wi-Fi',
      description: 'Work-ready connectivity across all suites.',
    },
    {
      title: 'Guaranteed Clean Rooms',
      description: 'Real-time housekeeping verification before check-in.',
    },
  ],
  editorialShowcase: [
    {
      title: 'Economy & Pilot',
      subtitle: 'From ₦32,670 / night',
      href: '/branches/damaturu/rooms/economy',
      image:
        'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80',
    },
    {
      title: 'Biz Class',
      subtitle: '₦49,720 / night',
      href: '/branches/damaturu/rooms/business-class',
      image:
        'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80',
    },
    {
      title: 'Signature Apartment',
      subtitle: '₦95,000 / night',
      href: '/branches/damaturu/rooms/signature',
      image:
        'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80',
    },
    {
      title: 'Business & Events',
      subtitle: 'Conferences, NGOs & Banquets',
      href: '#business-events',
      image:
        'https://images.unsplash.com/photo-1431540015161-0bf868a2d407?auto=format&fit=crop&w=1200&q=80',
    },
  ],
  stayFeature: {
    heading: 'A Stay Above Ordinary',
    subtitle: 'In Damaturu & Gombe',
    description:
      'Experience quiet elegance in the heart of GRA. Designed for business executives, NGO delegations, and discerning travelers, every Travel View property pairs uninterrupted 24/7 power and fiber connectivity with warm Northern Nigerian hospitality.',
    ctaText: 'Know More',
    ctaHref: '/branches/damaturu',
    slides: [
      {
        src: 'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=80',
        caption: 'Signature Apartment & Executive King Suites',
      },
      {
        src: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80',
        caption: 'Quiet GRA locations in Damaturu and Gombe',
      },
    ],
  },
  showroomGallery: [
    {
      src: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80',
      alt: 'Courtyard & Outdoor Lounge',
    },
    {
      src: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1000&q=80',
      alt: 'Grand Conference & Banquet Hall',
    },
    {
      src: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=80',
      alt: 'Restaurant & Executive Dining',
    },
    {
      src: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
      alt: 'Executive King Bedroom',
    },
    {
      src: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
      alt: 'Signature Suite Living Area',
    },
  ],
  businessEvents: {
    heading: 'Business and Events',
    subtitle: 'Conferences, NGO Summits & Executive Retreats',
    items: [
      {
        title: 'Executive boardroom for private meetings & diplomatic briefings',
        img: 'https://images.unsplash.com/photo-1431540015161-0bf868a2d407?auto=format&fit=crop&w=900&q=80',
      },
      {
        title: 'Full-capacity banquet & conference hall for NGOs and state summits',
        img: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=900&q=80',
      },
      {
        title: 'Flexible workshop layouts with catering & high-speed fiber Wi-Fi',
        img: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
      },
    ],
  },
  hqLocation: 'Abuja, Federal Capital Territory, Nigeria',
  contactPhone: '+234 906 868 6675',
  whatsappNumber: '+234 906 868 6675',
  contactEmail: 'reservations@travelviewhotel.com',
  footerAbout:
    'Multi-branch luxury hospitality group serving Yobe, Gombe, and Abuja Corporate HQ with world-class comfort, uninterrupted power, and real-time online reservations.',
  copyrightText: 'Travel View Hotel Group. All rights reserved.',
};

export function normalizeSiteSettings(raw: unknown): SiteSettingsConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SITE_SETTINGS,
      highlights: [...DEFAULT_SITE_SETTINGS.highlights],
      editorialShowcase: [...DEFAULT_SITE_SETTINGS.editorialShowcase],
      stayFeature: {
        ...DEFAULT_SITE_SETTINGS.stayFeature,
        slides: [...DEFAULT_SITE_SETTINGS.stayFeature.slides],
      },
      showroomGallery: [...DEFAULT_SITE_SETTINGS.showroomGallery],
      businessEvents: {
        ...DEFAULT_SITE_SETTINGS.businessEvents,
        items: [...DEFAULT_SITE_SETTINGS.businessEvents.items],
      },
    };
  }
  const data = raw as Partial<SiteSettingsConfig>;
  const cleanedHeroImageUrl =
    typeof data.heroImageUrl === 'string' && !isLegacyHeroImage(data.heroImageUrl)
      ? data.heroImageUrl.trim()
      : '';
  const rawSlides = Array.isArray(data.stayFeature?.slides)
    ? data.stayFeature.slides
    : DEFAULT_SITE_SETTINGS.stayFeature.slides;
  const cleanedSlides = rawSlides.filter((s) => !isLegacyHeroImage(s?.src));
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...data,
    heroImageUrl: cleanedHeroImageUrl,
    highlights:
      Array.isArray(data.highlights) && data.highlights.length > 0
        ? data.highlights
        : DEFAULT_SITE_SETTINGS.highlights,
    editorialShowcase: Array.isArray(data.editorialShowcase)
      ? data.editorialShowcase
      : DEFAULT_SITE_SETTINGS.editorialShowcase,
    stayFeature: {
      ...DEFAULT_SITE_SETTINGS.stayFeature,
      ...(data.stayFeature && typeof data.stayFeature === 'object' ? data.stayFeature : {}),
      slides: cleanedSlides,
    },
    showroomGallery: Array.isArray(data.showroomGallery)
      ? data.showroomGallery
      : DEFAULT_SITE_SETTINGS.showroomGallery,
    businessEvents: {
      ...DEFAULT_SITE_SETTINGS.businessEvents,
      ...(data.businessEvents && typeof data.businessEvents === 'object'
        ? data.businessEvents
        : {}),
      items: Array.isArray(data.businessEvents?.items)
        ? data.businessEvents.items
        : DEFAULT_SITE_SETTINGS.businessEvents.items,
    },
  };
}

export const highlightCardSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().min(1).max(250),
});

export const editorialShowcaseItemSchema = z.object({
  title: z.string().min(1).max(120),
  subtitle: z.string().max(160).default(''),
  href: z.string().min(1).max(300).default('#'),
  image: z.string().min(1),
});

export const stayFeatureSlideSchema = z.object({
  src: z.string().min(1),
  caption: z.string().max(300).default(''),
});

export const stayFeatureSchema = z.object({
  heading: z.string().min(1).max(160),
  subtitle: z.string().max(160).default(''),
  description: z.string().min(1).max(1500),
  ctaText: z.string().max(80).default('Know More'),
  ctaHref: z.string().min(1).max(300).default('/branches/damaturu'),
  slides: z.array(stayFeatureSlideSchema).max(20),
});

export const showroomGalleryItemSchema = z.object({
  src: z.string().min(1),
  alt: z.string().max(200).default(''),
});

export const businessEventItemSchema = z.object({
  title: z.string().min(1).max(300),
  img: z.string().min(1),
});

export const businessEventsSchema = z.object({
  heading: z.string().min(1).max(160),
  subtitle: z.string().max(200).default(''),
  items: z.array(businessEventItemSchema).max(20),
});

export const siteSettingsSchema = z.object({
  websiteName: z.string().min(2).max(120),
  tagline: z.string().min(1).max(120),
  monogram: z.string().min(1).max(4),
  logoUrl: z.string().nullable().optional(),
  heroBadge: z.string().min(1).max(160),
  heroHeadline: z.string().min(3).max(200),
  heroSubheadline: z.string().min(3).max(600),
  heroImageUrl: z.string(),
  heroCtaText: z.string().min(2).max(60),
  branchesEyebrow: z.string().min(1).max(80),
  branchesHeading: z.string().min(2).max(160),
  highlights: z.array(highlightCardSchema).min(1).max(8),
  editorialShowcase: z.array(editorialShowcaseItemSchema).max(12),
  stayFeature: stayFeatureSchema,
  showroomGallery: z.array(showroomGalleryItemSchema).max(30),
  businessEvents: businessEventsSchema,
  hqLocation: z.string().min(2).max(250),
  contactPhone: z.string().min(5).max(50),
  whatsappNumber: z.string().min(5).max(50),
  contactEmail: z.string().email().max(150),
  footerAbout: z.string().min(5).max(600),
  copyrightText: z.string().min(2).max(200),
});

export const updateSiteSettingsSchema = siteSettingsSchema.partial();

export const uploadBrandAssetSchema = z.object({
  fileName: z.string().min(1).max(200),
  dataUri: z
    .string()
    .regex(/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/, 'Only PNG, JPG, WEBP, or SVG images are allowed'),
  folder: z
    .enum(['logos', 'hero', 'branches', 'showroom', 'events', 'editorial'])
    .default('logos'),
});

export type UpdateSiteSettingsInput = z.infer<typeof updateSiteSettingsSchema>;
export type UploadBrandAssetInput = z.infer<typeof uploadBrandAssetSchema>;

/**
 * Returns true if the URL points to one of the removed legacy City Star static hero files
 * (`/hero-main.jpg` or `/experience-story.jpg`).
 */
export function isLegacyHeroImage(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed === '/hero-main.jpg' || trimmed === '/experience-story.jpg';
}

/**
 * Returns true if the URL is a default seeded stock / placeholder image
 * (Unsplash stock photos or default static hero fallbacks) rather than a real uploaded photo.
 */
export function isStockPlaceholderImage(url?: string | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  return trimmed.includes('images.unsplash.com') || isLegacyHeroImage(trimmed);
}

/**
 * Extracts `{ branchSlug, categorySlug }` from a category link such as
 * `/branches/damaturu/rooms/economy` (ignoring query strings or trailing slashes).
 */
export function parseCategoryHref(
  href?: string | null
): { branchSlug: string; categorySlug: string } | null {
  if (!href) return null;
  const cleanPath = href.split('?')[0].split('#')[0].replace(/\/+$/, '');
  const match = cleanPath.match(/^\/branches\/([^/]+)\/rooms\/([^/]+)$/i);
  if (!match) return null;
  return {
    branchSlug: match[1].toLowerCase(),
    categorySlug: match[2].toLowerCase(),
  };
}

/**
 * Resolves the canonical gallery image list for a room category across all pages:
 * - Once real (non-stock) photos exist on the category or its matching homepage showcase tile,
 *   ONLY real uploaded photos are returned (never mixed with Unsplash stock placeholders).
 * - Falls back to the branch's real uploaded cover photo (if any), then non-deleted raw images, or [].
 */
export function resolveCategoryGalleryImages(params: {
  branchSlug: string;
  categorySlug: string;
  categoryImages?: string[] | null;
  editorialShowcase?: EditorialShowcaseItem[] | null;
  branchHeroImage?: string | null;
}): string[] {
  const { branchSlug, categorySlug, categoryImages, editorialShowcase, branchHeroImage } = params;
  const rawCatImages = Array.isArray(categoryImages)
    ? categoryImages.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean)
    : [];
  const realCatImages = rawCatImages.filter((img) => !isStockPlaceholderImage(img));

  const normalizedPath = `/branches/${branchSlug}/rooms/${categorySlug}`.toLowerCase();
  const showcaseList = Array.isArray(editorialShowcase) ? editorialShowcase : [];
  const matchedShowcase =
    showcaseList.find(
      (tile) => tile.href.split('?')[0].replace(/\/+$/, '').toLowerCase() === normalizedPath
    ) ||
    showcaseList.find((tile) =>
      tile.href
        .split('?')[0]
        .replace(/\/+$/, '')
        .toLowerCase()
        .endsWith(`/rooms/${categorySlug.toLowerCase()}`)
    );

  const realShowcaseImage =
    matchedShowcase?.image && !isStockPlaceholderImage(matchedShowcase.image)
      ? matchedShowcase.image.trim()
      : null;

  if (realCatImages.length > 0) {
    if (realShowcaseImage && !realCatImages.includes(realShowcaseImage)) {
      return [...realCatImages, realShowcaseImage];
    }
    return realCatImages;
  }

  if (realShowcaseImage) {
    return [realShowcaseImage];
  }

  if (branchHeroImage && !isStockPlaceholderImage(branchHeroImage)) {
    return [branchHeroImage.trim()];
  }

  const validFallbackImages = rawCatImages.filter((img) => !isLegacyHeroImage(img));
  if (validFallbackImages.length > 0) {
    return validFallbackImages;
  }

  return [];
}
