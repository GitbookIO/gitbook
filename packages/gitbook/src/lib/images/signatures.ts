import 'server-only';
import type { MaybePromise } from 'p-map';
import { assert } from 'ts-essentials';

import { GITBOOK_IMAGE_RESIZE_SIGNING_KEY } from '../env';
import { getLogger } from '@/lib/logger';

/**
 * Only v3 is accepted: older versions relied on non-cryptographic hashes and are no longer verified.
 */
export type SignatureVersion = '3';

/**
 * The current version of the signature.
 */
export const CURRENT_SIGNATURE_VERSION: SignatureVersion = '3';

type SignFnInput = {
    url: string;
    imagesContextId: string;
};

type SignFn = (input: SignFnInput) => MaybePromise<string>;

/**
 * Verify a signature of an image URL
 */
export async function verifyImageSignature(
    input: SignFnInput,
    { signature, version }: { signature: string; version: SignatureVersion }
): Promise<boolean> {
    const generator = IMAGE_SIGNATURE_FUNCTIONS[version];
    const generated = await generator(input);

    const matches = safeCompare(generated, signature);

    const logger = getLogger().subLogger('imageResizing');
    if (!matches) {
        // We only log if the signature does not match, to avoid logging useless information
        // Never log the expected signature: anyone reading logs could reuse it.
        logger.log(
            `image signature mismatch for "${input.url}" on identifier "${input.imagesContextId}"`
        );
    }
    return matches;
}

/**
 * Generate an image signature. Also returns the version of the image signing algorithm that was used.
 */
export async function generateImageSignature(input: SignFnInput): Promise<{
    signature: string;
    version: SignatureVersion;
}> {
    const result = await generateSignatureV3(input);
    return { signature: result, version: CURRENT_SIGNATURE_VERSION };
}

/**
 * The signature is truncated to 128 bits: enough to make forgery infeasible, while keeping
 * image URLs short as a page can contain many of them.
 */
const SIGNATURE_V3_BYTES = 16;

/**
 * We use the Web Crypto API rather than `node:crypto` because signatures are verified from the
 * middleware, which is bundled for the Cloudflare edge runtime where `node:crypto` is external.
 */
const generateSignatureV3: SignFn = async (input) => {
    assert(GITBOOK_IMAGE_RESIZE_SIGNING_KEY, 'GITBOOK_IMAGE_RESIZE_SIGNING_KEY is not set');
    const all = [
        input.url,
        input.imagesContextId, // The hostname is used to avoid serving images from other sites on the same domain
        // Kept last so a known prefix can never be length-extended into a valid signature.
        GITBOOK_IMAGE_RESIZE_SIGNING_KEY,
    ]
        .filter(Boolean)
        .join(':');

    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(all));
    return toHex(new Uint8Array(hash, 0, SIGNATURE_V3_BYTES));
};

function toHex(bytes: Uint8Array): string {
    return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

/**
 * A mapping of signature versions to signature functions.
 */
const IMAGE_SIGNATURE_FUNCTIONS: Record<SignatureVersion, SignFn> = {
    '3': generateSignatureV3,
};

export function isSignatureVersion(input: string): input is SignatureVersion {
    return Object.keys(IMAGE_SIGNATURE_FUNCTIONS).includes(input);
}

/**
 * Compare two signatures in constant time, to avoid leaking a valid signature byte by byte.
 * We can't use `node:crypto`'s `timingSafeEqual` as this also runs on the edge runtime.
 */
function safeCompare(expected: string, actual: string): boolean {
    if (expected.length !== actual.length) {
        return false;
    }

    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
        diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
    }
    return diff === 0;
}
