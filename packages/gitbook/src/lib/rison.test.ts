import { describe, expect, it } from 'bun:test';

import { validateSerializedCustomization } from './customization';
import { decodeRison, decodeRisonObject } from './rison';

describe('safe rison decoding', () => {
    it('decodes legitimate rison payloads', () => {
        expect(decodeRison<Record<string, unknown>>('(site:site_1,flags:!(a,b))')).toStrictEqual({
            site: 'site_1',
            flags: ['a', 'b'],
        });
        expect(decodeRisonObject<Record<string, unknown>>('styling:(theme:clean)')).toStrictEqual({
            styling: { theme: 'clean' },
        });
        expect(validateSerializedCustomization('styling:(theme:clean)')).toBe(true);
    });

    it('rejects payloads that alter object prototypes or set reserved keys', () => {
        expect(() => decodeRison('(__proto__:(polluted:!t))')).toThrow();
        expect(() => decodeRison('(__proto__:!n)')).toThrow();
        expect(() => decodeRison('(nested:(constructor:(prototype:(x:1))))')).toThrow();
        expect(() => decodeRison('(items:!((prototype:(x:1))))')).toThrow();
        expect(validateSerializedCustomization('__proto__:(ai:(mode:search))')).toBe(false);
        expect(validateSerializedCustomization('constructor:(x:1)')).toBe(false);
        expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
    });
});
