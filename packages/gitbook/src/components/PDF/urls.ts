const DEFAULT_LIMIT = 100;

/** Most pages a single PDF export renders. */
export const PDF_MAX_LIMIT = 1000;

export interface PDFSearchParams {
    /** Page to export. If none is passed, all pages are exported. */
    page?: string;
    /** If true, only the `page` is exported, and not its descendant */
    only?: boolean;
    /** Limit the number of pages */
    limit: number;
    /** URL to redirect back to */
    back?: string;
}

/**
 * Get the PDF export params from the URL serch params.
 */
export function getPDFSearchParams(searchParams: URLSearchParams): PDFSearchParams {
    const params: PDFSearchParams = {
        limit: DEFAULT_LIMIT,
    };

    if (searchParams.has('page')) {
        params.page = searchParams.get('page') ?? '';
    }
    if (searchParams.has('only')) {
        params.only = true;
    }
    const limit = parseRequestedPDFLimit(searchParams.get('limit'));
    if (limit !== null) {
        params.limit = Math.min(limit, PDF_MAX_LIMIT);
    }
    if (searchParams.has('back')) {
        params.back = searchParams.get('back') ?? '';
    }

    return params;
}

/**
 * Get the URL search params to use for a PDF export.
 */
export function getPDFURLSearchParams(
    params: PDFSearchParams,
    searchParams = new URLSearchParams({})
): URLSearchParams {
    if (params?.page) {
        searchParams.set('page', params.page);
    } else {
        searchParams.delete('page');
    }
    if (params?.only) {
        searchParams.set('only', 'yes');
    } else {
        searchParams.delete('only');
    }

    // Persist limit and back
    if (params?.limit) {
        searchParams.set('limit', String(params.limit));
    }
    if (params?.back) {
        searchParams.set('back', String(params.back));
    }

    return searchParams;
}

/** Parse a canonical positive integer limit from the query string, before clamping to PDF_MAX_LIMIT. */
export function parseRequestedPDFLimit(raw: string | null): number | null {
    const limit = Number(raw);
    if (!Number.isInteger(limit) || limit < 1 || String(limit) !== raw) {
        return null;
    }
    return limit;
}
