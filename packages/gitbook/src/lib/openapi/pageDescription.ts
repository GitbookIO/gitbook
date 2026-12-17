import type { Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';

import type {
    DocumentBlockOpenAPIOperation,
    DocumentBlockOpenAPIWebhook,
    RevisionPageDocument,
} from '@gitbook/api';
import type { OpenAPICustomOperationProperties, OpenAPIV3 } from '@gitbook/openapi-parser';

import { getOpenAPIOperationPageProps } from './computedSourceProps';
import { resolveOpenAPIOperationBlock } from './resolveOpenAPIOperationBlock';
import { resolveOpenAPIWebhookBlock } from './resolveOpenAPIWebhookBlock';
import type { GitBookSiteContext } from '@/lib/context';
import { getPageDocument } from '@/lib/data';

// Search engines cut snippets around this length, and SEO audits flag longer descriptions.
const MAX_DESCRIPTION_LENGTH = 160;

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
        (node): node is DocumentBlockOpenAPIOperation | DocumentBlockOpenAPIWebhook =>
            node.type === 'openapi-operation' || node.type === 'openapi-webhook'
    );
    if (!block) {
        return null;
    }

    const { data } =
        block.type === 'openapi-webhook'
            ? await resolveOpenAPIWebhookBlock({ block, context })
            : await resolveOpenAPIOperationBlock({ block, context });

    return data ? getOpenAPIOperationDescription(data.operation) : null;
}

/**
 * Plain-text description of an operation: its `x-page-description`, or else the first paragraph
 * of its description, shortened to fit search results.
 */
export function getOpenAPIOperationDescription(
    operation: OpenAPIV3.OperationObject<OpenAPICustomOperationProperties>
): string | null {
    const pageDescription = normalizeWhitespace(operation['x-page-description']);
    if (pageDescription) {
        return pageDescription;
    }

    if (typeof operation.description !== 'string') {
        return null;
    }

    const tree = fromMarkdown(operation.description, {
        extensions: [gfm()],
        mdastExtensions: [gfmFromMarkdown()],
    });
    for (const node of tree.children) {
        if (node.type !== 'paragraph') {
            continue;
        }
        const text = normalizeWhitespace(getPlainText(node));
        if (text) {
            return truncate(text, MAX_DESCRIPTION_LENGTH);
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

function truncate(text: string, maxLength: number): string {
    if (text.length <= maxLength) {
        return text;
    }

    const cut = text.slice(0, maxLength - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
