import { describe, expect, it } from 'bun:test';

import { decycle, retrocycle } from './decycle';

function roundTrip(value: unknown): any {
    return JSON.parse(JSON.stringify(value, decycle()), retrocycle());
}

describe('retrocycle', () => {
    it('restores circular references', () => {
        const schema: any = { type: 'object', properties: {} };
        schema.properties.self = schema;

        const result = roundTrip(schema);

        expect(result.properties.self).toBe(result);
    });

    it('resolves references through an own `constructor` key', () => {
        const team = { type: 'object' };
        const schema = { properties: { constructor: team, owner: team } };

        const result = roundTrip(schema);

        expect(result.properties.owner).toBe(result.properties.constructor);
    });

    it('does not resolve references to inherited members', () => {
        const schema = {
            properties: {
                a: { $reference: '#/__proto__' },
                b: { $reference: '#/constructor/constructor' },
            },
        };

        const result = roundTrip(schema);

        expect(result.properties.a).toEqual({ $reference: '#/__proto__' });
        expect(result.properties.b).toEqual({ $reference: '#/constructor/constructor' });
    });
});
