import { parse as parseCacheControl } from '@tusbar/cache-control';
import { cacheLife, cacheTag } from 'next/cache';

import {
    type ComputedContentSource,
    type ContentRefAnchor,
    type ContentRefPage,
    GitBookAPI,
    type HttpResponse,
    type JSONDocument,
    type RenderIntegrationUI,
    type RevisionPageDocument,
    type RevisionPageGroup,
    type SiteChangeRequest,
} from '@gitbook/api';
import { getCacheTag, getComputedContentSourceCacheTags } from '@gitbook/cache-tags';

import { cache } from '../cache';
import { DataFetcherError, wrapDataFetcherError } from './errors';
import type { DataFetcherResponse, DataFetcherSiteRevision, GitBookDataFetcher } from './types';
import { GITBOOK_API_TOKEN, GITBOOK_API_URL, GITBOOK_USER_AGENT } from '@/lib/env';
import { parseIconsSprite } from '@/lib/icons/sprite';
import { toSearchSiteContentBody } from '@/lib/search-results';
import { trace } from '@/lib/tracing';

interface DataFetcherInput {
    /**
     * API token.
     */
    apiToken: string | null;

    /**
     * Site revision being previewed. The site's spaces and OpenAPI specs are read at it.
     */
    siteRevision?: DataFetcherSiteRevision;
}

/**
 * Options to pass to the `fetch` call to disable the Next data-cache when wrapped in `use cache`.
 */
export const noCacheFetchOptions: Partial<RequestInit> = {
    next: {
        revalidate: 0,
    },
};

/**
 * Fetch document JSON as raw text inside `use cache` so Next.js caches one string instead of
 * Flight-serializing hundreds of thousands of AST nodes.
 */
const rawDocumentFetchOptions = {
    ...noCacheFetchOptions,
    format: 'text' as const,
};

function stripPageContent<T extends RevisionPageDocument | RevisionPageGroup>(page: T): T {
    if ('document' in page || 'markdown' in page) {
        const {
            document: _document,
            markdown: _markdown,
            ...rest
        } = page as T & {
            document?: unknown;
            markdown?: unknown;
        };
        return rest as T;
    }
    return page;
}

async function parseCachedDocument(
    responsePromise: Promise<DataFetcherResponse<string | JSONDocument>>
): Promise<DataFetcherResponse<JSONDocument>> {
    const result = await responsePromise;
    if (result.error) {
        return result;
    }
    if (typeof result.data === 'string') {
        return wrapDataFetcherError(async () => JSON.parse(result.data as string) as JSONDocument);
    }
    return { data: result.data };
}

/**
 * Create a data fetcher using an API token.
 * The data are being cached by Next.js built-in cache.
 */
