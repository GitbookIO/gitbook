import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { isPlainObject } from '../contentTypeChecks';
import { stringifyOpenAPI } from '../stringifyOpenAPI';

const JSON_LINES_MEDIA_TYPES = ['application/jsonl', 'application/x-ndjson', 'application/ndjson'];

/** Write the items of a stream as they are sent, or null when the format of its media type isn't known. */
export function formatStreamItems(args: { mediaType: string; items: unknown[] }): string | null {
    const { items } = args;
    const mediaType = args.mediaType.split(';')[0]?.trim().toLowerCase() ?? '';

    if (mediaType === 'text/event-stream') {
        return items.map(formatServerSentEvent).join('\n\n');
    }

    if (JSON_LINES_MEDIA_TYPES.includes(mediaType)) {
        return items.map((item) => stringifyOpenAPI(item)).join('\n');
    }

    return null;
}

function formatServerSentEvent(item: unknown): string {
    return Object.entries(isPlainObject(item) ? item : { data: item })
        .filter(([, value]) => value !== undefined && value !== null)
        .flatMap(([field, value]) => {
            const text = typeof value === 'string' ? value : stringifyOpenAPI(value);
            return text.split('\n').map((line) => `${field}: ${line}`);
        })
        .join('\n');
}

/** Copy the properties shared by the items of a stream into their alternatives, which are displayed alone. */
export function expandItemAlternatives(itemSchema: OpenAPIV3.SchemaObject): OpenAPIV3.SchemaObject {
    const { type, properties = {}, required = [], oneOf, anyOf } = itemSchema;
    const alternatives = oneOf ?? anyOf;
    if (!Array.isArray(alternatives) || Object.keys(properties).length === 0) {
        return itemSchema;
    }

    const expanded = alternatives.map((alternative) =>
        '$ref' in alternative
            ? alternative
            : {
                  type,
                  ...alternative,
                  properties: Object.fromEntries(
                      Object.keys({ ...properties, ...alternative.properties }).map((name) => [
                          name,
                          { ...properties[name], ...alternative.properties?.[name] },
                      ])
                  ),
                  required: Array.from(new Set([required, alternative.required ?? []].flat())),
              }
    );

    return { ...itemSchema, [oneOf ? 'oneOf' : 'anyOf']: expanded };
}
