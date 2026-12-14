import { jwtDecode } from 'jwt-decode';
import { forbidden, notFound } from 'next/navigation';
import { cache } from 'react';

import type { SiteAPIToken } from '@gitbook/api';

import { getVisitorAuthClaims, getVisitorAuthClaimsFromToken } from '@/lib/adaptive';
import { type SiteURLData, fetchSiteContextByURLLookup, getBaseContext } from '@/lib/context';
import { getDynamicCustomizationSettings } from '@/lib/customization';
import { decodeRison } from '@/lib/rison';

export type RouteParamMode = 'url-host' | 'url';

export type RouteLayoutParams = {
    mode: string;

    /** URL encoded site URL */
    siteURL: string;

    /** URL and Rison encoded site data from resolvePublishedContentByUrl */
    siteData: string;
};

export type RouteParams = RouteLayoutParams & {
    pagePath: string;
};

/**
 * Get the static context when rendering statically a site.
 */
export function getStaticSiteContext(params: RouteLayoutParams) {
    return getStaticSiteContextCached(params.mode, params.siteURL, params.siteData);
}

// Layouts, pages and their metadata functions each resolve the context: share it per request.
// Keyed on the raw strings as `params` objects aren't guaranteed to be the same reference.
const getStaticSiteContextCached = cache((mode: string, siteURL: string, siteData: string) =>
    resolveStaticSiteContext({ mode, siteURL, siteData })
);

function assertSiteAPIToken(siteURLData: SiteURLData): string {
    if (typeof siteURLData.apiToken !== 'string' || !siteURLData.apiToken) {
        forbidden();
    }

    return siteURLData.apiToken;
}

async function resolveStaticSiteContext(params: RouteLayoutParams) {
    const siteURL = getSiteURLFromParams(params);
    const siteURLData = getSiteURLDataFromParams(params);
    const apiToken = assertSiteAPIToken(siteURLData);

    // For static routes, we check the expiration of the JWT token
    // as the route might be revalidated after expiration
    const decoded = jwtDecode<SiteAPIToken & { exp: number }>(apiToken);
    if (decoded.exp && decoded.exp < Date.now() / 1000 + 120) {
        forbidden();
    }

    const context = await fetchSiteContextByURLLookup(
        await getBaseContext({
            siteURL,
            siteURLData,
            urlMode: getModeFromParams(params.mode),
        }),
        siteURLData
    );

    return {
        context,
        visitorAuthClaims: getVisitorAuthClaimsFromToken(decoded),
    };
}

/**
 * Get the site context when rendering dynamically.
 * The context will depend on the request.
 */
export function getDynamicSiteContext(params: RouteLayoutParams) {
    return getDynamicSiteContextCached(params.mode, params.siteURL, params.siteData);
}

const getDynamicSiteContextCached = cache((mode: string, siteURL: string, siteData: string) =>
    resolveDynamicSiteContext({ mode, siteURL, siteData })
);

async function resolveDynamicSiteContext(params: RouteLayoutParams) {
    const siteURL = getSiteURLFromParams(params);
    const siteURLData = getSiteURLDataFromParams(params);
    assertSiteAPIToken(siteURLData);

    const context = await fetchSiteContextByURLLookup(
        await getBaseContext({
            siteURL,
            siteURLData,
            urlMode: getModeFromParams(params.mode),
        }),
        siteURLData
    );

    context.customization = await getDynamicCustomizationSettings(context.customization);

    return {
        context,
        visitorAuthClaims: getVisitorAuthClaims(siteURLData),
    };
}

/**
 * Get the decoded page path from the params.
 */
export function getPagePathFromParams(params: RouteParams) {
    // If decoding the param fails, return a 404 instead of crashing
    try {
        const decoded = decodeURIComponent(params.pagePath);

        // For the root page, we encode '/' to avoid an empty param being passed.
        if (decoded === '/') {
            return '';
        }
        return decoded;
    } catch (error) {
        console.error(
            `Returning 404 after failing to decode page path ${params.pagePath}: ${error}`
        );
        notFound();
    }
}

function getSiteURLFromParams(params: RouteLayoutParams) {
    try {
        const decoded = decodeURIComponent(params.siteURL);
        const url = new URL(`https://${decoded}`);
        return url;
    } catch (error) {
        console.error(`Returning 404 after failing to decode site URL ${params.siteURL}: ${error}`);
        notFound();
    }
}

function getModeFromParams(mode: string): RouteParamMode {
    if (mode === 'url-host') {
        return 'url-host';
    }

    return 'url';
}

/**
 * Get the decoded site data from the params.
 */
export function getSiteURLDataFromParams(params: RouteLayoutParams): SiteURLData {
    let siteURLData: SiteURLData;
    try {
        const decoded = decodeURIComponent(params.siteData);
        siteURLData = decodeRison<SiteURLData>(decoded);
    } catch (error) {
        console.error(
            `Returning 404 after failing to decode site data ${params.siteData}: ${error}`
        );
        notFound();
    }

    if (!isPlainBasePath(siteURLData.siteBasePath) || !isPlainBasePath(siteURLData.basePath)) {
        notFound();
    }

    return siteURLData;
}

// Base paths end up in links and HTML attributes: anything beyond a plain path is forged.
const UNSAFE_BASE_PATH = /["<>`\\\s\p{Cc}]/u;

function isPlainBasePath(value: unknown): boolean {
    if (value === undefined) {
        return true;
    }
    if (typeof value !== 'string') {
        return false;
    }
    if (value === '') {
        return true;
    }
    return value.startsWith('/') && !value.startsWith('//') && !UNSAFE_BASE_PATH.test(value);
}
