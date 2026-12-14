import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import {
    isFormData,
    isFormUrlEncoded,
    isJSON,
    isPlainObject,
    isText,
    isXML,
    isYAML,
} from '../contentTypeChecks';
import type { OpenAPIClientContext } from '../context';
import { generateMediaTypeExamples, generateSchemaExample } from '../generateSchemaExample';
import { json2xml } from '../json2xml';
import { stringifyOpenAPI } from '../stringifyOpenAPI';
import type { OpenAPIOperationData } from '../types';
import {
    getDisplayedResponses,
    getExamplesFromMediaTypeObject,
    getSyntaxFromMediaType,
} from '../util/example';
import { checkIsReference, resolveParameterSchema } from '../utils';
import { asSchema, getFields } from './schema';
import type {
    TryItMediaType,
    TryItOperation,
    TryItParameter,
    TryItParameterLocation,
    TryItResponseExample,
    TryItSecurityOption,
} from './types';

const PARAMETER_LOCATIONS = new Set<string>(['path', 'query', 'header', 'cookie']);

/** Built when the panel opens: the docs never pay for it. */
export function buildTryItOperation(args: {
    data: OpenAPIOperationData;
    context: Pick<OpenAPIClientContext, 'translation'>;
}): TryItOperation {
    const { data, context } = args;
    return {
        method: data.method,
        path: data.path,
        deprecated: Boolean(data.operation.deprecated),
        parameters: buildParameters(data.operation.parameters),
        body: buildBody(data.operation.requestBody),
        securityOptions: buildSecurityOptions(data),
        responses: buildResponses({ responses: data.operation.responses, context }),
    };
}

