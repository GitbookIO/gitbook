import 'server-only';
import type { FallbackFontsLoader, FontLoader } from 'takumi-js';
import { isEmojiImageUrl } from 'takumi-js/helpers/emoji';
import { ImageResponse } from 'takumi-js/response';

import { GITBOOK_RUNTIME } from '@/lib/env';

type ImageResponseInput = ResponseInit & {
    width: number;
    height: number;
    fonts?: FontLoader[];
    loadFallbackFonts?: FallbackFontsLoader;
};

let renderer: ReturnType<typeof createRenderer> | undefined;

/**
 * Render an image response with the renderer shared by every generated image.
 */
export async function renderImageResponse(element: React.ReactNode, options: ImageResponseInput) {
    renderer ??= createRenderer().catch((error) => {
        renderer = undefined;
        throw error;
    });

    const response = new ImageResponse(element, {
        ...options,
        renderer: await renderer,
        images: {
            // Images are inlined as data URLs before the render, so only emoji are downloaded
            allowUrl: isEmojiImageUrl,
            timeout: 5_000,
            maxBytes: 1024 * 1024,
        },
    });

    // The body streams: without waiting, a failed render reaches the client as a 200 with no image
    await response.ready;
    return response;
}

async function createRenderer() {
    // Takumi's default renderer caches up to 128 MiB, the whole memory of a Cloudflare Worker
    const options = { cache: { maxBytes: 16 * 1024 * 1024, images: 'none' } } as const;

    if (GITBOOK_RUNTIME === 'cloudflare') {
        const { default: module, init, Renderer } = await import('takumi-js/wasm');
        await init({ module_or_path: module });
        return new Renderer(options);
    }

    const { Renderer } = await import('takumi-js/node');
    return new Renderer(options);
}
