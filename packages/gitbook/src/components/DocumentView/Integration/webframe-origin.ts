import { createHash } from 'node:crypto';

const DIRECT_DNS_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RESERVED_INTEGRATION_SUBDOMAINS = new Set(['content', 'www']);
const LEGACY_INTEGRATION_CONTENT_SUBDOMAIN = 'content';
const LEGACY_INTEGRATION_CONTENT_PREFIX = `${LEGACY_INTEGRATION_CONTENT_SUBDOMAIN}.`;
const HASHED_LABEL_PREFIX = 'int--';
const HASH_SUFFIX_LENGTH = 16;
const MAX_DNS_LABEL_LENGTH = 63;

/**
 * Normalize the configured integration content host to its base domain.
 * Accepts both the base domain (`gitbookintegrations.com`) and the legacy
 * `content.<base>` host so deployments do not depend on env-var timing.
 */
export function normalizeIntegrationContentBaseDomain(contentHost: string): string {
    const normalized = contentHost.trim().toLowerCase();
    if (normalized.startsWith(LEGACY_INTEGRATION_CONTENT_PREFIX)) {
        const rest = normalized.slice(LEGACY_INTEGRATION_CONTENT_PREFIX.length);
        if (rest.includes('.')) {
            return rest;
        }
    }
    return normalized;
}

/**
 * Derive a deterministic RFC 1123 DNS label for an integration.
 * DNS-safe lowercase names are used directly; legacy names (uppercase, dots, underscores,
 * >63 chars, double hyphens) and reserved labels fall back to `int--<prefix>-<sha256>`.
 */
export function getIntegrationContentSubdomain(integrationName: string): string {
    if (
        DIRECT_DNS_LABEL_REGEX.test(integrationName) &&
        !integrationName.includes('--') &&
        !RESERVED_INTEGRATION_SUBDOMAINS.has(integrationName)
    ) {
        return integrationName;
    }

    const hash = createHash('sha256')
        .update(integrationName)
        .digest('hex')
        .slice(0, HASH_SUFFIX_LENGTH);
    const maxPrefixLength =
        MAX_DNS_LABEL_LENGTH - HASHED_LABEL_PREFIX.length - 1 - HASH_SUFFIX_LENGTH;
    const sanitizedPrefix = integrationName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, maxPrefixLength)
        .replace(/-+$/g, '');

    if (!sanitizedPrefix) {
        return `${HASHED_LABEL_PREFIX}${hash}`;
    }

    return `${HASHED_LABEL_PREFIX}${sanitizedPrefix}-${hash}`;
}

/**
 * Return the expected per-integration content host (`<label>.<base>`).
 * When `integrationsHost` matches `contentHost` (no isolated content domain configured),
 * returns the shared host directly.
 */
export function getIntegrationContentHost(
    integrationName: string,
    contentHost: string,
    integrationsHost?: string
): string {
    const normalizedContentHost = contentHost.trim().toLowerCase();
    if (!normalizedContentHost || !integrationName) {
        return '';
    }

    if (integrationsHost && normalizedContentHost === integrationsHost.trim().toLowerCase()) {
        return normalizedContentHost;
    }

    const baseDomain = normalizeIntegrationContentBaseDomain(normalizedContentHost);
    return `${getIntegrationContentSubdomain(integrationName)}.${baseDomain}`;
}

/**
 * Return the expected host for scoped capabilities (`site:visitor:claims` and `site:url:query`),
 * or `null` when no distinct isolated content domain is configured in production.
 */
export function getExpectedScopedWebframeHost(options: {
    integrationName: string;
    contentHost: string;
    integrationsHost: string;
    allowSharedHost?: boolean;
}): string | null {
    const normalizedContentHost = options.contentHost.trim().toLowerCase();
    const normalizedIntegrationsHost = options.integrationsHost.trim().toLowerCase();
    if (!normalizedContentHost || !options.integrationName) {
        return null;
    }

    if (normalizedContentHost === normalizedIntegrationsHost) {
        if (options.allowSharedHost === true) {
            return normalizedContentHost;
        }
        return null;
    }

    const baseDomain = normalizeIntegrationContentBaseDomain(normalizedContentHost);
    return `${getIntegrationContentSubdomain(options.integrationName)}.${baseDomain}`;
}

/**
 * Return the hosts allowed for scoped capabilities (`site:visitor:claims` and `site:url:query`),
 * accepting both the per-integration host (`<label>.<base>`) and the legacy shared content host
 * (`content.<base>`) during the origin migration.
 */
export function getAllowedScopedWebframeHosts(options: {
    integrationName: string;
    contentHost: string;
    integrationsHost: string;
    allowSharedHost?: boolean;
}): string[] {
    const expectedHost = getExpectedScopedWebframeHost(options);
    if (!expectedHost) {
        return [];
    }

    const hosts = new Set<string>([expectedHost]);
    const legacyHost = getLegacyIntegrationContentHost(
        options.contentHost,
        options.integrationsHost
    );
    if (legacyHost) {
        hosts.add(legacyHost);
    }

    return Array.from(hosts);
}

/**
 * Return the legacy shared content host (`content.<base>`) used during cache transition,
 * or `null` when no isolated content domain is configured.
 */
export function getLegacyIntegrationContentHost(
    contentHost: string,
    integrationsHost?: string
): string | null {
    const normalizedContentHost = contentHost.trim().toLowerCase();
    if (!normalizedContentHost) {
        return null;
    }

    if (integrationsHost && normalizedContentHost === integrationsHost.trim().toLowerCase()) {
        return null;
    }

    const baseDomain = normalizeIntegrationContentBaseDomain(normalizedContentHost);
    return `${LEGACY_INTEGRATION_CONTENT_SUBDOMAIN}.${baseDomain}`;
}

/**
 * Return the trusted first-party hosts allowed for WebFrame postMessage for an integration block.
 */
export function getIntegrationFirstPartyDomains(options: {
    integrationName: string;
    contentHost: string;
    integrationsHost: string;
}): string[] {
    const domains = new Set<string>();
    if (options.integrationsHost) {
        domains.add(options.integrationsHost.trim().toLowerCase());
    }

    const perIntegrationHost = getIntegrationContentHost(
        options.integrationName,
        options.contentHost,
        options.integrationsHost
    );
    if (perIntegrationHost) {
        domains.add(perIntegrationHost);
    }

    const legacyHost = getLegacyIntegrationContentHost(
        options.contentHost,
        options.integrationsHost
    );
    if (legacyHost) {
        domains.add(legacyHost);
    }

    return Array.from(domains);
}
