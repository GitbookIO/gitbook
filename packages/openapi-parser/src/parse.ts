import type { Plugin } from '@scalar/json-magic/bundle';
import type { ErrorObject } from '@scalar/openapi-parser';
import { parseDocument } from 'yaml';

import { OpenAPIParseError } from './error';
import { locateUnresolvedReferences } from './references';
import type { AnyObject, Filesystem, OpenAPIV3xDocument } from './types';
import { convertOpenAPIV2ToOpenAPIV3 } from './v2';
import { parseOpenAPIV3 } from './v3';

/** What Scalar's `validate` writes in place of a missing or non-string `info.version`. */
const VALIDATION_DEFAULT_INFO_VERSION = '0.1.0';

export interface ParseOpenAPIInput {
    /**
     * The API definition to parse.
     */
    value: string | AnyObject;
    /**
     * The root URL of the specified OpenAPI document.
     */
    rootURL: string | null;
    /**
     * Options for the parser.
     */
    options?: {
        plugins?: Plugin[];
        /**
         * Fetch used to load external references. Defaults to the global `fetch`.
         */
        fetch?: (url: string) => Promise<Response>;
    };
}

export interface ParseOpenAPIResult {
    /**
     * Informational errors that were found while parsing the OpenAPI document.
     */
    errors: ErrorObject[];

    /**
     * The parsed OpenAPI document.
     */
    filesystem: Filesystem<OpenAPIV3xDocument>;

    /**
     * The document's `info.version` as the source writes it (YAML `1.0` stays `"1.0"`), or `null` when missing.
     */
    infoVersion: string | null;
}

/**
 * Parse a raw string into an OpenAPI document.
 * It will also convert Swagger 2.0 to OpenAPI 3.0.
 * It can throw an `OpenAPIParseError` if the document is invalid.
 */
export async function parseOpenAPI(input: ParseOpenAPIInput): Promise<ParseOpenAPIResult> {
    const { filesystem, errors } = await parseOpenAPIV3(input)
        // Only for the document as written: paths in a converted Swagger 2.0 one aren't in its source.
        .then((result) => ({
            ...result,
            errors: locateUnresolvedReferences({
                errors: result.errors,
                specification: result.filesystem[0]?.specification,
            }),
        }))
        .catch(async (error) => {
            if (error instanceof OpenAPIParseError && error.code === 'parse-v2-in-v3') {
                const result = await convertOpenAPIV2ToOpenAPIV3(input);
                // The paths point into the converted document, so they'd name the wrong place in the source.
                return { ...result, errors: result.errors.map(({ path: _path, ...rest }) => rest) };
            }
            throw error;
        });
    return { filesystem, errors, infoVersion: getInfoVersion({ filesystem, value: input.value }) };
}

function getInfoVersion({
    filesystem,
    value,
}: {
    filesystem: Filesystem<OpenAPIV3xDocument>;
    value: ParseOpenAPIInput['value'];
}): string | null {
    const version = filesystem[0]?.specification.info?.version ?? null;
    if (typeof version === 'string' && version !== VALIDATION_DEFAULT_INFO_VERSION) {
        return version;
    }
    // `0.1.0` may come from validation, and YAML `1.0` stays a number without it: only the source text can tell.
    if (typeof value !== 'string') {
        if (typeof version === 'string') {
            return version;
        }
        return null;
    }
    const written = parseDocument(value, { schema: 'failsafe', uniqueKeys: false }).getIn([
        'info',
        'version',
    ]);
    return typeof written === 'string' ? written : null;
}
