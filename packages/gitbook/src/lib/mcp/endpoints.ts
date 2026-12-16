import { CustomizationPageActionType, SiteVisibility } from '@gitbook/api';

import type { GitBookSiteContext } from '@/lib/context';

/**
 * Whether the site serves its MCP endpoint.
 */
export function isSiteMcpEnabled(context: Pick<GitBookSiteContext, 'customization'>): boolean {
    return context.customization.mcp?.enabled === true;
}

/**
 * Whether the site advertises its MCP server to visitors: the endpoint is served and the
 * "Connect with MCP server" page action is enabled for this visitor.
 */
export function isMcpPageActionEnabled(
    context: Pick<GitBookSiteContext, 'customization'>
): boolean {
    return (
        isSiteMcpEnabled(context) &&
        context.customization.pageActions.items.includes(CustomizationPageActionType.Mcp)
    );
}

export function isMcpConnectButtonEnabled(
    context: Pick<GitBookSiteContext, 'customization'>
): boolean {
    return (
        isSiteMcpEnabled(context) &&
        // @ts-expect-error -- `connectButton` isn't in the pinned @gitbook/api yet; remove when bumping it.
        context.customization.mcp?.connectButton === true
    );
}

// Logged-in visitors of adaptive sites get the endpoint that returns the content they can access.
export function getVisitorMcpURL(context: GitBookSiteContext): string {
    const useAuthenticatedEndpoint = hasAdaptiveMcpEndpoint(context) && context.isLoggedInVisitor;
    const endpoint = useAuthenticatedEndpoint ? '~gitbook/mcp/auth' : '~gitbook/mcp';
    return context.linker.toAbsoluteURL(context.linker.toPathInSite(endpoint));
}

/**
 * Absolute URL of the site's public MCP endpoint.
 */
export function getSiteMcpEndpoint(context: GitBookSiteContext): string {
    return context.linker.toAbsoluteURL(context.linker.toPathInSite('~gitbook/mcp'));
}

/**
 * Whether `~gitbook/mcp` endpoint requires auth for the site (i.e VA site).
 */
export function mcpEndpointRequiresAuth(context: GitBookSiteContext): boolean {
    return context.site.visibility === SiteVisibility.VisitorAuth;
}

/**
 * Whether the site exposes `~gitbook/mcp/auth`, the endpoint a visitor authenticates against to
 * read adaptive content.
 */
export function hasAdaptiveMcpEndpoint(context: GitBookSiteContext): boolean {
    return Boolean(
        !mcpEndpointRequiresAuth(context) &&
        context.site.adaptiveContent?.enabled &&
        context.site.urls.login
    );
}
