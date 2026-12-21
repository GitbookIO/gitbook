import type { RevisionFile } from '@gitbook/api';

import type { GitBookAnyContext, GitBookSiteContext } from '@/lib/context';
import { GITBOOK_FILE_PROXY_SECRET } from '@/lib/env';
import { removeLeadingSlash, removeTrailingSlash } from '@/lib/paths';
import { isPubliclyReachableVisibility } from '@/lib/seo';

const FILE_PROXY_PATH = '~gitbook/file';
const FILE_PROXY_PATH_REGEX = new RegExp(`^${FILE_PROXY_PATH}/([\\w-]+)/[^/]+$`);
const NONCE_BYTES = 12;

/**
 * A file of a site the proxy serves. It is referenced by IDs, which keep the token short
 * whatever the file is named, and the proxy reads its storage URL from the API.
 */
export type FileProxyTarget = {
    /** Site and site space the file was rendered on: the token only opens it there. */
    siteId: string;
    siteSpaceId: string;
    spaceId: string;
    revisionId: string;
    fileId: string;
};

type FileProxyKeys = { cipher: CryptoKey; nonce: CryptoKey };

/**
 * Whether files are opened through the site. They have a public storage URL, so on a site that
 * isn't public we link to the site instead, where the visitor must be signed in to read them.
 */
export function opensFilesThroughSite(context: GitBookAnyContext): context is GitBookSiteContext {
    return 'site' in context && !isPubliclyReachableVisibility(context.site.visibility);
}

/**
 * URL visitors open a file at.
 */
export async function getFileURL(context: GitBookAnyContext, file: RevisionFile): Promise<string> {
    if (!opensFilesThroughSite(context)) {
        return file.downloadURL;
    }

    const token = await encryptFileProxyToken({
        siteId: context.site.id,
        siteSpaceId: context.siteSpace.id,
        spaceId: context.space.id,
        // Not `revision.id`: the API refuses the ID of a computed revision.
        revisionId: context.revisionId,
        fileId: file.id,
    });
    const { siteLinker } = context;
    // Absolute, like the storage URL it replaces, so it works wherever that one did.
    return siteLinker.toAbsoluteURL(
        siteLinker.toPathInSpace(`${FILE_PROXY_PATH}/${token}/${getFileProxyPathName(file)}`)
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
 * Encrypt a file so only we can issue links to it. The nonce is derived from the content, so a
 * file keeps the same URL across renders and stays cacheable.
 */
export async function encryptFileProxyToken(target: FileProxyTarget): Promise<string> {
    const keys = await getFileProxyKeys();
    const plaintext = new TextEncoder().encode(
        JSON.stringify([
            target.siteId,
            target.siteSpaceId,
            target.spaceId,
            target.revisionId,
            target.fileId,
        ])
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
        const [siteId, siteSpaceId, spaceId, revisionId, fileId]: string[] = JSON.parse(
            new TextDecoder().decode(plaintext)
        );
        if (!siteId || !siteSpaceId || !spaceId || !revisionId || !fileId) {
            return null;
        }
        return { siteId, siteSpaceId, spaceId, revisionId, fileId };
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
 * We use the Web Crypto API as tokens are decrypted in the middleware, which also runs on the edge.
 */
async function deriveFileProxyKeys(): Promise<FileProxyKeys> {
    // Never fall back to the storage URL: on a site that isn't public, it is the leak we prevent.
    if (!GITBOOK_FILE_PROXY_SECRET) {
        throw new Error(
            'GITBOOK_FILE_PROXY_SECRET is required to link to files of sites that are not public'
        );
    }

    const encoder = new TextEncoder();
    const secret = await crypto.subtle.importKey(
        'raw',
        encoder.encode(GITBOOK_FILE_PROXY_SECRET),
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