export function createDataFetcher(
    input: DataFetcherInput = { apiToken: null }
): GitBookDataFetcher {
    return {
        async api() {
            return apiClient(input);
        },

        withToken({ apiToken }) {
            return createDataFetcher({
                ...input,
                apiToken,
            });
        },

        withSiteRevision(siteRevision) {
            return createDataFetcher({ ...input, siteRevision });
        },

        withSiteRevisionSpaces(spaceIds) {
            return createDataFetcher({
                ...input,
                siteRevision: input.siteRevision ? { ...input.siteRevision, spaceIds } : undefined,
            });
        },

        //
        // API that are tied to the token
        //
        getPublishedContentSite(params) {
            return getPublishedContentSite(
                input,
                {
                    organizationId: params.organizationId,
                    siteId: params.siteId,
                    siteShareKey: params.siteShareKey,
                },
                // This api version is used to invalidate cache when we do breaking changes to the API client.
                // Something not backward compatible like changing the shape of the data returned by the API.
                // We should bump this version when we do breaking changes to this specific endpoint returned data.
                // DO NOT BUMP IT for other non-breaking changes.
                '0.158'
            );
        },
        getSiteRedirectBySource(params) {
            return getSiteRedirectBySource(input, {
                organizationId: params.organizationId,
                siteId: params.siteId,
                siteShareKey: params.siteShareKey,
                source: params.source,
            });
        },
        getRevision(params) {
            return readAtSiteRevision(
                input,
                params.spaceId,
                (siteRevisionInput) =>
                    getRevisionAtSiteRevision(siteRevisionInput, {
                        spaceId: params.spaceId,
                        metadata: params.metadata ?? false,
                    }),
                () =>
                    getRevision(input, {
                        spaceId: params.spaceId,
                        revisionId: params.revisionId,
                        metadata: params.metadata ?? false,
                    })
            );
        },
        getRevisionPageByPath(params) {
            return readAtSiteRevision(
                input,
                params.spaceId,
                (siteRevisionInput) =>
                    getPageByPathAtSiteRevision(siteRevisionInput, {
                        spaceId: params.spaceId,
                        path: params.path,
                        metadata: params.metadata ?? false,
                        cachedMetadata: params.cachedMetadata ?? false,
                    }),
                () =>
                    getRevisionPageByPath(input, {
                        spaceId: params.spaceId,
                        revisionId: params.revisionId,
                        path: params.path,
                        metadata: params.metadata,
                        cachedMetadata: params.cachedMetadata,
                    })
            );
        },
        getRevisionPageMarkdown(params) {
            return readAtSiteRevision(
                input,
                params.spaceId,
                (siteRevisionInput) =>
                    getPageMarkdownAtSiteRevision(siteRevisionInput, {
                        spaceId: params.spaceId,
                        pageId: params.pageId,
                    }),
                () =>
                    getRevisionPageMarkdown(
                        input,
                        {
                            spaceId: params.spaceId,
                            revisionId: params.revisionId,
                            pageId: params.pageId,
                        },
                        // We pass the name of the function to distinguish between cache entries
                        // By default Next only uses the arguments, the filename and the position of the function inside the file
                        // By adding a dummy argument with the function name, we can change the order without breaking anything
                        'getRevisionPageMarkdown'
                    )
            );
        },
        getRevisionPageDocument(params) {
            return readAtSiteRevision(
                input,
                params.spaceId,
                (siteRevisionInput) =>
                    getPageDocumentAtSiteRevision(siteRevisionInput, {
                        spaceId: params.spaceId,
                        pageId: params.pageId,
                    }),
                () =>
                    getRevisionPageDocument(
                        input,
                        {
                            spaceId: params.spaceId,
                            revisionId: params.revisionId,
                            pageId: params.pageId,
                        },
                        // We pass the name of the function to distinguish between cache entries
                        // By default Next only uses the arguments, the filename and the position of the function inside the file
                        // By adding a dummy argument with the function name, we can change the order without breaking anything
                        'getRevisionPageDocument'
                    )
            );
        },
        getRevisionReusableContentDocument(params) {
            return readAtSiteRevision(
                input,
                params.spaceId,
                (siteRevisionInput) =>
                    getReusableContentDocumentAtSiteRevision(siteRevisionInput, {
                        spaceId: params.spaceId,
                        reusableContentId: params.reusableContentId,
                    }),
                () =>
                    getRevisionReusableContentDocument(input, {
                        spaceId: params.spaceId,
                        revisionId: params.revisionId,
                        reusableContentId: params.reusableContentId,
                    })
            );
        },
        getLatestOpenAPISpecVersionContent(params) {
            const version = params.version !== undefined ? { version: params.version } : {};
            return readAtSiteRevision(
                input,
                null,
                (siteRevisionInput) =>
                    getOpenAPISpecContentAtSiteRevision(siteRevisionInput, {
                        slug: params.slug,
                        ...version,
                    }),
                () =>
                    getLatestOpenAPISpecVersionContent(input, {
                        organizationId: params.organizationId,
                        slug: params.slug,
                        ...version,
                    })
            );
        },
        getOpenAPIOperationPage(params) {
            return getOpenAPIOperationPage(input, {
                organizationId: params.organizationId,
                siteId: params.siteId,
                slug: params.slug,
                operation: params.operation,
                spaceId: params.spaceId,
            });
        },
        getSpace(params) {
            return getSpace(input, {
                spaceId: params.spaceId,
                shareKey: params.shareKey,
            });
        },
        getChangeRequest(params) {
            return getChangeRequest(input, {
                spaceId: params.spaceId,
                changeRequestId: params.changeRequestId,
            });
        },
        getSiteChangeRequest(params) {
            return getSiteChangeRequest(input.apiToken, params);
        },
        getChangeRequestChanges(params) {
            return getChangeRequestChanges(input, {
                spaceId: params.spaceId,
                changeRequestId: params.changeRequestId,
                limit: params.limit,
            });
        },
        getRevisionSemanticChanges(params) {
            return getRevisionSemanticChanges(input, {
                spaceId: params.spaceId,
                revisionId: params.revisionId,
                limit: params.limit,
            });
        },
        getDocument(params) {
            return getDocument(input, {
                spaceId: params.spaceId,
                documentId: params.documentId,
            });
        },
        getComputedDocument(params) {
            return getComputedDocument(input, {
                organizationId: params.organizationId,
                spaceId: params.spaceId,
                source: params.source,
                seed: params.seed,
            });
        },
        getOrganizationIconSources(params) {
            return getOrganizationIconSources(input, { organizationId: params.organizationId });
        },
        getEmbedByUrl(params) {
            return getEmbedByUrl(input, {
                url: params.url,
                spaceId: params.spaceId,
            });
        },
        searchSiteContent(params) {
            return searchSiteContent(input, params);
        },

        renderIntegrationUi(params) {
            return renderIntegrationUi(input, {
                integrationName: params.integrationName,
                request: params.request,
            });
        },

        getUserById(userId) {
            return getUserById(input, { userId });
        },

        listRevisionPageMetaLinks(params) {
            return readAtSiteRevision(
                input,
                params.spaceId,
                (siteRevisionInput) =>
                    listPageMetaLinksAtSiteRevision(siteRevisionInput, {
                        spaceId: params.spaceId,
                        pageId: params.pageId,
                    }),
                () =>
                    listRevisionPageMetaLinks(input, {
                        spaceId: params.spaceId,
                        revisionId: params.revisionId,
                        pageId: params.pageId,
                    })
            );
        },
    };
}

