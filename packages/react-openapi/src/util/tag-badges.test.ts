import { describe, expect, it } from 'bun:test';

import { resolveTagBadges } from './tag-badges';

describe('resolveTagBadges', () => {
    const tags = [
        { name: 'pets', kind: 'nav', summary: 'Pets' },
        { name: 'partner', kind: 'badge', summary: 'Partner only' },
        { name: 'new', kind: 'badge' },
        { name: 'secret', kind: 'badge', 'x-internal': true },
        { name: 'admins', kind: 'audience' },
    ];

    it('should keep the badge tags of the operation, in its order', () => {
        const operation = {
            tags: ['new', 'pets', 'partner', 'secret', 'admins', 'unknown', 'new'],
        };
        expect(resolveTagBadges({ tags, operation })).toEqual([
            { name: 'new' },
            { name: 'Partner only' },
        ]);
    });

    it('should return no badge without tags', () => {
        expect(resolveTagBadges({ tags, operation: {} })).toEqual([]);
        expect(resolveTagBadges({ tags: undefined, operation: { tags: ['new'] } })).toEqual([]);
    });
});
