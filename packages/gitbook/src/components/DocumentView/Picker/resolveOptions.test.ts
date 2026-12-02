import { describe, expect, it } from 'bun:test';

import { resolvePickerOptions } from './resolveOptions';
import type { DocumentBlockPickerOptionShim } from './types';

const option = (data: DocumentBlockPickerOptionShim['data']): DocumentBlockPickerOptionShim => ({
    object: 'block',
    type: 'picker-option',
    isVoid: true,
    data,
});
const select = (label: string, slug: string, key?: string) =>
    option({ label, action: { action: 'select', slug, key } });

describe('resolvePickerOptions', () => {
    it('keeps the first option sharing a slug and drops empty slugs', () => {
        expect(
            resolvePickerOptions([
                select('SaaS', 'saas', 'edition'),
                select('Cloud', 'SaaS', 'edition'),
                select('🎉', '🎉', 'edition'),
                select('On-premises', 'on-prem', 'edition'),
            ])
        ).toEqual({
            kind: 'select',
            selectKey: 'edition',
            options: [
                { label: 'SaaS', slug: 'saas' },
                { label: 'On-premises', slug: 'on-prem' },
            ],
        });
    });

    it('ignores an invalid key', () => {
        expect(resolvePickerOptions([select('A', 'a', 'constructor')])).toMatchObject({
            selectKey: undefined,
        });
    });

    it('takes its kind from the first option with a target, leaving out the rest', () => {
        const ref = { kind: 'url' as const, url: 'https://example.com/v2' };
        expect(
            resolvePickerOptions([
                option({ label: 'Untargeted' }),
                option({ label: 'v2', ref }),
                select('A', 'a'),
            ])
        ).toEqual({
            kind: 'link',
            options: [{ label: 'v2', ref }],
        });
    });
});