/**
 * Data fetcher input to read at a site revision. It leaves out the site's space IDs, which only
 * choose what to read at the site revision, so they stay out of cache keys.
 */
type SiteRevisionDataFetcherInput = DataFetcherInput & {
    siteRevision: Omit<DataFetcherSiteRevision, 'spaceIds'>;
};

/**
 * Read content at the site revision of the input, or `live` when there is no site revision or
 * for a space outside the site. An OpenAPI spec (no space) is always read at the site revision.
 */
async function readAtSiteRevision<T>(
    input: DataFetcherInput,
    spaceId: string | null,
    atSiteRevision: (input: SiteRevisionDataFetcherInput) => Promise<DataFetcherResponse<T>>,
    live: () => Promise<DataFetcherResponse<T>>
): Promise<DataFetcherResponse<T>> {
    const { siteRevision } = input;
    if (!siteRevision || (spaceId && siteRevision.spaceIds?.includes(spaceId) === false)) {
        return live();
    }

    const { spaceIds: _spaceIds, ...cacheableSiteRevision } = siteRevision;
    return atSiteRevision({ ...input, siteRevision: cacheableSiteRevision });
}

// Each read at a site revision sends the same query as its live counterpart.

const getRevisionAtSiteRevision = cache(
    async (input: SiteRevisionDataFetcherInput, params: { spaceId: string; metadata: boolean }) => {
        'use cache';
        return fetchAtSiteRevision(
            input,
            `getRevisionAtSiteRevision(${params.spaceId})`,
            (api, { organizationId, siteId, siteRevisionId }) =>
                api.orgs.getRevisionInSiteRevision(
                    organizationId,
                    siteId,
                    siteRevisionId,
                    params.spaceId,
                    { metadata: params.metadata },
                    { ...noCacheFetchOptions }
                )
        );
    }
);

