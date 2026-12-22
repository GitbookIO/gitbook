import { describe, expect, it } from 'bun:test';

import { TRANSLATION_LANGUAGE_ENUM } from '@gitbook/api';
import { checkIsValidLocale } from '@gitbook/react-openapi';

import { de } from './de';
import { es } from './es';
import { fr } from './fr';
import { isAvailableLanguage, languageLocales, languages, loadLanguage } from './index';

describe('API translation language parity', () => {
    it('loads a valid translation bundle for every registered language', async () => {
        for (const locale of languageLocales) {
            expect(isAvailableLanguage(locale)).toBe(true);

            const language = await loadLanguage(locale);
            expect(language).not.toBeNull();
            expect(language.locale).toBe(locale);
            expect(language.language).toBe(languages[locale].language);
            expect(language.flag).toBe(languages[locale].flag);
        }
    });

    it('loads a valid translation bundle for every API translation language', async () => {
        for (const locale of TRANSLATION_LANGUAGE_ENUM) {
            expect(isAvailableLanguage(locale)).toBe(true);

            const language = await loadLanguage(locale);
            expect(language).not.toBeNull();
            expect(language.locale).toBe(locale);
            expect(language.language).toBe(languages[locale].language);
            expect(language.flag).toBe(languages[locale].flag);
        }
    });

    it('accepts every regional API translation language whose base language exists in react-openapi', () => {
        for (const locale of TRANSLATION_LANGUAGE_ENUM) {
            const baseLocale = locale.split('-')[0];
            // zh-tw is Traditional Chinese, whereas react-openapi's zh is Simplified Chinese.
            if (
                baseLocale &&
                baseLocale !== locale &&
                locale !== 'zh-tw' &&
                checkIsValidLocale(baseLocale)
            ) {
                expect(checkIsValidLocale(locale)).toBe(true);
            }
        }
    });
});

describe('regional language variants', () => {
    it.each([
        ['fr-ca', fr],
        ['es-mx', es],
        ['es-419', es],
    ] as const)('loads %s with its own metadata and the base strings', async (locale, base) => {
        expect(isAvailableLanguage(locale)).toBe(true);

        const language = await loadLanguage(locale);

        expect(language).toEqual({ ...base, ...languages[locale] });
        expect(language.locale).toBe(locale);
    });
});

describe('informal German', () => {
    it('loads with its own metadata and the same keys as formal German', async () => {
        const language = await loadLanguage('de-informal');

        expect(language).toMatchObject(languages['de-informal']);
        expect(Object.keys(language)).toEqual(Object.keys(de));
        expect(language.ai_chat_context_title).not.toBe(de.ai_chat_context_title);
    });

    it('never addresses the reader formally', async () => {
        const language = await loadLanguage('de-informal');
        const formal = Object.values(language).filter((value) =>
            /\b(Sie|Ihnen|Ihr(e[mnrs]?)?)\b/.test(value)
        );

        expect(formal).toEqual([]);
    });
});
