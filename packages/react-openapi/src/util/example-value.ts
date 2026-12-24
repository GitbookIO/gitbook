import type { OpenAPIV3_2 } from '@gitbook/openapi-parser';

import { isFormData, isFormUrlEncoded, isPlainObject } from '../contentTypeChecks';
import { formatStreamItems } from './stream';

const JSON_MEDIA_TYPE_REGEX = /[/+]json\s*(;|$)/i;

export type ResolvedExampleValue = {
    value: unknown;
    /** Whether the value is already written in its media type, so it must be shown and sent as is. */
    isSerialized: boolean;
};

/** Read the value of an Example Object. OpenAPI 3.2 splits `value` into `dataValue` and `serializedValue`. */
export function resolveExampleValue(args: {
    example: OpenAPIV3_2.ExampleObject;
    mediaType?: string;
}): ResolvedExampleValue {
    const { example, mediaType } = args;
    const { dataValue, serializedValue } = example;
    const value = dataValue === undefined ? example.value : dataValue;

    if (
        typeof serializedValue === 'string' &&
        (value === undefined || !isWrittenFromData(mediaType))
    ) {
        return { value: serializedValue, isSerialized: true };
    }

    if (mediaType && Array.isArray(dataValue)) {
        return resolveStreamValue({ mediaType, items: dataValue });
    }

    return { value, isSerialized: false };
}

/** Value of a stream made of these items. */
export function resolveStreamValue(args: {
    mediaType: string;
    items: unknown[];
}): ResolvedExampleValue {
    const stream = formatStreamItems(args);
    return stream === null
        ? { value: args.items, isSerialized: false }
        : { value: stream, isSerialized: true };
}

/** Whether an object is an Example Object, and not a value written in its place. */
export function checkIsExampleObject(input: unknown): input is OpenAPIV3_2.ExampleObject {
    return (
        isPlainObject(input) &&
        ('value' in input || 'dataValue' in input || 'serializedValue' in input)
    );
}

/** Media types that code samples write better from the data than from its serialized form. */
function isWrittenFromData(mediaType: string | undefined): boolean {
    return (
        !mediaType ||
        JSON_MEDIA_TYPE_REGEX.test(mediaType) ||
        isFormData(mediaType) ||
        isFormUrlEncoded(mediaType)
    );
}