const getPageByPathAtSiteRevision = cache(
    async (
        input: SiteRevisionDataFetcherInput,
        params: { spaceId: string; path: string; metadata: boolean; cachedMetadata: boolean }
    ) => {
        'use cache';
        return wrapDataFetcherError(async () => {
            return trace(
                `getPageByPathAtSiteRevision(${params.spaceId}, ${params.path})`,
                async () => {
                    const api = apiClient(input);
                    const { organizationId, siteId, siteRevisionId } = input.siteRevision;
                    const res = await api.orgs.getPageByPathInSiteRevision(
                        organizationId,
                        siteId,
                        siteRevisionId,
                        params.spaceId,
                        encodeURIComponent(params.path),
                        { metadata: params.metadata, cachedMetadata: params.cachedMetadata },
                        { ...noCacheFetchOptions }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('max');
                    return stripPageContent(res.data);
                }
            );
        });
    }
);

const getPageMarkdownAtSiteRevision = cache(
    async (input: SiteRevisionDataFetcherInput, params: { spaceId: string; pageId: string }) => {
        'use cache';
        return wrapDataFetcherError(async () => {
            return trace(
                `getPageMarkdownAtSiteRevision(${params.spaceId}, ${params.pageId})`,
                async () => {
                    const { organizationId, siteId, siteRevisionId } = input.siteRevision;
                    const res = await apiClient(input).orgs.getPageInSiteRevision(
                        organizationId,
                        siteId,
                        siteRevisionId,
                        params.spaceId,
                        params.pageId,
                        {
                            format: 'markdown',
                            'format.markdown.refs': 'stable',
                            evaluated: 'deterministic-only',
                            metadata: false,
                        },
                        { ...noCacheFetchOptions }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('max');

                    if (!('markdown' in res.data)) {
                        throw new DataFetcherError('Page is not a document', 404);
                    }
                    return res.data.markdown;
                }
            );
        });
    }
);

const getPageDocumentAtSiteRevisionRaw = async (
    input: SiteRevisionDataFetcherInput,
    params: { spaceId: string; pageId: string }
) => {
    'use cache';
    return fetchAtSiteRevision<string | JSONDocument>(
        input,
        `getPageDocumentAtSiteRevision(${params.spaceId}, ${params.pageId})`,
        (api, { organizationId, siteId, siteRevisionId }) =>
            api.orgs.getPageDocumentInSiteRevision(
                organizationId,
                siteId,
                siteRevisionId,
                params.spaceId,
                params.pageId,
                { evaluated: 'deterministic-only', dereferenced: 'reusable-contents' },
                rawDocumentFetchOptions
            )
    );
};

const getPageDocumentAtSiteRevision = cache(
    (input: SiteRevisionDataFetcherInput, params: { spaceId: string; pageId: string }) =>
        parseCachedDocument(getPageDocumentAtSiteRevisionRaw(input, params))
);

const getReusableContentDocumentAtSiteRevisionRaw = async (
    input: SiteRevisionDataFetcherInput,
    params: { spaceId: string; reusableContentId: string }
) => {
    'use cache';
    return fetchAtSiteRevision<string | JSONDocument>(
        input,
        `getReusableContentDocumentAtSiteRevision(${params.spaceId}, ${params.reusableContentId})`,
        (api, { organizationId, siteId, siteRevisionId }) =>
            api.orgs.getReusableContentDocumentInSiteRevision(
                organizationId,
                siteId,
                siteRevisionId,
                params.spaceId,
                params.reusableContentId,
                { evaluated: 'deterministic-only' },
                rawDocumentFetchOptions
            )
    );
};

const getReusableContentDocumentAtSiteRevision = cache(
    (input: SiteRevisionDataFetcherInput, params: { spaceId: string; reusableContentId: string }) =>
        parseCachedDocument(getReusableContentDocumentAtSiteRevisionRaw(input, params))
);

const listPageMetaLinksAtSiteRevision = cache(
    async (input: SiteRevisionDataFetcherInput, params: { spaceId: string; pageId: string }) => {
        'use cache';
        return fetchAtSiteRevision(
            input,
            `listPageMetaLinksAtSiteRevision(${params.spaceId}, ${params.pageId})`,
            (api, { organizationId, siteId, siteRevisionId }) =>
                api.orgs.listPageMetaLinksInSiteRevision(
                    organizationId,
                    siteId,
                    siteRevisionId,
                    params.spaceId,
                    params.pageId,
                    { ...noCacheFetchOptions }
                )
        );
    }
);

const getOpenAPISpecContentAtSiteRevision = cache(
    async (input: SiteRevisionDataFetcherInput, params: { slug: string; version?: string }) => {
        'use cache';
        if (params.version !== undefined) {
            cacheTag(
                getCacheTag({
                    tag: 'openapi',
                    organization: input.siteRevision.organizationId,
                    openAPISpec: params.slug,
                })
            );
        }
        return fetchAtSiteRevision(
            input,
            `getOpenAPISpecContentAtSiteRevision(${params.slug}${params.version !== undefined ? `, ${params.version}` : ''})`,
            (api, { organizationId, siteId, siteRevisionId }) =>
                api.orgs.getOpenApiSpecContentInSiteRevision(
                    organizationId,
                    siteId,
                    siteRevisionId,
                    params.slug,
                    params.version !== undefined ? { version: params.version } : {},
                    { ...noCacheFetchOptions }
                )
        );
    }
);

/**
 * Fetch from an endpoint at a site revision. What a site revision pins never changes, so the
 * response is cached for as long as the API allows: a document can hold tokens that expire.
 */
function fetchAtSiteRevision<T>(
    input: SiteRevisionDataFetcherInput,
    name: string,
    request: (
        api: ReturnType<typeof apiClient>,
        siteRevision: SiteRevisionDataFetcherInput['siteRevision']
    ) => Promise<HttpResponse<T, unknown>>
): Promise<DataFetcherResponse<T>> {
    return wrapDataFetcherError(async () => {
        return trace(name, async () => {
            const res = await request(apiClient(input), input.siteRevision);
            cacheTag(...getCacheTagsFromResponse(res));
            cacheLifeFromResponse(res, 'max');
            return res.data;
        });
    });
}

/**
 * Infer the cache life from the api response headers.
 * @param response The response from the API call.
 * @param defaultCacheLife The default cache life to use if not specified in the response.
 * @returns nothing
 */
function cacheLifeFromResponse(
    response: HttpResponse<unknown, unknown>,
    defaultCacheLife: 'days' | 'max' | 'hours' | 'minutes' | 'seconds'
) {
    const cacheControlHeader = response.headers.get('x-gitbook-cache-control');
    const parsed = parseCacheControl(cacheControlHeader || '');
    const maxAge = parsed?.maxAge ?? parsed?.sharedMaxAge;
    if (maxAge) {
        return cacheLife({
            stale: 60 * 5, // This one is only for the client,
            revalidate: maxAge, // revalidate and expire are the same, we don't want stale data here
            expire: maxAge,
        });
    }
    // Typings in Next is "wrong" and does not allow us just use it as `cacheLife(defaultCacheLife)`
    switch (defaultCacheLife) {
        case 'days':
            return cacheLife('days');
        case 'max':
            return cacheLife('max');
        case 'hours':
            return cacheLife('hours');
        case 'minutes':
            return cacheLife('minutes');
        case 'seconds':
            return cacheLife('seconds');
        default:
            throw new Error(`Unknown default cache life: ${defaultCacheLife}`);
    }
}

/**
 * Whether the API response carries a cache policy that allows caching it.
 * A missing policy, `no-store`, `no-cache` or a zero lifetime all mean it should not be cached.
 */
function isCacheableResponse(response: HttpResponse<unknown, unknown>): boolean {
    const parsed = parseCacheControl(response.headers.get('x-gitbook-cache-control') || '');
    if (!parsed || parsed.noStore || parsed.noCache) {
        return false;
    }
    const maxAge = parsed.sharedMaxAge ?? parsed.maxAge;
    return typeof maxAge === 'number' && maxAge > 0;
}

const getUserById = cache(async (input: DataFetcherInput, params: { userId: string }) => {
    'use cache';
    return wrapDataFetcherError(async () => {
        return trace(`getUserById(${params.userId})`, async () => {
            const api = apiClient(input);
            const res = await api.users.getUserById(params.userId, {
                ...noCacheFetchOptions,
            });
            cacheTag(...getCacheTagsFromResponse(res));
            cacheLife('days');
            return res.data;
        });
    });
});

const getSpace = cache(
    async (input: DataFetcherInput, params: { spaceId: string; shareKey: string | undefined }) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'space',
                space: params.spaceId,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(`getSpace(${params.spaceId}, ${params.shareKey})`, async () => {
                const api = apiClient(input);
                const res = await api.spaces.getSpaceById(
                    params.spaceId,
                    {
                        shareKey: params.shareKey,
                    },
                    {
                        ...noCacheFetchOptions,
                    }
                );
                cacheTag(...getCacheTagsFromResponse(res));
                cacheLife('days');
                return res.data;
            });
        });
    }
);

