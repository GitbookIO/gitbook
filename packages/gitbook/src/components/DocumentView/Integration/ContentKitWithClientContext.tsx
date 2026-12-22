'use client';

import { useRouter } from 'next/navigation';
import React from 'react';

import { ContentKit, type ContentKitClientContextData } from '@gitbook/react-contentkit/client';

import type { WebframePageContext } from './adaptive';
import {
    buildWebframeNavigateQuery,
    isAllowedScopedWebframeSource,
    mergeWebframeQueryUpdate,
    readWebframePageQuery,
} from './webframe-query';
import { useAdaptiveVisitorAsync } from '@/components/Adaptive';
import { NavigationStatusContext } from '@/components/hooks';
import { type GitBookLinker, createLinker } from '@/lib/links';

type ContentKitProps<RenderContext> = React.ComponentProps<typeof ContentKit<RenderContext>>;

/** Serializable inputs to rebuild the tested linker on the client (functions can't cross the RSC boundary). */
export type WebframeLinkerData = Pick<
    Parameters<typeof createLinker>[0],
    'host' | 'protocol' | 'siteBasePath' | 'spaceBasePath'
>;

/**
 * ContentKit wrapper for integration blocks that expose client-only capabilities to webframes:
 * the current page, navigation to other pages, URL query access (scope gated), and adaptive
 * visitor claims (scope gated).
 */
export function ContentKitWithClientContext<RenderContext>(
    props: ContentKitProps<RenderContext> & {
        /** Integration name owning this block, used to verify webframe origins and paths. */
        integrationName: string;
        /** Content hosts allowed for scoped capabilities, or empty if unavailable. */
        allowedScopedContentHosts: string[];
        /** Whether visitor claims may be exposed to the webframe (integration scope gated). */
        canAccessVisitorClaims: boolean;
        /** Whether parent page query parameters may be read and updated (integration scope gated). */
        canAccessUrlQuery: boolean;
        /** Current page to inject into the webframe, or `null` when unknown. */
        page: WebframePageContext | null;
        /** Data to rebuild the site linker, used to resolve webframe navigation requests. */
        linkerData: WebframeLinkerData;
    }
) {
    const {
        integrationName,
        allowedScopedContentHosts,
        canAccessVisitorClaims,
        canAccessUrlQuery,
        page,
        linkerData,
        ...contentKitProps
    } = props;

    const router = useRouter();
    const { onNavigationClick } = React.useContext(NavigationStatusContext);
    const loadAdaptiveVisitorClaims = useAdaptiveVisitorAsync();
    const [queryRevision, setQueryRevision] = React.useState(0);

    // Sync query changes triggered by browser back/forward navigation.
    // `history.replaceState` does not fire `popstate`, so webframe writes do not loop back.
    React.useEffect(() => {
        if (!canAccessUrlQuery) {
            return;
        }

        const onPopState = () => {
            setQueryRevision((revision) => revision + 1);
        };

        window.addEventListener('popstate', onPopState);
        return () => {
            window.removeEventListener('popstate', onPopState);
        };
    }, [canAccessUrlQuery]);

    const isEligibleScopedSource = React.useCallback(
        (sourceUrl: string | undefined) => {
            if (!sourceUrl) {
                return false;
            }

            return isAllowedScopedWebframeSource(sourceUrl, {
                allowedContentHosts: allowedScopedContentHosts,
                integrationName,
                allowInsecureHttp: process.env.NODE_ENV !== 'production',
            });
        },
        [allowedScopedContentHosts, integrationName]
    );

    const getVisitorContext = React.useCallback(
        async (sourceUrl: string | undefined) => {
            if (!canAccessVisitorClaims || !isEligibleScopedSource(sourceUrl)) {
                return null;
            }
            const visitorClaims = await loadAdaptiveVisitorClaims();
            return { visitor: visitorClaims?.visitor ?? null };
        },
        [canAccessVisitorClaims, isEligibleScopedSource, loadAdaptiveVisitorClaims]
    );

    const isEligibleQuerySource = React.useCallback(
        (sourceUrl: string | undefined) => {
            return canAccessUrlQuery && isEligibleScopedSource(sourceUrl);
        },
        [canAccessUrlQuery, isEligibleScopedSource]
    );

    // Rebuild the (tested) linker on the client so navigation resolves paths exactly like the rest
    // of the app, instead of duplicating the join logic here.
    const linker = React.useMemo<GitBookLinker>(() => createLinker(linkerData), [linkerData]);

    // Navigate to an in-site href, driving the same navigation progress bar as a regular link so
    // the reader gets feedback while the destination page loads.
    const navigateTo = React.useCallback(
        (href: string) => {
            onNavigationClick(href);
            router.push(href);
        },
        [onNavigationClick, router]
    );
    const clientContext = React.useMemo<ContentKitClientContextData>(() => {
        let getPageContext: ContentKitClientContextData['getPageContext'];
        if (page) {
            getPageContext = (sourceUrl) => {
                // Touch `queryRevision` so back/forward refreshes the pushed page context.
                void queryRevision;
                if (isEligibleQuerySource(sourceUrl) && typeof window !== 'undefined') {
                    return {
                        page: {
                            ...page,
                            query: readWebframePageQuery(window.location.search),
                        },
                    };
                }
                return { page };
            };
        }

        let updateQuery: ContentKitClientContextData['updateQuery'];
        if (canAccessUrlQuery) {
            updateQuery = (updates, sourceUrl) => {
                if (!isEligibleQuerySource(sourceUrl) || typeof window === 'undefined') {
                    return;
                }

                const nextSearch = mergeWebframeQueryUpdate(window.location.search, updates);
                if (nextSearch === null) {
                    return;
                }

                let nextUrl = window.location.pathname;
                if (nextSearch) {
                    nextUrl += `?${nextSearch}`;
                }
                nextUrl += window.location.hash;

                try {
                    window.history.replaceState(null, '', nextUrl);
                } catch {
                    // Safari throws SecurityError if replaceState exceeds its rate limit.
                }
            };
        }

        return {
            getVisitorContext: canAccessVisitorClaims ? getVisitorContext : undefined,
            getPageContext,
            updateQuery,
            navigate: ({ path, anchor, query }, sourceUrl) => {
                // Strip any inline query/hash from `path` so query params always pass through filtering.
                const cleanPath = path.split(/[?#]/, 1)[0] ?? '';
                // Resolve the requested path relative to the site root so a webframe can navigate
                // to any section or space within the site (and nowhere outside it).
                const params = buildWebframeNavigateQuery(query, isEligibleQuerySource(sourceUrl));
                let search = '';
                if (params) {
                    search = `?${params}`;
                }
                let hash = '';
                if (anchor) {
                    hash = `#${anchor}`;
                }
                navigateTo(linker.toPathInSite(cleanPath) + search + hash);
            },
        };
    }, [
        canAccessVisitorClaims,
        canAccessUrlQuery,
        getVisitorContext,
        isEligibleQuerySource,
        page,
        queryRevision,
        linker,
        navigateTo,
    ]);

    return <ContentKit {...contentKitProps} clientContext={clientContext} />;
}
