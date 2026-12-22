import assertNever from 'assert-never';
import { forbidden, notFound, unauthorized } from 'next/navigation';
import { assert } from 'ts-essentials';

import type {
    ChangeRequest,
    CustomizationDefaultThemeMode,
    Revision,
    RevisionPageDocument,
    Site,
    SiteChangeRequest,
    SiteCustomizationSettings,
    SiteExternalLink,
    SiteIntegrationScript,
    SiteSection,
    SiteSectionGroup,
    SiteSpace,
    SiteStructure,
    Space,
    TranslationLanguage,
} from '@gitbook/api';

import { GITBOOK_API_PUBLIC_URL, GITBOOK_URL } from './env';
import { type ImageResizer, createImageResizer } from './images';
import {
    type GitBookLinker,
    type SiteLinkerInput,
    createSiteLinker,
    linkerForPublishedURL,
} from './links';
import { isPublishedPreviewAllowed } from './preview';
import { isEntityId } from './utils';
import type { AskVisitorAgent } from '@/lib/ask-visitor';
import {
    type GitBookDataFetcher,
    type PublishedSiteContent,
    createDataFetcher,
    getDataOrNull,
    throwIfDataError,
} from '@/lib/data';
import { getLogger } from '@/lib/logger';
import type { DirectSearchProps } from '@/lib/search-results';
import {
    findSiteSpaceBy,
    getFallbackSiteSpacePath,
    getLinkerForSiteSpace,
    getLocalizedTitle,
    getSiteStructureSections,
    listAllSiteSpaces,
} from '@/lib/sites';
import { type SiteRegions, getCountryPickerRegions } from '@/lib/visitor-country';

/**
 * Data about the site URL. Provided by the middleware.
 * These data are stable between pages in the same site space.
 */
export type SiteURLData = Pick<
    PublishedSiteContent,
    | 'organization'
    | 'apiToken'
    | 'site'
    | 'siteSpace'
    | 'siteChangeRequest'
    | 'space'
    | 'shareKey'
    | 'siteSection'
    | 'siteBasePath'
    | 'basePath'
    | 'contextId'
    | 'preview'
> & {
    /**
     * Identifier used for image resizing.
     */
    imagesContextId: string;

    /**
     * The preview selected by the URL: a space revision, a space change request, a pinned site
     * revision, or a numbered site change request.
     */
    revision?: string;
    changeRequest?: string;
    siteRevision?: string;

    /**
     * Whether this request is a fallback rendering.
     * We use this when switching variant as we don't know if the page exists in the other variant.
     * By knowing it's a fallback, we can redirect to the space base path instead of returning a 404.
     */
    isFallback?: boolean;

    /**
     * Whether search indexation is blocked for this deployment.
     * Computed in middleware from GITBOOK_BLOCK_SEARCH_INDEXATION env var and x-gitbook-search-indexation header.
     */
    noIndexSearch?: boolean;

    /**
     * Whether the request included a visitor token.
     */
    isLoggedInVisitor?: boolean;

    /**
     * Whether to display agent instructions in the markdown output.
     * When false, agent-facing footers (e.g. "Agent Instructions") are omitted.
     * Defaults to true when undefined.
     */
    displayAgentInstructions?: boolean;

    /**
     * Theme forced via `?theme=` for the docs embed only. Passed through the route context (rather
     * than a request header) so the embed routes can honor it while staying statically rendered.
     * Should never be set for the main site. RND-11571.
     */
    embedTheme?: CustomizationDefaultThemeMode;

    /**
     * Whether the request comes from a detected AI agent. Used to serve an indexable
     * `X-Robots-Tag` on markdown pages. Only set for markdown routes, to avoid splitting
     * the static cache of the other routes.
     */
    isAiAgent?: boolean;

    /**
     * Headers of the visitor asking through `?ask=`, forwarded to the API to classify the asker.
     * Only set for the ask route, which is static and can't read the request headers.
     */
    askVisitorAgent?: AskVisitorAgent;
};

/**
 * Generic context when rendering content.
 */
