import { CustomizationCorners } from '@gitbook/api';

import { SiteDefaultIcon } from '../../icon';
import { fetchImage, getTheme } from '../shared';
import { getOGImageColors } from './colors';
import { PageIconTemplate } from './icon';
import type { StyledTemplate } from './parts';
import { SheetTemplate } from './sheet';
import { SpineTemplate } from './spine';
import type { fetchPageData } from '@/components/SitePage';
import type { GitBookSiteContext } from '@/lib/context';
import { getEmojiForCode } from '@/lib/emojis';
import { computeImageFonts } from '@/lib/imageFonts';

/**
 * Templates of the social preview styles a site can pick, by `socialPreview.style` value.
 */
export const STYLED_TEMPLATES: Record<string, StyledTemplate> = {
    spine: SpineTemplate,
    icon: PageIconTemplate,
    sheet: SheetTemplate,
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
    const breadcrumb = (pageTarget?.ancestors ?? []).map((ancestor) => ancestor.title).slice(-2);
    const siteHost = getSiteHost(context);

    const [favicon, logo, { fontFamily, ...fontOptions }] = await Promise.all([
        'icon' in customization.favicon
            ? fetchImage(customization.favicon.icon[theme], { width: 128, height: 128 })
            : null,
        customization.header.logo
            ? fetchImage(customization.header.logo[theme], { height: 112 })
            : null,
        computeImageFonts(customization, {
            regularText: `${description} ${siteHost}`,
            boldText: `${site.title} ${title} ${breadcrumb.join(' ').toUpperCase()}`,
        }),
    ]);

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
            <SiteDefaultIcon
                context={context}
                options={{ size: 'small', theme, border: true }}
                style={{ width: size, height: size }}
            />
        );

    const element = (
        <Template
            siteTitle={site.title}
            siteHost={siteHost}
            title={title}
            description={description}
            breadcrumb={breadcrumb}
            emoji={page?.emoji ? getEmojiForCode(page.emoji) : null}
            logo={logo}
            renderIcon={renderIcon}
            radius={radius}
            fontFamily={fontFamily}
            colors={getOGImageColors(customization, theme)}
        />
    );

    return { element, fontOptions };
}

function getSiteHost(context: GitBookSiteContext) {
    // The published URL is the one people share; the linker follows the request, which can be a proxy
    const url = new URL(
        context.site.urls.published ?? context.linker.toAbsoluteURL(context.linker.toPathInSite(''))
    );
    return `${url.host}${url.pathname.replace(/\/$/, '')}`;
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
