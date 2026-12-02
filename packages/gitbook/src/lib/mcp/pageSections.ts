import type { Heading, RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';
import { visit } from 'unist-util-visit';

import type {
    DocumentBlock,
    DocumentFragment,
    DocumentInline,
    DocumentText,
    JSONDocument,
} from '@gitbook/api';

import { getNodeText } from '@/lib/document';
import { toPageMarkdown } from '@/lib/markdownPage';

/** MCP clients cap the size of a tool result, so a longer page is returned as its outline. */
export const MAX_PAGE_MARKDOWN_LENGTH = 50_000;

const LONG_PAGE_START_LENGTH = 20_000;
const OUTLINE_MAX_LEVEL = 2;
const HEADING_LEVELS: Record<string, number> = { 'heading-1': 1, 'heading-2': 2, 'heading-3': 3 };

type DocumentNode = DocumentBlock | DocumentFragment | DocumentInline | DocumentText;

/** A heading of a page and the anchor its section is linked with. */
export type PageHeading = { id: string; text: string; level: number };

/** What `getPage` returns: the anchor's section, the outline of a too-long page, or the page. */
export async function getPageMarkdownForMcp({
    markdown,
    url,
    getDocument,
}: {
    markdown: string;
    url: string;
    getDocument: () => Promise<JSONDocument | null>;
}): Promise<string> {
    const pageURL = new URL(url);
    const anchor = decodeURIComponent(pageURL.hash.slice(1));
    pageURL.hash = '';

    if (!anchor && markdown.length <= MAX_PAGE_MARKDOWN_LENGTH) {
        return markdown;
    }

    const document = await getDocument();
    const headings = document ? getPageHeadings(document) : [];
    const section = anchor ? getMarkdownSection({ markdown, headings, anchor }) : undefined;
    if (section) {
        return section;
    }

    return markdown.length > MAX_PAGE_MARKDOWN_LENGTH
        ? getLongPageMarkdown({ markdown, headings, pageURL: pageURL.toString() })
        : markdown;
}

/** The headings of a document that have an anchor, in order, including nested ones. */
export function getPageHeadings(document: JSONDocument): PageHeading[] {
    const headings: PageHeading[] = [];
    collectHeadings(document.nodes, headings);
    return headings;
}

/** The section under the anchor's heading, found by text and rank: markdown may lack anchors. */
export function getMarkdownSection({
    markdown,
    headings,
    anchor,
}: {
    markdown: string;
    headings: PageHeading[];
    anchor: string;
}): string | undefined {
    const targetIndex = headings.findIndex((heading) => heading.id === anchor);
    const target = headings[targetIndex];
    if (!target) {
        return undefined;
    }
    const rank = headings
        .slice(0, targetIndex)
        .filter((heading) => heading.text === target.text).length;

    const nodes = fromMarkdown(markdown, {
        extensions: [gfm()],
        mdastExtensions: [gfmFromMarkdown()],
    }).children;

    // Depth 1 is the page title; the document's headings start at depth 2.
    const matches = nodes.flatMap((node, index) =>
        node.type === 'heading' && node.depth > 1 && getHeadingText(node) === target.text
            ? [index]
            : []
    );
    const start = matches[rank];
    if (start === undefined) {
        return undefined;
    }

    const depth = (nodes[start] as Heading).depth;
    const end = nodes.findIndex(
        (node, index) => index > start && node.type === 'heading' && node.depth <= depth
    );
    return toPageMarkdown({
        type: 'root',
        children: nodes.slice(start, end === -1 ? undefined : end),
    });
}

function getLongPageMarkdown({
    markdown,
    headings,
    pageURL,
}: {
    markdown: string;
    headings: PageHeading[];
    pageURL: string;
}): string {
    const outline = headings
        .filter((heading) => heading.level <= OUTLINE_MAX_LEVEL)
        .map(
            (heading) =>
                `${'  '.repeat(heading.level - 1)}- [${heading.text}](${pageURL}#${heading.id})`
        );

    return [
        `This page is ${markdown.length} characters long, too long to return whole. Below are its outline and its first ${LONG_PAGE_START_LENGTH} characters. To read a section, call getPage with the section's link from the outline.`,
        '## Outline',
        outline.join('\n'),
        '## Start of the page',
        markdown.slice(0, LONG_PAGE_START_LENGTH),
    ].join('\n\n');
}

function collectHeadings(nodes: ReadonlyArray<DocumentNode>, headings: PageHeading[]) {
    for (const node of nodes) {
        if (node.object === 'text') {
            continue;
        }

        const level = node.object === 'block' ? HEADING_LEVELS[node.type] : undefined;
        if (node.object === 'block' && level) {
            const id = 'meta' in node && node.meta && 'id' in node.meta ? node.meta.id : undefined;
            if (id) {
                headings.push({ id, text: getNodeText(node).trim(), level });
            }
            continue;
        }

        if ('nodes' in node) {
            collectHeadings(node.nodes, headings);
        }
        if ('fragments' in node && node.fragments) {
            collectHeadings(node.fragments, headings);
        }
    }
}

function getHeadingText(heading: Heading): string {
    let text = '';
    visit(heading, (node: RootContent) => {
        if (node.type === 'text' || node.type === 'inlineCode') {
            text += node.value;
        }
    });
    return text.trim();
}
