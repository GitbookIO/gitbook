import { describe, expect, it } from 'bun:test';

import { OPERATION_METHODS, getPathItemOperation } from './operations';

describe('getPathItemOperation', () => {
    it('should find the operation of every method, in any casing', () => {
        for (const method of OPERATION_METHODS) {
            const operation = { summary: method };
            const pathItem = { [method]: operation };
            expect(getPathItemOperation({ pathItem, method })).toBe(operation);
            expect(getPathItemOperation({ pathItem, method: method.toUpperCase() })).toBe(
                operation
            );
        }
    });

    it('should ignore keys that are not methods and malformed operations', () => {
        const pathItem = {
            description: 'Path',
            parameters: [],
            additionalOperations: {},
            get: 'invalid',
            post: [],
        };
        for (const method of [...Object.keys(pathItem), 'put', 'constructor', '__proto__']) {
            expect(getPathItemOperation({ pathItem, method })).toBeNull();
        }
    });

    it('should find additional operations by their exact method', () => {
        const operation = { summary: 'Copy' };
        const pathItem = { additionalOperations: { COPY: operation, Notify: [] } };
        expect(getPathItemOperation({ pathItem, method: 'COPY' })).toBe(operation);
        for (const method of ['copy', 'Notify', 'constructor']) {
            expect(getPathItemOperation({ pathItem, method })).toBeNull();
        }
    });
});
