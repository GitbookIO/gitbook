import { bundle } from '@scalar/json-magic/bundle';
import { parseJson, parseYaml } from '@scalar/json-magic/bundle/plugins/browser';

import type { ParseOpenAPIInput } from './parse';
import { fetchURLs } from './scalar-plugins/fetchURLs';
import type { Filesystem } from './types';

/**
 * Create a filesystem from an OpenAPI document.
 * Fetches all the URLs specified in references and builds a filesystem.
 */
export async function createFileSystem(
    input: Pick<ParseOpenAPIInput, 'value' | 'rootURL' | 'options'>
): Promise<Filesystem> {
    const { value, rootURL, options } = input;
    const fetcher = options?.fetch ?? fetch;

    const result = await bundle(value, {
        treeShake: false,
        // Without an origin, relative refs resolve against `/` (the host root), not the document's folder.
        ...(rootURL ? { origin: rootURL } : {}),
        // Match HTTP(S) URLs before parseYaml, which matches `https://...\n`.
        plugins: [
            fetchURLs({ fetch: fetcher }),
            parseYaml(),
            parseJson(),
            ...(options?.plugins || []),
        ],
    });

    return [
        {
            dir: '.',
            isEntrypoint: true,
            references: [],
            filename: 'openapi.json',
            specification: result,
        },
    ];
}
