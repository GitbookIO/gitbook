import { GITBOOK_SECRET } from '@/lib/env';
import { getLogger } from '@/lib/logger';

/**
 * Full URL of the site request, set by the GitBook proxy in front of this deployment.
 */
export const GITBOOK_URL_HEADER = 'x-gitbook-url';

/**
 * Lowercase hex HMAC-SHA256 of the exact `x-gitbook-url` value, keyed with `GITBOOK_SECRET`.
 */
export const GITBOOK_URL_SIGNATURE_HEADER = 'x-gitbook-url-signature';

export type GitBookURLSignatureStatus = 'valid' | 'missing' | 'invalid' | 'no-secret';

// Valid signatures are the bulk of production traffic, so only a sample of them is logged.
const VALID_LOG_SAMPLE_RATE = 0.01;

const MAX_LOGGED_FIELD_LENGTH = 100;

const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/i;

let cachedKey: { secret: string; key: Promise<CryptoKey> } | null = null;

/**
 * Secret used to verify the `x-gitbook-url` signature.
 */
export function getGitBookURLSigningSecret(): string | null {
    return GITBOOK_SECRET;
}

/**
 * Whether an `x-gitbook-url` is honored when no secret is configured.
 * Only local `bun dev` runs without one; deployed builds must reject it.
 */
export function isUnsignedGitBookURLAllowed(): boolean {
    return process.env.NODE_ENV === 'development';
}

/**
 * Check the signature of an `x-gitbook-url` value.
 * Uses WebCrypto so it runs in the middleware on both Vercel and Cloudflare.
 */
export async function getGitBookURLSignatureStatus(input: {
    url: string;
    signature: string | null;
    secret: string | null;
}): Promise<GitBookURLSignatureStatus> {
    const { url, signature, secret } = input;
    if (!secret) {
        return 'no-secret';
    }
    if (!signature) {
        return 'missing';
    }
    if (!SIGNATURE_PATTERN.test(signature)) {
        return 'invalid';
    }

    const valid = await crypto.subtle.verify(
        'HMAC',
        await getSigningKey(secret),
        hexToBytes(signature),
        new TextEncoder().encode(url)
    );
    return valid ? 'valid' : 'invalid';
}

/**
 * Log the signature status of an `x-gitbook-url` value, sampling valid ones.
 */
export function logGitBookURLSignatureStatus(url: string, status: GitBookURLSignatureStatus) {
    if (status === 'valid' && Math.random() >= VALID_LOG_SAMPLE_RATE) {
        return;
    }

    const logger = getLogger().subLogger('gitbookURLSignature');
    const details = { status, ...describeGitBookURL(url) };
    if (status === 'valid') {
        logger.info('x-gitbook-url signature checked', {
            ...details,
            sampleRate: VALID_LOG_SAMPLE_RATE,
        });
    } else {
        logger.warn('x-gitbook-url signature checked', details);
    }
}

/**
 * Host and kind of route targeted by an `x-gitbook-url`, without query params or IDs.
 */
function describeGitBookURL(url: string): { host: string; route: string } {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return { host: 'unparseable', route: 'unparseable' };
    }

    // Both come from an unverified header, so cap them to keep log entries small.
    const internalRoute = parsed.pathname.match(/\/~gitbook\/([^/]+)/);
    return {
        host: parsed.host.slice(0, MAX_LOGGED_FIELD_LENGTH),
        route: internalRoute
            ? `~gitbook/${internalRoute[1]}`.slice(0, MAX_LOGGED_FIELD_LENGTH)
            : 'page',
    };
}

function getSigningKey(secret: string): Promise<CryptoKey> {
    if (cachedKey?.secret !== secret) {
        cachedKey = {
            secret,
            key: crypto.subtle
                .importKey(
                    'raw',
                    new TextEncoder().encode(secret),
                    { name: 'HMAC', hash: 'SHA-256' },
                    false,
                    ['verify']
                )
                .catch((error) => {
                    cachedKey = null;
                    throw error;
                }),
        };
    }
    return cachedKey.key;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
}
