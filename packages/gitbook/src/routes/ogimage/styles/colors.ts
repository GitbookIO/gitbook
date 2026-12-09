import { CustomizationHeaderPreset } from '@gitbook/api';
import { colorContrast, colorScale } from '@gitbook/colors';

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
    onPrimary: string;
    scale: string[];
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
        onPrimary: contrastText(primary),
        scale,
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
        muted: withAlpha(text, 0.78),
        accent: withAlpha(text, 0.78),
        line: withAlpha(text, 0.2),
        tint: withAlpha(text, 0.16),
    };
}

export function contrastText(background: string) {
    return colorContrast(background, [LIGHT, DARK]) ?? LIGHT;
}

/**
 * Apply an opacity to a hex color.
 */
export function withAlpha(color: string, alpha: number) {
    const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
    if (!hex) {
        return color;
    }
    const [r, g, b] = [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
