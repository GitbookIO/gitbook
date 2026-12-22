import assertNever from 'assert-never';
import { Fragment } from 'react';

import type {
    DocumentBlock,
    DocumentBlockHeading,
    DocumentFragment,
    DocumentInline,
    DocumentInlineAnnotation,
    DocumentText,
    JSONDocument,
} from '@gitbook/api';

import { Emoji } from '@/components/primitives';

export interface DocumentSection {
    id: string;
    tag?: string;
    title: string;
    depth: number;
}

/**
 * Check if the document contains one block that should be rendered in full-width mode.
 */
export function hasFullWidthBlock(document: JSONDocument): boolean {
    return hasTopLevelBlock(document, (block) => {
        if (block.data && 'fullWidth' in block.data && block.data.fullWidth) {
            return true;
        }
        if (
            block.type === 'swagger' ||
            block.type === 'openapi-operation' ||
            block.type === 'openapi-webhook'
        ) {
            return true;
        }
        return false;
    });
}

/**
 * Check if the document contains an OpenAPI/Swagger block at the top level.
 * Mirrors the `page-api-block` CSS variant (`body:has(.openapi-block)`) so server-rendered layout
 * decisions can be scoped to API-reference pages the same way the styling is.
 */
export function hasAPIBlock(document: JSONDocument): boolean {
    return hasTopLevelBlock(
        document,
        (block) =>
            block.type === 'swagger' ||
            block.type === 'openapi-operation' ||
            block.type === 'openapi-webhook'
    );
}

/**
 * Check if a top level block matches a predicate.
 */
export function hasTopLevelBlock(
    document: JSONDocument,
    predicate: (block: DocumentBlock) => boolean
): boolean {
    for (const node of document.nodes) {
        if (node.object === 'block' && predicate(node)) {
            return true;
        }
    }
    return false;
}

/**
 * Returns true if the document has more than `limit` blocks and/or inlines that match the `check` predicate.
 */
export function hasMoreThan(
    document: JSONDocument | DocumentBlock,
    check: (block: DocumentBlock | DocumentInline) => boolean,
    limit = 1
): boolean {
    let count = 0;

    function traverse(node: JSONDocument | DocumentBlock | DocumentFragment): boolean {
        for (const child of 'nodes' in node ? node.nodes : []) {
            if (child.object === 'text') continue;

            if (check(child)) {
                count++;
                if (count > limit) return true;
            }

            if (child.object === 'block' && 'nodes' in child) {
                if (traverse(child)) return true;
            }

            if (child.object === 'block' && 'fragments' in child && child.fragments) {
                for (const fragment of child.fragments) {
                    if (traverse(fragment)) return true;
                }
            }
        }
        return false;
    }

    return traverse(document);
}

/**
 * Get the text of a block/inline.
 */
export function getNodeText(
    node: JSONDocument | DocumentText | DocumentFragment | DocumentInline | DocumentBlock
): string {
    switch (node.object) {
        case 'text':
            return node.leaves.map((leaf) => leaf.text).join('');
        case 'document':
        case 'fragment':
        case 'block':
        case 'inline':
            if (!('nodes' in node)) {
                return '';
            }

            return node.nodes.map((child) => getNodeText(child)).join('');
        default:
            assertNever(node);
    }
}

/**
 * Get the text of a block/inline as ReactNode.
 */
export function getNodeReactText(
    node: JSONDocument | DocumentText | DocumentFragment | DocumentInline | DocumentBlock
): React.ReactNode {
    if (node.object === 'inline' && node.type === 'emoji') {
        return <Emoji code={node.data.code} />;
    }

    if (node.object === 'text') {
        return getNodeText(node);
    }

    if (!('nodes' in node)) {
        return null;
    }

    return node.nodes.map((child, index) => {
        return <Fragment key={child.key ?? `idx-${index}`}>{getNodeReactText(child)}</Fragment>;
    });
}

/**
 * Get a fragment by its type in a node.
 */
export function getNodeFragmentByType(
    node: DocumentInline | DocumentBlock,
    type: string
): DocumentFragment | null {
    if (!('fragments' in node)) {
        return null;
    }
    const fragment = node.fragments?.find((child: any) => child.type === type);
    return fragment ?? null;
}

const fragmentsByName = new WeakMap<DocumentFragment[], Map<string, DocumentFragment>>();

/**
 * Get a fragment by its `fragment` name in a node.
 */
export function getNodeFragmentByName(
    node: DocumentInline | DocumentBlock,
    name: string
): DocumentFragment | null {
    if (!('fragments' in node) || !node.fragments) {
        return null;
    }

    // A table looks up a fragment for each of its cells, so the lookup must not scan them all.
    let byName = fragmentsByName.get(node.fragments);
    if (!byName) {
        byName = new Map();
        for (const fragment of node.fragments) {
            if (fragment.fragment !== undefined && !byName.has(fragment.fragment)) {
                byName.set(fragment.fragment, fragment);
            }
        }
        fragmentsByName.set(node.fragments, byName);
    }
    return byName.get(name) ?? null;
}

