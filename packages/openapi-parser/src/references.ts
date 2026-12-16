import type { ErrorObject } from '@scalar/openapi-parser';

/** How Scalar words a `$ref` it cannot resolve, which it reports without saying where the `$ref` is. */
const UNRESOLVED_REFERENCE_MESSAGE = /^Can't resolve reference: (.+)$/;

/** Reports an unresolved `$ref` at each place a `$ref` to it is written, with that path. */
export function locateUnresolvedReferences(args: {
    errors: ErrorObject[];
    specification: unknown;
}): ErrorObject[] {
    const { errors, specification } = args;
    // An error Scalar words otherwise, or already locates, is kept as it is.
    const getUnresolvedReference = (error: ErrorObject) =>
        error.code !== 'INVALID_REFERENCE' || error.path
            ? null
            : (UNRESOLVED_REFERENCE_MESSAGE.exec(error.message)?.[1] ?? null);
    const unresolved = new Set(errors.map(getUnresolvedReference).filter((ref) => ref !== null));
    if (unresolved.size === 0) return errors;

    const sites = new Map<string, string[]>();
    // Guards against a document whose objects loop back on themselves.
    const visited = new WeakSet<object>();
    const visit = (node: unknown, pointer: string) => {
        if (!node || typeof node !== 'object' || visited.has(node)) return;
        visited.add(node);
        for (const [key, value] of Object.entries(node)) {
            const childPointer = `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
            if (key === '$ref' && typeof value === 'string' && unresolved.has(value)) {
                sites.set(value, [...(sites.get(value) ?? []), childPointer]);
            }
            visit(value, childPointer);
        }
    };
    visit(specification, '');

    // Scalar reports a missing target once: its first place takes that error's position, and the
    // other places come last, so a cap on the list drops them before any other error.
    const reported = new Set<string>();
    const otherPlaces: ErrorObject[] = [];
    const located = errors.flatMap((error) => {
        const ref = getUnresolvedReference(error);
        const [firstPath, ...otherPaths] = (ref && sites.get(ref)) || [];
        if (!ref || !firstPath) return [error];
        if (reported.has(ref)) return [];
        reported.add(ref);
        otherPlaces.push(...otherPaths.map((path) => ({ ...error, path })));
        return [{ ...error, path: firstPath }];
    });
    return [...located, ...otherPlaces];
}
