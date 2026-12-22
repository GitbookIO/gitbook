import { GITBOOK_INTEGRATIONS_HOST } from './env/globals';

/**
 * Resolve the URL to redirect a visitor to for an upstream auth flow (login or logout),
 * carrying the location the visitor should land on once the flow completes. The location is
 * site-relative, except for Auth0 on a share link (`sharedSiteURL`), which gets an absolute URL.
 *
 * Returns `null` when the site has no URL configured for the flow, or when it is not a
 * valid absolute URL, so callers can fall back to a chosen default URL.
 */
export function resolveUpstreamAuthURL(args: {
    siteAuthURL: string | undefined;
    sharedSiteURL?: string;
    location?: string | null;
}): string | null {
    const { siteAuthURL, location } = args;

    if (!siteAuthURL || !URL.canParse(siteAuthURL)) {
        return null;
    }

    const url = new URL(siteAuthURL);

    // Share links have no public base URL for Auth0 to append a relative location to.
    if (
        args.sharedSiteURL &&
        url.protocol === 'https:' &&
        url.host === GITBOOK_INTEGRATIONS_HOST &&
        url.pathname.toLowerCase().startsWith('/v1/integrations/va-auth0/')
    ) {
        const root = new URL(args.sharedSiteURL);
        if (!root.pathname.endsWith('/')) root.pathname += '/';
        const target = new URL('./' + (location ?? '').replace(/^\/+/, ''), root);
        url.searchParams.set(
            'location',
            target.pathname.startsWith(root.pathname) ? target.href : root.href
        );
    } else if (location) {
        url.searchParams.set('location', location);
    }

    return url.toString();
}
