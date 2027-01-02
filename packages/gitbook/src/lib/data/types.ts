import type * as api from '@gitbook/api';
import type { InlineIconSource } from '@gitbook/icons/IconSources';

export type DataFetcherErrorData = {
    code: number;
    message: string;
    cache?: {
        maxAge?: number;
        staleWhileRevalidate?: number;
    };
};

export type DataFetcherResponse<T> =
    | {
          data: T;
          error?: undefined;
      }
    | {
          error: DataFetcherErrorData;
          data?: undefined;
      };

/**
 * A site revision, as a preview URL resolves it.
 */
export interface DataFetcherSiteRevision {
    organizationId: string;
    siteId: string;
    siteRevisionId: string;
    /**
     * Spaces of the site, read at the site revision. Other spaces are read live. Until the site
     * structure is known, every space is read at the site revision.
     */
    spaceIds?: string[];
}

/**
 * Generic fetcher for GitBook data.
 * It is used between v1 and v2.
 */
export interface GitBookDataFetcher {
    /**
     * Get an API client for the current context.
     */
    api(): Promise<api.GitBookAPI>;

    /**
     * Create a data fetcher authenticated with a specific token.
     */
    withToken(input: { apiToken: string }): GitBookDataFetcher;

    /** Create a data fetcher that reads site content at a pinned site revision. */
    withSiteRevision(siteRevision: DataFetcherSiteRevision): GitBookDataFetcher;

    /**
     * Create a data fetcher that reads only these spaces at the site revision it previews, and
     * other spaces live.
     */
    withSiteRevisionSpaces(spaceIds: string[]): GitBookDataFetcher;

    /**
     * Get a user by its ID.
     */
    getUserById(userId: string): Promise<DataFetcherResponse<api.User>>;

    /**
     * Get a published content site by its organization ID and site ID.
     */
    getPublishedContentSite(params: {
        organizationId: string;
        siteId: string;
        siteShareKey: string | undefined;
    }): Promise<DataFetcherResponse<api.PublishedContentSite>>;

    /**
     * Get a space by its ID.
     */
    getSpace(params: {
        spaceId: string;
        shareKey: string | undefined;
    }): Promise<DataFetcherResponse<api.Space>>;

    /**
     * Get a change request by its space ID and change request ID.
     */
    getChangeRequest(params: {
        spaceId: string;
        changeRequestId: string;
    }): Promise<DataFetcherResponse<api.ChangeRequest>>;

    /**
     * Get a site change request by its number or public ID.
     */
    getSiteChangeRequest(params: {
        organizationId: string;
        siteId: string;
        changeRequestId: number | string;
    }): Promise<DataFetcherResponse<api.SiteChangeRequest>>;

    /**
     * Get the semantic changes for a change request.
     */
    getChangeRequestChanges(params: {
        spaceId: string;
        changeRequestId: string;
        limit?: number;
    }): Promise<DataFetcherResponse<api.RevisionSemanticChanges>>;

    /**
     * Get the revision by its space ID and revision ID.
     */
    getRevision(params: {
        spaceId: string;
        revisionId: string;
        metadata?: boolean;
    }): Promise<DataFetcherResponse<api.Revision>>;

    /**
     * Get the semantic changes for a revision.
     */
    getRevisionSemanticChanges(params: {
        spaceId: string;
        revisionId: string;
        limit?: number;
    }): Promise<DataFetcherResponse<api.RevisionSemanticChanges>>;

    /**
     * Get a revision page by its path.
     */
    getRevisionPageByPath(params: {
        spaceId: string;
        revisionId: string;
        path: string;
        metadata?: boolean;
        cachedMetadata?: boolean;
    }): Promise<DataFetcherResponse<api.RevisionPageDocument | api.RevisionPageGroup>>;

    /**
     * Get the markdown content of a page by its path.
     */
    getRevisionPageMarkdown(params: {
        spaceId: string;
        revisionId: string;
        pageId: string;
    }): Promise<DataFetcherResponse<string>>;