const getChangeRequest = cache(
    async (input: DataFetcherInput, params: { spaceId: string; changeRequestId: string }) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'change-request',
                space: params.spaceId,
                changeRequest: params.changeRequestId,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(
                `getChangeRequest(${params.spaceId}, ${params.changeRequestId})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.spaces.getChangeRequestById(
                        params.spaceId,
                        params.changeRequestId,
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('minutes');
                    return res.data;
                }
            );
        });
    }
);

const getSiteChangeRequest = cache(
    async (
        apiToken: string | null,
        params: Parameters<GitBookDataFetcher['getSiteChangeRequest']>[0]
    ): Promise<DataFetcherResponse<SiteChangeRequest>> => {
        'use cache';
        cacheLife('minutes');

        return wrapDataFetcherError(() =>
            trace('getSiteChangeRequestById', async () => {
                const res = await apiClient({ apiToken }).orgs.getSiteChangeRequestById(
                    params.organizationId,
                    params.siteId,
                    String(params.changeRequestId),
                    noCacheFetchOptions
                );
                const { data } = res;
                cacheTag(
                    getCacheTag({
                        tag: 'site-change-request',
                        site: params.siteId,
                        changeRequest: data.id,
                    }),
                    ...getCacheTagsFromResponse(res)
                );
                return data;
            })
        );
    }
);

// We don't use remote cache on vercel because of the 2Mb limit on cache size that makes some route crash
const getRevision = cache(
    async (
        input: DataFetcherInput,
        params: { spaceId: string; revisionId: string; metadata: boolean }
    ) => {
        'use cache';
        if (params.metadata) {
            // Git paths can change without changing the content revision.
            cacheTag(getCacheTag({ tag: 'space', space: params.spaceId }));
        }
        return wrapDataFetcherError(async () => {
            return trace(`getRevision(${params.spaceId}, ${params.revisionId})`, async () => {
                const api = apiClient(input);
                const res = await api.spaces.getRevisionById(
                    params.spaceId,
                    params.revisionId,
                    {
                        metadata: params.metadata,
                    },
                    {
                        ...noCacheFetchOptions,
                    }
                );
                cacheTag(...getCacheTagsFromResponse(res));
                cacheLife('max');
                return res.data;
            });
        });
    }
);

const getChangeRequestChanges = cache(
    async (
        input: DataFetcherInput,
        params: { spaceId: string; changeRequestId: string; limit?: number }
    ) => {
        'use cache: remote';
        cacheTag(
            getCacheTag({
                tag: 'change-request',
                space: params.spaceId,
                changeRequest: params.changeRequestId,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(
                `getChangeRequestChanges(${params.spaceId}, ${params.changeRequestId})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.spaces.getChangeRequestChanges(
                        params.spaceId,
                        params.changeRequestId,
                        {
                            limit: params.limit,
                        },
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('minutes');
                    return res.data;
                }
            );
        });
    }
);

