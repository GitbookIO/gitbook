import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { type RouteLayoutParams, getDynamicSiteContext } from '@/app/utils';
import { ConsentError, ConsentScreen } from '@/components/SiteOAuthConsent';
import { getSiteRequestURLFromMiddleware } from '@/lib/middleware';
import { SiteOAuthConsentError, startSiteOAuthConsent } from '@/lib/site-oauth';
import { getVisitorToken } from '@/lib/visitors';

// The consent screen depends on the request (visitor, one-time interaction) and must never be cached.
export const dynamic = 'force-dynamic';

type PageParams = RouteLayoutParams & { siteId: string };

/**
 * Render the sites OAuth consent screen for a post-login authorize resume.
 */
export default async function Page(props: {
    params: Promise<PageParams>;
    searchParams: Promise<{ gb_oauth_state?: string }>;
}) {
    const params = await props.params;
    const searchParams = await props.searchParams;
    const { siteId } = params;

    // Only a post-login resume (carrying the interaction id) legitimately reaches this route.
    if (!searchParams.gb_oauth_state) {
        notFound();
    }

    const { context } = await getDynamicSiteContext(params);
    if (siteId !== context.site.id) {
        notFound();
    }

    // Proxied sites scope the visitor cookie to the proxy's URL, not the site's public one.
    const visitorToken = getVisitorToken({
        cookies: (await cookies()).getAll(),
        headers: await headers(),
        url: await getSiteRequestURLFromMiddleware(),
    });
    const jwtToken = visitorToken?.token;
    const interactionId = searchParams.gb_oauth_state;

    if (!interactionId || !jwtToken) {
        return <ConsentError context={context} />;
    }

    try {
        const consent = await startSiteOAuthConsent({
            siteId: context.site.id,
            interactionId,
            jwtToken,
        });
        return <ConsentScreen context={context} consent={consent} />;
    } catch (error) {
        if (error instanceof SiteOAuthConsentError) {
            return <ConsentError context={context} />;
        }
        throw error;
    }
}
