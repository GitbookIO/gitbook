import { describe, expect, it } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { Link, LinkContext } from './Link';

function render(href: string) {
    return renderToStaticMarkup(
        <LinkContext.Provider
            value={{
                externalTarget: '_blank',
                isExternalServer: (link) => !link.startsWith('https://docs.example.com/'),
            }}
        >
            <Link href={href}>Open</Link>
        </LinkContext.Provider>
    );
}

describe('Link', () => {
    it('opens a file of the site like the external storage link it replaces', () => {
        expect(render('https://docs.example.com/section/~gitbook/file/abc/report.pdf')).toContain(
            'target="_blank"'
        );
    });

    it('keeps the pages of the site in the window', () => {
        expect(render('https://docs.example.com/section/page')).not.toContain('target=');
    });
});
