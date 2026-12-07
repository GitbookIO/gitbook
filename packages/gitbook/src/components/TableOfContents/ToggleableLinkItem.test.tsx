import { describe, expect, it } from 'bun:test';
import { PathParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { IconsProvider } from '@gitbook/icons';

import { ToggleableLinkItem } from './ToggleableLinkItem';

function render(pathnames: string[]) {
    return renderToStaticMarkup(
        <IconsProvider assetsURL="https://icons.example.com">
            <PathParamsContext.Provider value={{ pagePath: 'parent/child' }}>
                <ToggleableLinkItem
                    href="/parent"
                    pathnames={pathnames}
                    insights={undefined}
                    descendants={<ul data-testid="descendants" />}
                >
                    Parent
                </ToggleableLinkItem>
            </PathParamsContext.Provider>
        </IconsProvider>
    );
}

describe('ToggleableLinkItem', () => {
    it('renders the children of the active tree expanded on the server', () => {
        const html = render(['parent']);

        expect(html).toContain('data-testid="descendants"');
        expect(html).not.toContain('height:0');
        expect(html).not.toContain('opacity:0');
    });

    it('does not render the children of an inactive tree', () => {
        expect(render(['other'])).not.toContain('data-testid="descendants"');
    });
});
