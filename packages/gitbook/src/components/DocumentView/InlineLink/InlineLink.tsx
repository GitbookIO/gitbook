import { type ContentRef, type DocumentInlineLink, SiteInsightsLinkPosition } from '@gitbook/api';
import { Icon } from '@gitbook/icons';

import { StyledLink } from '../../primitives';
import { isExternalLink } from '../../utils/link';
import type { InlineProps } from '../Inline';
import { Inlines } from '../Inlines';
import { NotFoundRefHoverCard } from '../NotFoundRefHoverCard';
import { InlineLinkTooltip } from './InlineLinkTooltip';
import { getSpaceLanguage, tString } from '@/intl/server';
import { type TranslationLanguage, defaultLanguage } from '@/intl/translations';
import {
    type ResolvedContentRef,
    resolveContentRefFallback,
    resolveContentRefInDocument,
} from '@/lib/references';

export async function InlineLink(props: InlineProps<DocumentInlineLink>) {
    const { document, inline, context, ancestorInlines } = props;

    const resolved = context.contentContext
        ? await resolveContentRefInDocument(document, inline.data.ref, context.contentContext, {
              // We don't want to resolve the anchor text here, as it can be very expensive and will block rendering if there is a lot of anchors link.
              resolveAnchorText: false,
          })
        : null;

    const { contentContext } = context;

    const inlinesElement = (
        <Inlines
            context={context}
            document={document}
            nodes={inline.nodes}
            ancestorInlines={[...ancestorInlines, inline]}
        />
    );

    if (!resolved) {
        const fallback = resolveContentRefFallback(inline.data.ref);
        return (
            <NotFoundRefHoverCard context={context}>
                {fallback ? (
                    <InlineLinkAnchor
                        href={fallback.href}
                        contentRef={inline.data.ref}
                        target={inline.data.target}
                        isExternal
                    >
                        {inlinesElement}
                    </InlineLinkAnchor>
                ) : (
                    <span className="cursor-not-allowed underline">{inlinesElement}</span>
                )}
            </NotFoundRefHoverCard>
        );
    }
    const anchorElement = (
        <InlineLinkAnchor
            href={resolved.href}
            contentRef={resolved.resolvedRef ?? inline.data.ref}
            target={inline.data.target}
            // Anchors (`#section`) and relative URLs (`./faq`) stay on the site.
            isExternal={
                (resolved.resolvedRef ?? inline.data.ref).kind === 'url' &&
                isExternalLink(resolved.href)
            }
        >
            {inlinesElement}
        </InlineLinkAnchor>
    );

    if (context.withLinkPreviews) {
        const language = contentContext ? await getSpaceLanguage(contentContext) : defaultLanguage;

        return (
            <InlineLinkTooltipWrapper inline={inline} language={language} resolved={resolved}>
                {anchorElement}
            </InlineLinkTooltipWrapper>
        );
    }

    return anchorElement;
}

function InlineLinkAnchor(props: {
    href: string;
    contentRef: ContentRef;
    target: DocumentInlineLink['data']['target'];
    isExternal?: boolean;
    children: React.ReactNode;
}) {
    const { href, isExternal, contentRef, target, children } = props;
    const isMailto = href.startsWith('mailto:');
    return (
        <StyledLink
            href={href}
            target={target ? `_${target}` : undefined}
            insights={{
                type: 'link_click',
                link: {
                    target: contentRef,
                    position: SiteInsightsLinkPosition.Content,
                },
            }}
        >
            {children}
            {isMailto ? (
                <Icon
                    icon="envelope"
                    className="ml-1 inline size-3 links-accent:text-tint-subtle"
                />
            ) : isExternal ? (
                <Icon
                    icon="arrow-up-right"
                    className="ml-0.5 inline size-3 links-accent:text-tint-subtle"
                />
            ) : null}
        </StyledLink>
    );
}

/**
 * An SSR component that renders a link with a tooltip.
 * Essentially it pulls the minimum amount of props from the context to render the tooltip.
 */
function InlineLinkTooltipWrapper(props: {
    inline: DocumentInlineLink;
    children: React.ReactNode;
    resolved: ResolvedContentRef;
    language: TranslationLanguage;
}) {
    const { inline, language, resolved, children } = props;

    let breadcrumbs = resolved.ancestors ?? [];
    const isMailto = resolved.href.startsWith('mailto:');
    const isExternal = (resolved.resolvedRef ?? inline.data.ref).kind === 'url';
    const isSamePage = inline.data.ref.kind === 'anchor' && inline.data.ref.page === undefined;

    if (isMailto) {
        resolved.text = resolved.text.split('mailto:')[1] ?? resolved.text;
        breadcrumbs = [
            {
                label: tString(language, 'link_tooltip_email'),
            },
        ];
    } else if (isExternal) {
        breadcrumbs = [
            {
                label: tString(language, 'link_tooltip_external_link'),
            },
        ];
    } else if (isSamePage) {
        breadcrumbs = [
            {
                label: tString(language, 'link_tooltip_page_anchor'),
                icon: <Icon icon="arrow-down-short-wide" className="size-3" />,
            },
        ];
        resolved.subText = undefined;
    }

    return (
        <InlineLinkTooltip
            breadcrumbs={breadcrumbs}
            isExternal={isExternal}
            target={{
                text: resolved.text,
                subText: resolved.subText,
                icon: resolved.icon,
            }}
        >
            {children}
        </InlineLinkTooltip>
    );
}
