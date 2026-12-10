import { describe, expect, it } from 'bun:test';

import type { RevisionPageDocument } from '@gitbook/api';

import { getPageStructuredData, serializeJSONLD } from './structured-data';

describe('getPageStructuredData', () => {
    it('describes the page as an Article and omits empty or invalid optional fields', () => {
        const page = {
            id: 'page',
            title: 'Getting started',
            createdAt: '2026-01-02T03:04:05.000Z',
            updatedAt: 'not a date',
        } as unknown as RevisionPageDocument;

        const data = JSON.parse(
            serializeJSONLD(
                getPageStructuredData({
                    page,
                    url: 'https://docs.example.com/getting-started',
                    description: '',
                    image: 'https://docs.example.com/og.png',
                    siteTitle: 'Example',
                })
            )
        );

        expect(data).toEqual({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: 'Getting started',
            url: 'https://docs.example.com/getting-started',
            mainEntityOfPage: 'https://docs.example.com/getting-started',
            image: 'https://docs.example.com/og.png',
            datePublished: '2026-01-02T03:04:05.000Z',
            publisher: { '@type': 'Organization', name: 'Example' },
        });
    });

    it('includes description and dateModified when present and valid', () => {
        const page = {
            id: 'page',
            title: 'API reference',
            createdAt: '2026-01-02T03:04:05.000Z',
            updatedAt: '2026-06-07T08:09:10.000Z',
        } as unknown as RevisionPageDocument;

        const data = JSON.parse(
            serializeJSONLD(
                getPageStructuredData({
                    page,
                    url: 'https://docs.example.com/api',
                    description: 'REST endpoints and examples.',
                    image: 'https://docs.example.com/og.png',
                    siteTitle: 'Example',
                })
            )
        );

        expect(data).toEqual({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: 'API reference',
            description: 'REST endpoints and examples.',
            url: 'https://docs.example.com/api',
            mainEntityOfPage: 'https://docs.example.com/api',
            image: 'https://docs.example.com/og.png',
            datePublished: '2026-01-02T03:04:05.000Z',
            dateModified: '2026-06-07T08:09:10.000Z',
            publisher: { '@type': 'Organization', name: 'Example' },
        });
    });
});

describe('serializeJSONLD', () => {
    it('cannot close the script element', () => {
        const serialized = serializeJSONLD({ headline: '</script><script>alert(1)</script>' });

        expect(serialized).not.toContain('<');
        expect(JSON.parse(serialized).headline).toBe('</script><script>alert(1)</script>');
    });
});
