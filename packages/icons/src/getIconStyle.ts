import stylesMap from './data/styles-map.json' with { type: 'json' };
import { isOrganizationIconName, ORGANIZATION_ICON_STYLE } from './organizationIcons';
import type { IconName, IconStyle } from './types';

const cache = new Map<IconName, Map<IconStyle, [string, IconName]>>();

/**
 * Return the style to load an icon from by its name.
 * Some icons are only available for certain styles.
 */
export function getIconStyle(style: IconStyle, icon: IconName): [string, IconName] {
    if (isOrganizationIconName(icon)) {
        return [ORGANIZATION_ICON_STYLE, icon];
    }

    const cached = cache.get(icon)?.get(style);

    if (cached) {
        return cached;
    }

    // Check for exceptions
    let result = [style, icon] as [string, IconName];

    for (const [onlyStyle, icons] of Object.entries(stylesMap)) {
        if (icons.includes(icon)) {
            result = [onlyStyle, icon];
            break;
        }
    }

    if (!cache.has(icon)) {
        cache.set(icon, new Map());
    }
    cache.get(icon)?.set(style, result);

    return result;
}
