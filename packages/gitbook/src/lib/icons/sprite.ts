import type { InlineIconSource } from '@gitbook/icons/IconSources';

const symbolPattern = /<symbol\b([^>]*)>([\s\S]*?)<\/symbol>/gi;
const idPattern = /\bid="([^"]*)"/i;
const viewBoxPattern = /\bviewBox="([^"]*)"/i;

/**
 * Extract the icons from an SVG document that has one `<symbol>` per icon, by id.
 */
export function parseIconsSprite(sprite: string): Record<string, InlineIconSource> {
    const sources: Record<string, InlineIconSource> = {};

    for (const [, attributes = '', markup = ''] of sprite.matchAll(symbolPattern)) {
        const id = attributes.match(idPattern)?.[1];
        const viewBox = attributes.match(viewBoxPattern)?.[1];
        if (!id || !viewBox) {
            continue;
        }

        // What is left, such as `fill` or `stroke`, applies to all the shapes of the icon.
        const presentation = attributes.replace(idPattern, '').replace(viewBoxPattern, '').trim();
        sources[id] = {
            viewBox,
            markup: presentation ? `<g ${presentation}>${markup}</g>` : markup,
        };
    }

    return sources;
}