const getRevisionSemanticChanges = cache(
    async (
        input: DataFetcherInput,
        params: { spaceId: string; revisionId: string; limit?: number }
    ) => {
        'use cache: remote';
        return wrapDataFetcherError(async () => {
            return trace(
                `getRevisionSemanticChanges(${params.spaceId}, ${params.revisionId})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.spaces.getRevisionSemanticChanges(
                        params.spaceId,
                        params.revisionId,
                        {
                            computed: false,
                            limit: params.limit,
                            metadata: false,
                        },
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('max');
                    return res.data;
                }
            );
        });
    }
);

const getRevisionPageMarkdown = cache(
    async (
        input: DataFetcherInput,
        params: { spaceId: string; revisionId: string; pageId: string },
        // used only to bust the cache
        _functionName: string
    ) => {
        'use cache';
        return wrapDataFetcherError(async () => {
            return trace(
                `getRevisionPageMarkdown(${params.spaceId}, ${params.revisionId}, ${params.pageId})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.spaces.getPageInRevisionById(
                        params.spaceId,
                        params.revisionId,
                        params.pageId,
                        {
                            format: 'markdown',
                            'format.markdown.refs': 'stable',
                            evaluated: 'deterministic-only',
                            metadata: false,
                        },
                        {
                            ...noCacheFetchOptions,
                        }
                    );

                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('max');

                    if (!('markdown' in res.data)) {
                        throw new DataFetcherError('Page is not a document', 404);
                    }
                    return res.data.markdown;
                }
            );
        });
    }
);

/**
 * Get the document for a page.
 */
const getRevisionPageDocumentRaw = async (
    input: DataFetcherInput,
    params: { spaceId: string; revisionId: string; pageId: string },
    // used only to bust the cache
    _functionName: string
) => {
    'use cache';
    return wrapDataFetcherError<string | JSONDocument>(async () => {
        return trace(
            `getRevisionPageDocument(${params.spaceId}, ${params.revisionId}, ${params.pageId})`,
            async () => {
                const api = apiClient(input);
                const res = await api.spaces.getPageDocumentInRevisionById(
                    params.spaceId,
                    params.revisionId,
                    params.pageId,
                    {
                        evaluated: 'deterministic-only',
                        dereferenced: 'reusable-contents',
                    },
                    rawDocumentFetchOptions
                );

                cacheTag(...getCacheTagsFromResponse(res));
                cacheLifeFromResponse(res, 'max');

                return res.data;
            }
        );
    });
};

const getRevisionPageDocument = cache(
    (
        input: DataFetcherInput,
        params: { spaceId: string; revisionId: string; pageId: string },
        functionName: string
    ) => parseCachedDocument(getRevisionPageDocumentRaw(input, params, functionName))
);

const getRevisionReusableContentDocumentRaw = async (
    input: DataFetcherInput,
    params: { spaceId: string; revisionId: string; reusableContentId: string }
) => {
    'use cache';
    return wrapDataFetcherError<string | JSONDocument>(async () => {
        return trace(
            `getRevisionReusableContentDocument(${params.spaceId}, ${params.revisionId}, ${params.reusableContentId})`,
            async () => {
                const api = apiClient(input);
                const res = await api.spaces.getReusableContentDocumentInRevisionById(
                    params.spaceId,
                    params.revisionId,
                    params.reusableContentId,
                    {
                        evaluated: 'deterministic-only',
                    },
                    rawDocumentFetchOptions
                );

                cacheTag(...getCacheTagsFromResponse(res));
                cacheLifeFromResponse(res, 'max');

                return res.data;
            }
        );
    });
};

const getRevisionReusableContentDocument = cache(
    (
        input: DataFetcherInput,
        params: { spaceId: string; revisionId: string; reusableContentId: string }
    ) => parseCachedDocument(getRevisionReusableContentDocumentRaw(input, params))
);

