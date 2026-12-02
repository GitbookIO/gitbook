import { headers } from 'next/headers';

import type { SiteCustomizationSettings } from '@gitbook/api';

import { MiddlewareHeaders } from '@/lib/middleware';
import { decodeRisonObject } from '@/lib/rison';

/**
 * Selects the customization settings from the x-gitbook-customization header if present,
 * otherwise returns the original API-provided settings.
 */
export async function getDynamicCustomizationSettings(
    settings: SiteCustomizationSettings
): Promise<SiteCustomizationSettings> {
    const headersList = await headers();
    const extend = headersList.get(MiddlewareHeaders.Customization);

    if (extend) {
        try {
            // We need to decode it first as it is URL encoded, then decode the Rison object
            const unencoded = decodeURIComponent(extend);
            const parsedSettings = decodeRisonObject<SiteCustomizationSettings>(unencoded);

            return parsedSettings;
        } catch (_error) {}
    }

    return settings;
}

/**
 * Validate that the customization settings passed are valid.
 */
export function validateSerializedCustomization(raw: string): boolean {
    try {
        decodeRisonObject(raw);
        return true;
    } catch {
        return false;
    }
}
