import type { AnyObject, OpenAPIV3 } from '@gitbook/openapi-parser';

import { isFormUrlEncoded, isPlainObject } from '../contentTypeChecks';
import { generateMediaTypeExamples } from '../generateSchemaExample';
import { stringifyOpenAPI } from '../stringifyOpenAPI';

/** Write an example of a parameter described with a `content`, encoded to be used in a URL. */
export function generateEncodedParameterContent(parameter: AnyObject): string | undefined {
    const [mediaType, content] =
        Object.entries<OpenAPIV3.MediaTypeObject>(parameter.content ?? {})[0] ?? [];
    if (!mediaType || !content) {
        return undefined;
    }

    const [example] = generateMediaTypeExamples(content, { mode: 'write', mediaType });
    if (!example || example.value === undefined) {
        return undefined;
    }

    const { value, isSerialized } = example;
    if (isSerialized) {
        return value;
    }
    if (isFormUrlEncoded(mediaType) && isPlainObject(value)) {
        return new URLSearchParams(
            Object.entries(value).map(([key, item]) => [
                key,
                typeof item === 'string' ? item : stringifyOpenAPI(item),
            ])
        ).toString();
    }
    return encodeURIComponent(typeof value === 'string' ? value : stringifyOpenAPI(value));
}