function buildParameters(parameters: OpenAPIV3.OperationObject['parameters']): TryItParameter[] {
    // The parser can return an object instead of an array for invalid specs.
    if (!Array.isArray(parameters)) {
        return [];
    }

    const result: TryItParameter[] = [];
    const seen = new Set<string>();
    // Operation-level parameters come last and override path-level ones with the same key.
    for (const parameter of [...parameters].reverse()) {
        if (!parameter || checkIsReference(parameter) || !parameter.name) {
            continue;
        }
        if (!parameter.in || !PARAMETER_LOCATIONS.has(parameter.in)) {
            continue;
        }
        const key = `${parameter.in}:${parameter.name}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);

        const location = parameter.in as TryItParameterLocation;
        const [contentType, mediaTypeObject] = Object.entries(parameter.content ?? {})[0] ?? [];
        // The docs' schema for the parameter, with its description, example and deprecation.
        const schema = resolveParameterSchema({
            ...parameter,
            schema: asSchema(contentType ? mediaTypeObject?.schema : parameter.schema),
        });
        const style =
            (parameter.style as TryItParameter['style'] | undefined) ??
            (location === 'query' || location === 'cookie' ? 'form' : 'simple');
        const explicit =
            schema.default ??
            parameter.example ??
            firstExampleValue(parameter.examples) ??
            mediaTypeObject?.example ??
            schema.example;

        result.unshift({
            name: parameter.name,
            in: location,
            required: location === 'path' || Boolean(parameter.required),
            schema,
            style,
            explode: parameter.explode ?? style === 'form',
            ...(contentType ? { contentType } : {}),
            ...(explicit !== undefined && explicit !== null ? { defaultValue: explicit } : {}),
            ...placeholderFor({
                schema,
                generated: explicit ?? generateSchemaExample(schema, { mode: 'write' }),
                asJSON: Boolean(contentType),
            }),
        });
    }
    return result;
}

function placeholderFor(args: {
    schema: OpenAPIV3.SchemaObject;
    generated: unknown;
    asJSON: boolean;
}): { placeholder?: string } {
    const { schema, generated, asJSON } = args;
    if (generated === undefined || generated === null) {
        return {};
    }
    if (asJSON) {
        return { placeholder: JSON.stringify(generated) };
    }
    // The generator's stand-in for a plain string; the type tells the reader more.
    if (generated === 'text') {
        return { placeholder: schema.format ?? 'string' };
    }
    if (Array.isArray(generated)) {
        return { placeholder: generated.map(String).join(', ') };
    }
    return isPlainObject(generated) ? {} : { placeholder: String(generated) };
}

function buildBody(requestBody: OpenAPIV3.OperationObject['requestBody']): TryItOperation['body'] {
    if (!requestBody || checkIsReference(requestBody) || !requestBody.content) {
        return null;
    }

    const mediaTypes = Object.entries(requestBody.content).map(([mediaType, mediaTypeObject]) =>
        buildMediaType(mediaType, mediaTypeObject)
    );
    if (mediaTypes.length === 0) {
        return null;
    }

    return { required: Boolean(requestBody.required), mediaTypes };
}

function buildMediaType(
    mediaType: string,
    mediaTypeObject: OpenAPIV3.MediaTypeObject
): TryItMediaType {
    const schema = asSchema(mediaTypeObject.schema);

    if (
        (isFormData(mediaType) || isFormUrlEncoded(mediaType)) &&
        schema &&
        getFields({ schema }).length > 0
    ) {
        return {
            mediaType,
            kind: isFormData(mediaType) ? 'multipart' : 'form',
            examples: [],
            schema,
        };
    }

    if (isBinaryMediaType(mediaType, schema)) {
        return { mediaType, kind: 'binary', examples: [] };
    }

    const examples = generateMediaTypeExamples(mediaTypeObject, { mode: 'write' })
        .filter((example) => example.value !== undefined)
        .map((example, index) => ({
            label: example.summary || `Example ${index + 1}`,
            value: formatBodyExample(mediaType, example.value),
        }));

    if (isJSON(mediaType) || /\+json\b/i.test(mediaType)) {
        return { mediaType, kind: 'json', examples, ...(schema ? { schema } : {}) };
    }
    return { mediaType, kind: 'raw', examples };
}

function buildSecurityOptions(data: OpenAPIOperationData): TryItSecurityOption[] {
    const known = new Set(data.securities.map(([name]) => name));
    const requirements = data.operation.security;

    if (!requirements || requirements.length === 0) {
        return data.securities.map(([name]) => ({ label: name, schemes: [name] }));
    }

    const options = new Map<string, TryItSecurityOption>();
    for (const requirement of requirements) {
        const schemes = Object.keys(requirement)
            .filter((name) => known.has(name))
            .sort();
        // An empty requirement (`{}`) means the operation can be called anonymously.
        const label = schemes.length ? schemes.join(' & ') : '';
        if (!options.has(label)) {
            options.set(label, { label, schemes });
        }
    }
    return Array.from(options.values());
}

/** The response examples the docs show next to the operation, in the same order. */
function buildResponses(args: {
    responses: OpenAPIV3.OperationObject['responses'];
    context: Pick<OpenAPIClientContext, 'translation'>;
}): TryItResponseExample[] {
    const { responses, context } = args;
    return getDisplayedResponses(responses ?? {}).flatMap(([status, response]) => {
        if (checkIsReference(response)) {
            return [];
        }
        const [mediaType, mediaTypeObject] = Object.entries(response.content ?? {})[0] ?? [];
        const example =
            mediaType && mediaTypeObject
                ? getExamplesFromMediaTypeObject({ mediaType, mediaTypeObject, context })[0]
                      ?.example.value
                : undefined;
        return [
            {
                status,
                ...(response.description ? { description: response.description } : {}),
                ...(example !== undefined && mediaType
                    ? {
                          example: formatBodyExample(mediaType, example),
                          syntax: getSyntaxFromMediaType(mediaType),
                      }
                    : {}),
            },
        ];
    });
}

function firstExampleValue(examples: OpenAPIV3.ParameterObject['examples']): unknown {
    const first = examples ? Object.values(examples)[0] : undefined;
    return first && !checkIsReference(first) ? first.value : undefined;
}

function formatBodyExample(mediaType: string, value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    if (isXML(mediaType) && isPlainObject(value)) {
        return json2xml(value);
    }
    if (isJSON(mediaType) || isYAML(mediaType) || isText(mediaType) || isPlainObject(value)) {
        return stringifyOpenAPI(value, null, 2);
    }
    return String(value);
}

function isBinaryMediaType(mediaType: string, schema: OpenAPIV3.SchemaObject | undefined) {
    const lower = mediaType.toLowerCase();
    return (
        lower === 'application/octet-stream' ||
        lower.startsWith('image/') ||
        lower.startsWith('audio/') ||
        lower.startsWith('video/') ||
        lower === 'application/pdf' ||
        (schema !== undefined && schema.format === 'binary')
    );
}