const getRevisionPageByPath = cache(
    async (
        input: DataFetcherInput,
        params: {
            spaceId: string;
            revisionId: string;
            path: string;
            metadata?: boolean;
            cachedMetadata?: boolean;
        }
    ) => {
        'use cache';
        return wrapDataFetcherError(async () => {
            return trace(
                `getRevisionPageByPath(${params.spaceId}, ${params.revisionId}, ${params.path})`,
                async () => {
                    const encodedPath = encodeURIComponent(params.path);
                    const api = apiClient(input);
                    const query = {
                        metadata: params.metadata ?? false,
                        cachedMetadata: params.cachedMetadata ?? false,
                    };
                    const res = await api.spaces.getPageInRevisionByPath(
                        params.spaceId,
                        params.revisionId,
                        encodedPath,
                        query,
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('max');
                    return stripPageContent(res.data);
                }
            );
        });
    }
);

const getDocumentRaw = async (
    input: DataFetcherInput,
    params: { spaceId: string; documentId: string }
) => {
    'use cache';
    return wrapDataFetcherError<string | JSONDocument>(async () => {
        return trace(`getDocument(${params.spaceId}, ${params.documentId})`, async () => {
            const api = apiClient(input);
            const res = await api.spaces.getDocumentById(
                params.spaceId,
                params.documentId,
                {},
                rawDocumentFetchOptions
            );
            cacheTag(...getCacheTagsFromResponse(res));
            cacheLifeFromResponse(res, 'max');
            return res.data;
        });
    });
};

const getDocument = cache(
    (input: DataFetcherInput, params: { spaceId: string; documentId: string }) =>
        parseCachedDocument(getDocumentRaw(input, params))
);

const getComputedDocumentRaw = async (
    input: DataFetcherInput,
    params: {
        spaceId: string;
        organizationId: string;
        source: ComputedContentSource;
        seed: string;
    }
) => {
    'use cache';
    cacheTag(
        ...getComputedContentSourceCacheTags(
            {
                spaceId: params.spaceId,
                organizationId: params.organizationId,
            },
            params.source
        )
    );

    return wrapDataFetcherError<string | JSONDocument>(async () => {
        return trace(
            `getComputedDocument(${params.spaceId}, ${params.organizationId}, ${params.source.type}, ${params.seed})`,
            async () => {
                const api = apiClient(input);
                const res = await api.spaces.getComputedDocument(
                    params.spaceId,
                    {
                        source: params.source,
                        seed: params.seed,
                    },
                    {},
                    rawDocumentFetchOptions
                );
                cacheTag(...getCacheTagsFromResponse(res));
                cacheLifeFromResponse(res, 'max');
                return res.data;
            }
        );
    });
};

const getComputedDocument = cache(
    (
        input: DataFetcherInput,
        params: {
            spaceId: string;
            organizationId: string;
            source: ComputedContentSource;
            seed: string;
        }
    ) => parseCachedDocument(getComputedDocumentRaw(input, params))
);

// We don't use remote cache on vercel because of the 2Mb limit on cache size that makes some route crash
const getLatestOpenAPISpecVersionContent = cache(
    async (
        input: DataFetcherInput,
        params: { organizationId: string; slug: string; version?: string }
    ) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'openapi',
                organization: params.organizationId,
                openAPISpec: params.slug,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(
                `getLatestOpenAPISpecVersionContent(${params.organizationId}, ${params.slug}${params.version !== undefined ? `, ${params.version}` : ''})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.orgs.getLatestOpenApiSpecVersionContent(
                        params.organizationId,
                        params.slug,
                        params.version !== undefined ? { version: params.version } : {},
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('max');
                    return res.data;
                }
            );
        });
    }
);

const getOpenAPIOperationPage = cache(
    async (
        input: DataFetcherInput,
        params: {
            organizationId: string;
            siteId: string;
            slug: string;
            operation: string;
            spaceId: string;
        }
    ) => {
        'use cache';
        cacheTag(
            getCacheTag({ tag: 'site', site: params.siteId }),
            getCacheTag({
                tag: 'openapi',
                organization: params.organizationId,
                openAPISpec: params.slug,
            })
        );

        const result = await wrapDataFetcherError(async () => {
            return trace(
                `getOpenAPIOperationPage(${params.siteId}, ${params.slug}, ${params.operation})`,
                async () => {
                    // Not a method of the pinned @gitbook/api yet; use it when bumping it.
                    const res = await apiClient(input).request<{
                        ref: ContentRefPage | ContentRefAnchor;
                    }>({
                        path: `/orgs/${params.organizationId}/sites/${params.siteId}/openapi/${encodeURIComponent(params.slug)}/operation-page`,
                        method: 'GET',
                        query: {
                            operation: params.operation,
                            space: params.spaceId,
                            siteRevision: input.siteRevision?.siteRevisionId,
                        },
                        secure: true,
                        format: 'json',
                        ...noCacheFetchOptions,
                    });
                    cacheTag(...getCacheTagsFromResponse(res));
                    if (isCacheableResponse(res)) {
                        cacheLifeFromResponse(res, 'hours');
                    } else {
                        cacheLife('minutes');
                    }
                    return res.data;
                }
            );
        });
        if (result.error) {
            // The page can appear in a space whose changes purge none of the tags above.
            cacheLife('minutes');
        }
        return result;
    }
);

const getPublishedContentSite = cache(
    async (
        input: DataFetcherInput,
        params: { organizationId: string; siteId: string; siteShareKey: string | undefined },
        _apiVersion: string
    ) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'site',
                site: params.siteId,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(
                `getPublishedContentSite(${params.organizationId}, ${params.siteId}, ${params.siteShareKey})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.orgs.getPublishedContentSite(
                        params.organizationId,
                        params.siteId,
                        {
                            shareKey: params.siteShareKey,
                        },
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLifeFromResponse(res, 'days');
                    return res.data;
                }
            );
        });
    }
);

