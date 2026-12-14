import { CustomizationCorners } from '@gitbook/api';

import { SiteDefaultIcon } from '../../icon';
import { fetchImage, getTheme } from '../shared';
import { getOGImageColors } from './colors';
import { GlowTemplate } from './glow';
import type { StyledTemplate } from './parts';
import { SpotlightTemplate } from './spotlight';
import { WindowTemplate } from './window';
import type { fetchPageData } from '@/components/SitePage';
import type { GitBookSiteContext } from '@/lib/context';
import { getEmojiForCode } from '@/lib/emojis';
import { computeImageFonts } from '@/lib/imageFonts';

/**
 * Templates of the social preview styles a site can pick, by `socialPreview.style` value.
 */
export const STYLED_TEMPLATES: Record<string, StyledTemplate> = {
    glow: GlowTemplate,
    window: WindowTemplate,
    spotlight: SpotlightTemplate,
};

type PageTarget = Awaited<ReturnType<typeof fetchPageData>>['pageTarget'];

/**
 * Render the social preview image in one of the styles a site can pick.
 */
export async function renderStyledOGImage(
    context: GitBookSiteContext,
    pageTarget: PageTarget,
    Template: StyledTemplate
) {
    const { customization, site } = context;
    const page = pageTarget?.page;
    const theme = getTheme(customization);

    const title = page?.title ?? 'Not found';
    const description = page?.description ?? '';
    const breadcrumb = getBreadcrumb(pageTarget);
    const initial = site.title.slice(0, 1).toUpperCase();

    const [favicon, logo, { fontFamily, ...fontOptions }] = await Promise.all([
        'icon' in customization.favicon
            ? fetchImage(customization.favicon.icon[theme], { width: 128, height: 128 })
            : null,
        customization.header.logo
            ? fetchImage(customization.header.logo[theme], { height: 112 })
            : null,
        computeImageFonts(customization, {
            regularText: `${description} ${breadcrumb.join(' ')}`,
            boldText: `${site.title} ${initial} ${title}`,
        }),
    ]);

    // What the default icon shows, also when the site's icon image couldn't be loaded
    const iconGlyph = favicon
        ? null
        : 'emoji' in customization.favicon
          ? getEmojiForCode(customization.favicon.emoji)
          : initial;
    const radius = getCornerRadius(customization.styling.corners);
    const renderIcon = (size: number) =>
        favicon ? (
            <img
                src={favicon.src}
                width={size}
                height={size}
                alt=""
                style={{ borderRadius: (radius * size) / 48 }}
            />
        ) : (
            // The icon's letter has a fixed size, so the whole 48px icon is scaled instead of resized
            <div style={{ position: 'relative', display: 'flex', width: size, height: size }}>
                <SiteDefaultIcon
                    context={context}
                    options={{ size: 'small', theme, border: true }}
                    style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: 48,
                        height: 48,
                        transform: `scale(${size / 48})`,
                        transformOrigin: 'top left',
                    }}
                />
            </div>
        );

    const element = (
        <Template
            siteTitle={site.title}
            title={title}
            description={description}
            breadcrumb={breadcrumb}
            emoji={page?.emoji ? getEmojiForCode(page.emoji) : null}
            logo={logo}
            renderIcon={renderIcon}
            iconGlyph={iconGlyph}
            radius={radius}
            fontFamily={fontFamily}
            colors={getOGImageColors(customization, theme)}
        />
    );

    return { element, fontOptions };
}

/**
 * Titles of the closest parent pages, keeping only the closest one when both wouldn't fit on a line.
 */
function getBreadcrumb(pageTarget: PageTarget) {
    const titles = (pageTarget?.ancestors ?? []).map((ancestor) => ancestor.title).slice(-2);
    return titles.join('').length > 36 ? titles.slice(-1) : titles;
}

function getCornerRadius(corners: CustomizationCorners | undefined) {
    switch (corners) {
        case CustomizationCorners.Straight:
            return 4;
        case CustomizationCorners.Circular:
            return 24;
        default:
            return 12;
    }
}
