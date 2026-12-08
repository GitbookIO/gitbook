import { describe, expect, it } from 'bun:test';
import { isValidElement } from 'react';

import { formatPath } from './formatPath';
import { getStatusCodeClassName } from './utils';

describe('formatPath', () => {
    it('boxes path variables, showing their value once typed', () => {
        const variables = formatPath({
            path: '/pets/{petId}/toys/{toyId}',
            values: { petId: '42' },
        })
            .filter(
                (part) =>
                    isValidElement<{ className?: string }>(part) &&
                    part.props.className === 'openapi-path-variable'
            )
            .map((part) => (part.props as { children: string }).children);
        expect(variables).toEqual(['42', '{toyId}']);
    });
});

describe('getStatusCodeClassName', () => {
    it('names each status class after a badge style', () => {
        expect([101, 200, 301, 404, 500].map(getStatusCodeClassName)).toEqual([
            'informational',
            'success',
            'redirection',
            'error',
            'error',
        ]);
    });
});
