import { describe, expect, it } from 'bun:test';

import { isExternalLink, isLinkToOtherDomain, isSiteAuthLink, toNonEmbedLink } from './link';

describe('isExternalLink', () => {
    it('treats anchor links as internal', () => {
        expect(isExternalLink('#section')).toBe(false);
    });

    it('treats relative links as internal', () => {
        expect(isExternalLink('/docs')).toBe(false);
        expect(isExternalLink('docs/getting-started')).toBe(false);
    });

    it('treats absolute links as external when no origin is provided', () => {
        expect(isExternalLink('https://example.com/docs')).toBe(true);
    });

    it('treats links from a different origin as external', () => {
        expect(isExternalLink('https://other.com/docs', 'https://example.com')).toBe(true);
    });

    it('treats links from the same origin as internal', () => {
        expect(isExternalLink('https://example.com/docs', 'https://example.com')).toBe(false);
        expect(isExternalLink('https://example.com/', 'https://example.com')).toBe(false);
    });

    it('handles proxy origins with a pathname prefix', () => {
        expect(isExternalLink('https://gitbook.com/docs/page', 'https://gitbook.com/docs')).toBe(
            false
        );
        expect(isExternalLink('https://gitbook.com/docs/', 'https://gitbook.com/docs')).toBe(false);
        expect(isExternalLink('https://gitbook.com/docs', 'https://gitbook.com/docs')).toBe(false);
        expect(isExternalLink('https://gitbook.com/docs-x', 'https://gitbook.com/docs')).toBe(true);
    });

    it('falls back to the legacy quick check when URL.canParse is unavailable', () => {
        const originalCanParse = URL.canParse;

        Object.defineProperty(URL, 'canParse', {
            value: undefined,
            configurable: true,
        });

        try {
            expect(isExternalLink('http://example.com')).toBe(true);
            expect(isExternalLink('https://example.com')).toBe(true);
            expect(isExternalLink('/docs')).toBe(false);
        } finally {
            Object.defineProperty(URL, 'canParse', {
                value: originalCanParse,
                configurable: true,
            });
        }
    });
});

describe('isLinkToOtherDomain', () => {
    const site = {
        hostname: 'docs.example.com',
        urls: {
            location: 'https://api.gitbook.com/v1/orgs/org/sites/site',
            app: 'https://app.gitbook.com/o/org/sites/site',
            published: 'https://docs.example.com/',
            preview: 'https://preview.gitbook.com/site',
        },
    };

    it('treats links to the site domain as internal, whatever their path', () => {
        expect(isLinkToOtherDomain('https://docs.example.com/guides', site)).toBe(false);
        expect(isLinkToOtherDomain('http://docs.example.com/', site)).toBe(false);
    });

    it('treats links to other domains as external', () => {
        expect(isLinkToOtherDomain('https://example.com/guides', site)).toBe(true);
        expect(isLinkToOtherDomain('https://docs.example.com.evil.com/', site)).toBe(true);
    });

    it('treats anchors and relative links as internal', () => {
        expect(isLinkToOtherDomain('#section', site)).toBe(false);
        expect(isLinkToOtherDomain('./faq', site)).toBe(false);
    });

    it('uses the custom hostname of an unpublished site', () => {
        const unpublished = { ...site, urls: { ...site.urls, published: undefined } };
        expect(isLinkToOtherDomain('https://docs.example.com/guides', unpublished)).toBe(false);
    });

    it('uses the domain of the site proxy', () => {
        const proxied = {
            ...site,
            hostname: undefined,
            proxy: { origin: 'example.com/docs', target: 'https://org.gitbook.io/site' },
            urls: { ...site.urls, published: 'https://example.com/docs' },
        };
        expect(isLinkToOtherDomain('https://example.com/pricing', proxied)).toBe(false);
        expect(isLinkToOtherDomain('https://docs.example.com/', proxied)).toBe(true);
    });

    it('treats absolute links as external without a site', () => {
        expect(isLinkToOtherDomain('https://docs.example.com/guides', undefined)).toBe(true);
    });
});

describe('toNonEmbedLink', () => {
    it('removes "~gitbook/embed" from a path', () => {
        expect(toNonEmbedLink('/~gitbook/embed/docs')).toBe('/docs');
        expect(toNonEmbedLink('/docs/~gitbook/embed/other')).toBe('/docs/other');
        expect(toNonEmbedLink('/docs/~gitbook/embed/page/other')).toBe('/docs/other');
    });

    it('removes "~gitbook/embed/page" from a path', () => {
        expect(toNonEmbedLink('/~gitbook/embed/page/docs')).toBe('/docs');
    });

    it('removes "~gitbook/embed" with trailing slash', () => {
        expect(toNonEmbedLink('/~gitbook/embed/')).toBe('/');
    });

    it('keeps links unchanged when no embed prefix exists', () => {
        expect(toNonEmbedLink('/docs')).toBe('/docs');
    });
});

describe('isSiteAuthLink', () => {
    it('matches absolute links to the auth routes', () => {
        expect(isSiteAuthLink('https://example.com/docs/~gitbook/auth/logout')).toBe(true);
        expect(isSiteAuthLink('https://example.com/~gitbook/auth/login?location=%2F')).toBe(true);
    });

    it('matches relative links to the auth routes', () => {
        expect(isSiteAuthLink('/docs/~gitbook/auth/logout/')).toBe(true);
        expect(isSiteAuthLink('~gitbook/auth/login')).toBe(true);
    });

    it('does not match other links', () => {
        expect(isSiteAuthLink('https://example.com/docs/~gitbook/pdf')).toBe(false);
        expect(isSiteAuthLink('/docs/logout')).toBe(false);
        expect(isSiteAuthLink('/docs/~gitbook/auth/logout-page')).toBe(false);
        expect(isSiteAuthLink('#section')).toBe(false);
    });
});
