import { cacheLife, cacheTag } from 'next/cache';
import { assert } from 'ts-essentials';

import { getCacheTag } from '@gitbook/cache-tags';
import {
    type Filesystem,
    OpenAPIParseError,
    type OpenAPIParseErrorCode,
    parseOpenAPI,
} from '@gitbook/openapi-parser';

import { enrichFilesystem } from './enrich';
import { resolveOpenAPIDescriptionLinks } from './resolveDescriptionLinks';
import type {
    AnyOpenAPIOperationsBlock,
    OpenAPISchemasBlock,
    OpenAPIWebhookBlock,
    ResolveOpenAPIBlockArgs,
} from './types';
import type { FetchOpenAPIFilesystemResult } from './types';
import type { GitBookAnyContext } from '@/lib/context';
import { DataFetcherError, noCacheFetchOptions } from '@/lib/data';
import { opensFilesThroughSite } from '@/lib/file-proxy';
import { type ResolvedContentRef, resolveContentRef } from '@/lib/references';

type AnyOpenAPIBlock = AnyOpenAPIOperationsBlock | OpenAPISchemasBlock | OpenAPIWebhookBlock;

/**
 * Fetch OpenAPI block.
 */
export async function fetchOpenAPIFilesystem(
    args: ResolveOpenAPIBlockArgs<AnyOpenAPIBlock>
): Promise<FetchOpenAPIFilesystemResult> {
    const { context, block } = args;

    const ref = block.data.ref;
    const resolved = ref ? await resolveContentRef(ref, getSpecContext(block, context)) : null;

    if (!resolved) {
        return { filesystem: null, specUrl: null, publicURL: null };
    }

    const result = await (() => {
        // If the reference is a new OpenAPI reference, we return it.
        if (ref.kind === 'openapi') {
            assert(resolved.openapi?.filesystem);
            return resolveOpenAPIDescriptionLinks(resolved.openapi.filesystem, (contentRef) =>
                resolveContentRef(contentRef, context)
            );
        }
        // For legacy blocks ("swagger"), we need to fetch the file system.
        // A file's link can require signing in to the site, so fetch it from its storage.
        return fetchFilesystem(resolved.file?.downloadURL ?? resolved.href, context.space.id);
    })();

    if ('error' in result) {
        throw new OpenAPIParseError(result.error.message, { code: result.error.code });
    }

    const publicURL = (() => {
        // For new OpenAPI refs, use the explicit publicURL (null when spec is private).
        if (ref.kind === 'openapi' && resolved.openapi) {
            return resolved.openapi.publicURL;
        }

        // For legacy "swagger" refs, the href is the spec URL visitors open.
        return getLegacySpecPublicURL(resolved, context);
    })();

    return {
        filesystem: result,
        specUrl: resolved.href,
        publicURL,
    };
}

/** Use the token the API gives for a block, when there is one, to read its spec. */
export function getSpecContext<Context extends GitBookAnyContext>(
    block: { meta?: { id?: string; token?: string } },
    context: Context
): Context {
    const token = block.meta?.token;
    return token
        ? { ...context, dataFetcher: context.dataFetcher.withToken({ apiToken: token }) }
        : context;
}

/**
 * A spec opened through the site is relative, so "Try it" loads it with the visitor's session:
 * its proxy would load an absolute URL without it.
 */
export function getLegacySpecPublicURL(
    resolved: Pick<ResolvedContentRef, 'href' | 'file'>,
    context: GitBookAnyContext
): string {
    if (resolved.file && opensFilesThroughSite(context) && URL.canParse(resolved.href)) {
        return new URL(resolved.href).pathname;
    }
    return resolved.href;
}

/**
 * Fetch the filesystem from the URL.
 * It's used for legacy "swagger" blocks.
 */
async function fetchFilesystem(
    url: string,
    spaceId: string
): Promise<
    | Filesystem
    | {
          error: {
              code: OpenAPIParseErrorCode;
              message: string;
          };
      }
> {
    'use cache';
    try {
        cacheTag(getCacheTag({ tag: 'space', space: spaceId }));
        return await fetchFilesystemNoCache(url);
    } catch (error) {
        // To avoid hammering the file with requests, we cache the error for around a minute.
        cacheLife('minutes');
        // Throwing an error inside a "use cache" function obfuscates the error,
        // so we need to handle it here and recreates the error outside the cache function.
        if (error instanceof OpenAPIParseError) {
            return { error: { code: error.code, message: error.message } };
        }
        if (error instanceof DataFetcherError) {
            return { error: { code: 'invalid' as const, message: 'Failed to fetch OpenAPI file' } };
        }
        // If the error is not an OpenAPIParseError or DataFetcherError,
        // we assume it's an unknown error and return a generic error.
        console.error('Unknown error while fetching OpenAPI file:', error);
        return { error: { code: 'invalid' as const, message: 'Unknown error' } };
    }
}

async function fetchFilesystemNoCache(url: string) {
    console.log(url);
    // Wrap the raw string to prevent invalid URLs from being passed to fetch.
    // This can happen if the URL has whitespace, which is currently handled differently by Cloudflare's implementation of fetch:
    // https://github.com/cloudflare/workerd/issues/1957
    const response = await fetch(new URL(url), {
        ...noCacheFetchOptions,
        cache: 'no-store',
    });

    if (!response.ok) {
        throw new DataFetcherError('Failed to fetch OpenAPI file', response.status);
    }

    const text = await response.text();
    const { filesystem } = await parseOpenAPI({ value: text, rootURL: url });
    const richFilesystem = await enrichFilesystem(filesystem);

    return richFilesystem;
}
