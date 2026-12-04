import { describe, expect, it } from 'bun:test';

import { resolveOpenAPIContext } from '../context';
import { es } from './es';
import { fr } from './fr';
import { checkIsValidLocale } from './index';

describe('regional language variants', () => {
    it.each([
        ['fr-ca', fr],
        ['es-mx', es],
        ['es-419', es],
    ] as const)('accepts %s and resolves its base translation', (locale, expected) => {
        expect(checkIsValidLocale(locale)).toBe(true);

        const resolved = resolveOpenAPIContext({
            locale,
            specUrl: null,
            scalarRuntimeURL: '',
            icons: {} as Parameters<typeof resolveOpenAPIContext>[0]['icons'],
            renderCodeBlock: () => null,
            renderHeading: () => null,
            renderDocument: () => null,
        });

        expect(resolved.translation).toBe(expected);
    });
});
