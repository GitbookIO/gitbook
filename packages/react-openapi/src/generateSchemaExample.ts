import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { isPlainObject, isXML } from './contentTypeChecks';
import {
    XML_ATTRIBUTES_KEY,
    XML_CDATA_KEY,
    XML_CONTENT_KEY,
    XML_TEXT_KEY,
    json2xml,
} from './json2xml';
import { stringifyOpenAPI } from './stringifyOpenAPI';
import type { OpenAPIMediaTypeWithItems } from './types';
import { resolveExampleValue, resolveStreamValue } from './util/example-value';
import { checkIsReference } from './utils';

type JSONValue = string | number | boolean | null | JSONValue[] | { [key: string]: JSONValue };

type ScalarGetExampleFromSchemaOptions = NonNullable<Parameters<typeof getExampleFromSchema>[1]>;
type GenerateSchemaExampleOptions = Pick<
    ScalarGetExampleFromSchemaOptions,
    'xml' | 'omitEmptyAndOptionalProperties' | 'mode'
>;

/**
 * Generate a JSON example from a schema
 */
export function generateSchemaExample(
    schema: OpenAPIV3.SchemaObject,
    options?: GenerateSchemaExampleOptions
): JSONValue | undefined {
    return getExampleFromSchema(schema, {
        emptyString: 'text',
        ...options,
    });
}

/** Generate an example of an XML document, as an object holding its root element or as written in the spec. */
export function generateXMLExample(args: {
    schema: OpenAPIV3.SchemaObject;
    mode: 'read' | 'write' | undefined;
}): Record<string, unknown> | string {
    const { schema, mode } = args;
    const example = generateSchemaExample(schema, { xml: true, mode });
    if (typeof example === 'string' && example.trimStart().startsWith('<')) {
        return example;
    }
    if (isPlainObject(example) && hasXMLRoot({ schema, example })) {
        return example;
    }
    // @TODO normally we should use the name of the schema but we don't have it
    // fix it when we got the reference name
    return { [schema.xml?.name ?? 'object']: example };
}

/** Whether the spec wrote the example with its root element, instead of only the content of it. */
function hasXMLRoot(args: {
    schema: OpenAPIV3.SchemaObject & { examples?: unknown[]; const?: unknown };
    example: Record<string, unknown>;
}): boolean {
    const { schema, example } = args;
    const isFromSpec = [schema.example, schema.examples?.[0], schema.const].includes(example);
    const [key, ...otherKeys] = Object.keys(example);
    if (!isFromSpec || key === undefined || otherKeys.length > 0 || schema.properties?.[key]) {
        return false;
    }
    return schema.xml?.name ? key === schema.xml.name : isPlainObject(example[key]);
}

/**
 * Generate an example for a media type.
 */
export function generateMediaTypeExamples(
    mediaType: OpenAPIMediaTypeWithItems,
    options?: GenerateSchemaExampleOptions & { mediaType?: string }
): (OpenAPIV3.ExampleObject & { isSerialized?: boolean })[] {
    if (mediaType.example) {
        return [{ summary: 'default', value: mediaType.example }];
    }

    if (mediaType.examples) {
        const { examples } = mediaType;
        const keys = Object.keys(examples);
        if (keys.length > 0) {
            return keys.reduce<ReturnType<typeof generateMediaTypeExamples>>((result, key) => {
                const example = examples[key];
                if (!example || checkIsReference(example)) {
                    return result;
                }
                result.push({
                    summary: example.summary || key,
                    ...resolveExampleValue({ example, mediaType: options?.mediaType }),
                    description: example.description,
                    externalValue: example.externalValue,
                });
                return result;
            }, []);
        }
    }

    if (mediaType.itemSchema) {
        return [
            {
                summary: 'default',
                ...resolveStreamValue({
                    mediaType: options?.mediaType ?? '',
                    items: [generateSchemaExample(mediaType.itemSchema, options)],
                }),
            },
        ];
    }

    if (mediaType.schema && isXML(options?.mediaType)) {
        const document = generateXMLExample({ schema: mediaType.schema, mode: options?.mode });
        const value = typeof document === 'string' ? document : json2xml(document).trim();
        return [{ summary: 'default', value, isSerialized: true }];
    }

    if (mediaType.schema) {
        return [{ summary: 'default', value: generateSchemaExample(mediaType.schema, options) }];
    }

    return [];
}