    /**
     * Get the document of a page by its path.
     */
    getRevisionPageDocument(params: {
        spaceId: string;
        revisionId: string;
        pageId: string;
    }): Promise<DataFetcherResponse<api.JSONDocument>>;

    /**
     * Get the document of a reusable content by its space ID and reusable content ID.
     */
    getRevisionReusableContentDocument(params: {
        spaceId: string;
        revisionId: string;
        reusableContentId: string;
    }): Promise<DataFetcherResponse<api.JSONDocument>>;

    /**
     * Get a document by its space ID and document ID.
     */
    getDocument(params: {
        spaceId: string;
        documentId: string;
    }): Promise<DataFetcherResponse<api.JSONDocument>>;

    /**
     * Get a computed document by its space ID and computed source.
     */
    getComputedDocument(params: {
        organizationId: string;
        spaceId: string;
        source: api.ComputedContentSource;
        seed: string;
    }): Promise<DataFetcherResponse<api.JSONDocument>>;

    /**
     * Get the OpenAPI spec version content by its organization ID, slug, and optional version.
     */
    getLatestOpenAPISpecVersionContent(params: {
        organizationId: string;
        slug: string;
        /** Version ID or `info.version` to read, or the live version when omitted. */
        version?: string;
    }): Promise<DataFetcherResponse<api.OpenAPISpecContent>>;

    /**
     * Get the generated page that describes an operation of an OpenAPI spec in a site.
     */
    getOpenAPIOperationPage(params: {
        organizationId: string;
        siteId: string;
        slug: string;
        /** Method and path of the operation (`GET/pets`), or its `operationId`. */
        operation: string;
        /** Space to look in first. */
        spaceId: string;
    }): Promise<DataFetcherResponse<{ ref: api.ContentRefPage | api.ContentRefAnchor }>>;

    /**
     * Get a site redirect by its source path.
     */
    getSiteRedirectBySource(params: {
        organizationId: string;
        siteId: string;
        siteShareKey: string | undefined;
        source: string;
    }): Promise<DataFetcherResponse<{ redirect: api.SiteRedirect | null; target: string }>>;

    /**
     * Get the icons that an organization added to its own set, by name.
     */
    getOrganizationIconSources(params: {
        organizationId: string;
    }): Promise<DataFetcherResponse<Record<string, InlineIconSource>>>;

    /**
     * Get an embed by its URL.
     */
    getEmbedByUrl(params: {
        url: string;
        spaceId: string;
    }): Promise<DataFetcherResponse<api.Embed>>;

    /**
     * Search content in a site.
     */
    searchSiteContent(params: {
        organizationId: string;
        siteId: string;
        query: string;
        searchId?: string;
        /** List every section of a page that matches the query and the first section of the top pages. */
        expandSections?: boolean;
        scope:
            | { mode: 'all' }
            | {
                  mode: 'current';
                  siteSpaceId: string;
                  /** Restrict the search to the current site space alone, or to the other site spaces in the scope. */
                  restrictTo?: 'currentSiteSpace' | 'otherSiteSpaces';
              }
            | { mode: 'specific'; siteSpaceIds: string[] };
        /** Cache bust to ensure the search results are fresh when the space is updated. */
        cacheBust?: string;
    }): Promise<DataFetcherResponse<(api.SearchSpaceResult | api.SearchRecordResult)[]>>;

    /**
     * Render an integration UI.
     */
    renderIntegrationUi(params: {
        integrationName: string;
        request: api.RenderIntegrationUI;
    }): Promise<DataFetcherResponse<api.ContentKitRenderOutput>>;

    /**
     * List revision page meta links.
     */
    listRevisionPageMetaLinks(params: {
        spaceId: string;
        revisionId: string;
        pageId: string;
    }): Promise<DataFetcherResponse<api.RevisionPageMetaLinks>>;
}
