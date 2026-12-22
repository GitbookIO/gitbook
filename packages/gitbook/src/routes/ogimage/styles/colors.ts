import { CustomizationHeaderPreset } from '@gitbook/api';
import { colorContrast, colorScale, hexToRgbArray, hexToRgba, rgbToOklch } from '@gitbook/colors';

import type { Theme } from '../shared';
import type { GitBookSiteContext } from '@/lib/context';

const LIGHT = '#ffffff';
const DARK = '#111827';

/**
 * Colors of one surface of the image: its background and what is drawn on it.
 */
export type SurfaceColors = {
    background: string;
    text: string;
    muted: string;
    accent: string;
    line: string;
    tint: string;
};

export type OGImageColors = {
    dark: boolean;
    /** The page background, as on the site. */
    page: SurfaceColors;
    /** The site header background, where the logo is designed to sit. */
    header: SurfaceColors;
    /** Whether the header is drawn in a brand color rather than the page background. */
    brandedHeader: boolean;
    primary: string;
};

export function getOGImageColors(
    customization: GitBookSiteContext['customization'],
    theme: Theme
): OGImageColors {
    const dark = theme === 'dark';
    const primaryColor = customization.styling.primaryColor[theme];
    const scale = colorScale(primaryColor, { darkMode: dark });
    const primary = scale[8]!;

    const page: SurfaceColors = {
        background: scale[0]!,
        text: scale[11]!,
        muted: scale[10]!,
        accent: scale[dark ? 9 : 8]!,
        line: scale[5]!,
        tint: scale[4]!,
    };

    const headerBackground =
        customization.header.preset === CustomizationHeaderPreset.Bold
            ? primaryColor
            : customization.header.preset === CustomizationHeaderPreset.Custom
              ? customization.header.backgroundColor?.[theme]
              : undefined;

    return {
        dark,
        page,
        header: headerBackground ? onBrand(headerBackground) : page,
        brandedHeader: Boolean(headerBackground),
        primary,
    };
}

/**
 * Colors for text and lines drawn on a brand-colored background.
 */
export function onBrand(background: string): SurfaceColors {
    const text = contrastText(background);
    return {
        background,
        text,
        muted: hexToRgba(text, 0.78),
        accent: hexToRgba(text, 0.78),
        line: hexToRgba(text, 0.2),
        tint: hexToRgba(text, 0.16),
    };
}

function contrastText(background: string) {
    return colorContrast(background, [LIGHT, DARK]);
}

/**
 * Shift a hex color in OKLCH, to derive lighter, darker or neighboring hues that stay in the brand's family.
 */
export function shiftColor(
    color: string,
    shift: { lightness?: number; chroma?: number; hue?: number; alpha?: number }
) {
    const { L, C, H } = rgbToOklch(hexToRgbArray(color));
    const lightness = Math.min(Math.max(L + (shift.lightness ?? 0), 0), 1);
    const chroma = Math.max(C + (shift.chroma ?? 0), 0);
    const hue = (H + (shift.hue ?? 0) + 360) % 360;
    return `oklch(${lightness.toFixed(3)} ${chroma.toFixed(3)} ${hue.toFixed(1)} / ${shift.alpha ?? 1})`;
}
