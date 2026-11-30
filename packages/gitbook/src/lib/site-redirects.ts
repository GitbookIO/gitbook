import {
    SITE_REDIRECT_SOURCE_PATH_MAX_LENGTH,
    SITE_REDIRECT_SOURCE_PATH_PATTERN,
} from '@gitbook/api';

import { joinPath, removeTrailingSlash, withLeadingSlash, withTrailingSlash } from './paths';

const SITE_REDIRECT_SOURCE_PATH_REGEX = new RegExp(SITE_REDIRECT_SOURCE_PATH_PATTERN);

/**
 * Filter and canonically encode candidate source paths for `getSiteRedirectBySource`.
 */
export function getSiteRedirectSourceCandidates(paths: string[]): string[] {
    const candidates = new Set<string>();
    for (const pathname of paths) {
        const encoded = toSiteRedirectSourceCandidate(pathname);
        if (
            encoded.length < SITE_REDIRECT_SOURCE_PATH_MAX_LENGTH &&
            SITE_REDIRECT_SOURCE_PATH_REGEX.test(encoded)
        ) {
            candidates.add(encoded);
        }
    }
    return Array.from(candidates);
}

/**
 * Compute the site-relative path for a page pathname within a site space.
 */
export function getSiteRelativeRedirectPath(input: {
    siteBasePath: string;
    spaceBasePath: string;
    pathname: string;
}): string {
    const siteBasePath = withTrailingSlash(withLeadingSlash(input.siteBasePath));
    const spaceBasePath = withTrailingSlash(withLeadingSlash(input.spaceBasePath));
    const pathInSpace =
        removeTrailingSlash(joinPath(spaceBasePath, withLeadingSlash(input.pathname))) || '/';

    if (pathInSpace === removeTrailingSlash(siteBasePath)) {
        return '/';
    }
    if (pathInSpace.startsWith(siteBasePath)) {
        return pathInSpace.slice(siteBasePath.length);
    }
    return pathInSpace;
}

export function isSameRedirectPath(currentPath: string, destination: string): boolean {
    if (!destination.startsWith('/') || destination.startsWith('//')) {
        return false;
    }

    const destinationPathname = new URL(destination, 'https://gitbook.invalid').pathname;
    return (
        normalizeRedirectPathname(currentPath) === normalizeRedirectPathname(destinationPathname)
    );
}

/**
 * Check whether a resolved redirect target points back to the requested canonical URL.
 */
export function isSameSiteRedirectTarget(
    canonicalURL: URL,
    target: string,
    options?: { markdown?: boolean }
): boolean {
    let targetPathname: string;
    if (target.startsWith('/') && !target.startsWith('//')) {
        targetPathname = new URL(target, 'https://gitbook.invalid').pathname;
    } else {
        try {
            const targetURL = new URL(target);
            if (targetURL.hostname !== canonicalURL.hostname) {
                return false;
            }
            targetPathname = targetURL.pathname;
        } catch {
            return false;
        }
    }

    if (isSameRedirectPath(canonicalURL.pathname, targetPathname)) {
        return true;
    }

    if (options?.markdown) {
        const markdownPathname = `${removeTrailingSlash(canonicalURL.pathname) || '/'}.md`;
        return isSameRedirectPath(markdownPathname, targetPathname);
    }

    return false;
}

/**
 * Transform a pathname into a candidate source for site redirect matching.
 * Redirect sources store special characters percent-encoded once.
 */
function toSiteRedirectSourceCandidate(pathname: string): string {
    const normalized = withLeadingSlash(pathname);
    return withLeadingSlash(
        normalized
            .slice(1)
            .split('/')
            .map((segment) => encodeURIComponent(safeDecodeURIComponent(segment)))
            .join('/')
    );
}

function normalizeRedirectPathname(pathname: string): string {
    const normalized = pathname
        .split('/')
        .filter(Boolean)
        .map((segment) => safeDecodeURIComponent(segment).toLowerCase())
        .join('/');
    return `/${normalized}`;
}

function safeDecodeURIComponent(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}
