import { OPERATION_METHODS } from './operations';
import type { AnyObject } from './types';

const SECURITY_SCHEMES_POINTER = '#/components/securitySchemes/';

/** Whether the document follows the reference rules added by OpenAPI 3.2, and uses them. */
export function usesOpenAPIV32References(specification: AnyObject): boolean {
    return (
        typeof specification.openapi === 'string' &&
        specification.openapi.startsWith('3.2') &&
        (typeof specification.$self === 'string' || listSecurityURIs(specification).length > 0)
    );
}

/**
 * Rewrite the references that only OpenAPI 3.2 allows into ones every reader of the document knows:
 * its own URL (`$self`) becomes `#`, and security schemes referenced by URI become components.
 */
export function normalizeOpenAPIV32References(args: {
    specification: AnyObject;
    rootURL: string | null;
}): { specification: AnyObject; baseURL: string | null } {
    const { rootURL } = args;
    const specification = structuredClone(args.specification);
    const selfURL =
        typeof specification.$self === 'string'
            ? resolveURL({ url: specification.$self, base: rootURL })
            : null;
    // `$self` can also only name the document, such as `urn:example:api`: no file is relative to it.
    const baseURL = selfURL && /^https?:/.test(selfURL) ? selfURL : rootURL;

    const toLocalReference = (reference: string) => {
        const [target = '', fragment = ''] = reference.split('#');
        const url = target ? resolveURL({ url: target, base: baseURL }) : null;
        return url !== null && (url === selfURL || url === baseURL) ? `#${fragment}` : reference;
    };

    visitObjects(specification, (node) => {
        if (typeof node.$ref === 'string') {
            node.$ref = toLocalReference(node.$ref);
        }
    });

    const schemes: Record<string, unknown> = { ...specification.components?.securitySchemes };
    const names = new Map(
        listSecurityURIs(specification).map((uri) => {
            const reference = toLocalReference(uri);
            if (reference.startsWith(SECURITY_SCHEMES_POINTER)) {
                return [uri, decodePointer(reference.slice(SECURITY_SCHEMES_POINTER.length))];
            }
            const name = getUnusedName({ reference, schemes });
            schemes[name] = { $ref: reference };
            return [uri, name];
        })
    );
    if (names.size > 0) {
        specification.components = { ...specification.components, securitySchemes: schemes };
        for (const holder of listSecurityHolders(specification)) {
            holder.security = holder.security.map((requirement: unknown) =>
                isObject(requirement)
                    ? Object.fromEntries(
                          Object.entries(requirement).map(([key, scopes]) => [
                              names.get(key) ?? key,
                              scopes,
                          ])
                      )
                    : requirement
            );
        }
    }

    return { specification, baseURL };
}

/**
 * `$self` is the canonical URL of the document, which isn't always where its files can be read:
 * a file missing there is fetched next to the document instead.
 */
export function createSelfFetcher(args: {
    fetcher: (url: string) => Promise<Response>;
    baseURL: string | null;
    rootURL: string | null;
}): (url: string) => Promise<Response> {
    const { fetcher, baseURL, rootURL } = args;
    if (!baseURL || !rootURL || baseURL === rootURL) {
        return fetcher;
    }

    const baseFolder = new URL('.', baseURL).href;
    return async (url) => {
        if (!url.startsWith(baseFolder)) {
            return fetcher(url);
        }
        const response = await fetcher(url).catch(() => null);
        return response?.ok
            ? response
            : fetcher(new URL(url.slice(baseFolder.length), rootURL).href);
    };
}

function resolveURL(args: { url: string; base: string | null }): string | null {
    const { url, base } = args;
    if (!URL.canParse(url, base ?? undefined)) {
        return null;
    }
    const resolved = new URL(url, base ?? undefined);
    resolved.hash = '';
    return resolved.href;
}

/** Security requirement keys that no component declares, and that can only be a URI. */
function listSecurityURIs(specification: AnyObject): string[] {
    const schemes = specification.components?.securitySchemes ?? {};
    const keys = listSecurityHolders(specification).flatMap(({ security }) =>
        security.flatMap((requirement: unknown) =>
            isObject(requirement) ? Object.keys(requirement) : []
        )
    );
    return Array.from(new Set<string>(keys)).filter(
        (key) => /[/#]|\.(json|ya?ml)$/.test(key) && !Object.hasOwn(schemes, key)
    );
}

/** The document and its operations, when they list security requirements. */
function listSecurityHolders(specification: AnyObject): (AnyObject & { security: unknown[] })[] {
    const operations = [
        specification.paths,
        specification.webhooks,
        specification.components?.pathItems,
    ]
        .flatMap((pathItems) => (isObject(pathItems) ? Object.values(pathItems) : []))
        .filter(isObject)
        .flatMap((pathItem) => [
            ...OPERATION_METHODS.map((method) => pathItem[method]),
            ...(isObject(pathItem.additionalOperations)
                ? Object.values(pathItem.additionalOperations)
                : []),
        ]);

    return [specification, ...operations].filter(
        (holder): holder is AnyObject & { security: unknown[] } =>
            isObject(holder) && Array.isArray(holder.security)
    );
}

/** Name a scheme after the last part of its URI, such as `bearer` for `https://example.com/bearer.yaml`. */
function getUnusedName(args: { reference: string; schemes: Record<string, unknown> }): string {
    const { reference, schemes } = args;
    const [target = '', fragment = ''] = reference.split('#');
    const lastPart = (fragment || target).split('/').filter(Boolean).at(-1) ?? '';
    const name = decodePointer(lastPart).replace(/\.(json|ya?ml)$/, '') || reference;

    let unusedName = name;
    for (let index = 2; Object.hasOwn(schemes, unusedName); index++) {
        unusedName = `${name}-${index}`;
    }
    return unusedName;
}

function decodePointer(part: string): string {
    const unescaped = part.replaceAll('~1', '/').replaceAll('~0', '~');
    try {
        return decodeURIComponent(unescaped);
    } catch {
        return unescaped;
    }
}

function visitObjects(
    node: unknown,
    visitor: (node: AnyObject) => void,
    seen = new WeakSet<object>()
): void {
    if (!node || typeof node !== 'object' || seen.has(node)) {
        return;
    }
    seen.add(node);
    if (!Array.isArray(node)) {
        visitor(node);
    }
    for (const value of Object.values(node)) {
        visitObjects(value, visitor, seen);
    }
}

function isObject(value: unknown): value is AnyObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
