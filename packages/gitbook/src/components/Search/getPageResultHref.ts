import { splitQuery } from './HighlightQuery';
import type { ComputedPageResult } from './search-types';

type PageResultPresentation = {
    href: string;
    description?: string;
    preview?: {
        title?: string;
        body?: string;
    };
};

/** Keep the displayed preview consistent with the result's single click destination. */
export function getPageResultPresentation(
    result: Pick<ComputedPageResult, 'bestSection' | 'description' | 'href' | 'resultType'>
): PageResultPresentation {
    const { bestSection } = result;

    if (result.resultType === 'page') {
        return {
            href: result.href,
            description: result.description,
        };
    }

    return {
        href: bestSection?.href ?? result.href,
        description: bestSection ? undefined : result.description,
        preview: bestSection
            ? {
                  title: bestSection.title,
                  body: bestSection.body,
              }
            : undefined,
    };
}

export function getPageResultHref(
    result: Pick<ComputedPageResult, 'bestSection' | 'description' | 'href' | 'resultType'>
): string {
    return getPageResultPresentation(result).href;
}

/**
 * Append a browser text-fragment directive (`:~:text=...`) for the searched terms.
 */
export function addQueryTextFragment(href: string, query: string, excerpt?: string): string {
    // Embedded docs rely on Next.js client navigation to keep iframe configuration alive.
    if (href.includes('/~gitbook/embed')) {
        return href;
    }

    const terms = splitQuery(query);
    if (terms.length === 0) {
        return href;
    }

    const trimmed = query.trim().replace(/\s+/g, ' ');
    let targets = terms;
    if (
        terms.length > 1 &&
        !/["“”]/.test(query) &&
        excerpt?.toLowerCase().includes(trimmed.toLowerCase())
    ) {
        targets = [trimmed];
    }

    const directive = targets
        .map((term) => `text=${encodeURIComponent(term).replaceAll('-', '%2D')}`)
        .join('&');

    if (href.includes('#')) {
        return `${href}:~:${directive}`;
    }
    return `${href}#:~:${directive}`;
}
