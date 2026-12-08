'use client';

import React from 'react';

import { useSiteIndexURL } from '../SpaceLayout/SpaceLayoutContext';

export interface SiteIndexBreadcrumb {
    label: string;
    icon?: string;
    emoji?: string;
}

/** Raw entry from the `~gitbook/site-index` JSON response */
export interface SiteIndexPage {
    id: string;
    title: string;
    pathname: string;
    siteSpaceId: string;
    /** BCP-47 language code emitted by the index route, absent when no language is set. */
    lang?: string;
    icon?: string;
    emoji?: string;
    description?: string;
    breadcrumbs?: SiteIndexBreadcrumb[];
    /** HTTP method of an API endpoint's page; absent from indexes cached before it was added. */
    method?: string;
}

/** Endpoint methods of each site index URL, loaded once for the session. */
const endpointMethodsByIndexURL = new Map<string, Promise<Map<string, string>>>();

/** Fetch the pages of the site from the `~gitbook/site-index` JSON. */
export async function fetchSiteIndex(
    indexURL: string
): Promise<{ version: 1; pages: SiteIndexPage[] }> {
    const response = await fetch(indexURL);
    if (!response.ok) {
        throw new Error(`Failed to fetch site index: ${response.status}`);
    }

    return response.json();
}

/**
 * HTTP methods of the site's API endpoint pages, keyed by `getEndpointMethodKey`. They are loaded
 * from the CDN-cached site index once `enabled`, and stay null until then or if it fails.
 */
export function useEndpointMethods(enabled: boolean): Map<string, string> | null {
    const indexURL = useSiteIndexURL();
    const [methods, setMethods] = React.useState<Map<string, string> | null>(null);

    React.useEffect(() => {
        if (!enabled || !indexURL) {
            return;
        }

        let cancelled = false;
        loadEndpointMethods(indexURL).then(
            (loaded) => {
                if (!cancelled) {
                    setMethods(loaded);
                }
            },
            () => {}
        );
        return () => {
            cancelled = true;
        };
    }, [enabled, indexURL]);

    return methods;
}

/** Key of a page in the endpoint methods: a space's pages can show in several site spaces. */
export function getEndpointMethodKey(siteSpaceId: string, pageId: string) {
    return `${siteSpaceId}/${pageId}`;
}

function loadEndpointMethods(indexURL: string): Promise<Map<string, string>> {
    const cached = endpointMethodsByIndexURL.get(indexURL);
    if (cached) {
        return cached;
    }

    const loading = fetchSiteIndex(indexURL).then(
        ({ pages }) =>
            new Map(
                pages.flatMap((page): [string, string][] =>
                    page.method
                        ? [[getEndpointMethodKey(page.siteSpaceId, page.id), page.method]]
                        : []
                )
            )
    );
    // A failed load is tried again the next time the search opens.
    loading.catch(() => endpointMethodsByIndexURL.delete(indexURL));
    endpointMethodsByIndexURL.set(indexURL, loading);
    return loading;
}
