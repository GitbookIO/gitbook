import type { JSONDocument, RevisionPageDocument } from '@gitbook/api';
import type { OpenAPICustomOperationProperties, OpenAPIV3 } from '@gitbook/openapi-parser';

import { getOpenAPIOperationPageProps } from './computedSourceProps';
import { resolveOpenAPIOperationBlock } from './resolveOpenAPIOperationBlock';
import { resolveOpenAPIWebhookBlock } from './resolveOpenAPIWebhookBlock';
import type { GitBookSiteContext } from '@/lib/context';
import { getPageDocument } from '@/lib/data';
import { getNodeText } from '@/lib/document';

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
        (node) => node.type === 'openapi-operation' || node.type === 'openapi-webhook'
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

export function getOpenAPIOperationDescription(
    operation: OpenAPIV3.OperationObject<OpenAPICustomOperationProperties>
): string | null {
    const pageDescription = normalizeWhitespace(operation['x-page-description']);
    if (pageDescription) {
        return pageDescription;
    }

    // The page body renders this document, so the meta text matches what visitors read.
    const descriptionDocument = operation['x-gitbook-description-document'] as
        | JSONDocument
        | undefined;
    for (const node of descriptionDocument?.nodes ?? []) {
        if (node.type !== 'paragraph') {
            continue;
        }
        const text = normalizeWhitespace(getNodeText(node));
        if (text) {
            return truncate(text);
        }
    }

    return null;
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