export type GitBookBaseContext = {
    /**
     * Data fetcher to fetch data from GitBook.
     */
    dataFetcher: GitBookDataFetcher;

    /**
     * Linker to generate links in the current space.
     */
    linker: GitBookLinker;

    /**
     * Linker of the site the request is served on. Content from another site swaps `linker` for
     * one of that site, while some URLs, like those of files, must stay on this one.
     */
    siteLinker: GitBookLinker;

    /**
     * Image resizer to resize images.
     */
    imageResizer?: ImageResizer;

    /**
     * Translation language of the space, if set.
     * Format dates and numbers with `getContentLocale`, which falls back to the site language.
     */
    locale?: TranslationLanguage;

    /**
     * Target for the browser to query the site search API directly with a search pass.
     */
    directSearch?: Omit<DirectSearchProps, 'spaces' | 'passURL' | 'proxyURL'>;

    /** The site change request selected by the URL, with its current saved revision. */
    siteChangeRequest?: SiteChangeRequest;
};

/**
 * Any context when rendering content.
 */
export type GitBookAnyContext = GitBookSpaceContext | GitBookSiteContext | GitBookPageContext;

/**
 * Context when rendering a space content.
 */
export type GitBookSpaceContext = GitBookBaseContext & {
    organizationId: string;

    space: Space;
    changeRequest: ChangeRequest | null;

    /** Revision of the space. */
    revision: Revision;

    /**
     * Identifier of the revision to read from the API. Could be different than `revision.id`,
     * which can be the ID of a computed revision that the API refuses.
     */
    revisionId: string;

    /** Share key of the space. */
    shareKey: string | undefined;
};

export type SiteStructureNode = SiteSection | SiteSectionGroup | SiteExternalLink;

export type SiteSections = {
    list: SiteStructureNode[];
    current: SiteSection;
};

/**
 * Context when rendering a site.
 */
export type GitBookSiteContext = GitBookSpaceContext & {
    site: Site;

    /** Current site space. */
    siteSpace: SiteSpace;

    /** All site spaces in the current section / or entire site */
    siteSpaces: SiteSpace[];

    /** Site spaces that are not hidden (visible to visitors). */
    visibleSiteSpaces: SiteSpace[];

    /** Sections of the site. */
    sections: null | SiteSections;

    /** Sections filtered to visible site spaces only. */
    visibleSections: null | SiteSections;

    /** Customizations of the site. */
    customization: SiteCustomizationSettings;

    /** Structure of the site. */
    structure: SiteStructure;

    /** Scripts to load for the site. */
    scripts: SiteIntegrationScript[];

    /** Context ID used by adaptive content. It represents an unique identifier for the authentication context */
    contextId?: string;

    /** Regions grouping the country picker, or null when the site doesn't show it. */
    countryPicker: SiteRegions | null;

    /** Whether this request is a fallback rendering. */
    isFallback: boolean;

    /** Whether search indexation is blocked for this deployment. */
    noIndexSearch: boolean;

    /** Site revision the URL previews. Content is read as it pins it. */
    siteRevision?: string;

    /** Whether the request included a visitor token. */
    isLoggedInVisitor: boolean;

    /** Whether the site is rendered from a preview URL. */
    preview: boolean;

    /** Whether to display agent instructions in the markdown output. Defaults to true when undefined. */
    displayAgentInstructions?: boolean;

    /** Whether the request comes from a detected AI agent. Only set for markdown routes. */
    isAiAgent?: boolean;
};

/**
 * Context when rendering a page.
 */
export type GitBookPageContext = (GitBookSpaceContext | GitBookSiteContext) & {
    page: RevisionPageDocument;
};

/**
 * Get the base context for a request on a site.
 */
