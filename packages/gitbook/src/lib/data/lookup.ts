import type * as API from '@gitbook/api';

import { apiClient } from './api';
import { getExposableError } from './errors';
import type { DataFetcherResponse } from './types';
import { getURLLookup, stripURLSearch } from './urls';
import { tryCatch } from '@/lib/async';
import { isPreviewRequest } from '@/lib/preview';
import { trace } from '@/lib/tracing';

type ResolveBody = Parameters<API.GitBookAPI['urls']['resolvePublishedContentByUrl']>[0];

export type PublishedSiteContent = API.PublishedSiteContent &
    Partial<API.PublishedSiteContentAtRevision & API.PublishedSiteContentInChangeRequest> & {
        siteChangeRequest?: number | string;
    };

interface LookupPublishedContentByUrlInput {
    url: string;
    redirectOnError: boolean;
    apiToken: string | null;
    visitorPayload: API.SiteVisitorPayload;
}

/**
 * Lookup a content by its URL using the GitBook resolvePublishedContentByUrl API endpoint.
 */
export async function lookupPublishedContentByUrl(
    input: LookupPublishedContentByUrlInput
): Promise<DataFetcherResponse<PublishedSiteContent | API.PublishedContentRedirect>> {
    const lookupURL = new URL(input.url);
    const lookup = getURLLookup(stripURLSearch(lookupURL));

    if (!lookup) {
        return {
            error: {
                code: 404,
                message: 'No content found',
            },
        };
    }

    const api = apiClient({ apiToken: input.apiToken });
    const callResult = await trace(
        {
            operation: 'resolvePublishedContentByUrl',
            name: lookup,
        },
        () =>
            tryCatch(
                api.urls.resolvePublishedContentByUrl({
                    url: lookup,
                    ...(input.visitorPayload ? { visitor: input.visitorPayload } : {}),
                    redirectOnError: input.redirectOnError,
                } as ResolveBody) //TODO: remove cast when we are sure that everything is good
            )
    );

    if (callResult.error) {
        return {
            error: getExposableError(callResult.error),
        };
    }

    const {
        data: { data },
    } = callResult;

    if (!('redirect' in data)) {
        // @ts-expect-error -- siteChangeRequest isn't in the pinned @gitbook/api yet; remove when bumping it.
        const siteChangeRequest: unknown = data.siteChangeRequest;
        const selector =
            (typeof siteChangeRequest === 'number' &&
                Number.isSafeInteger(siteChangeRequest) &&
                siteChangeRequest > 0) ||
            (typeof siteChangeRequest === 'string' && /^cr_[A-Za-z0-9]+$/.test(siteChangeRequest))
                ? siteChangeRequest
                : undefined;
        return { data: { ...data, siteChangeRequest: selector } };
    }

    if (data.target === 'application' && isPreviewRequest(lookupURL)) {
        // The cached lookup omits the query params needed after login.
        const redirect = new URL(data.redirect);
        redirect.searchParams.set('redirect', lookupURL.toString());
        return { data: { ...data, redirect: redirect.toString() } };
    }

    return { data };
}
