import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';

import {
    getAllowedScopedWebframeHosts,
    getExpectedScopedWebframeHost,
    getIntegrationContentHost,
    getIntegrationContentSubdomain,
    getIntegrationFirstPartyDomains,
    getLegacyIntegrationContentHost,
    normalizeIntegrationContentBaseDomain,
} from './webframe-origin';
import { extractIntegrationNameFromPath } from './webframe-query';

const RFC1123_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

describe('getIntegrationContentSubdomain', () => {
    it('uses DNS-safe lowercase names directly', () => {
        expect(getIntegrationContentSubdomain('mermaid')).toBe('mermaid');
        expect(getIntegrationContentSubdomain('my-explorer')).toBe('my-explorer');
        expect(getIntegrationContentSubdomain('a')).toBe('a');
        expect(getIntegrationContentSubdomain('a'.repeat(63))).toBe('a'.repeat(63));
    });

    it('hashes legacy, reserved, double-hyphen, and overlong names deterministically with sha256', () => {
        const cases = [
            'content',
            'www',
            'My_App',
            'my.app',
            'foo--bar',
            'xn--punycode',
            '-leading',
            'trailing-',
            '___',
            'a'.repeat(64),
            `${'a'.repeat(40)}-${'b'.repeat(40)}`,
        ];

        const seen = new Set<string>();
        for (const name of cases) {
            const label = getIntegrationContentSubdomain(name);
            expect(label).toMatch(RFC1123_LABEL_REGEX);
            expect(label.length).toBeLessThanOrEqual(63);
            expect(label.startsWith('int--')).toBe(true);
            expect(label.slice(2, 4)).not.toBe('--');

            const expectedHash = createHash('sha256').update(name).digest('hex').slice(0, 16);
            expect(label.endsWith(expectedHash)).toBe(true);
            expect(seen.has(label)).toBe(false);
            seen.add(label);
        }
    });

    it('matches shared cross-repo golden label vectors', () => {
        expect(getIntegrationContentSubdomain('mermaid')).toBe('mermaid');
        expect(getIntegrationContentSubdomain('content')).toBe('int--content-ed7002b439e9ac84');
        expect(getIntegrationContentSubdomain('www')).toBe('int--www-7c2ecd07f1556484');
        expect(getIntegrationContentSubdomain('My_App')).toBe('int--my-app-0e86b84b266ac700');
        expect(getIntegrationContentSubdomain('my.app')).toBe('int--my-app-13d7e3377ba69d63');
        expect(getIntegrationContentSubdomain('foo--bar')).toBe('int--foo-bar-83295a09313f7756');
        expect(getIntegrationContentSubdomain('___')).toBe('int--bda251550bf0478f');
    });
});

describe('getIntegrationFirstPartyDomains and getExpectedScopedWebframeHost', () => {
    it('accepts both the base domain and the legacy content.<base> env value', () => {
        expect(normalizeIntegrationContentBaseDomain('gitbookintegrations.com')).toBe(
            'gitbookintegrations.com'
        );
        expect(normalizeIntegrationContentBaseDomain('content.gitbookintegrations.com')).toBe(
            'gitbookintegrations.com'
        );

        for (const contentHost of ['gitbookintegrations.com', 'content.gitbookintegrations.com']) {
            expect(
                getIntegrationFirstPartyDomains({
                    integrationName: 'my-explorer',
                    contentHost,
                    integrationsHost: 'integrations.gitbook.com',
                })
            ).toEqual([
                'integrations.gitbook.com',
                'my-explorer.gitbookintegrations.com',
                'content.gitbookintegrations.com',
            ]);
            expect(
                getExpectedScopedWebframeHost({
                    integrationName: 'my-explorer',
                    contentHost,
                    integrationsHost: 'integrations.gitbook.com',
                })
            ).toBe('my-explorer.gitbookintegrations.com');
            expect(
                getAllowedScopedWebframeHosts({
                    integrationName: 'my-explorer',
                    contentHost,
                    integrationsHost: 'integrations.gitbook.com',
                })
            ).toEqual(['my-explorer.gitbookintegrations.com']);
            expect(
                getAllowedScopedWebframeHosts({
                    integrationName: 'content',
                    contentHost,
                    integrationsHost: 'integrations.gitbook.com',
                })
            ).toEqual(['int--content-ed7002b439e9ac84.gitbookintegrations.com']);
        }
    });

    it('falls back to the single host for unscoped domains and fails closed for scoped hosts in prod', () => {
        expect(
            getIntegrationContentHost(
                'my-explorer',
                'integrations.gitbook.com',
                'integrations.gitbook.com'
            )
        ).toBe('integrations.gitbook.com');
        expect(
            getLegacyIntegrationContentHost('integrations.gitbook.com', 'integrations.gitbook.com')
        ).toBeNull();
        expect(
            getIntegrationFirstPartyDomains({
                integrationName: 'my-explorer',
                contentHost: 'integrations.gitbook.com',
                integrationsHost: 'integrations.gitbook.com',
            })
        ).toEqual(['integrations.gitbook.com']);
        expect(
            getExpectedScopedWebframeHost({
                integrationName: 'my-explorer',
                contentHost: 'integrations.gitbook.com',
                integrationsHost: 'integrations.gitbook.com',
            })
        ).toBeNull();
        expect(
            getAllowedScopedWebframeHosts({
                integrationName: 'my-explorer',
                contentHost: 'integrations.gitbook.com',
                integrationsHost: 'integrations.gitbook.com',
            })
        ).toEqual([]);
        expect(
            getAllowedScopedWebframeHosts({
                integrationName: 'my-explorer',
                contentHost: 'localhost:8080',
                integrationsHost: 'localhost:8080',
                allowSharedHost: true,
            })
        ).toEqual(['localhost:8080']);
    });
});

describe('extractIntegrationNameFromPath', () => {
    it('extracts valid integration segments and rejects traversal or encoded slashes', () => {
        expect(extractIntegrationNameFromPath('/v1/integrations/my-explorer/integration')).toBe(
            'my-explorer'
        );
        expect(extractIntegrationNameFromPath('/v1/integrations/My_App/installations/1/site')).toBe(
            'My_App'
        );
        expect(extractIntegrationNameFromPath('/v1/integrations/foo%2Fbar/integration')).toBeNull();
        expect(extractIntegrationNameFromPath('/v1/integrations/../other/integration')).toBeNull();
        expect(extractIntegrationNameFromPath('/v1/integrations/my-explorer')).toBeNull();
    });
});
