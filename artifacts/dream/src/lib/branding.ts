import type { DreamEvent } from '@/data/types';
import { DEFAULT_BULLETS, DEFAULT_GIVES_INTRO, DEFAULT_HEADLINE } from './attendee/copy';

export type BrandTheme = 'light' | 'dark';

export interface BrandingProfile {
  primaryLogo: string | null;
  squareMark: string | null;
  primaryColor: string;
  accentColor: string;
  theme: BrandTheme;
  eventDisplayName: string;
  organizerDisplayName: string;
  welcomeHeadline: string;
  valueBullets: [string, string, string];
  givesIntroCopy: string;
  labelDreams: string;
  labelGives: string;
  emailSenderName: string;
  emailReplyTo: string;
  emailFooter: string;
  slug: string;
}

export type OrganizationBrandDefaults = Partial<Omit<BrandingProfile, 'eventDisplayName' | 'organizerDisplayName' | 'slug'>>;
export type EventBrandOverrides = Partial<BrandingProfile>;
export type BrandingScope = 'organization' | 'event';

export interface BrandingVersion {
  scope: BrandingScope;
  savedAt: string;
  snapshot: OrganizationBrandDefaults | EventBrandOverrides;
}

export type BrandFeatureKey =
  | 'custom-domain'
  | 'custom-fonts'
  | 'custom-email-domain'
  | 'welcome-video'
  | 'custom-onboarding-questions'
  | 'match-explanation-tone'
  | 'branded-assets'
  | 'multi-language'
  | 'remove-powered-by';

export interface BrandFeatureInterest {
  organizationId: string;
  featureKey: BrandFeatureKey;
  createdAt: string;
}

export const BRAND_DEMO_ORGANIZATION_ID = 'harbor-house-community';

const SYSTEM_DEFAULTS: Omit<BrandingProfile, 'eventDisplayName' | 'organizerDisplayName' | 'slug'> = {
  primaryLogo: null,
  squareMark: null,
  primaryColor: '#2D2926',
  accentColor: '#2D2926',
  theme: 'light',
  welcomeHeadline: DEFAULT_HEADLINE,
  valueBullets: [...DEFAULT_BULLETS] as [string, string, string],
  givesIntroCopy: DEFAULT_GIVES_INTRO,
  labelDreams: 'Dreams',
  labelGives: 'Gives',
  emailSenderName: 'Harbor House Community',
  emailReplyTo: 'celia@harborhouse.co',
  emailFooter: '',
};

export function resolveBranding(
  event: DreamEvent,
  organizationDefaults: OrganizationBrandDefaults = {},
  eventOverrides: EventBrandOverrides = {},
): BrandingProfile {
  const eventBullets = [0, 1, 2].map((i) => event.welcomeBullets?.[i]?.trim() || DEFAULT_BULLETS[i]) as [string, string, string];
  return {
    ...SYSTEM_DEFAULTS,
    primaryLogo: event.logoImage ?? null,
    primaryColor: event.accent || SYSTEM_DEFAULTS.primaryColor,
    accentColor: event.accent || SYSTEM_DEFAULTS.accentColor,
    eventDisplayName: event.name,
    organizerDisplayName: event.host,
    slug: event.token,
    welcomeHeadline: event.welcomeHeadline || DEFAULT_HEADLINE,
    valueBullets: eventBullets,
    givesIntroCopy: event.givesIntro || DEFAULT_GIVES_INTRO,
    ...organizationDefaults,
    ...eventOverrides,
  };
}

export function contrastRatio(hex: string, background = '#FFFFFF'): number | null {
  const luminance = (value: string) => {
    const match = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value.trim());
    if (!match) return null;
    const channels = match.slice(1).map((channel) => {
      const s = parseInt(channel, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const a = luminance(hex);
  const b = luminance(background);
  if (a === null || b === null) return null;
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

export function mixHex(hex: string, target: string, amount: number): string {
  const parse = (value: string) => /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value.trim())?.slice(1).map((channel) => parseInt(channel, 16));
  const a = parse(hex);
  const b = parse(target);
  if (!a || !b) return hex;
  return `#${a.map((channel, i) => Math.round(channel + (b[i] - channel) * amount).toString(16).padStart(2, '0')).join('')}`;
}

export function cleanBrandSlug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
