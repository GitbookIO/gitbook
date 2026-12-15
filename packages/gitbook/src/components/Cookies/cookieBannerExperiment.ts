'use client';

export type CookieBannerVariant = 'current' | 'action-required';

export type CookieBannerOutcome = 'shown' | 'accepted' | 'rejected' | 'dismissed';

export const COOKIE_BANNER_EVENT = 'gitbook:cookie-banner';

export type CookieBannerEventDetail = {
    outcome: CookieBannerOutcome;
    variant: CookieBannerVariant;
    device: 'mobile' | 'desktop';
    sessionId: string;
};

/**
 * Pick a variant from the session id, so it stays the same for a whole visit
 * even when the visitor rejected cookies and has no stable visitor id.
 */
export function getCookieBannerVariant(sessionId: string): CookieBannerVariant {
    // FNV-1a, only used to spread session ids evenly across two buckets.
    let hash = 2166136261;
    for (let i = 0; i < sessionId.length; i++) {
        hash ^= sessionId.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % 2 === 0 ? 'current' : 'action-required';
}

/**
 * Report a banner event on `window`. The host page decides where it is sent: a
 * synchronous listener can use `sendBeacon`, as accepting or rejecting reloads the page.
 */
export function reportCookieBannerEvent(detail: Omit<CookieBannerEventDetail, 'device'>): void {
    // Same breakpoint as the `sm:` classes, read at report time as the layout may have changed.
    const device = window.matchMedia('(min-width: 640px)').matches ? 'desktop' : 'mobile';
    window.dispatchEvent(
        new CustomEvent<CookieBannerEventDetail>(COOKIE_BANNER_EVENT, {
            detail: { ...detail, device },
        })
    );
}
