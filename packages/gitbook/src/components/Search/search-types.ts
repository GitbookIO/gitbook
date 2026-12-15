import type { IconName } from '@gitbook/icons';

export type OrderedComputedResult = ComputedPageResult | ComputedRecordResult;

export type SearchResultSource = {
    search: { query: string; searchId: string | undefined };
};

export type BaseComputedResult = {
    id: string;
    title: string;
    href: string;
    score: number;
};

export type ComputedSectionResult = BaseComputedResult & {
    type: 'section';
    body: string;
    pageId: string;
    spaceId: string;
};

export type ComputedPageResult = BaseComputedResult & {
    type: 'page';
    pageId: string;
    spaceId: string;
    /** Site-space owning this result, used to enforce the client-side search scope. */
    siteSpaceId?: string;
    /** Page-level description for a page-root search destination. */
    description: string;
    /** Canonical one-based relevance position assigned by the search backend. */
    rank: number;
    /** Whether the page matched on its own fields or on one of its sections. */
    resultType?: 'page' | 'section';
    breadcrumbs?: { icon?: IconName; label: string }[];
    /** The highest-scoring section for this page, used for a section destination preview. */
    bestSection?: {
        href: string;
        title?: string;
        body?: string;
        score: number;
    };
};

export type ComputedRecordResult = BaseComputedResult & {
    type: 'record';
    description: string | undefined;
};

export type SearchSiteContentScope =
    | { mode: 'all' }
    | {
          mode: 'current';
          siteSpaceId: string;
          /** Restrict the search to the current site space alone, or to the other site spaces in the scope. */
          restrictTo?: 'currentSiteSpace' | 'otherSiteSpaces';
      }
    | { mode: 'specific'; siteSpaceIds: string[] };

export interface SearchSiteContentRequest {
    asEmbeddable?: boolean;
    searchId?: string;
    query: string;
    scope: SearchSiteContentScope;
}

/** The popover lists results as in the rest of the site; the full-screen search leads with titles. */
export type SearchResultsLayout = 'popover' | 'full-screen';
