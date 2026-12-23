// Shared by the banner and the server route that forwards its events.
export const COOKIE_BANNER_VARIANTS = ['current', 'action-required'] as const;
export const COOKIE_BANNER_OUTCOMES = ['shown', 'accepted', 'rejected', 'dismissed'] as const;

export type CookieBannerVariant = (typeof COOKIE_BANNER_VARIANTS)[number];
export type CookieBannerOutcome = (typeof COOKIE_BANNER_OUTCOMES)[number];

export type CookieBannerEvent = {
    outcome: CookieBannerOutcome;
    variant: CookieBannerVariant;
    sessionId: string;
};
