import { imageSize } from 'image-size';

import { CustomizationDefaultThemeMode } from '@gitbook/api';

import type { GitBookSiteContext } from '@/lib/context';
import {
    type ResizeImageOptions,
    SizableImageAction,
    checkIsSizableImageURL,
    resizeImage,
} from '@/lib/images';
import { getExtension } from '@/lib/paths';

// Takumi can't decode AVIF, so those images go through the image resizer to become PNG
const UNSUPPORTED_IMAGE_EXTENSIONS = new Set(['.avif']);
const SUPPORTED_IMAGE_TYPES = [
    'image/png',
    'image/apng',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/svg+xml',
];

/**
 * Fetch an image from a URL and inline it as a data URL, with the dimensions to lay it out.
 */
export async function fetchImage(url: string, options?: ResizeImageOptions) {
    // Skip early some images to avoid fetching them
    const parsedURL = new URL(url);

    let response: Response;
    if (
        UNSUPPORTED_IMAGE_EXTENSIONS.has(getExtension(parsedURL.pathname).toLowerCase()) ||
        checkIsSizableImageURL(url) === SizableImageAction.Resize
    ) {
        response = await resizeImage(url, {
            ...options,
            format: 'png',
            bypassSkipCheck: true, // Bypass the check to see if the image can be resized
        });
    } else {
        response = await fetch(url);
    }

    // Filter out unsupported image types
    const contentType = response.headers.get('content-type');
    if (!contentType || !SUPPORTED_IMAGE_TYPES.some((type) => contentType.includes(type))) {
        return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString('base64');
    const src = `data:${contentType};base64,${base64}`;

    try {
        const { width, height } = imageSize(buffer);
        // If we provide a width and height in the options, we always want to use them
        // The resize in cloudflare can fail and will fallback to the original size, which could stretch the image
        // If the image is smaller than the requested size, it will also return the original image
        if (
            (options?.width && options.width !== width) ||
            (options?.height && options.height !== height)
        ) {
            return {
                src,
                width: options.width,
                height: options.height,
            };
        }
        return { src, width: width, height: height };
    } catch {
        return null;
    }
}

export type Theme = CustomizationDefaultThemeMode.Dark | CustomizationDefaultThemeMode.Light;

export function getTheme(customization: GitBookSiteContext['customization']): Theme {
    // If the theme is system, we use the light theme
    if (customization.themes.default === CustomizationDefaultThemeMode.System) {
        return CustomizationDefaultThemeMode.Light;
    }

    return customization.themes.default;
}
