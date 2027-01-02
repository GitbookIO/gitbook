import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import { IconsProvider } from '@gitbook/icons';

import { PageIcon } from './PageIcon';

describe('PageIcon', () => {
    it('gives each copy of an organization icon its own ids', () => {
        const page = { icon: 'custom-acme' };
        const html = renderToStaticMarkup(
            <IconsProvider
                iconSources={{
                    'organization/custom-acme': {
                        viewBox: '0 0 24 24',
                        markup: '<path id="custom-acme__a" d="M0 0h24v24H0z"/><use href="#custom-acme__a"/>',
                    },
                }}
            >
                <PageIcon page={page} />
                <PageIcon page={page} />
            </IconsProvider>
        );

        const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
        const references = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
        expect(new Set(ids).size).toBe(2);
        expect(references).toEqual(ids);
    });

    it('stays blank when the organization no longer has the icon', () => {
        const html = renderToStaticMarkup(<PageIcon page={{ icon: 'custom-deleted' }} />);
        expect(html).toMatch(/^<svg[^>]*><\/svg>$/);
    });
});
