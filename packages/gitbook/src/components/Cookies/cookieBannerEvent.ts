// Shared by the banner and the server route that forwards its events.
export const COOKIE_BANNER_VARIANTS = ['current', 'action-required'] as const;
export const COOKIE_BANNER_OUTCOMES = ['shown', 'accepted', 'rejected', 'dismissed'] as const;
export const COOKIE_BANNER_DEVICES = ['mobile', 'desktop'] as const;

export type CookieBannerVariant = (typeof COOKIE_BANNER_VARIANTS)[number];
export type CookieBannerOutcome = (typeof COOKIE_BANNER_OUTCOMES)[number];

export type CookieBannerEvent = {
    outcome: CookieBannerOutcome;
    variant: CookieBannerVariant;
    device: (typeof COOKIE_BANNER_DEVICES)[number];
    sessionId: string;
};
