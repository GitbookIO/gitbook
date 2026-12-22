import * as React from 'react';

import type {
    CustomizationThemedCodeTheme,
    DocumentBlockCode,
    SiteCustomizationSettings,
} from '@gitbook/api';

import type { BlockProps } from '../Block';
import { Blocks } from '../Blocks';
import { getCommentKeyProp, getCommentMarkerProps } from '../utils';
import { ClientCodeBlock } from './ClientCodeBlock';
import { ClientCodeBlockWithExpressionsLazy } from './ClientCodeBlockWithExpressionsLazy';
import { CodeBlockRenderer } from './CodeBlockRenderer';
import { highlight } from './highlight';
import { type RenderedInline, getInlines } from './highlight-tokens';
import { MERMAID_RUNTIME_PATH } from './mermaid-runtime-path';
import { MermaidCodeBlockLazy } from './MermaidCodeBlockLazy';
import { getAssetURL } from '@/lib/assets';
import { getAnnotationKind, getNodeFragmentByType } from '@/lib/document';

/**
 * Render a code block, can be client-side or server-side.
 */
export async function CodeBlock(
    props: BlockProps<DocumentBlockCode> & {
        themeKey?: keyof SiteCustomizationSettings['styling']['codeTheme'];
        themes?: CustomizationThemedCodeTheme;
        embedded?: boolean;
    }
) {
    const {
        block,
        document,
        style,
        isEstimatedOffscreen,
        context,
        themeKey = 'default',
        themes: providedThemes,
        embedded,
    } = props;
    const inlines = getInlines(block);
    const isMermaid = block.data.syntax?.toLowerCase() === 'mermaid';

    let hasInlineExpression = false;

    const richInlines: RenderedInline[] = inlines
        // Exclude inline expressions from rendered inline as they are rendered as code text once evaluated
        // and so need to be treated as plain code tokens.
        .filter((inline) => {
            if (inline.inline.type === 'expression') {
                hasInlineExpression = true;
                return false;
            }
            return true;
        })
        .map((inline, index) => {
            const body = (() => {
                const fragment = getNodeFragmentByType(inline.inline, 'annotation-body');
                if (!fragment) {
                    return null;
                }
                return (
                    // The app doesn't allow comments inside annotation bodies.
                    <div
                        key={index}
                        {...getCommentMarkerProps(context, 'data-comment-ignore')}
                        className="contents"
                    >
                        <Blocks
                            document={document}
                            ancestorBlocks={[]}
                            context={context}
                            nodes={fragment.nodes}
                            style="space-y-4"
                        />
                    </div>
                );
            })();

            return { inline, body, kind: getAnnotationKind(inline.inline) };
        });

    // Get code themes from customization
    const themes =
        providedThemes ??
        (context.contentContext && 'customization' in context.contentContext
            ? context.contentContext.customization.styling.codeTheme[themeKey]
            : undefined);

    if (!isMermaid && !isEstimatedOffscreen && !hasInlineExpression && !block.data.expandable) {
        // In v2, we render the code block server-side
        const theme = await highlight(block, richInlines, {
            themes: themes,
        });
        return (
            <CodeBlockRenderer
                block={block}
                style={style}
                theme={theme}
                isPrint={context.mode === 'print'}
                embedded={embedded}
                {...getCommentKeyProp(context, block.key)}
            />
        );
    }

    const variables = context.contentContext
        ? {
              space: context.contentContext?.revision.variables,
              page:
                  'page' in context.contentContext
                      ? context.contentContext.page.variables
                      : undefined,
          }
        : {};

    const clientProps = {
        block,
        style,
        inlines: richInlines,
        inlineExprVariables: variables,
        mode: context.mode,
        themes,
        staticAssetsURL: getAssetURL(''),
        embedded,
        ...getCommentKeyProp(context, block.key),
    };

    return (
        <React.Suspense fallback={null}>
            {isMermaid ? (
                <MermaidCodeBlockLazy
                    {...clientProps}
                    hasInlineExpression={hasInlineExpression}
                    mermaidRuntimeURL={getAssetURL(MERMAID_RUNTIME_PATH)}
                />
            ) : hasInlineExpression ? (
                <ClientCodeBlockWithExpressionsLazy {...clientProps} />
            ) : (
                <ClientCodeBlock {...clientProps} />
            )}
        </React.Suspense>
    );
}
