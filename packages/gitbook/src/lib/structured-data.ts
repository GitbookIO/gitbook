import type { RevisionPageDocument } from '@gitbook/api';

/**
 * Build the schema.org `Article` JSON-LD object for a published page.
 */
export function getPageStructuredData(input: {
    page: RevisionPageDocument;
    url: string;
    description: string;
    image: string;
    siteTitle: string;
}) {
    const { page, url, description, image, siteTitle } = input;

    return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: page.title,
        description: description || undefined,
        url,
        mainEntityOfPage: url,
        image,
        datePublished: toISODate(page.createdAt),
        dateModified: toISODate(page.updatedAt),
        publisher: { '@type': 'Organization', name: siteTitle },
    };
}

/**
 * Serialize JSON-LD for an inline script, so content can never close the script element.
 */
export function serializeJSONLD(data: object): string {
    return JSON.stringify(data).replaceAll('<', '\\u003c');
}

function toISODate(timestamp: string | undefined): string | undefined {
    if (!timestamp) {
        return undefined;
    }
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
        return undefined;
    }
    return date.toISOString();
}
