import type { JSONDocument } from '@gitbook/api';

import { CONTENT_STYLE } from '../layout';
import { BlockSkeleton } from './Block';
import { Blocks } from './Blocks';
import type { GitBookAnyContext } from '@/lib/context';
import type { ClassValue } from '@/lib/tailwind';

export interface DocumentContext {
    /**
     * Mode to render the document in.
     * This can be used to render the document in a different mode, such as "default" or "print".
     */
    mode: 'default' | 'print';

    /**
     * Space content being rendered.
     * If null, content refs cannot be resolved.
     */
    contentContext?: GitBookAnyContext;

    /**
     * Transform an ID to be added to the DOM.
     */
    getId?: (id: string) => string;

    /**
     * True if the blocks should be wrapped in suspense boundary for isolated loading skeletons.
     * @default true
     */
    wrapBlocksInSuspense?: boolean;

    /**
     * True if link previews should be rendered.
     * This is used to limit the number of link previews rendered in a document.
     * If false, no link previews will be rendered.
     * @default false
     */
    withLinkPreviews?: boolean;

    /**
     * Render the markers comments anchor to (block keys, table cells). Only where commenting is
     * possible, so public pages don't carry them.
     */
    withCommentAnchors?: boolean;

    /**
     * True when this document is the main page body — the only place a background page cover is
     * shown behind the content. Cover-aware text styling (contrast over the cover) is scoped to it
     * so auxiliary documents (search answers, AI chat, PDF export) don't inherit the cover colors.
     * @default false
     */
    isPageBody?: boolean;

    /**
     * True where inline images may grow past their 300px cap to the container's width, such as in a
     * merged table cell. Lifted server-side so the image is also fetched at a matching size.
     * @default false
     */
    wideInlineImages?: boolean;
}

export interface DocumentContextProps {
    context: DocumentContext;
}

/**
 * Render an entire document.
 */
export function DocumentView(
    props: DocumentContextProps & {
        document: JSONDocument;

        /** Style passed to the container */
        style?: ClassValue;

        /** Style passed to all blocks */
        blockStyle?: ClassValue;

        /** True if the document should be considered offscreen */
        isOffscreen?: boolean;
    }
) {
    const { document, style, blockStyle = [], context, isOffscreen = false } = props;

    return (
        <Blocks
            nodes={document.nodes}
            document={document}
            ancestorBlocks={[]}
            blockStyle={blockStyle}
            style={[
                style,
                // Preserve adjacent whitespace and new lines.
                'whitespace-pre-wrap',
            ]}
            context={context}
            isOffscreen={isOffscreen}
        />
    );
}

/**
 * Placeholder for the entire document layout.
 */
export function DocumentViewSkeleton(props: { document: JSONDocument; blockStyle: ClassValue }) {
    const { document, blockStyle } = props;

    return (
        <div className="flex flex-col gap-4">
            {document.nodes.map((block) => (
                <BlockSkeleton
                    key={block.key!}
                    block={block}
                    style={[
                        'mx-auto w-full decoration-primary/6',
                        block.data && 'fullWidth' in block.data && block.data.fullWidth
                            ? CONTENT_STYLE
                            : 'max-w-3xl',
                        blockStyle,
                    ]}
                />
            ))}
        </div>
    );
}
