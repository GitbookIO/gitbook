import type { GitBookLinker } from '@/lib/links';
import { getPagePath } from '@/lib/pages';
import { joinPath, joinPathWithBaseURL } from '@/lib/paths';

const EMBED_PATH = '~gitbook/embed';
const EMBED_PAGE_PATH = `${EMBED_PATH}/page`;

function createLocalURL(href: string) {
    return new URL(href, 'https://gitbook.local');
}

function toEmbeddablePath(pathname: string, contentPath: string) {
    const normalizedPath = removeEmbeddablePath(pathname);
    return contentPath
        ? joinPath(normalizedPath, EMBED_PAGE_PATH, contentPath)
        : joinPath(normalizedPath, EMBED_PAGE_PATH);
}

function removeEmbeddablePath(pathname: string) {
    return stripEmbeddablePath(pathname).replace(/\/~gitbook\/embed\/page\/?/, '/');
}

function stripEmbeddablePath(pathname: string) {
    return pathname.replace(/\/~gitbook\/embed\/page\/?$/, '');
}

export function toEmbeddableLinkForPublishedContent(
    linker: GitBookLinker,
    publishedURL: string,
    contentPath: string
): string {
    const spaceRoot = linker.toLinkForContent(publishedURL);
    if (!spaceRoot.startsWith('/')) {
        return joinPathWithBaseURL(publishedURL, contentPath);
    }

    const url = createLocalURL(spaceRoot);
    return `${toEmbeddablePath(url.pathname, contentPath)}${url.search}${url.hash}`;
}

/**
 * Base URL of the embed routes (tabs, redirects) for the site space the request resolved to.
 */
export function getEmbeddableBaseURL(linker: GitBookLinker): string {
    return linker.toPathInSpace(EMBED_PATH);
}

/**
 * Get a linker to generate links in the embeddable context.
 */
export function getEmbeddableLinker(linker: GitBookLinker): GitBookLinker {
    const embeddableLinker: GitBookLinker = {
        ...linker,
        toPathForPage({ pages, page, anchor }) {
            return embeddableLinker.toPathForPagePath({
                path: getPagePath(pages, page),
                anchor,
            });
        },

        toPathForPagePath({ path, anchor }) {
            const embedPagePath = joinPath(EMBED_PAGE_PATH, path);
            return `${linker.toPathInSpace(embedPagePath)}${anchor ? `#${anchor}` : ''}`;
        },

        withOtherSiteSpace(override: { spaceBasePath: string }): GitBookLinker {
            return linker.withOtherSiteSpace({
                // We make sure that links in the other site space will be shown in the embeddable view.
                spaceBasePath: joinPath(override.spaceBasePath, EMBED_PAGE_PATH),
            });
        },

        toLinkForContent(rawURL: string): string {
            const result = linker.toLinkForContent(rawURL);
            // If the link is not relative or already an embed, return it as is
            if (result.includes('~gitbook/embed') || !result.startsWith('/')) {
                return result;
            }

            const url = createLocalURL(result);
            if (url.pathname.startsWith(linker.spaceBasePath)) {
                const contentPath = url.pathname.slice(linker.spaceBasePath.length);
                return `${linker.toPathInSpace(joinPath(EMBED_PAGE_PATH, contentPath))}${url.search}${url.hash}`;
            }

            return result;
        },
    };

    return embeddableLinker;
}
