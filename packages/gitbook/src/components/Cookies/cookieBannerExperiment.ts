'use client';

import type { CookieBannerEvent, CookieBannerVariant } from './cookieBannerEvent';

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
 * Send a banner event to our server, which forwards it to Amplitude.
 */
export function reportCookieBannerEvent(eventURL: string, event: CookieBannerEvent): void {
    fetch(eventURL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Accepting or rejecting reloads the page right after this call.
        keepalive: true,
        body: JSON.stringify(event),
    }).catch((error) => {
        console.error('Error sending cookie banner event', error);
    });
}