const getSiteRedirectBySource = cache(
    async (
        input: DataFetcherInput,
        params: {
            organizationId: string;
            siteId: string;
            siteShareKey: string | undefined;
            source: string;
        }
    ) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'site',
                site: params.siteId,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(
                `getSiteRedirectBySource(${params.organizationId}, ${params.siteId}, ${params.siteShareKey}, ${params.source})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.orgs.getSiteRedirectBySource(
                        params.organizationId,
                        params.siteId,
                        {
                            shareKey: params.siteShareKey,
                            source: params.source,
                        },
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('days');
                    return res.data;
                }
            );
        });
    }
);

const getOrganizationIconSources = cache(
    async (input: DataFetcherInput, params: { organizationId: string }) => {
        'use cache';
        return wrapDataFetcherError(async () => {
            return trace(`getOrganizationIconSources(${params.organizationId})`, async () => {
                const api = apiClient(input);
                // `getCustomIconsSprite` isn't in the pinned @gitbook/api yet; call it when bumping it.
                const res = await api.request<{ url?: string }>({
                    path: `/orgs/${params.organizationId}/icons/sprite`,
                    method: 'GET',
                    secure: true,
                    format: 'json',
                    ...noCacheFetchOptions,
                });
                cacheTag(...getCacheTagsFromResponse(res));

                let sprite = '';
                if (res.data.url) {
                    const response = await fetch(res.data.url, { ...noCacheFetchOptions });
                    if (!response.ok) {
                        throw new DataFetcherError(
                            'Failed to fetch the custom icons',
                            response.status
                        );
                    }
                    sprite = await response.text();
                }

                cacheLife('days');
                return parseIconsSprite(sprite);
            });
        });
    }
);

const getEmbedByUrl = cache(
    async (input: DataFetcherInput, params: { spaceId: string; url: string }) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'space',
                space: params.spaceId,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(`getEmbedByUrl(${params.spaceId}, ${params.url})`, async () => {
                const api = apiClient(input);
                const res = await api.spaces.getEmbedByUrlInSpace(
                    params.spaceId,
                    {
                        url: params.url,
                    },
                    {
                        ...noCacheFetchOptions,
                    }
                );
                cacheTag(...getCacheTagsFromResponse(res));
                cacheLife('weeks');
                return res.data;
            });
        });
    }
);

async function searchSiteContent(
    input: DataFetcherInput,
    params: Parameters<GitBookDataFetcher['searchSiteContent']>[0]
) {
    return wrapDataFetcherError(async () => {
        return trace(
            `searchSiteContent(${params.organizationId}, ${params.siteId}, ${params.query})`,
            async () => {
                const { organizationId, siteId, query, scope, searchId, expandSections } = params;
                const api = apiClient(input);
                const res = await api.orgs.searchSiteContent(
                    organizationId,
                    siteId,
                    {
                        ...toSearchSiteContentBody(query, scope, searchId),
                        expandSections,
                    },
                    {},
                    noCacheFetchOptions
                );
                return res.data.items;
            }
        );
    });
}

const renderIntegrationUi = cache(
    async (
        input: DataFetcherInput,
        params: { integrationName: string; request: RenderIntegrationUI }
    ) => {
        'use cache';
        cacheTag(
            getCacheTag({
                tag: 'integration',
                integration: params.integrationName,
            })
        );

        return wrapDataFetcherError(async () => {
            return trace(`renderIntegrationUi(${params.integrationName})`, async () => {
                const api = apiClient(input);
                const res = await api.integrations.renderIntegrationUiWithPost(
                    params.integrationName,
                    params.request,
                    {
                        ...noCacheFetchOptions,
                    }
                );
                cacheTag(...getCacheTagsFromResponse(res));
                // Renders of an integration in development mode must not stay cached: the API
                // sends them without a cache policy, which the cache gateway turns into no-store.
                if (isCacheableResponse(res)) {
                    cacheLife('days');
                } else {
                    cacheLife('seconds');
                }
                return res.data;
            });
        });
    }
);

/**
 * List all the meta links for a given page in a revision.
 */
const listRevisionPageMetaLinks = cache(
    async (
        input: DataFetcherInput,
        params: { spaceId: string; revisionId: string; pageId: string }
    ) => {
        'use cache';
        return wrapDataFetcherError(async () => {
            return trace(
                `listRevisionPageMetaLinks(${params.spaceId}, ${params.revisionId}, ${params.pageId})`,
                async () => {
                    const api = apiClient(input);
                    const res = await api.spaces.listRevisionPageMetaLinks(
                        params.spaceId,
                        params.revisionId,
                        params.pageId,
                        {
                            ...noCacheFetchOptions,
                        }
                    );
                    cacheTag(...getCacheTagsFromResponse(res));
                    cacheLife('days');
                    return res.data;
                }
            );
        });
    }
);

/**
 * Create a new API client.
 */
export function apiClient(input: DataFetcherInput = { apiToken: null }) {
    const { apiToken } = input;

    const api = new GitBookAPI({
        authToken: apiToken || GITBOOK_API_TOKEN || undefined,
        endpoint: GITBOOK_API_URL,
        userAgent: GITBOOK_USER_AGENT,
    });

    return api;
}

/**
 * Get the tags from the API responses.
 */
function getCacheTagsFromResponse(response: HttpResponse<unknown, unknown>) {
    const cacheTagHeader = response.headers.get('x-gitbook-cache-tag');
    const tags = !cacheTagHeader ? [] : cacheTagHeader.split(',');
    return tags;
}
