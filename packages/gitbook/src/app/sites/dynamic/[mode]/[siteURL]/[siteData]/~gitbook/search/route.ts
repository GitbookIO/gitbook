import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import type { SearchSiteContentRequest } from '@/components/Search/search-types';
import { throwIfDataError } from '@/lib/data';
import { getSiteURLDataFromMiddleware } from '@/lib/middleware';
import { transformSitePageResult } from '@/lib/search';
import { computeSearchResults } from '@/lib/search-results';
import { getServerActionBaseContext } from '@/lib/server-actions';
import { findSiteSpaceBy, getLinkerForSiteSpace } from '@/lib/sites';

const searchSiteContentScopeSchema = z.discriminatedUnion('mode', [
    z.object({
        mode: z.literal('all'),
    }),
    z.object({
        mode: z.literal('current'),
        siteSpaceId: z.string().min(1),
        restrictTo: z.enum(['currentSiteSpace', 'otherSiteSpaces']).optional(),
    }),
    z.object({
        mode: z.literal('specific'),
        siteSpaceIds: z.array(z.string().min(1)),
    }),
]);

const searchSiteContentRequestSchema = z.object({
    asEmbeddable: z.boolean().optional(),
    searchId: z
        .string()
        .regex(/^[0-9A-Fa-f]{32}$/)
        .optional(),
    query: z.string().max(512),
    scope: searchSiteContentScopeSchema,
}) satisfies z.ZodType<SearchSiteContentRequest>;

export async function POST(request: NextRequest) {
    let rawBody: unknown;
    try {
        rawBody = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const parsedBody = searchSiteContentRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
        return NextResponse.json({ error: 'Invalid search request' }, { status: 400 });
    }

    const { asEmbeddable, query, scope, searchId } = parsedBody.data;
    if (query.length <= 1) {
        return NextResponse.json([]);
    }

    const [context, siteURLData] = await Promise.all([
        getServerActionBaseContext({ isEmbeddable: asEmbeddable }),
        getSiteURLDataFromMiddleware(),
    ]);

    let revisionPromise: ReturnType<typeof context.dataFetcher.getRevision> | undefined;
    if (siteURLData.revision) {
        revisionPromise = context.dataFetcher.getRevision({
            spaceId: siteURLData.space,
            revisionId: siteURLData.revision,
        });
    }

    const [searchResultsResponse, siteResponse, revisionResponse] = await Promise.all([
        context.dataFetcher.searchSiteContent({
            organizationId: siteURLData.organization,
            siteId: siteURLData.site,
            query,
            scope,
            searchId,
            // The search bar shows one section per page, as it does with a search pass.
            expandSections: false,
        }),
        context.dataFetcher.getPublishedContentSite({
            organizationId: siteURLData.organization,
            siteId: siteURLData.site,
            siteShareKey: siteURLData.shareKey,
        }),
        revisionPromise,
    ]);

    for (const response of [searchResultsResponse, siteResponse, revisionResponse]) {
        if (response?.error && response.error.code >= 400 && response.error.code < 500) {
            return NextResponse.json(
                { error: response.error.message },
                { status: response.error.code }
            );
        }
    }

    const searchResults = throwIfDataError(searchResultsResponse);
    const { structure } = throwIfDataError(siteResponse);
    let revision: Awaited<ReturnType<typeof context.dataFetcher.getRevision>>['data'] | undefined;
    if (revisionResponse) {
        revision = throwIfDataError(revisionResponse);
    }

    const currentSiteSpace = revision
        ? findSiteSpaceBy(structure, (siteSpace) => siteSpace.id === siteURLData.siteSpace)
        : null;
    const revisionLinker =
        revision && currentSiteSpace
            ? getLinkerForSiteSpace(context.linker, currentSiteSpace.siteSpace, revision.pages)
            : context.linker;

    const results = computeSearchResults(searchResults, (spaceItem, pageItem) => {
        const isCurrentRevisionSpace = Boolean(revision && spaceItem.id === siteURLData.space);
        const found =
            isCurrentRevisionSpace && currentSiteSpace
                ? currentSiteSpace
                : findSiteSpaceBy(structure, (siteSpace) => siteSpace.space.id === spaceItem.id);

        return transformSitePageResult({
            asEmbeddable: Boolean(asEmbeddable),
            linker: isCurrentRevisionSpace ? revisionLinker : context.linker,
            pageItem,
            spaceItem,
            siteSpace: found?.siteSpace,
            siteSection: found?.siteSection ?? undefined,
            siteSectionGroup: found?.siteSectionGroup ?? undefined,
            revisionPages: isCurrentRevisionSpace ? revision?.pages : undefined,
        });
    });

    return NextResponse.json(results);
}
