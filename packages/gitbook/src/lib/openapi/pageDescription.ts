import type { Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';

import type { RevisionPageDocument } from '@gitbook/api';
import type { OpenAPICustomOperationProperties, OpenAPIV3 } from '@gitbook/openapi-parser';

import { getOpenAPIOperationPageProps } from './computedSourceProps';
import { resolveOpenAPIOperationBlock } from './resolveOpenAPIOperationBlock';
import { resolveOpenAPIWebhookBlock } from './resolveOpenAPIWebhookBlock';
import type { GitBookSiteContext } from '@/lib/context';
import { getPageDocument } from '@/lib/data';

// Search engines cut snippets around this length, and SEO audits flag longer descriptions.
const MAX_DESCRIPTION_LENGTH = 160;

// Bounds the parse of long descriptions: the first paragraph is all that's kept.
const MAX_PARSED_MARKDOWN_LENGTH = 4_000;

type OpenAPIOperation = OpenAPIV3.OperationObject<OpenAPICustomOperationProperties>;

// The page metadata and its structured data both ask, with the same resolved operation.
const descriptions = new WeakMap<OpenAPIOperation, string | null>();

/**
 * Description of a page generated for an OpenAPI operation in one-operation-per-page mode,
 * which the API leaves empty.
 */
export async function getOpenAPIOperationPageDescription(
    context: GitBookSiteContext,
    page: RevisionPageDocument
): Promise<string | null> {
    if (!getOpenAPIOperationPageProps(page)) {
        return null;
    }

    const document = await getPageDocument(context, page);
    const block = document?.nodes.find(
        (node) => node.type === 'openapi-operation' || node.type === 'openapi-webhook'
    );
    if (!block) {
        return null;
    }

    const { data } =
        block.type === 'openapi-webhook'
            ? await resolveOpenAPIWebhookBlock({ block, context })
            : await resolveOpenAPIOperationBlock({ block, context });

    if (!data) {
        return null;
    }

    let description = descriptions.get(data.operation);
    if (description === undefined) {
        description = getOpenAPIOperationDescription(data.operation);
        descriptions.set(data.operation, description);
    }
    return description;
}

export function getOpenAPIOperationDescription(operation: OpenAPIOperation): string | null {
    const pageDescription = normalizeWhitespace(operation['x-page-description']);
    if (pageDescription) {
        return pageDescription;
    }

    if (typeof operation.description !== 'string') {
        return null;
    }

    const tree = fromMarkdown(operation.description.slice(0, MAX_PARSED_MARKDOWN_LENGTH), {
        extensions: [gfm()],
        mdastExtensions: [gfmFromMarkdown()],
    });
    for (const node of tree.children) {
        if (node.type !== 'paragraph') {
            continue;
        }
        const text = normalizeWhitespace(getPlainText(node));
        if (text) {
            return truncate(text);
        }
    }

    return null;
}

function getPlainText(node: Nodes): string {
    switch (node.type) {
        case 'text':
        case 'inlineCode':
            return node.value;
        case 'break':
            return ' ';
        default:
            return 'children' in node ? node.children.map(getPlainText).join('') : '';
    }
}

function normalizeWhitespace(value: unknown): string {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

// Expects whitespace already collapsed to single spaces.
function truncate(text: string): string {
    if (text.length <= MAX_DESCRIPTION_LENGTH) {
        return text;
    }

    const cut = text.slice(0, MAX_DESCRIPTION_LENGTH - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}