export function getBaseContext(input: {
    siteURL: URL | string;
    siteURLData: SiteURLData;
    urlMode: 'url' | 'url-host';
}) {
    const { urlMode, siteURLData } = input;
    const siteURL = typeof input.siteURL === 'string' ? new URL(input.siteURL) : input.siteURL;

    if (typeof siteURLData.apiToken !== 'string' || !siteURLData.apiToken) {
        throw new Error('Missing site API token');
    }

    const dataFetcher = createDataFetcher({
        apiToken: siteURLData.apiToken,
        siteRevision: siteURLData.siteRevision
            ? {
                  organizationId: siteURLData.organization,
                  siteId: siteURLData.site,
                  siteRevisionId: siteURLData.siteRevision,
              }
            : undefined,
    });

    const linkerInput: SiteLinkerInput = {
        urlMode,
        siteHost: siteURL.host,
        siteBasePath: siteURLData.siteBasePath,
        spaceBasePath: siteURLData.basePath,
        gitbookURL: GITBOOK_URL || undefined,
    };
    const linker = createSiteLinker(linkerInput);

    const imageResizer = createImageResizer({
        imagesContextId: siteURLData.imagesContextId,
        // To ensure image resizing work for proxied sites,
        // we serve images from the root of the site.
        linker: linker,
    });

    const directSearch: GitBookBaseContext['directSearch'] =
        !siteURLData.revision &&
        !siteURLData.changeRequest &&
        !siteURLData.siteChangeRequest &&
        !siteURLData.preview
            ? {
                  apiURL: GITBOOK_API_PUBLIC_URL,
                  organizationId: siteURLData.organization,
                  siteId: siteURLData.site,
                  linker: linkerInput,
              }
            : undefined;

    return {
        dataFetcher,
        linker,
        siteLinker: linker,
        imageResizer,
        directSearch,
    };
}

/**
 * Fetch the context of a site using the resolution of a URL
 */
export async function fetchSiteContextByURLLookup(
    baseContext: GitBookBaseContext,
    data: SiteURLData
): Promise<GitBookSiteContext> {
    return fetchSiteContextByIds(baseContext, {
        organization: data.organization,
        site: data.site,
        siteSection: data.siteSection,
        siteSpace: data.siteSpace,
        space: data.space,
        shareKey: data.shareKey,
        changeRequest: data.changeRequest,
        revision: data.revision,
        contextId: data.contextId,
        isFallback: data.isFallback ?? false,
        noIndexSearch: data.noIndexSearch ?? false,
        siteRevision: data.siteRevision,
        siteChangeRequest: data.siteChangeRequest,
        isLoggedInVisitor: data.isLoggedInVisitor ?? false,
        preview: data.preview ?? false,
        displayAgentInstructions: data.displayAgentInstructions,
        isAiAgent: data.isAiAgent,
    });
}

/**
 * Fetch a site context by IDs.
 */
