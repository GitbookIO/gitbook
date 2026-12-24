import { expect, it } from 'bun:test';

import { parseIconsSprite } from './sprite';

it('extracts each icon with the attributes that apply to all its shapes', () => {
    const sprite = [
        '<svg xmlns="http://www.w3.org/2000/svg">',
        '<symbol id="custom-acme" viewBox="0 0 24 24"><path d="M1 2h3"/></symbol>',
        '<symbol id="custom-acme-2" viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M4 5h6"/><path d="M7 8h9"/></symbol>',
        '</svg>',
    ].join('');

    expect(parseIconsSprite(sprite)).toEqual({
        'custom-acme': { viewBox: '0 0 24 24', markup: '<path d="M1 2h3"/>' },
        'custom-acme-2': {
            viewBox: '0 0 16 16',
            markup: '<g fill="none" stroke="currentColor"><path d="M4 5h6"/><path d="M7 8h9"/></g>',
        },
    });
});
