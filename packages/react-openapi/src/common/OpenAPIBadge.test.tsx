import { describe, expect, it } from 'bun:test';
import { renderToReadableStream } from 'react-dom/server';

import type { OpenAPICustomBadge } from '@gitbook/openapi-parser';

import { OpenAPIBadge, getOperationBadges } from './OpenAPIBadge';

async function render(badge: OpenAPICustomBadge) {
    return new Response(await renderToReadableStream(<OpenAPIBadge badge={badge} />)).text();
}

describe('getOperationBadges', () => {
    it('should keep only the entries with a name', () => {
        const operation: object = {
            'x-badges': [{ name: 'Partner', color: '#22c55e' }, { color: 'red' }, null, 'Beta'],
        };
        expect(getOperationBadges({ operation })).toEqual([{ name: 'Partner', color: '#22c55e' }]);
    });

    it('should add the badges of the tags, unless x-badges has the same one', () => {
        expect(
            getOperationBadges({
                operation: { 'x-badges': [{ name: 'Partner', color: '#22c55e' }] },
                tagBadges: [{ name: 'New' }, { name: 'Partner' }],
            })
        ).toEqual([{ name: 'New' }, { name: 'Partner', color: '#22c55e' }]);
    });

    it('should ignore a value that is not a list', () => {
        const operation: object = { 'x-badges': { name: 'Partner' } };
        expect(getOperationBadges({ operation })).toEqual([]);
        expect(getOperationBadges({ operation: {} })).toEqual([]);
    });
});

describe('OpenAPIBadge', () => {
    it('should set the color', async () => {
        expect(await render({ name: 'Partner', color: 'hsl(120, 50%, 40%)' })).toBe(
            '<div class="openapi-badge openapi-badge-colored" style="--openapi-badge-color:hsl(120, 50%, 40%)">Partner</div>'
        );
    });

    it('should not let a color add other styles', async () => {
        expect(await render({ name: 'Partner', color: 'red;position:fixed' })).toBe(
            '<div class="openapi-badge">Partner</div>'
        );
    });
});
