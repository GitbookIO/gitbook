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
                const source = sources.find((candidate) => !isWoff(candidate));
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
            // Takumi keeps downloads in a 32 MiB store per fetch function; a fetch of our own lets
            // these text subsets, which rarely serve another image, go with the render
            fetch: (input, init) => fetch(input, init),
        });
        // Downloaded in this request too, see `fetchFont`
        const loaded = await Promise.allSettled(
            subsets.map(async (subset) => ({
                ...subset,
                data: await subset.data(),
                optional: true,
            }))
        );
        // Google Fonts fails the file of a family that has none of the characters: render without it
        return loaded.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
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

    // If for some reason we can't load the font, we'll just use the default one
    if (!lookup) {
        return null;
    }

    return {
        name: lookup.font,
        // Keyed by URL, the renderer decodes the file once and keeps it in its bounded cache
        key: lookup.url,
        style: 'normal' as const,
        weight: input.weight,
        data: await fetchFont(lookup.url),
    };
}

async function loadCustomFont(input: { url: string; weight: 400 | 700 }) {
    const { url, weight } = input;
    return {
        name: 'CustomFont',
        key: url,
        style: 'normal' as const,
        weight,
        // A font that can't be decoded, such as a WOFF file under another name, is left out
        // instead of failing the image
        optional: true,
        data: await fetchFont(url),
    };
}

/**
 * Takumi's WebAssembly build, used on Cloudflare, can't read WOFF.
 */
function isWoff(source: { url: string; format?: string }) {
    const path = URL.parse(source.url)?.pathname ?? source.url;
    return source.format === 'woff' || path.toLowerCase().endsWith('.woff');
}

/**
 * Download a font in the request that renders it, rather than letting the renderer download it
 * once for every request that needs it: Workers tie a download to the request that started it, so
 * the other requests waiting on it would hang if that one were canceled.
 */
async function fetchFont(url: string) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load font from ${url}: ${response.statusText}`);
    }
    return response.arrayBuffer();
}
