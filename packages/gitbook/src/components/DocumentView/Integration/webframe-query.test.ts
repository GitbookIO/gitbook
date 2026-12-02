import { describe, expect, it } from 'bun:test';

import {
    MAX_WEBFRAME_QUERY_LENGTH,
    buildWebframeNavigateQuery,
    isAllowedWebframeQuerySource,
    isReservedWebframeQueryParam,
    mergeWebframeQueryUpdate,
    readWebframePageQuery,
} from './webframe-query';

describe('isReservedWebframeQueryParam', () => {
    it('blocks auth, token, GitBook-owned, prefix, and prototype keys case-insensitively', () => {
        const blocked = [
            'jwt_token',
            'JWT_TOKEN',
            'token',
            'access_token',
            'id_token',
            'code',
            'state',
            'location',
            'q',
            'ask',
            'scope',
            'section',
            'theme',
            'customization',
            'fallback',
            'page',
            'tag',
            'ads_preview',
            'displayAgentInstructions',
            'markdownSource',
            'goal',
            'gitbook.country',
            'GITBOOK.custom',
            'visitor.plan',
            'VISITOR.role',
            'x-gitbook-search-indexation',
            'X-GitBook-Internal',
            '__proto__',
            'constructor',
            'prototype',
            '',
            '   ',
        ];
        for (const key of blocked) {
            expect(isReservedWebframeQueryParam(key)).toBe(true);
        }
    });

    it('allows normal filter parameter names', () => {
        expect(isReservedWebframeQueryParam('category')).toBe(false);
        expect(isReservedWebframeQueryParam('versionTags')).toBe(false);
        expect(isReservedWebframeQueryParam('release_date')).toBe(false);
    });
});

describe('isAllowedWebframeQuerySource', () => {
    const options = {
        contentHost: 'content.gitbookintegrations.com',
        integrationName: 'my-explorer',
    };

    it('accepts https URLs on the content host under the integration path', () => {
        expect(
            isAllowedWebframeQuerySource(
                'https://content.gitbookintegrations.com/v1/integrations/my-explorer/integration/webframe',
                options
            )
        ).toBe(true);
        expect(
            isAllowedWebframeQuerySource(
                'https://content.gitbookintegrations.com/v1/integrations/MY-EXPLORER/installations/inst-1/webframe',
                options
            )
        ).toBe(true);
    });

    it('rejects wrong host, other integration paths, traversal, and insecure http by default', () => {
        expect(
            isAllowedWebframeQuerySource(
                'https://integrations.gitbook.com/v1/integrations/my-explorer/integration',
                options
            )
        ).toBe(false);
        expect(
            isAllowedWebframeQuerySource(
                'https://content.gitbookintegrations.com/v1/integrations/other-app/integration',
                options
            )
        ).toBe(false);
        expect(
            isAllowedWebframeQuerySource(
                'https://content.gitbookintegrations.com/v1/integrations/my-explorer-2/integration',
                options
            )
        ).toBe(false);
        expect(
            isAllowedWebframeQuerySource(
                'https://content.gitbookintegrations.com/v1/integrations/my-explorer/../other/integration',
                options
            )
        ).toBe(false);
        expect(
            isAllowedWebframeQuerySource(
                'http://content.gitbookintegrations.com/v1/integrations/my-explorer/integration',
                options
            )
        ).toBe(false);
        expect(
            isAllowedWebframeQuerySource(
                'http://localhost:8080/v1/integrations/my-explorer/integration',
                {
                    contentHost: 'localhost:8080',
                    integrationName: 'my-explorer',
                    allowInsecureHttp: true,
                }
            )
        ).toBe(true);
    });
});

describe('readWebframePageQuery', () => {
    it('returns non-reserved parameters and strips reserved ones', () => {
        const result = readWebframePageQuery(
            '?category=a%2Cb&version=12.1&jwt_token=secret&token=abc&q=search&visitor.tier=pro&x-gitbook-flag=1'
        );
        expect(result).toEqual({
            category: 'a,b',
            version: '12.1',
        });
    });
});

describe('mergeWebframeQueryUpdate', () => {
    it('sets, updates, and deletes allowed keys while preserving unrelated and reserved params', () => {
        const next = mergeWebframeQueryUpdate('?utm_source=docs&theme=dark&category=a&old=1', {
            category: 'a,b',
            feature: 'api',
            old: null,
            theme: 'light',
            token: 'injected',
        });
        expect(next).toBe('utm_source=docs&theme=dark&category=a%2Cb&feature=api');
    });

    it('deletes keys when set to empty string and returns null on no-op', () => {
        expect(mergeWebframeQueryUpdate('?category=a', { category: '' })).toBe('');
        expect(mergeWebframeQueryUpdate('?category=a', { category: 'a' })).toBeNull();
        expect(mergeWebframeQueryUpdate('?theme=dark', { theme: 'light' })).toBeNull();
    });

    it('enforces the 4 KB cap on growth while still allowing oversized queries to shrink', () => {
        const bigValue = 'x'.repeat(MAX_WEBFRAME_QUERY_LENGTH);
        expect(mergeWebframeQueryUpdate('', { filters: bigValue })).toBeNull();

        const alreadyHuge = `?filters=${bigValue}&extra=1`;
        expect(mergeWebframeQueryUpdate(alreadyHuge, { more: '2' })).toBeNull();
        expect(mergeWebframeQueryUpdate(alreadyHuge, { extra: null })).toBe(`filters=${bigValue}`);
    });
});

describe('buildWebframeNavigateQuery', () => {
    it('restricts to search/ask params without site:url:query', () => {
        expect(
            buildWebframeNavigateQuery({ q: 'hello', category: 'a,b', token: 'secret' }, false)
        ).toBe('q=hello');
    });

    it('allows non-reserved params with site:url:query while keeping reserved params blocked', () => {
        expect(
            buildWebframeNavigateQuery(
                { q: 'hello', category: 'a,b', token: 'secret', theme: 'dark', 'visitor.x': '1' },
                true
            )
        ).toBe('q=hello&category=a%2Cb');
    });

    it('drops extra params if the serialized navigate query exceeds 4 KB', () => {
        const oversized = 'a'.repeat(MAX_WEBFRAME_QUERY_LENGTH + 10);
        expect(buildWebframeNavigateQuery({ q: 'hi', filters: oversized }, true)).toBe('q=hi');
    });
});
