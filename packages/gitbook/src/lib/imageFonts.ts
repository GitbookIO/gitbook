import QuickLRU from 'quick-lru';
import { googleFonts } from 'takumi-js/helpers';

import { CustomizationDefaultFont } from '@gitbook/api';
import { type FontWeight, getDefaultFont } from '@gitbook/fonts';

import { getFontSourcesToPreload } from '@/fonts/custom';
import type { GitBookSiteContext } from '@/lib/context';
import { filterOutNullable } from '@/lib/typescript';

type ComputeFontsInput = {
    regularText: string;
    boldText: string;
};

// Google fonts are more likely to be reused, so we keep a larger cache
const googleFontsCache = new QuickLRU<string, unknown>({ maxSize: 50 });

// Custom fonts are less likely to be reused, so we keep a smaller cache
const customFontsCache = new QuickLRU<string, unknown>({ maxSize: 10 });

export async function computeImageFonts(
    customization: GitBookSiteContext['customization'],
    input: ComputeFontsInput
) {
    // Google fonts
    if (typeof customization.styling.font === 'string') {
        const fontFamily = customization.styling.font ?? CustomizationDefaultFont.Inter;

        const fonts = (
            await Promise.all([
                loadGoogleFont({ font: fontFamily, text: input.regularText, weight: 400 }),
                loadGoogleFont({ font: fontFamily, text: input.boldText, weight: 700 }),
            ])
        ).filter(filterOutNullable);

        return { fontFamily, fonts } as const;
    }

    // Custom fonts
    // We only load the primary font weights for now
    const primaryFontWeights = getFontSourcesToPreload(customization.styling.font);

    const fonts = (
        await Promise.all(
            primaryFontWeights.map((face) => {
                const { weight, sources } = face;
                // Takumi's WebAssembly build, used on Cloudflare, can't read WOFF
                const source = sources.find(
                    (source) => source.format !== 'woff' && !source.url.endsWith('.woff')
                );
                if (!source) {
                    return null;
                }

                return loadCustomFont({ url: source.url, weight: weight as 400 | 700 });
            })
        )
    ).filter(filterOutNullable);

    return { fontFamily: 'CustomFont', fonts } as const;
}

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;

/**
 * Noto family for each script the site fonts may not cover, matching what next/og loaded.
 */
const FALLBACK_FAMILIES: [script: RegExp, family: string][] = [
    [KANA, 'Noto Sans JP'],
    [/\p{Script=Hangul}/u, 'Noto Sans KR'],
    [/\p{Script=Arabic}/u, 'Noto Sans Arabic'],
    [/\p{Script=Hebrew}/u, 'Noto Sans Hebrew'],
    [/\p{Script=Thai}/u, 'Noto Sans Thai'],
    [/\p{Script=Devanagari}/u, 'Noto Sans Devanagari'],
    [/\p{Script=Bengali}/u, 'Noto Sans Bengali'],
    [/\p{Script=Tamil}/u, 'Noto Sans Tamil'],
    [/\p{Script=Telugu}/u, 'Noto Sans Telugu'],
    [/\p{Script=Kannada}/u, 'Noto Sans Kannada'],
    [/\p{Script=Malayalam}/u, 'Noto Sans Malayalam'],
];

const OTHER_FALLBACK_FAMILIES = [
    'Noto Sans',
    'Noto Sans Symbols',
    'Noto Sans Symbols 2',
    'Noto Sans Math',
];

/**
 * Load Noto fonts from Google Fonts for the characters that no loaded font draws.
 */
export async function loadFallbackFonts(characters: string[]) {
    // Each family is requested for its own characters only: Google Fonts fails a font request
    // when the family has none of them.
    const textByFamily = new Map<string, string>();
    const add = (family: string, character: string) => {
        textByFamily.set(family, (textByFamily.get(family) ?? '') + character);
    };

    // Next to kana, Han characters take their Japanese forms, so the Japanese font goes first.
    // Simplified Chinese still covers the characters it lacks.
    const hasKana = characters.some((character) => KANA.test(character));
    if (hasKana) {
        textByFamily.set('Noto Sans JP', '');
    }

    for (const character of characters) {
        if (HAN.test(character)) {
            if (hasKana) {
                add('Noto Sans JP', character);
            }
            add('Noto Sans SC', character);
            continue;
        }

        const match = FALLBACK_FAMILIES.find(([script]) => script.test(character));
        for (const family of match ? [match[1]] : OTHER_FALLBACK_FAMILIES) {
            add(family, character);
        }
    }

    const fonts = await Promise.all(
        Array.from(textByFamily, async ([name, text]) => {
            try {
                const subsets = await googleFonts({
                    families: [{ name, weight: [400, 700] }],
                    text,
                    // Without it, a stalled request holds the image for the 30s default
                    timeout: 5_000,
                });
                // Download now: a failed font is dropped here, instead of failing the whole image
                return await Promise.all(
                    subsets.map(async (subset) => ({ ...subset, data: await subset.data() }))
                );
            } catch {
                return [];
            }
        })
    );

    return fonts.flat();
}

async function loadGoogleFont(input: {
    font: CustomizationDefaultFont;
    text: string;
    weight: FontWeight;
}) {
    const lookup = getDefaultFont({
        font: input.font,
        text: input.text,
        weight: input.weight,
    });

    // If we found a font file, load it
    if (lookup) {
        return getWithCache(googleFontsCache, lookup.url, async () => {
            const response = await fetch(lookup.url);
            if (!response.ok) {
                throw new Error(`Failed to load font from ${lookup.url}: ${response.statusText}`);
            }
            const data = await response.arrayBuffer();
            return {
                name: lookup.font,
                data,
                style: 'normal' as const,
                weight: input.weight,
            };
        });
    }

    // If for some reason we can't load the font, we'll just use the default one
    return null;
}

async function loadCustomFont(input: { url: string; weight: 400 | 700 }) {
    const { url, weight } = input;
    return getWithCache(customFontsCache, `${url}:${weight}`, async () => {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Failed to load custom font from ${url}: ${response.statusText}`);
        }

        const data = await response.arrayBuffer();

        return {
            name: 'CustomFont',
            data,
            style: 'normal' as const,
            weight,
        } as const;
    });
}

/**
 * Simple in-memory cache to avoid loading the same font multiple times.
 */
function getWithCache<T>(
    cache: QuickLRU<string, unknown>,
    key: string,
    fn: () => Promise<T>
): Promise<T> {
    const cached = cache.get(key);
    if (cached) {
        return cached as Promise<T>;
    }

    const promise = fn().catch((error) => {
        // Remove the failed promise from cache so it can be retried
        cache.delete(key);
        throw error;
    });
    cache.set(key, promise);
    return promise;
}
