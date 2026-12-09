import type { Plugin } from '@scalar/json-magic/bundle';
import { normalize } from '@scalar/openapi-parser';

export const fetchUrlsDefaultConfiguration = {
    limit: 40,
};

export const fetchURLs = (customConfiguration: {
    /**
     * Limit the number of requests. Set to `false` to disable the limit.
     */
    limit?: number | false;

    /**
     * Fetch used to load the URLs. Defaults to the global `fetch`.
     */
    fetch?: (url: string) => Promise<Response>;
}): Plugin => {
    // State
    let numberOfRequests = 0;

    // Configuration
    const configuration = {
        ...fetchUrlsDefaultConfiguration,
        ...customConfiguration,
    };

    const loadURL = async (url: string | null) => {
        if (!url) {
            return { ok: false as const };
        }

        // Limit the number of requests
        if (configuration?.limit !== false && numberOfRequests >= configuration?.limit) {
            return { ok: false as const };
        }

        try {
            numberOfRequests++;
            const response = await (configuration.fetch ?? fetch)(url);
            if (!response.ok) {
                return { ok: false as const };
            }
            const text = await response.text();
            // Try to normalize the text to be sure it's a valid JSON or YAML.
            const normalized = await normalize(text);
            return {
                ok: true as const,
                data: normalized,
                raw: text,
            };
        } catch {
            return { ok: false as const };
        }
    };

    return {
        type: 'loader',
        validate(value) {
            return typeof value === 'string' && getHttpURL(value) !== null;
        },
        exec(value) {
            return loadURL(getHttpURL(value));
        },
    };
};

function getHttpURL(value: string): string | null {
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:' ? value : null;
    } catch {
        return null;
    }
}
