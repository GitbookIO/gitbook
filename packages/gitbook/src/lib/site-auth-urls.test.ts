import { expect, it } from 'bun:test';

import { resolveUpstreamAuthURL } from './site-auth-urls';

const siteAuthURL =
    'https://integrations.gitbook.com/v1/integrations/VA-Auth0/installations/i/sites/s/visitor-auth';
const sharedSiteURL = 'https://docs.example.com/docs/key/';

function resolve(args: Parameters<typeof resolveUpstreamAuthURL>[0]) {
    const target = resolveUpstreamAuthURL(args);
    if (!target) throw new Error('Expected an upstream redirect');
    return new URL(target);
}

it.each([null, '/', '/staff?team=one'])(
    'keeps the shared root for Auth0 with location %s',
    (location) => {
        const url = resolve({ siteAuthURL, sharedSiteURL, location });
        expect(url.searchParams.get('location')).toBe(
            location?.startsWith('/staff') ? sharedSiteURL + 'staff?team=one' : sharedSiteURL
        );
    }
);

it('keeps other providers and public sites on relative locations', () => {
    for (const args of [
        { siteAuthURL },
        { siteAuthURL: siteAuthURL.replace('VA-Auth0', 'oidc'), sharedSiteURL },
    ]) {
        const url = resolve({ ...args, location: '/staff' });
        expect(url.searchParams.get('location')).toBe('/staff');
    }
});

it('only sends the shared URL to the GitBook Auth0 endpoint', () => {
    const url = resolve({
        siteAuthURL: siteAuthURL.replace('integrations.gitbook.com', 'other.example.com'),
        sharedSiteURL,
        location: '/',
    });
    expect(url.searchParams.get('location')).toBe('/');
});

it('keeps logout on the shared site and preserves the logout action', () => {
    const url = resolve({
        siteAuthURL: siteAuthURL + '?action=logout',
        sharedSiteURL,
        location: '/../other',
    });
    expect(url.searchParams.get('action')).toBe('logout');
    expect(url.searchParams.get('location')).toBe(sharedSiteURL);
});