export async function fetchSiteContextByIds(
    baseContext: GitBookBaseContext,
    ids: {
        organization: string;
        site: string;
        siteSection: string | undefined;
        siteSpace: string | undefined;
        space: string;
        shareKey: string | undefined;
        changeRequest: string | undefined;
        revision: string | undefined;
        contextId?: string;
        isFallback: boolean;
        noIndexSearch: boolean;
        siteRevision?: string;
        siteChangeRequest?: number | string;
        isLoggedInVisitor: boolean;
        preview: boolean;
        displayAgentInstructions?: boolean;
        isAiAgent?: boolean;
    }
): Promise<GitBookSiteContext> {
    const { dataFetcher } = baseContext;

    const [publishedSite, spaceContext] = await Promise.all([
        throwIfDataError(
            dataFetcher.getPublishedContentSite({
                organizationId: ids.organization,
                siteId: ids.site,
                siteShareKey: ids.shareKey,
            })
        ),
        fetchSpaceContextByIds(baseContext, {
            ...ids,
            siteChangeRequest: ids.siteChangeRequest
                ? {
                      organizationId: ids.organization,
                      siteId: ids.site,
                      changeRequestId: ids.siteChangeRequest,
                  }
                : undefined,
        }),
    ]);
    const { site: orgSite, structure: siteStructure, customizations, scripts } = publishedSite;

    const { publicChangeRequestPreviews } = orgSite as Site & {
        publicChangeRequestPreviews?: boolean;
    };
    if (
        !isPublishedPreviewAllowed({
            publicChangeRequestPreviews,
            preview: ids.preview,
            changeRequest: ids.changeRequest,
            siteChangeRequest: ids.siteChangeRequest,
            revision: ids.revision,
        })
    ) {
        getLogger().info('Refused disabled published preview', {
            site: ids.site,
            selector: ids.changeRequest || ids.siteChangeRequest ? 'change-request' : 'revision',
        });
        notFound();
    }

    const sections = ids.siteSection
        ? parseSiteSectionsAndGroups(siteStructure, ids.siteSection)
        : null;
    const visibleSections = ids.siteSection
        ? parseVisibleSiteSectionsAndGroups(siteStructure, ids.siteSection)
        : null;

    // Parse the current siteSpace and siteSpaces based on the site structure type.
    const {
        siteSpaces,
        siteSpace,
        visibleSiteSpaces,
    }: { siteSpaces: SiteSpace[]; siteSpace: SiteSpace; visibleSiteSpaces: SiteSpace[] } = (() => {
        if (siteStructure.type === 'siteSpaces') {
            const siteSpaces = siteStructure.structure;
            const siteSpace = siteSpaces.find((siteSpace) => siteSpace.id === ids.siteSpace);

            if (!siteSpace) {
                throw new Error(
                    `Site space "${ids.siteSpace}" not found in structure type="siteSpaces"`
                );
            }

            return { siteSpaces, siteSpace, visibleSiteSpaces: filterHiddenSiteSpaces(siteSpaces) };
        }

        if (siteStructure.type === 'sections') {
            assert(
                sections,
                `cannot find site space "${ids.siteSpace}" because parsed sections are missing siteStructure.type="sections" siteSection="${ids.siteSection}"`
            );

            const currentSection = sections.current;
            const siteSpaces = currentSection.siteSpaces;
            const siteSpace = currentSection.siteSpaces.find(
                (siteSpace) => siteSpace.id === ids.siteSpace
            );

            if (!siteSpace) {
                throw new Error(
                    `Site space "${ids.siteSpace}" not found in structure type="sections" currentSection="${currentSection.id}"`
                );
            }

            return {
                siteSpaces,
                siteSpace,
                visibleSiteSpaces: filterHiddenSiteSpaces(siteSpaces),
            };
        }

        // @ts-expect-error
        assertNever(siteStructure, `cannot handle site structure of type ${siteStructure.type}`);
    })();

    const customization = (() => {
        if (ids.siteSpace) {
            const siteSpaceSettings = customizations.siteSpaces[ids.siteSpace];
            if (siteSpaceSettings) {
                return siteSpaceSettings;
            }

            const logger = getLogger().subLogger('fetchSiteContextByIds', {});
            // We got the pointer from an API and customizations from another.
            // It's possible that the two are unsynced leading to not found customizations for the space.
            // It's better to fallback on customization of the site that displaying an error.
            logger.warn('Customization not found for site space', ids.siteSpace);
        }

        return customizations.site;
    })();

    // override the title with the customization title
    // TODO: remove this hack once we have a proper way to handle site customizations
    const site = {
        ...orgSite,
        ...(customizations.site?.title
            ? {
                  title: getLocalizedTitle(
                      {
                          title: customizations.site.title,
                          localizedTitle: customizations.site.localizedTitle,
                      },
                      siteSpace.space.language
                  ),
              }
            : {}),
    };

    const siteLinker = site.urls.published
        ? linkerForPublishedURL(spaceContext.linker, site.urls.published)
        : spaceContext.linker;

    return {
        ...spaceContext,
        // Only the site's own spaces are read at the site revision it previews.
        dataFetcher:
            ids.siteRevision || spaceContext.siteChangeRequest
                ? spaceContext.dataFetcher.withSiteRevisionSpaces(
                      listAllSiteSpaces(siteStructure).map((entry) => entry.space.id)
                  )
                : spaceContext.dataFetcher,
        locale: siteSpace.space.language ?? spaceContext.locale,
        linker: getLinkerForSiteSpace(siteLinker, siteSpace, spaceContext.revision.pages),
        organizationId: ids.organization,
        site,
        siteSpaces,
        visibleSiteSpaces,
        siteSpace,
        customization,
        structure: siteStructure,
        sections,
        visibleSections,
        scripts,
        contextId: ids.contextId,
        countryPicker: getCountryPickerRegions(publishedSite),
        isFallback: ids.isFallback,
        noIndexSearch: ids.noIndexSearch,
        siteRevision: ids.siteRevision,
        isLoggedInVisitor: ids.isLoggedInVisitor,
        preview: ids.preview,
        displayAgentInstructions: ids.displayAgentInstructions,
        isAiAgent: ids.isAiAgent,
    };
}

