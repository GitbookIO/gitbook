import { redirect } from 'next/navigation';

import { getCacheTag } from '@gitbook/cache-tags';

import { renderDefaultOGImage } from './default';
import { STYLED_TEMPLATES, renderStyledOGImage } from './styles';
import { type PageParams, fetchPageData } from '@/components/SitePage';
import type { GitBookSiteContext } from '@/lib/context';
import { renderImageResponse } from '@/lib/imageResponse';
import { getResizedImageURL } from '@/lib/images';

/**
 * Render the OpenGraph image for a site content.
 */
export async function serveOGImage(baseContext: GitBookSiteContext, params: PageParams) {
    const { context, pageTarget } = await fetchPageData(baseContext, params);
    const { customization, imageResizer } = context;

    // If user configured a custom social preview, we redirect to it.
    if (customization.socialPreview.url) {
        redirect(
            await getResizedImageURL(imageResizer, customization.socialPreview.url, {
                width: 1200,
                height: 630,
            })
        );
    }

    // @ts-expect-error -- `style` isn't in the pinned @gitbook/api yet; remove when bumping it.
    const style: unknown = customization.socialPreview.style;
    const Template =
        typeof style === 'string' && Object.hasOwn(STYLED_TEMPLATES, style)
            ? STYLED_TEMPLATES[style]
            : null;

    const { element, fontOptions } = Template
        ? await renderStyledOGImage(context, pageTarget, Template)
        : await renderDefaultOGImage(context, pageTarget?.page);

    return renderImageResponse(element, {
        width: 1200,
        height: 630,
        ...fontOptions,
        headers: {
            // We don't want to cache the image for too long in the browser
            'cache-control': baseContext.siteChangeRequest
                ? 'private, no-store'
                : 'public, max-age=300, s-maxage=31536000',
            'cache-tag': [
                getCacheTag({
                    tag: 'site',
                    site: baseContext.site.id,
                }),
                getCacheTag({
                    tag: 'space',
                    space: baseContext.space.id,
                }),
            ].join(','),
        },
    });
}
