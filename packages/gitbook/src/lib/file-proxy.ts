import type { RevisionFile } from '@gitbook/api';

import type { GitBookAnyContext } from '@/lib/context';
import { GITBOOK_SECRET } from '@/lib/env';
import { getSimplifiedContentType } from '@/lib/files';
import { removeLeadingSlash, removeTrailingSlash } from '@/lib/paths';
import { isPubliclyReachableVisibility } from '@/lib/seo';

const FILE_PROXY_PATH = '~gitbook/file';
const FILE_PROXY_PATH_REGEX = new RegExp(`^${FILE_PROXY_PATH}/([\\w-]+)/[^/]+$`);
const NONCE_BYTES = 12;

/**
 * A file of a site the proxy serves.
 */
type FileProxyTarget = {
    /** Site the file was rendered on: the token only opens it on that site. */
    siteId: string;
    /** Storage URL of the file. */
    url: string;
    /** Name of the file, to download it under. */
    name: string;
};

type FileProxyKeys = { cipher: CryptoKey; nonce: CryptoKey };

/**
 * URL visitors open a file at. Files have a public storage URL, so on a site that isn't public
 * we link to the site instead, where the visitor must be signed in to read them.
 */
export async function getFileURL(context: GitBookAnyContext, file: RevisionFile): Promise<string> {
    if (
        !GITBOOK_SECRET ||
        !('site' in context) ||
        isPubliclyReachableVisibility(context.site.visibility) ||
        // Images keep their storage URL: the image resizer loads them before the site
        // authenticates the visitor, so proxying them would not protect them.
        getSimplifiedContentType(file.contentType) === 'image'
    ) {
        return file.downloadURL;
    }

    const token = await encryptFileProxyToken({
        siteId: context.site.id,
        url: file.downloadURL,
        name: file.name,
    });
    const linker = context.siteLinker ?? context.linker;
    // Absolute, like the storage URL it replaces, so links open it as a plain anchor and
    // never prefetch it as a page.
    return linker.toAbsoluteURL(
        linker.toPathInSpace(`${FILE_PROXY_PATH}/${token}/${getFileProxyPathName(file)}`)
    );
}

/**
 * Get the token of a file proxy request from its path in the site space, if it is one.
 */
export function getFileProxyToken(pathname: string): string | null {
    const match = removeLeadingSlash(removeTrailingSlash(pathname)).match(FILE_PROXY_PATH_REGEX);
    return match?.[1] ?? null;
}

/**
 * Only characters the URL normalization leaves as they are, so the URL is never redirected.
 * The name is cosmetic: the response names the file from the token.
 */
function getFileProxyPathName(file: RevisionFile): string {
    return file.name.replace(/[^\w.-]+/g, '-').replace(/^[-.]+|-+$/g, '') || 'file';
}

/**
 * Encrypt a file so its storage URL never reaches the visitor. The nonce is derived from the
 * content, so a file keeps the same URL across renders and stays cacheable.
 */
export async function encryptFileProxyToken(target: FileProxyTarget): Promise<string> {
    const keys = await getFileProxyKeys();
    const plaintext = new TextEncoder().encode(
        JSON.stringify([target.siteId, target.url, target.name])
    );
    const nonce = new Uint8Array(
        await crypto.subtle.sign('HMAC', keys.nonce, plaintext),
        0,
        NONCE_BYTES
    );
    const ciphertext = new Uint8Array(
        await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, keys.cipher, plaintext)
    );
    return toBase64URL(new Uint8Array([...nonce, ...ciphertext]));
}

/**
 * Decrypt a file proxy token. Returns null when it was not issued by us.
 */
export async function decryptFileProxyToken(token: string): Promise<FileProxyTarget | null> {
    try {
        const bytes = fromBase64URL(token);
        const { cipher } = await getFileProxyKeys();
        const plaintext = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: bytes.slice(0, NONCE_BYTES) },
            cipher,
            bytes.slice(NONCE_BYTES)
        );
        // AES-GCM authenticates the token, so this is a payload we encrypted.
        const [siteId, url, name]: [string, string, string] = JSON.parse(
            new TextDecoder().decode(plaintext)
        );
        return { siteId, url, name };
    } catch {
        return null;
    }
}

let fileProxyKeys: Promise<FileProxyKeys> | null = null;

/**
 * Derived once, as every file link of a page needs them.
 */
function getFileProxyKeys(): Promise<FileProxyKeys> {
    fileProxyKeys ??= deriveFileProxyKeys().catch((error) => {
        fileProxyKeys = null;
        throw error;
    });
    return fileProxyKeys;
}

/**
 * Keys are derived from `GITBOOK_SECRET` for this use only. We use the Web Crypto API as tokens
 * are decrypted in the middleware, which also runs on the edge.
 */
async function deriveFileProxyKeys(): Promise<FileProxyKeys> {
    if (!GITBOOK_SECRET) {
        throw new Error('GITBOOK_SECRET is not set');
    }

    const encoder = new TextEncoder();
    const secret = await crypto.subtle.importKey(
        'raw',
        encoder.encode(GITBOOK_SECRET),
        'HKDF',
        false,
        ['deriveKey']
    );
    const derive = (info: string) => ({
        name: 'HKDF',
        hash: 'SHA-256',
        salt: new Uint8Array(0),
        info: encoder.encode(`gitbook-file-proxy:${info}`),
    });

    const [cipher, nonce] = await Promise.all([
        crypto.subtle.deriveKey(derive('cipher'), secret, { name: 'AES-GCM', length: 256 }, false, [
            'encrypt',
            'decrypt',
        ]),
        crypto.subtle.deriveKey(
            derive('nonce'),
            secret,
            { name: 'HMAC', hash: 'SHA-256', length: 256 },
            false,
            ['sign']
        ),
    ]);
    return { cipher, nonce };
}

function toBase64URL(bytes: Uint8Array): string {
    let binary = '';
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64URL(value: string): Uint8Array {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
