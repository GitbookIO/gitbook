import type { DocumentBlockIntegration, RenderIntegrationUI } from '@gitbook/api';
import { Icon } from '@gitbook/icons';
import { ContentKitOutput } from '@gitbook/react-contentkit';

import type { BlockProps } from '../Block';
import { getCommentAnchorProps, getCommentMarkerProps } from '../utils';
import { getWebframePageContext } from './adaptive';
import './contentkit.css';
import { contentKitServerContext } from './contentkit';
import {
    ContentKitWithClientContext,
    type WebframeLinkerData,
} from './ContentKitWithClientContext';
import { fetchSafeIntegrationUI } from './render';
import { renderIntegrationUi } from './server-actions';
import { getAllowedScopedWebframeHosts, getIntegrationFirstPartyDomains } from './webframe-origin';
import { GITBOOK_INTEGRATIONS_CONTENT_HOST, GITBOOK_INTEGRATIONS_HOST } from '@/lib/env';
import type { GitBookLinker } from '@/lib/links';
import { tcls } from '@/lib/tailwind';

export async function IntegrationBlock(props: BlockProps<DocumentBlockIntegration>) {
    const { block, context, style } = props;

    if (!context.contentContext) {
        throw new Error('Expected a content context to render an block');
    }

    if (!context.contentContext.space && !block.meta?.spaceId) {
        throw new Error('integration block requires a spaceId from the context or API');
    }

    const initialInput: RenderIntegrationUI = {
        componentId: block.data.block,
        props: block.data.props,
        action: block.data.action,
        context: {
            type: 'document',
            // When the block originates from a cross-space reusable content, the server adds a spaceId so the integration is
            // looked up in the correct source space.
            spaceId: block.meta?.spaceId ?? context.contentContext.space.id,
            editable: false,
            theme: 'light', // TODO: how to handle this without moving rendering to the client side?
        },
    };

    const dataFetcher = block.meta?.token
        ? context.contentContext.dataFetcher.withToken({ apiToken: block.meta.token })
        : context.contentContext.dataFetcher;

    const initialResponse = await fetchSafeIntegrationUI(
        {
            ...context.contentContext,
            dataFetcher,
        },
        {
            integrationName: block.data.integration,
            request: initialInput,
            allowFailedDependency: true,
        }
    );

    if (initialResponse.error) {
        if (initialResponse.error.code === 404) {
            return null;
        }

        return (
            <div
                // Integration output can render blocks with generated keys.
                {...getCommentAnchorProps(context, block.key)}
                {...getCommentMarkerProps(context, 'data-comment-block')}
                role="note"
                className={tcls(
                    'flex items-start gap-3 p-4 text-sm',
                    'rounded-corners:rounded-md circular-corners:rounded-xl',
                    'bg-warning border-warning text-neutral-strong',
                    style
                )}
            >
                <Icon
                    icon="circle-exclamation"
                    className="mt-0.5 size-4 shrink-0 text-warning-subtle contrast-more:text-warning"
                    aria-hidden="true"
                />
                <div className="wrap-anywhere min-w-0">
                    <p className="font-medium">
                        Could not load the {block.data.integration} integration
                    </p>
                    <p>
                        {initialResponse.error.code === 424
                            ? 'Ask an administrator to check its connection and settings.'
                            : initialResponse.error.message}
                    </p>
                </div>
            </div>
        );
    }
    const initialOutput = initialResponse.data;
    if (initialOutput.type === 'complete') {
        return null;
    }

    const canAccessVisitorClaims = initialOutput.canAccessVisitorClaims === true;
    const canAccessUrlQuery = initialOutput.canAccessUrlQuery === true;

    // The current page (path/id/title) is non-sensitive, so it is always exposed to webframes.
    const page = getWebframePageContext(context.contentContext);

    const contentKitProps = {
        renderContext: {
            integrationName: block.data.integration,
        },
        security: {
            firstPartyDomains: getIntegrationFirstPartyDomains({
                integrationName: block.data.integration,
                contentHost: GITBOOK_INTEGRATIONS_CONTENT_HOST,
                integrationsHost: GITBOOK_INTEGRATIONS_HOST,
            }),
        },
        initialInput,
        initialOutput,
        render: renderIntegrationUi,
    };

    const allowedScopedContentHosts = getAllowedScopedWebframeHosts({
        integrationName: block.data.integration,
        contentHost: GITBOOK_INTEGRATIONS_CONTENT_HOST,
        integrationsHost: GITBOOK_INTEGRATIONS_HOST,
        allowSharedHost: process.env.NODE_ENV !== 'production',
    });

    return (
        <div
            // Integration output can render blocks with generated keys.
            {...getCommentAnchorProps(context, block.key)}
            {...getCommentMarkerProps(context, 'data-comment-block')}
            className={tcls(style)}
        >
            <ContentKitWithClientContext
                {...contentKitProps}
                integrationName={block.data.integration}
                allowedScopedContentHosts={allowedScopedContentHosts}
                canAccessVisitorClaims={canAccessVisitorClaims}
                canAccessUrlQuery={canAccessUrlQuery}
                page={page}
                linkerData={getWebframeLinkerData(context.contentContext.linker)}
            >
                <ContentKitOutput output={initialOutput} context={contentKitServerContext} />
            </ContentKitWithClientContext>
        </div>
    );
}

/**
 * Extract the serializable data needed to rebuild the site linker on the client, so webframe
 * navigation resolves paths through the same (tested) linker as the rest of the app.
 */
function getWebframeLinkerData(linker: GitBookLinker): WebframeLinkerData {
    const data: WebframeLinkerData = {
        siteBasePath: linker.siteBasePath,
        spaceBasePath: linker.spaceBasePath,
    };

    // `host`/`protocol` are only used to build absolute URLs, which webframe navigation never does.
    // Carry them along when available so the rebuilt linker is complete (and avoids a dev warning).
    try {
        const url = new URL(linker.toAbsoluteURL('/'));
        data.host = url.host;
        data.protocol = url.protocol;
    } catch {
        // No usable host (e.g. tests): the linker still resolves in-site paths without it.
    }

    return data;
}
