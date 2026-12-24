import { describe, expect, it } from 'bun:test';

import { isSupportedByScalar } from './ScalarApiButton';

describe('isSupportedByScalar', () => {
    const check = (method: string, parameters?: unknown) =>
        isSupportedByScalar({ method, operation: { parameters } as object });

    it('should support the operations of OpenAPI 3.1', () => {
        expect(check('get')).toBe(true);
        expect(check('POST', [{ name: 'page', in: 'query', style: 'form' }])).toBe(true);
        expect(check('get', [null, { $ref: '#/components/parameters/Missing' }])).toBe(true);
        expect(check('get', { name: 'invalid', in: 'querystring' })).toBe(true);
    });

    it('should not support the methods and parameters of OpenAPI 3.2', () => {
        expect(check('query')).toBe(false);
        expect(check('get', [{ name: 'filter', in: 'querystring' }])).toBe(false);
        expect(check('get', [{ name: 'prefs', in: 'cookie', style: 'cookie' }])).toBe(false);
    });
});
