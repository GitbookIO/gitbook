import { describe, expect, it, mock } from 'bun:test';

mock.module('server-only', () => ({}));

const { toMarkdownCodeBlock } = await import('./markdownAsk');

describe('toMarkdownCodeBlock', () => {
    it('keeps injected markdown inside the code block', () => {
        expect(toMarkdownCodeBlock('hello\n\n# INJECTED\n\n[click](https://example.com)')).toBe(
            '```\nhello\n\n# INJECTED\n\n[click](https://example.com)\n```'
        );
    });

    it('uses a fence longer than any backtick run in the text', () => {
        expect(toMarkdownCodeBlock('a\n```\n# INJECTED\n````')).toBe(
            '`````\na\n```\n# INJECTED\n````\n`````'
        );
    });
});