/**
 * Create a site context scoped to a specific site space.
 * This keeps the site structure from the current context while resolving content
 * against the target space revision.
 */
export async function fetchSiteContextForSiteSpace(
    baseContext: GitBookSiteContext,
    siteSpace: SiteSpace
): Promise<GitBookSiteContext> {
    const found = findSiteSpaceBy(baseContext.structure, (entry) => entry.id === siteSpace.id);

    if (!found) {
        throw new Error(`Site space "${siteSpace.id}" not found in site structure`);
    }

    // Omit revision so fetchSpaceContextByIds uses the space's live revision rather than the site-cached one.
    const spaceContext = await fetchSpaceContextByIds(baseContext, {
        space: siteSpace.space.id,
        shareKey: baseContext.shareKey,
        changeRequest: undefined,
        revision: undefined,
    });

    const siteSpaces =
        baseContext.structure.type === 'siteSpaces'
            ? baseContext.structure.structure
            : (found.siteSection?.siteSpaces ?? baseContext.siteSpaces);

    const spaceBasePath = getFallbackSiteSpacePath(baseContext, siteSpace);
    const siteSpaceLinker = baseContext.linker.withOtherSiteSpace({ spaceBasePath });

    return {
        ...baseContext,
        ...spaceContext,
        locale: siteSpace.space.language ?? spaceContext.locale,
        linker: getLinkerForSiteSpace(siteSpaceLinker, siteSpace, spaceContext.revision.pages),
        // Files open under the path of their site space, where the visitor's access is checked.
        siteLinker: baseContext.siteLinker.withOtherSiteSpace({ spaceBasePath }),
        siteSpace,
        siteSpaces,
        visibleSiteSpaces: filterHiddenSiteSpaces(siteSpaces),
        sections:
            baseContext.sections && found.siteSection
                ? { ...baseContext.sections, current: found.siteSection }
                : baseContext.sections,
        visibleSections:
            baseContext.visibleSections && found.siteSection
                ? { ...baseContext.visibleSections, current: found.siteSection }
                : baseContext.visibleSections,
    };
}

/**
 * Fetch a space context by IDs.
 */
export async function fetchSpaceContextByIds(
    baseContext: GitBookBaseContext,
    ids: {
        space: string;
        shareKey: string | undefined;
        changeRequest: string | undefined;
        revision: string | undefined;
        revisionMetadata?: boolean;
        siteChangeRequest?: Parameters<GitBookDataFetcher['getSiteChangeRequest']>[0];
    }
): Promise<GitBookSpaceContext> {
    if (ids.changeRequest && !isEntityId(ids.changeRequest)) {
        notFound();
    }
    if (ids.revision && !isEntityId(ids.revision)) {
        notFound();
    }

    const context = ids.siteChangeRequest
        ? await fetchSiteChangeRequestContext(baseContext, ids.siteChangeRequest)
        : baseContext;
    const { dataFetcher } = context;

    const [space, changeRequest] = await Promise.all([
        throwIfDataError(
            dataFetcher.getSpace({
                spaceId: ids.space,
                shareKey: ids.shareKey,
            })
        ),
        ids.changeRequest
            ? getDataOrNull(
                  dataFetcher.getChangeRequest({
                      spaceId: ids.space,
                      changeRequestId: ids.changeRequest,
                  }),
                  // A missing preview can be denied before its existence is checked.
                  [403, 404]
              )
            : null,
    ]);

    if (ids.changeRequest && !changeRequest) {
        notFound();
    }

    // A site-change-request fetcher reads the space revision from the selected site revision.
    const revisionId = ids.revision ?? changeRequest?.revision ?? space.revision;

    const revision = await getDataOrNull(
        dataFetcher.getRevision({
            spaceId: ids.space,
            revisionId,
            ...(ids.revisionMetadata ? { metadata: true } : {}),
        }),

        // When trying to render a revision with an invalid / non-existing ID,
        // we should handle gracefully the 404 and throw notFound.
        ids.revision ? [404] : undefined
    );
    if (!revision) {
        notFound();
    }

    const sourceRevisionId = revision.type === 'computed' ? revision.sourceRevision : revision.id;
    return {
        ...context,
        organizationId: space.organization,
        locale: space.language,
        space,
        revision,
        revisionId: context.siteChangeRequest ? sourceRevisionId : revisionId,
        changeRequest,
        shareKey: ids.shareKey,
    };
}