/**
 * What an annotation says about its text: what the text means, or more about it.
 */
export type AnnotationKind = 'definition' | 'note';

/**
 * Get the kind of an annotation. Without one, an annotation is a definition.
 */
export function getAnnotationKind(annotation: DocumentInlineAnnotation): AnnotationKind {
    return annotation.data && 'kind' in annotation.data && annotation.data.kind === 'note'
        ? 'note'
        : 'definition';
}

/** Blocks that paint nothing of their own: only the nodes they hold. */
const TEXT_ONLY_BLOCKS = new Set<DocumentBlock['type']>([
    'paragraph',
    'heading-1',
    'heading-2',
    'heading-3',
    'heading-4',
]);

/**
 * Test if a node is empty.
 */
export function isNodeEmpty(
    node: DocumentText | DocumentFragment | DocumentInline | DocumentBlock | JSONDocument
): boolean {
    if ((node.object === 'block' || node.object === 'inline') && node.isVoid) {
        return false;
    }

    if (node.object === 'block') {
        // `if` blocks are resolved by the API, one reaching us is never rendered.
        if (node.type === 'if') {
            return true;
        }

        // Any other block paints something of its own however blank its nodes are: a hint its box,
        // a list its markers, a tabs-item the title and icon from its `data`.
        if (!TEXT_ONLY_BLOCKS.has(node.type)) {
            return false;
        }
    }

    if (node.object !== 'text' && 'nodes' in node) {
        return node.nodes.every((child) => isNodeEmpty(child));
    }

    const text = getNodeText(node);
    return text.trim().length === 0;
}

/**
 * Get the title for a node.
 */
export function getBlockTitle(block: DocumentBlock): string {
    switch (block.type) {
        case 'expandable': {
            const titleFragment = getNodeFragmentByType(block, 'expandable-title');
            if (titleFragment) {
                return getNodeText(titleFragment);
            }
            return '';
        }

        case 'tabs-item': {
            return block.data.title ?? '';
        }

        case 'swagger':
        case 'openapi-operation': {
            return `${block.data.method?.toUpperCase()} ${block.data.path}`;
        }
        default:
            return getNodeText(block);
    }
}

/**
 * Get a block by its ID in the document.
 */
export function getBlockById(document: JSONDocument, id: string): DocumentBlock | null {
    return findBlock(document, (block) => {
        if ('meta' in block && block.meta && 'id' in block.meta) {
            return block.meta.id === id;
        }
        return false;
    });
}

/**
 * Get all block by a type in the document.
 */
export function getBlocksByType<Type extends DocumentBlock['type']>(
    document: JSONDocument,
    type: Type
): Extract<DocumentBlock, { type: Type }>[] {
    return findBlocks(document, (block): block is Extract<DocumentBlock, { type: Type }> => {
        return block.type === type;
    });
}

/**
 * Check if a block is a heading block.
 */
export function isHeadingBlock(block: DocumentBlock): block is DocumentBlockHeading {
    return ['heading-1', 'heading-2', 'heading-3', 'heading-4'].includes(block.type);
}

/**
 * Find all blocks by a predicate in the document.
 */
function findBlocks<Block extends DocumentBlock>(
    container: JSONDocument | DocumentBlock | DocumentFragment,
    test: (block: DocumentBlock) => block is Block
): Block[] {
    if (!('nodes' in container)) {
        return [];
    }

    const results: Block[] = [];
    for (const block of container.nodes) {
        if (block.object !== 'block') {
            continue;
        }

        if (test(block)) {
            results.push(block);
        }

        if (block.object === 'block' && 'nodes' in block) {
            const result = findBlocks<Block>(block, test);
            if (result.length > 0) {
                results.push(...result);
            }
        }

        if (block.object === 'block' && 'fragments' in block && block.fragments) {
            for (const fragment of block.fragments) {
                const result = findBlocks<Block>(fragment, test);
                if (result.length > 0) {
                    results.push(...result);
                }
            }
        }
    }

    return results;
}

/**
 * Find a block by a predicate in the document.
 */
function findBlock(
    container: JSONDocument | DocumentBlock | DocumentFragment,
    test: (block: DocumentBlock) => boolean
): DocumentBlock | null {
    if (!('nodes' in container)) {
        return null;
    }

    for (const block of container.nodes) {
        if (block.object !== 'block') {
            return null;
        }

        if (test(block)) {
            return block;
        }

        if (block.object === 'block' && 'nodes' in block) {
            const result = findBlock(block, test);
            if (result) {
                return result;
            }
        }

        if (block.object === 'block' && 'fragments' in block && block.fragments) {
            for (const fragment of block.fragments) {
                const result = findBlock(fragment, test);
                if (result) {
                    return result;
                }
            }
        }
    }

    return null;
}
