import type { Plugin } from '@scalar/json-magic/bundle';
import { normalize } from '@scalar/openapi-parser';

export const fetchUrlsDefaultConfiguration = {
    limit: 40,
};

export const fetchURLs = (customConfiguration: {
    /**
     * Root URL to resolve relative URLs.
     */
    rootURL: string | null;

    /**
     * Limit the number of requests. Set to `false` to disable the limit.
     */
    limit?: number | false;

    /**
     * Fetch used to load the URLs. Defaults to the global `fetch`.
     */
    fetch?: (url: string) => Promise<Response>;
}): { absolute: Plugin; relative: Plugin } => {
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
        absolute: {
            type: 'loader',
            validate(value) {
                return typeof value === 'string' && getAbsoluteHttpURL(value) !== null;
            },
            exec(value) {
                return loadURL(getAbsoluteHttpURL(value));
            },
        },
        relative: {
            type: 'loader',
            validate(value) {
                return (
                    typeof value === 'string' &&
                    getRelativeHttpURL(value, configuration.rootURL) !== null
                );
            },
            exec(value) {
                return loadURL(getRelativeHttpURL(value, configuration.rootURL));
            },
        },
    };
};

function parseURL(value: string, base?: string): URL | null {
    try {
        return new URL(value, base);
    } catch {
        return null;
    }
}

function isHttpProtocol(url: URL): boolean {
    return url.protocol === 'http:' || url.protocol === 'https:';
}

function getAbsoluteHttpURL(value: string): string | null {
    const url = parseURL(value);
    if (!url || !isHttpProtocol(url)) {
        return null;
    }
    return value;
}

function getRelativeHttpURL(value: string, rootURL: string | null): string | null {
    if (!rootURL) {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith('#')) {
        return null;
    }
    if (parseURL(value)) {
        return null;
    }
    const url = parseURL(value, rootURL);
    if (!url || !isHttpProtocol(url)) {
        return null;
    }
    return url.href;
}
