import { describe, expect, it } from 'bun:test';

import {
    AGENT_FEEDBACK_MAX_LENGTH,
    formatAgentFeedbackConfirmation,
    formatAgentFeedbackPageRef,
    parseAgentFeedbackPageURL,
} from './index';
import { AI_CONFIRMATION_CONTEXT_MAX_LENGTH } from '@/components/AI/controls/ConfirmControl';

const siteURL = 'https://docs.example.com/product';

describe('parseAgentFeedbackPageURL', () => {
    it('keeps an absolute URL', () => {
        expect(parseAgentFeedbackPageURL(`${siteURL}/getting-started`, siteURL)).toBe(
            `${siteURL}/getting-started`
        );
    });

    it('resolves a relative reference against the site', () => {
        expect(parseAgentFeedbackPageURL('getting-started', siteURL)).toBe(
            'https://docs.example.com/getting-started'
        );
    });

    it('accepts a URL outside of the site, which the caller then has to reject', () => {
        expect(parseAgentFeedbackPageURL('https://example.com/other', siteURL)).toBe(
            'https://example.com/other'
        );
    });

    it('rejects a non-HTTP protocol', () => {
        expect(parseAgentFeedbackPageURL('javascript:alert(1)', siteURL)).toBeNull();
        expect(parseAgentFeedbackPageURL('mailto:team@example.com', siteURL)).toBeNull();
    });

    it('rejects a relative reference when the site has no published URL', () => {
        expect(parseAgentFeedbackPageURL('getting-started', undefined)).toBeNull();
    });
});

describe('formatAgentFeedbackPageRef', () => {
    it('formats a page pointer as a content ref', () => {
        expect(formatAgentFeedbackPageRef({ spaceId: 'space-1', pageId: 'page-1' })).toBe(
            '/spaces/space-1/pages/page-1'
        );
    });
});

describe('formatAgentFeedbackConfirmation', () => {
    it('shows the page and the full feedback within the confirmation limit', () => {
        const feedback = `${'a'.repeat(AGENT_FEEDBACK_MAX_LENGTH - 4)}TAIL`;
        const url = `${siteURL}/${'nested/'.repeat(100)}page`;

        const context = formatAgentFeedbackConfirmation({
            feedback,
            page: { title: 'Quickstart', url },
        });

        expect(context).toBe(`Quickstart\n${url}\n\n"${feedback}"`);
        expect(context.length).toBeLessThanOrEqual(AI_CONFIRMATION_CONTEXT_MAX_LENGTH);
    });

    it('shows the reference as given when the page does not resolve', () => {
        expect(formatAgentFeedbackConfirmation({ feedback: 'Typo', page: 'missing-page' })).toBe(
            'missing-page\n\n"Typo"'
        );
    });

    it('keeps the full feedback visible within the confirmation limit even with an oversized page reference', () => {
        const feedback = `${'b'.repeat(AGENT_FEEDBACK_MAX_LENGTH - 4)}TAIL`;
        const oversizedPage = 'x'.repeat(AI_CONFIRMATION_CONTEXT_MAX_LENGTH);

        const context = formatAgentFeedbackConfirmation({
            feedback,
            page: oversizedPage,
        });

        expect(context.length).toBeLessThanOrEqual(AI_CONFIRMATION_CONTEXT_MAX_LENGTH);
        expect(context.endsWith(`\n\n"${feedback}"`)).toBe(true);
    });

    it('keeps long page URLs distinguishable by their trailing path when shortened', () => {
        const prefix = `${siteURL}/${'nested/'.repeat(160)}`;
        const first = formatAgentFeedbackConfirmation({
            feedback: 'Typo',
            page: { title: 'Overview', url: `${prefix}page-a` },
        });
        const second = formatAgentFeedbackConfirmation({
            feedback: 'Typo',
            page: { title: 'Overview', url: `${prefix}page-b` },
        });

        expect(first).not.toBe(second);
        expect(first).toContain('page-a');
        expect(second).toContain('page-b');
        expect(first.length).toBeLessThanOrEqual(AI_CONFIRMATION_CONTEXT_MAX_LENGTH);
    });
});
