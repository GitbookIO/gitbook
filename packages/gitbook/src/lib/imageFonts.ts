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

        return { fontFamily, fonts, loadFallbackFonts } as const;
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
                    (candidate) => candidate.format !== 'woff' && !candidate.url.endsWith('.woff')
                );
                if (!source) {
                    return null;
                }

                return loadCustomFont({ url: source.url, weight: weight as 400 | 700 });
            })
        )
    ).filter(filterOutNullable);

    return { fontFamily: 'CustomFont', fonts, loadFallbackFonts } as const;
}

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;
const MATH_SYMBOL = /\p{Sm}/u;
const OTHER_SYMBOL = /\p{So}/u;

/**
 * Noto family for each script the site fonts may not cover, matching what next/og loaded.
 */
const SCRIPT_FAMILIES: [script: RegExp, family: string][] = [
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

function getFallbackFamilies(character: string, hasKana: boolean): string[] {
    // Next to kana, Han characters take their Japanese forms; Simplified Chinese covers the rest
    if (HAN.test(character)) {
        return hasKana ? ['Noto Sans JP', 'Noto Sans SC'] : ['Noto Sans SC'];
    }
    if (MATH_SYMBOL.test(character)) {
        return ['Noto Sans Math'];
    }
    if (OTHER_SYMBOL.test(character)) {
        return ['Noto Sans Symbols', 'Noto Sans Symbols 2'];
    }

    const match = SCRIPT_FAMILIES.find(([script]) => script.test(character));
    return [match ? match[1] : 'Noto Sans'];
}

/**
 * Load Noto fonts from Google Fonts for the characters that no loaded font draws.
 */
async function loadFallbackFonts(characters: string[]) {
    const hasKana = characters.some((character) => KANA.test(character));
    const families = new Set(
        characters.flatMap((character) => getFallbackFamilies(character, hasKana))
    );

    try {
        const subsets = await googleFonts({
            families: Array.from(families, (name) => ({ name, weight: [400, 700] })),
            text: characters.join(''),
            // One deadline for the stylesheet and the font files, instead of the 30s default per request
            signal: AbortSignal.timeout(5_000),
        });
        // Google Fonts fails the file of a family that has none of the characters: render without it
        return subsets.map((subset) => ({ ...subset, optional: true }));
    } catch {
        // Missing glyphs are better than failing the whole image
        return undefined;
    }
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