/** Add the example of a property to the one of its object, as the kind of XML node its schema asks for. */
function addXMLNode(args: {
    response: Record<string, any>;
    name: string;
    value: unknown;
    xml: { attribute?: boolean; nodeType?: string };
}): void {
    const { response, name, value, xml } = args;
    // OpenAPI 3.2 replaces `attribute: true` with `nodeType: attribute`.
    const nodeType = xml.nodeType ?? (xml.attribute ? 'attribute' : 'element');

    if (nodeType === 'attribute') {
        response[XML_ATTRIBUTES_KEY] = { ...response[XML_ATTRIBUTES_KEY], [name]: value };
    } else if (nodeType === 'text') {
        response[XML_TEXT_KEY] = value;
    } else if (nodeType === 'cdata') {
        response[XML_CDATA_KEY] = value;
    } else if (nodeType === 'none' && isPlainObject(value)) {
        Object.assign(response, value);
    } else {
        response[name] = value;
    }
}

/** Hard limit for rendering circular references */
const MAX_LEVELS_DEEP = 5;

// Fixed, not `new Date()`: the block is rendered on the server and hydrated in the browser, so any
// value read from the clock differs between the two and fails hydration.
const EXAMPLE_DATE = '2026-01-01T00:00:00.000Z';

const genericExampleValues: Record<string, string> = {
    'date-time': EXAMPLE_DATE,
    date: EXAMPLE_DATE.split('T')[0] ?? '1970-01-01',
    email: 'name@gmail.com',
    hostname: 'example.com',
    ipv4: '0.0.0.0',
    ipv6: '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
    uri: 'https://example.com',
    uuid: '123e4567-e89b-12d3-a456-426614174000',
    binary: 'binary',
    byte: 'Ynl0ZXM=',
    password: 'password',
    'idn-email': 'jane.doe@example.com',
    'idn-hostname': 'example.com',
    'iri-reference': '/entitiy/1',
    // https://tools.ietf.org/html/rfc3987
    iri: 'https://example.com/entity/123',
    'json-pointer': '/nested/objects',
    regex: '/[a-z]/',
    // https://tools.ietf.org/html/draft-handrews-relative-json-pointer-01
    'relative-json-pointer': '1/nested/objects',
    // full-time in https://tools.ietf.org/html/rfc3339#section-5.6
    time: EXAMPLE_DATE.split('T')[1]?.split('.')[0] ?? '00:00:00Z',
    // either a URI or relative-reference https://tools.ietf.org/html/rfc3986#section-4.1
    'uri-reference': '../folder',
    'uri-template': 'https://example.com/{id}',
    'object-id': '6592008029c8c3e4dc76256c',
};

/**
 * We can use the `format` to generate some random values.
 */
function guessFromFormat(schema: Record<string, any>, fallback = '') {
    return genericExampleValues[schema.format] ?? fallback;
}

/**
 * This function takes an OpenAPI schema and generates an example from it
 * Forked from : https://github.com/scalar/scalar/blob/main/packages/oas-utils/src/spec-getters/getExampleFromSchema.ts
 */
