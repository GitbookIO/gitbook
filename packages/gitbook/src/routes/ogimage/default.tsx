import { CustomizationHeaderPreset, type RevisionPageDocument } from '@gitbook/api';
import { colorContrast } from '@gitbook/colors';

import { SiteDefaultIcon } from '../icon';
import { fetchImage, getTheme } from './shared';
import { getAssetURL } from '@/lib/assets';
import type { GitBookSiteContext } from '@/lib/context';
import { computeImageFonts } from '@/lib/imageFonts';

/**
 * Render the default style of the social preview image.
 */
export async function renderDefaultOGImage(
    context: GitBookSiteContext,
    page: RevisionPageDocument | undefined
) {
    const { customization, site } = context;

    // Compute all text to load only the necessary fonts
    const pageTitle = page
        ? page.title.length > 64
            ? `${page.title.slice(0, 64)}...`
            : page.title
        : 'Not found';
    const pageDescription =
        page?.description && page?.title.length <= 64
            ? page.description.length > 164
                ? `${page.description.slice(0, 164)}...`
                : page.description
            : '';

    // Load the fonts
    const fontLoader = async () =>
        computeImageFonts(customization, {
            regularText: pageDescription,
            boldText: `${site.title} ${pageTitle}`,
        });

    const theme = getTheme(customization);
    const useLightTheme = theme === 'light';

    // We have no access to CSS variables, so we'll have to hardcode some values
    const baseColors = { light: '#ffffff', dark: '#111827' };

    let colors = {
        background: baseColors[theme],
        gradient: customization.styling.primaryColor[theme],
        title: customization.styling.primaryColor[theme],
        body: baseColors[useLightTheme ? 'dark' : 'light'], // Invert text on background
    };

    const gridWhite = getAssetURL('images/ogimage-grid-white.png');
    const gridBlack = getAssetURL('images/ogimage-grid-black.png');

    let gridAsset = useLightTheme ? gridBlack : gridWhite;

    switch (customization.header.preset) {
        case CustomizationHeaderPreset.Custom:
            colors = {
                background: customization.header.backgroundColor?.[theme] || colors.background,
                gradient: customization.header.linkColor?.[theme] || colors.gradient,
                title: customization.header.linkColor?.[theme] || colors.title,
                body: colorContrast(
                    customization.header.backgroundColor?.[theme] || colors.background,
                    [baseColors.light, baseColors.dark]
                )!,
            };
            gridAsset = colors.body === baseColors.light ? gridWhite : gridBlack;
            break;

        case CustomizationHeaderPreset.Bold:
            colors = {
                background: customization.styling.primaryColor[theme],
                gradient: colorContrast(customization.styling.primaryColor[theme], [
                    baseColors.light,
                    baseColors.dark,
                ])!,
                title: colorContrast(customization.styling.primaryColor[theme], [
                    baseColors.light,
                    baseColors.dark,
                ])!,
                body: colorContrast(customization.styling.primaryColor[theme], [
                    baseColors.light,
                    baseColors.dark,
                ])!,
            };
            gridAsset = colors.body === baseColors.light ? gridWhite : gridBlack;
            break;
    }

    const faviconLoader = async () => {
        if (customization.header.logo) {
            // Don't load the favicon if we have a logo
            // as it'll not be used.
            return null;
        }

        const faviconSize = {
            width: 48,
            height: 48,
        };

        if ('icon' in customization.favicon) {
            const faviconImage = await fetchImage(customization.favicon.icon[theme], faviconSize);
            if (faviconImage) {
                return <img {...faviconImage} {...faviconSize} alt="Icon" />;
            }
        }

        return (
            <SiteDefaultIcon
                context={context}
                options={{
                    size: 'small',
                    theme,
                    border: true,
                }}
                style={faviconSize}
            />
        );
    };

    const logoLoader = async () => {
        if (!customization.header.logo) {
            return null;
        }

        return await fetchImage(
            useLightTheme ? customization.header.logo.light : customization.header.logo.dark,
            {
                height: 60,
            }
        );
    };

    const [favicon, logo, { fontFamily, ...fontOptions }] = await Promise.all([
        faviconLoader(),
        logoLoader(),
        fontLoader(),
    ]);

    const element = (
        <div
            tw={`justify-between p-20 relative w-full h-full flex flex-col bg-[${colors.background}] text-[${colors.body}]`}
            style={{
                fontFamily,
            }}
        >
            {/* Gradient */}
            <div
                tw="absolute inset-0"
                style={{
                    backgroundImage: `radial-gradient(ellipse 100% 100% at top right , ${colors.gradient},${colors.gradient}00)`,
                    opacity: 0.5,
                }}
            />

            {/* Grid */}
            <img
                tw="absolute inset-0 w-[100vw] h-[100vh]"
                src={(await fetchStaticImage(gridAsset)).src}
                alt="Grid"
            />

            {/* Logo */}
            {logo ? (
                <div tw="flex flex-row">
                    <img {...logo} alt="Logo" tw="h-[60px]" />
                </div>
            ) : (
                <div tw="flex flex-row items-center">
                    {favicon}
                    <h3 tw="text-4xl ml-4 my-0 font-bold">{site.title}</h3>
                </div>
            )}

            {/* Title and description */}
            <div tw="flex flex-col">
                <h1
                    tw={`text-8xl my-0 tracking-tight leading-none text-left text-[${colors.title}] font-bold`}
                >
                    {pageTitle}
                </h1>
                {pageDescription ? (
                    <h2 tw="text-4xl mb-0 mt-8 w-[75%] font-normal">{pageDescription}</h2>
                ) : null}
            </div>
        </div>
    );

    return { element, fontOptions };
}

// oxlint-disable-next-line typescript/no-explicit-any
const staticCache = new Map<string, any>();

/**
 * Get or initialize a value in the static cache.
 */
async function getWithCache<T>(key: string, fn: () => Promise<T>) {
    const cached = staticCache.get(key) as T;
    if (cached) {
        return Promise.resolve(cached);
    }

    const result = await fn();
    staticCache.set(key, result);
    return result;
}

/**
 * Read a static image and cache it in memory.
 */
async function fetchStaticImage(url: string) {
    return getWithCache(`static-image:${url}`, async () => {
        const image = await fetchImage(url);
        if (!image) {
            throw new Error('Failed to fetch static image');
        }

        return image;
    });
}
