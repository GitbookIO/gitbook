import { normalize, validate } from '@scalar/openapi-parser';

import { OpenAPIParseError } from './error';
import { createFileSystem } from './filesystem';
import type { ParseOpenAPIInput, ParseOpenAPIResult } from './parse';
import { createSelfFetcher, normalizeOpenAPIV32References, usesOpenAPIV32References } from './v32';

/**
 * Parse a raw string into an OpenAPI document.
 * It will also convert Swagger 2.0 to OpenAPI 3.0.
 * It can throw an `OpenAPIFetchError` if the document is invalid.
 */
export async function parseOpenAPIV3(
    input: ParseOpenAPIInput
): Promise<Omit<ParseOpenAPIResult, 'infoVersion'>> {
    const { value, rootURL, options = {} } = input;

    const result = await validateDocument(value).catch((error) => {
        throw new OpenAPIParseError('Invalid OpenAPI document', {
            code: 'invalid',
            rootURL,
            cause: error,
        });
    });

    // Scalar omits the version when validation is skipped or fails before detecting it.
    const version =
        result.version ?? result.specification?.swagger ?? result.specification?.openapi;

    // If there is no version, we consider it invalid instantely.
    if (!version) {
        throw new OpenAPIParseError(
            'Can’t find supported Swagger/OpenAPI version in the provided document, version must be a string.',
            {
                code: 'invalid',
                rootURL,
                errors: result.errors,
            }
        );
    }

    // If the version is 2.0, we throw an error to trigger the upgrade.
    if (version === '2.0') {
        throw new OpenAPIParseError('Only OpenAPI v3 is supported', {
            code: 'parse-v2-in-v3',
            rootURL,
        });
    }

    // We don't rely on `result.invalid` because it's too strict.
    // If we succeed in parsing a schema, then we consider it valid.
    if (!result.specification) {
        throw new OpenAPIParseError('Invalid OpenAPI document', {
            code: 'invalid',
            rootURL,
            errors: result.errors,
        });
    }

    if (usesOpenAPIV32References(result.specification)) {
        const { specification, baseURL } = normalizeOpenAPIV32References({
            specification: result.specification,
            rootURL,
        });
        // The first validation reports the references that are only resolved now.
        const { errors } = await validateDocument(specification);
        const filesystem = await createFileSystem({
            value: specification,
            rootURL: baseURL,
            options: {
                ...options,
                fetch: createSelfFetcher({ fetcher: options.fetch ?? fetch, baseURL, rootURL }),
            },
        });
        return { filesystem, errors: errors ?? [] };
    }

    const filesystem = await createFileSystem({
        value: result.specification,
        rootURL,
        options,
    });

    return { filesystem, errors: result.errors ?? [] };
}

/**
 * Validate the document with Scalar, whose Ajv validators are compiled with `new Function`.
 * Where code generation is disallowed (Cloudflare Workers, strict CSP), only parse it.
 */
async function validateDocument(value: ParseOpenAPIInput['value']): ReturnType<typeof validate> {
    if (canGenerateCode()) {
        return validate(value);
    }
    const specification = normalize(value);
    if (Array.isArray(specification)) {
        return { valid: false, errors: [] };
    }
    return { valid: false, specification, errors: [] };
}

function canGenerateCode(): boolean {
    try {
        return typeof Function('') === 'function';
    } catch {
        return false;
    }
}