const getExampleFromSchema = (
    schema: Record<string, any>,
    options?: {
        /**
         * The fallback string for empty string values.
         * @default ''
         */
        emptyString?: string;
        /**
         * Whether to use the XML tag names as keys
         * @default false
         */
        xml?: boolean;
        /**
         * Whether to show read-only/write-only properties. Otherwise all properties are shown.
         * @default undefined
         */
        mode?: 'read' | 'write';
        /**
         * Dynamic values to add to the example.
         */
        variables?: Record<string, any>;
        /**
         * Whether to omit empty and optional properties.
         * @default false
         */
        omitEmptyAndOptionalProperties?: boolean;
    },
    level = 0,
    parentSchema?: Record<string, any>,
    name?: string,
    resultCache = new WeakMap<Record<string, any>, any>()
): any => {
    // Store result in the cache, and return the result
    function cache(schema: Record<string, any>, result: unknown) {
        // Avoid unnecessary WeakMap operations for primitive values
        if (typeof result !== 'object' || result === null) {
            return result;
        }

        resultCache.set(schema, result);
        return result;
    }

    // Process allOf items and merge object results into the response
    function mergeAllOfIntoResponse(
        allOfItems: Record<string, unknown>[],
        response: Record<string, unknown>,
        parent: Record<string, unknown> | undefined
    ): void {
        const allOfResults = allOfItems
            .map((item: Record<string, unknown>) =>
                getExampleFromSchema(item, options, level + 1, parent, undefined, resultCache)
            )
            .filter(isPlainObject);

        if (allOfResults.length > 0) {
            Object.assign(response, ...allOfResults);
        }
    }

    // Check if the result is already cached
    if (resultCache.has(schema)) {
        return resultCache.get(schema);
    }

    // Check whether it’s a circular reference
    if (level === MAX_LEVELS_DEEP + 1) {
        try {
            // Fails if it contains a circular reference
            JSON.stringify(schema);
        } catch {
            return '[Circular Reference]';
        }
    }

    // Sometimes, we just want the structure and no values.
    // But if `emptyString` is  set, we do want to see some values.
    const makeUpRandomData = !!options?.emptyString;

    // If the property is deprecated we don't show it in examples.
    if (schema.deprecated || (schema.type === 'array' && schema.items?.deprecated)) {
        return undefined;
    }

    // Check if the property is read-only/write-only
    if (
        (options?.mode === 'write' && schema.readOnly) ||
        (options?.mode === 'read' && schema.writeOnly)
    ) {
        return undefined;
    }

    // Use given variables as values
    if (schema['x-variable']) {
        const value = options?.variables?.[schema['x-variable']];

        // Return the value if it’s defined
        if (value !== undefined) {
            // Type-casting
            if (schema.type === 'number' || schema.type === 'integer') {
                return Number.parseInt(value, 10);
            }

            return cache(schema, value);
        }
    }

    // Only one value is valid
    if (schema.const !== undefined) {
        return cache(schema, schema.const);
    }

    // Use the first example, if there’s an array
    if (Array.isArray(schema.examples) && schema.examples.length > 0) {
        return cache(schema, schema.examples[0]);
    }

    // Use an example, if there’s one
    if (schema.example !== undefined) {
        return cache(schema, schema.example);
    }

    // Use a default value, if there’s one and it’s a string or number
    if (
        schema.default !== undefined &&
        ['string', 'number', 'boolean'].includes(typeof schema.default)
    ) {
        return cache(schema, schema.default);
    }

    if (schema.const !== undefined) {
        return cache(schema, schema.const);
    }

    // enum: [ 'available', 'pending', 'sold' ]
    if (Array.isArray(schema.enum) && schema.enum.length > 0) {
        return cache(schema, schema.enum[0]);
    }

    // Check if the property is required
    const isObjectOrArray =
        schema.type === 'object' ||
        schema.type === 'array' ||
        !!schema.allOf?.at?.(0) ||
        !!schema.anyOf?.at?.(0) ||
        !!schema.oneOf?.at?.(0);
    if (!isObjectOrArray && options?.omitEmptyAndOptionalProperties === true) {
        const isRequired =
            schema.required === true ||
            parentSchema?.required === true ||
            parentSchema?.required?.includes(name ?? schema.name);

        if (!isRequired) {
            return undefined;
        }
    }

    // Object
    if (schema.type === 'object' || schema.properties !== undefined) {
        const response: Record<string, any> = {};

        // Regular properties
        if (schema.properties !== undefined) {
            for (const propertyName in schema.properties) {
                if (Object.prototype.hasOwnProperty.call(schema.properties, propertyName)) {
                    const property = schema.properties[propertyName];
                    const propertyXmlTagName = options?.xml ? property.xml?.name : undefined;

                    const value = getExampleFromSchema(
                        property,
                        options,
                        level + 1,
                        schema,
                        propertyName,
                        resultCache
                    );

                    if (value === undefined) {
                        continue;
                    }
                    if (options?.xml) {
                        addXMLNode({
                            response,
                            name: propertyXmlTagName ?? propertyName,
                            value,
                            xml: property.xml ?? {},
                        });
                    } else {
                        response[propertyName] = value;
                    }
                }
            }
        }

        // Pattern properties (regex)
        if (schema.patternProperties !== undefined) {
            for (const pattern in schema.patternProperties) {
                if (Object.prototype.hasOwnProperty.call(schema.patternProperties, pattern)) {
                    const property = schema.patternProperties[pattern];

                    // Use the regex pattern as an example key
                    const exampleKey = pattern;

                    response[exampleKey] = getExampleFromSchema(
                        property,
                        options,
                        level + 1,
                        schema,
                        exampleKey,
                        resultCache
                    );
                }
            }
        }

        // Additional properties
        if (schema.additionalProperties !== undefined) {
            const anyTypeIsValid =
                // true
                schema.additionalProperties === true ||
                // or an empty object {}
                (typeof schema.additionalProperties === 'object' &&
                    !Object.keys(schema.additionalProperties).length);

            if (anyTypeIsValid) {
                response.ANY_ADDITIONAL_PROPERTY = 'anything';
            } else if (schema.additionalProperties !== false) {
                response.ANY_ADDITIONAL_PROPERTY = getExampleFromSchema(
                    schema.additionalProperties,
                    options,
                    level + 1,
                    undefined,
                    undefined,
                    resultCache
                );
            }
        }

        if (schema.anyOf !== undefined) {
            const anyOfItem = schema.anyOf[0];

            if (anyOfItem) {
                // If anyOf[0] has allOf, process allOf items individually to merge object results
                if (anyOfItem?.allOf !== undefined && Array.isArray(anyOfItem.allOf)) {
                    mergeAllOfIntoResponse(anyOfItem.allOf, response, anyOfItem);
                } else {
                    const anyOfResult = getExampleFromSchema(
                        anyOfItem,
                        options,
                        level + 1,
                        undefined,
                        undefined,
                        resultCache
                    );
                    if (isPlainObject(anyOfResult)) {
                        Object.assign(response, anyOfResult);
                    }
                }
            }
        } else if (schema.oneOf !== undefined) {
            const oneOfItem = schema.oneOf[0];
            if (oneOfItem) {
                // If oneOf[0] has allOf, process allOf items individually to merge object results
                if (oneOfItem?.allOf !== undefined && Array.isArray(oneOfItem.allOf)) {
                    mergeAllOfIntoResponse(oneOfItem.allOf, response, oneOfItem);
                } else {
                    const oneOfResult = getExampleFromSchema(
                        oneOfItem,
                        options,
                        level + 1,
                        undefined,
                        undefined,
                        resultCache
                    );
                    if (isPlainObject(oneOfResult)) {
                        Object.assign(response, oneOfResult);
                    }
                }
            }
        } else if (schema.allOf !== undefined) {
            mergeAllOfIntoResponse(schema.allOf, response, schema);
        }

        // Without a content, the library writes the attributes object itself as the text of the element.
        const [firstKey, ...otherKeys] = Object.keys(response);
        if (options?.xml && firstKey === XML_ATTRIBUTES_KEY && otherKeys.length === 0) {
            response[XML_CONTENT_KEY] = '';
        }

        return cache(schema, response);
    }

    // Array whose first items have their own schema
    if (Array.isArray(schema.prefixItems) && !schema.items) {
        return cache(
            schema,
            schema.prefixItems.map((item: Record<string, any>) =>
                getExampleFromSchema(item, options, level + 1, schema, undefined, resultCache)
            )
        );
    }

    // Array
    if (schema.type === 'array' || schema.items !== undefined) {
        // OpenAPI 3.2 replaces `wrapped: true` with `nodeType: element`.
        const isXMLElement = schema.xml?.nodeType === 'element';
        const itemsXmlTagName = schema?.items?.xml?.name ?? (isXMLElement ? name : undefined);
        const wrapItems = !!(
            options?.xml &&
            (schema.xml?.wrapped || isXMLElement) &&
            itemsXmlTagName
        );

        if (schema.example !== undefined) {
            return cache(
                schema,
                wrapItems ? { [itemsXmlTagName]: schema.example } : schema.example
            );
        }

        // Check whether the array has a anyOf, oneOf, or allOf rule
        if (schema.items) {
            // First handle allOf separately since it needs special handling
            if (schema.items.allOf) {
                // If the first item is an object type, merge all schemas
                if (schema.items.allOf[0]?.type === 'object') {
                    const mergedExample = getExampleFromSchema(
                        { type: 'object', allOf: schema.items.allOf },
                        options,
                        level + 1,
                        schema,
                        undefined,
                        resultCache
                    );

                    return cache(
                        schema,
                        wrapItems ? [{ [itemsXmlTagName]: mergedExample }] : [mergedExample]
                    );
                }
                // For non-objects (like strings), collect all examples
                const examples = schema.items.allOf
                    .map((item: Record<string, any>) =>
                        getExampleFromSchema(
                            item,
                            options,
                            level + 1,
                            schema,
                            undefined,
                            resultCache
                        )
                    )
                    .filter((item: any) => item !== undefined);

                return cache(
                    schema,
                    wrapItems
                        ? examples.map((example: any) => ({ [itemsXmlTagName]: example }))
                        : examples
                );
            }

            // Handle other rules (anyOf, oneOf)
            const rules = ['anyOf', 'oneOf'];
            for (const rule of rules) {
                if (!schema.items[rule]) {
                    continue;
                }

                const schemas = schema.items[rule].slice(0, 1);
                const exampleFromRule = schemas
                    .map((item: Record<string, any>) =>
                        getExampleFromSchema(
                            item,
                            options,
                            level + 1,
                            schema,
                            undefined,
                            resultCache
                        )
                    )
                    .filter((item: any) => item !== undefined);

                return cache(
                    schema,
                    wrapItems ? [{ [itemsXmlTagName]: exampleFromRule }] : exampleFromRule
                );
            }
        }

        if (schema.items?.type || schema.items?.enum || schema.items?.const !== undefined) {
            const exampleFromSchema = getExampleFromSchema(
                schema.items,
                options,
                level + 1,
                undefined,
                undefined,
                resultCache
            );

            return wrapItems ? [{ [itemsXmlTagName]: exampleFromSchema }] : [exampleFromSchema];
        }

        return [];
    }

    // A string can hold a JSON document, such as the `data` of a server-sent event.
    if (
        isPlainObject(schema.contentSchema) &&
        (schema.contentMediaType ?? 'application/json').includes('json')
    ) {
        const content = getExampleFromSchema(
            schema.contentSchema,
            options,
            level + 1,
            undefined,
            undefined,
            resultCache
        );
        return typeof content === 'string' ? content : stringifyOpenAPI(content);
    }

    const exampleValues: Record<any, any> = {
        string: makeUpRandomData ? guessFromFormat(schema, options?.emptyString) : '',
        boolean: true,
        integer: schema.min ?? 1,
        number: schema.min ?? 1,
        array: [],
    };

    if (schema.type !== undefined && exampleValues[schema.type] !== undefined) {
        return cache(schema, exampleValues[schema.type]);
    }

    const discriminateSchema = schema.oneOf || schema.anyOf;
    // Check if property has the `oneOf` | `anyOf` key
    if (Array.isArray(discriminateSchema) && discriminateSchema.length > 0) {
        // Get the first item from the `oneOf` | `anyOf` array
        const firstOneOfItem = discriminateSchema[0];

        // Return an example for the first item
        return getExampleFromSchema(
            firstOneOfItem,
            options,
            level + 1,
            undefined,
            undefined,
            resultCache
        );
    }

    // Check if schema has the `allOf` key
    if (Array.isArray(schema.allOf)) {
        let example: any = null;

        // Loop through all `allOf` schemas
        schema.allOf.forEach((allOfItem: Record<string, any>) => {
            // Return an example from the schema
            const newExample = getExampleFromSchema(
                allOfItem,
                options,
                level + 1,
                undefined,
                undefined,
                resultCache
            );

            // Merge or overwrite the example
            example =
                typeof newExample === 'object' && typeof example === 'object'
                    ? {
                          ...example,
                          ...newExample,
                      }
                    : Array.isArray(newExample) && Array.isArray(example)
                      ? [...(example ?? {}), ...newExample]
                      : newExample;
        });

        return cache(schema, example);
    }

    // Check if schema is a union type
    if (Array.isArray(schema.type)) {
        // Return null if the type is nullable
        if (schema.type.includes('null')) {
            return null;
        }
        // Return an example for the first type in the union
        const exampleValue = exampleValues[schema.type[0]];
        if (exampleValue !== undefined) {
            return cache(schema, exampleValue);
        }
    }

    // Warn if the type is unknown …
    // console.warn(`[getExampleFromSchema] Unknown property type "${schema.type}".`)

    // … and just return null for now.
    return null;
};