/**
 * Check if the context is the root one for a site.
 * Meaning we are on the default section / space.
 */
export function checkIsRootSiteContext(context: GitBookSiteContext): boolean {
    const { structure } = context;
    switch (structure.type) {
        case 'sections': {
            return getSiteStructureSections(structure, { ignoreGroups: true }).some(
                (structure) =>
                    structure.default &&
                    structure.id === context.sections?.current.id &&
                    structure.siteSpaces.some(
                        (siteSpace) => siteSpace.default && siteSpace.id === context.siteSpace.id
                    )
            );
        }
        case 'siteSpaces': {
            return structure.structure.some(
                (siteSpace) => siteSpace.default && siteSpace.id === context.siteSpace.id
            );
        }
    }
}

/** Filter sections with hidden spaces while preserving external navigation links. */
export function filterSectionsAndGroupsWithHiddenSiteSpaces(
    sectionsOrGroups: SiteStructureNode[]
): SiteStructureNode[] {
    return sectionsOrGroups
        .map((entry) => {
            switch (entry.object) {
                case 'site-section':
                    return sectionHasOnlyHiddenSiteSpaces(entry) ? null : entry;
                case 'site-external-link':
                    return entry;
                case 'site-section-group': {
                    const visibleChildren = filterSectionsAndGroupsWithHiddenSiteSpaces(
                        entry.children
                    );

                    if (visibleChildren.length === 0) {
                        return null;
                    }

                    return {
                        ...entry,
                        children: visibleChildren,
                    };
                }
                default:
                    return assertNever(entry, 'Unknown site structure node object type');
            }
        })
        .filter((entry): entry is SiteStructureNode => Boolean(entry));
}

async function fetchSiteChangeRequestContext(
    baseContext: GitBookBaseContext,
    selector: Parameters<GitBookDataFetcher['getSiteChangeRequest']>[0]
): Promise<GitBookBaseContext> {
    const { dataFetcher } = baseContext;
    const response = await dataFetcher.getSiteChangeRequest(selector);
    if (response.error?.code === 401) {
        unauthorized();
    }
    if (response.error?.code === 403) {
        forbidden();
    }
    const siteChangeRequest = getDataOrNull(response);
    if (!siteChangeRequest?.siteRevision) {
        notFound();
    }

    return {
        ...baseContext,
        siteChangeRequest,
        dataFetcher: dataFetcher.withSiteRevision({
            organizationId: selector.organizationId,
            siteId: selector.siteId,
            siteRevisionId: siteChangeRequest.siteRevision,
        }),
    };
}

/**
 * Filter out hidden site spaces from a list of site spaces.
 */
function filterHiddenSiteSpaces(siteSpaces: SiteSpace[]): SiteSpace[] {
    return siteSpaces.filter((siteSpace) => !siteSpace.hidden);
}

function parseSiteSectionsAndGroups(structure: SiteStructure, siteSectionId: string) {
    const sectionsAndGroups = getSiteStructureSections(structure);
    const section = parseCurrentSection(structure, siteSectionId);
    assert(section, `couldn't find section "${siteSectionId}" in site structure`);
    return { list: sectionsAndGroups, current: section } satisfies SiteSections;
}

function parseVisibleSiteSectionsAndGroups(structure: SiteStructure, siteSectionId: string) {
    const { list: sectionsAndGroups, current: section } = parseSiteSectionsAndGroups(
        structure,
        siteSectionId
    );
    const visibleSectionsAndGroups = filterSectionsAndGroupsWithHiddenSiteSpaces(sectionsAndGroups);
    return { list: visibleSectionsAndGroups, current: section } satisfies SiteSections;
}

function parseCurrentSection(structure: SiteStructure, siteSectionId: string) {
    const sections = getSiteStructureSections(structure, { ignoreGroups: true });
    return sections.find((section) => section.id === siteSectionId);
}

function sectionHasOnlyHiddenSiteSpaces(section: SiteSection) {
    return section.siteSpaces.every((siteSpace) => siteSpace.hidden);
}
