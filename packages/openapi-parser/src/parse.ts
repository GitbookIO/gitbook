import type { Plugin } from '@scalar/json-magic/bundle';
import type { ErrorObject } from '@scalar/openapi-parser';
import { parseDocument } from 'yaml';

import { OpenAPIParseError } from './error';
import type { AnyObject, Filesystem, OpenAPIV3xDocument } from './types';
import { convertOpenAPIV2ToOpenAPIV3 } from './v2';
import { parseOpenAPIV3 } from './v3';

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
    const { filesystem, errors } = await parseOpenAPIV3(input).catch((error) => {
        if (error instanceof OpenAPIParseError && error.code === 'parse-v2-in-v3') {
            return convertOpenAPIV2ToOpenAPIV3(input);
        }
        throw error;
    });
    return { filesystem, errors, infoVersion: getInfoVersion(filesystem, input.value) };
}

function getInfoVersion(
    filesystem: Filesystem<OpenAPIV3xDocument>,
    value: ParseOpenAPIInput['value']
): string | null {
    const version = filesystem[0]?.specification.info?.version;
    // Validation turns a missing or non-string version, such as YAML `1.0`, into `0.1.0`: check the text.
    if (version !== '0.1.0' || typeof value !== 'string') {
        return version ?? null;
    }
    const written = parseDocument(value, { schema: 'failsafe', uniqueKeys: false }).getIn([
        'info',
        'version',
    ]);
    return typeof written === 'string' ? written : null;
}
