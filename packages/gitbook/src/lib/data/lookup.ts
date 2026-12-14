import type * as API from '@gitbook/api';

import { apiClient } from './api';
import { DataFetcherError, getExposableError, wrapDataFetcherError } from './errors';
import type { DataFetcherResponse } from './types';
import { getURLLookup, stripURLSearch } from './urls';
import { tryCatch } from '@/lib/async';
import { isPreviewRequest } from '@/lib/preview';
import { trace } from '@/lib/tracing';

type ResolveBody = Parameters<API.GitBookAPI['urls']['resolvePublishedContentByUrl']>[0];

export type PublishedSiteContent = API.PublishedSiteContent &
    Partial<API.PublishedSiteContentAtRevision & API.PublishedSiteContentInChangeRequest> & {
        siteChangeRequestNumber?: number;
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
        const siteChangeRequestNumber = data.siteChangeRequest;
        if (
            typeof siteChangeRequestNumber !== 'number' ||
            !Number.isSafeInteger(siteChangeRequestNumber) ||
            siteChangeRequestNumber <= 0
        ) {
            return { data };
        }

        return wrapDataFetcherError(async () => {
            const revision = await trace('getSiteChangeRequestById', () =>
                apiClient({ apiToken: data.apiToken }).orgs.getSiteChangeRequestById(
                    data.organization,
                    data.site,
                    String(siteChangeRequestNumber),
                    { cache: 'no-store' }
                )
            );
            // @ts-expect-error -- siteRevision isn't in the pinned @gitbook/api yet; remove when bumping it.
            const siteRevision = revision.data.siteRevision;
            if (typeof siteRevision !== 'string' || !siteRevision) {
                throw new DataFetcherError('Site preview revision not found', 404);
            }

            return { ...data, siteChangeRequestNumber, siteRevision };
        });
    }

    if (data.target === 'application' && isPreviewRequest(lookupURL)) {
        // The cached lookup omits the query params needed after login.
        const redirect = new URL(data.redirect);
        redirect.searchParams.set('redirect', lookupURL.toString());
        return { data: { ...data, redirect: redirect.toString() } };
    }

    return { data };
}
