'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDebounceCallback } from 'usehooks-ts';

import type { CustomizationThemedCodeTheme, DocumentBlockCode } from '@gitbook/api';

import type { BlockProps } from '../Block';
import type { InlineExpressionVariables } from '../InlineExpression/types';
import { CodeBlockRenderer } from './CodeBlockRenderer';
import type { HighlightTheme, RenderedInline } from './highlight-tokens';
import { plainHighlight } from './plain-highlight';
import { useInViewportListener } from '@/components/hooks/useInViewportListener';
import { useScrollListener } from '@/components/hooks/useScrollListener';
import { Button, ToggleChevron } from '@/components/primitives';
import { t, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

export type ClientBlockProps = Pick<BlockProps<DocumentBlockCode>, 'block' | 'style'> & {
    inlines: RenderedInline[];
    inlineExprVariables: InlineExpressionVariables;
    /** Only set for blocks with inline expressions, keeping `@gitbook/expr` out of the bundle. */
    evaluateInlineExpression?: (expression: string) => string;
    mode: BlockProps<DocumentBlockCode>['context']['mode'];
    themes?: CustomizationThemedCodeTheme;
    /** Base URL of `~gitbook/static`, where the Shiki assets are loaded from. */
    staticAssetsURL: string;
    embedded?: boolean;
    /** Node key for comments, set only where commenting is possible. */
    commentKey?: string;
};

export const CODE_BLOCK_DEFAULT_COLLAPSED_LINE_COUNT = 10;

/**
 * Render a code-block client-side by loading the highlighter asynchronously.
 * It allows us to defer some load to avoid blocking the rendering of the whole page with block highlighting.
 */
export function ClientCodeBlock(props: ClientBlockProps) {
    const {
        block,
        mode,
        style,
        inlines,
        evaluateInlineExpression,
        themes,
        staticAssetsURL,
        embedded,
        commentKey,
    } = props;
    const blockRef = useRef<HTMLDivElement>(null);
    const isInViewportRef = useRef(false);
    const [isInViewport, setIsInViewport] = useState(false);

    const plainTheme = useMemo(
        () => plainHighlight(block, inlines, { evaluateInlineExpression, themes }),
        [block, inlines, evaluateInlineExpression, themes]
    );
    const [highlighted, setHighlighted] = useState<{
        block: DocumentBlockCode;
        theme: HighlightTheme;
    } | null>(null);
    const [highlighting, setHighlighting] = useState(false);

    // Preload the highlighter when the block is mounted.
    useEffect(() => {
        import('./highlight-client').then(({ getClientHighlight }) =>
            getClientHighlight(staticAssetsURL).preloadHighlight(block, themes)
        );
    }, [block, themes, staticAssetsURL]);

    // When user scrolls, we need to wait for the scroll to finish before running the highlight
    const isScrollingRef = useRef(false);
    const onFinishScrolling = useDebounceCallback(() => {
        isScrollingRef.current = false;

        // If the block is in the viewport after the scroll, we need to run the highlight
        if (isInViewportRef.current) {
            setIsInViewport(true);
        }
    }, 100);
    useScrollListener(
        () => {
            isScrollingRef.current = true;
            onFinishScrolling();
        },
        useRef(typeof window !== 'undefined' ? window : null)
    );

    // Detect when the block is in viewport
    useInViewportListener(
        blockRef,
        (isInViewport, disconnect) => {
            isInViewportRef.current = isInViewport;
            if (isScrollingRef.current) {
                // If the user is scrolling, we don't want to run the highlight
                // because it will be run when the scroll is finished
                return;
            }

            if (isInViewport) {
                // Disconnect once in viewport
                disconnect();
                setIsInViewport(true);
            }
        },
        { rootMargin: '200px' }
    );

    // When the block is visible or updated, we need to re-run the highlight
    useEffect(() => {
        if (isInViewport) {
            // If the block is in viewport, we need to run the highlight
            let cancelled = false;

            if (typeof window !== 'undefined') {
                setHighlighting(true);
                import('./highlight-client').then(({ getClientHighlight }) => {
                    const { highlight } = getClientHighlight(staticAssetsURL);
                    highlight(block, inlines, { evaluateInlineExpression, themes }).then(
                        (theme) => {
                            if (cancelled) {
                                return;
                            }

                            setHighlighted({ block, theme });
                            setHighlighting(false);
                        }
                    );
                });
            }

            return () => {
                cancelled = true;
            };
        }

        // Otherwise if the block is not in viewport, we reset to the plain lines
        setHighlighted(null);
    }, [isInViewport, block, inlines, evaluateInlineExpression, themes, staticAssetsURL]);

    let activeTheme = plainTheme;
    if (highlighted && highlighted.block === block) {
        activeTheme = highlighted.theme;
    }

    const expandable = block.data.expandable;

    const numberOfLinesOfCode = activeTheme.lines.length;
    const collapsedLineCount =
        block.data.collapsedLineCount || CODE_BLOCK_DEFAULT_COLLAPSED_LINE_COUNT;
    const isExpandable = Boolean(
        expandable && mode !== 'print' && numberOfLinesOfCode > collapsedLineCount
    );

    const codeBlockBodyId = useId();

    const renderer = (
        <CodeBlockRenderer
            ref={blockRef}
            aria-busy={highlighting}
            block={block}
            style={style}
            theme={activeTheme}
            id={codeBlockBodyId}
            isPrint={mode === 'print'}
            embedded={embedded}
            commentKey={commentKey}
        />
    );

    return isExpandable ? (
        <CodeBlockExpandable
            theme={activeTheme}
            controls={codeBlockBodyId}
            collapsedLineCount={collapsedLineCount}
            style={style}
        >
            {renderer}
        </CodeBlockExpandable>
    ) : (
        renderer
    );
}

function CodeBlockExpandable(props: {
    children: React.ReactNode;
    theme: HighlightTheme;
    collapsedLineCount: number;
    controls?: string;
    style?: ClassValue;
}) {
    const { children, controls, theme, collapsedLineCount, style } = props;
    const [isExpanded, setIsExpanded] = useState(false);
    const language = useLanguage();
    return (
        <div
            className={tcls('group/codeblock-expandable relative', style)}
            data-follow-color-scheme="true"
            aria-expanded={isExpanded}
        >
            <div
                className={tcls(
                    !isExpanded
                        ? [
                              '[&_pre]:h-[calc(2rem+var(--line-count)*var(--line-height))] [&_pre]:overflow-y-hidden',
                              // Mask the code rather than the pre to keep its border, with stops on the visible lines.
                              '[&_code]:mask-b-from-[calc((var(--line-count)+1)*var(--line-height)*0.55)] [&_code]:mask-b-to-[calc((var(--line-count)+1)*var(--line-height))]',
                          ]
                        : ''
                )}
                style={
                    {
                        '--line-count': collapsedLineCount,
                        '--line-height': '1.25rem',
                    } as React.CSSProperties
                }
            >
                {children}
            </div>
            <div className="pointer-events-none absolute bottom-2 flex w-full justify-center">
                <Button
                    icon={<ToggleChevron open={isExpanded} />}
                    size="xsmall"
                    variant="secondary"
                    type="button"
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="z-1 bg-tint! pointer-events-auto my-2 text-sm text-primary opacity-0 focus:opacity-11 group-hover/codeblock-expandable:opacity-11"
                    aria-expanded={isExpanded}
                    aria-controls={controls}
                >
                    {isExpanded
                        ? t(language, 'code_block_expanded')
                        : t(language, 'code_block_collapsed', theme.lines.length)}
                </Button>
            </div>
        </div>
    );
}
