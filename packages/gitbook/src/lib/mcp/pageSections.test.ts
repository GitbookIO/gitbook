import { describe, expect, it } from 'bun:test';

import type { JSONDocument } from '@gitbook/api';

import { MAX_PAGE_MARKDOWN_LENGTH, getPageMarkdownForMcp } from './pageSections';

const PAGE_URL = 'https://docs.example.com/reference/tools';

const DOCUMENT = {
    object: 'document',
    data: {},
    nodes: [
        heading('heading-1', 'searchworkflows', 'search_workflows'),
        heading('heading-2', 'parameters', 'Parameters'),
        heading('heading-1', 'getworkflow', 'get_workflow'),
        heading('heading-2', 'parameters-1', 'Parameters'),
    ],
} as unknown as JSONDocument;

const MARKDOWN = [
    '# Tools reference',
    '## search\\_workflows <a href="#searchworkflows" id="searchworkflows"></a>',
    'Searches workflows.',
    '### Parameters',
    'limit: the maximum number of results.',
    '## get\\_workflow',
    'Gets one workflow.',
    '### Parameters',
    'workflowId: the ID of the workflow.',
].join('\n\n');

describe('getPageMarkdownForMcp', () => {
    it('returns the section of the anchor, among headings with the same text', async () => {
        const markdown = await getPageMarkdownForMcp({
            markdown: MARKDOWN,
            url: `${PAGE_URL}#parameters-1`,
            getDocument: async () => DOCUMENT,
        });

        expect(markdown).toContain('workflowId');
        expect(markdown).not.toContain('limit');
        expect(markdown).not.toContain('Gets one workflow');
    });

    it('keeps the subsections of the anchor and stops at the next heading as high', async () => {
        const markdown = await getPageMarkdownForMcp({
            markdown: MARKDOWN,
            url: `${PAGE_URL}#searchworkflows`,
            getDocument: async () => DOCUMENT,
        });

        expect(markdown).toContain('limit');
        expect(markdown).not.toContain('get\\_workflow');
    });

    it('returns a short page whole without reading its document', async () => {
        let documentRead = false;
        const markdown = await getPageMarkdownForMcp({
            markdown: MARKDOWN,
            url: PAGE_URL,
            getDocument: async () => {
                documentRead = true;
                return DOCUMENT;
            },
        });

        expect(markdown).toBe(MARKDOWN);
        expect(documentRead).toBe(false);
    });

    it('returns the page when the anchor matches no heading', async () => {
        const markdown = await getPageMarkdownForMcp({
            markdown: MARKDOWN,
            url: `${PAGE_URL}#unknown`,
            getDocument: async () => DOCUMENT,
        });

        expect(markdown).toBe(MARKDOWN);
    });

    it('returns the outline and start of a page too long to return whole', async () => {
        const longMarkdown = `${MARKDOWN}\n\n${'x'.repeat(MAX_PAGE_MARKDOWN_LENGTH)}`;

        const markdown = await getPageMarkdownForMcp({
            markdown: longMarkdown,
            url: PAGE_URL,
            getDocument: async () => DOCUMENT,
        });

        expect(markdown.length).toBeLessThan(MAX_PAGE_MARKDOWN_LENGTH);
        expect(markdown).toContain(`- [search_workflows](${PAGE_URL}#searchworkflows)`);
        expect(markdown).toContain(`  - [Parameters](${PAGE_URL}#parameters-1)`);
        expect(markdown).toContain('Searches workflows.');
    });
});

function heading(type: 'heading-1' | 'heading-2', id: string, text: string) {
    return {
        object: 'block',
        type,
        key: id,
        meta: { id },
        data: {},
        nodes: [
            { object: 'text', key: `${id}-text`, leaves: [{ object: 'leaf', text, marks: [] }] },
        ],
    };
}
