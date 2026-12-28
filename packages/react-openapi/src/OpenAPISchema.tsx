'use client';
// This component does not use any client feature but we don't want to
// render it server-side because it has recursion.

import clsx from 'classnames';
import { useId } from 'react';
import type { ComponentPropsWithoutRef } from 'react';

import type { OpenAPICustomOperationProperties, OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from './context';
import { retrocycle } from './decycle';
import { getDisclosureLabel } from './getDisclosureLabel';
import { Markdown } from './Markdown';
import { OpenAPICopyButton } from './OpenAPICopyButton';
import { OpenAPIDisclosure } from './OpenAPIDisclosure';
import { OpenAPISchemaName } from './OpenAPISchemaName';
import { stringifyOpenAPI } from './stringifyOpenAPI';
import { tString } from './translate';
import {
    checkIsReference,
    getEffectiveArrayType,
    getSchemaTitle,
    normalizeNullableUnion,
    resolveDescription,
    resolveFirstExample,
} from './utils';

type CircularRefsIds = Map<OpenAPIV3.SchemaObject, string>;

export interface OpenAPISchemaPropertyEntry {
    propertyName?: string;
    required?: boolean | null;
    isDiscriminatorProperty?: boolean;
    schema: OpenAPIV3.SchemaObject;
}

/**
 * Render a property of an OpenAPI schema.
 */
function OpenAPISchemaProperty(
    props: {
        property: OpenAPISchemaPropertyEntry;
        context: OpenAPIClientContext;
        circularRefs: CircularRefsIds;
        className?: string;
        discriminator?: OpenAPIV3.DiscriminatorObject;
        discriminatorValue?: string;
    } & Omit<ComponentPropsWithoutRef<'div'>, 'property' | 'context' | 'circularRefs' | 'className'>
) {
    const {
        circularRefs: parentCircularRefs,
        context,
        className,
        property: rawProperty,
        discriminator,
        discriminatorValue,
        ...rest
    } = props;

    // Normalize the OpenAPI 3.1+ `anyOf`/`oneOf` + `null` nullability idiom into a plain
    // nullable schema before it enters the render pipeline.
    const property = {
        ...rawProperty,
        schema: normalizeNullableUnion(rawProperty.schema),
    };
    const { schema } = property;

    const id = useId();

    const circularRefId = parentCircularRefs.get(schema);
    // Avoid recursing infinitely, and instead render a link to the parent schema
    if (circularRefId) {
        return (
            <OpenAPISchemaPresentation
                context={context}
                property={property}
                circularRefId={circularRefId}
            />
        );
    }

    const circularRefs = new Map(parentCircularRefs);
    circularRefs.set(schema, id);

    const { schema: effectiveSchema, alternatives } = resolveSchemaAlternatives({
        schema,
        circularRefs,
    });
    const effectiveProperty = { ...property, schema: effectiveSchema };

    const properties = getSchemaProperties(effectiveSchema, discriminator, discriminatorValue);

    const header = (
        <OpenAPISchemaPresentation id={id} context={context} property={effectiveProperty} />
    );
    const content = (() => {
        // For oneOf/anyOf/allOf with multiple schemas, show alternatives
        if (alternatives && alternatives.schemas.length > 0) {
            return (
                <OpenAPISchemaAlternatives
                    alternatives={alternatives}
                    schema={effectiveSchema}
                    isNested={effectiveSchema !== schema}
                    circularRefs={circularRefs}
                    context={context}
                    parentDiscriminator={discriminator}
                    parentDiscriminatorValue={discriminatorValue}
                />
            );
        }

        if (properties?.length) {
            return (
                <OpenAPISchemaProperties
                    properties={properties}
                    circularRefs={circularRefs}
                    context={context}
                />
            );
        }

        return null;
    })();

    if (properties?.length) {
        return (
            <OpenAPIDisclosure
                icon={context.icons.plus}
                header={header}
                label={(isExpanded) =>
                    getDisclosureLabel({ schema: effectiveSchema, isExpanded, context })
                }
                defaultExpanded={context.expandAllModelSections}
            >
                {content}
            </OpenAPIDisclosure>
        );
    }

    return (
        <div id={id} {...rest} className={clsx('openapi-schema', className)}>
            {header}
            {content}
        </div>
    );
}

/**
 * Render a set of properties of an OpenAPI schema.
 */
function OpenAPISchemaProperties(props: {
    id?: string;
    properties: OpenAPISchemaPropertyEntry[];
    circularRefs?: CircularRefsIds;
    context: OpenAPIClientContext;
}) {
    const {
        id,
        properties,
        circularRefs = new Map<OpenAPIV3.SchemaObject, string>(),
        context,
    } = props;

    return (
        <div id={id} className="openapi-schema-properties">
            {properties.map((property, index) => {
                return (
                    <OpenAPISchemaProperty
                        key={index}
                        circularRefs={circularRefs}
                        property={property}
                        context={context}
                        style={{ animationDelay: `${index * 0.02}s` }}
                    />
                );
            })}
        </div>
    );
}

export function OpenAPISchemaPropertiesFromServer(props: {
    id?: string;
    properties: string;
    context: OpenAPIClientContext;
}) {
    return (
        <OpenAPISchemaProperties
            id={props.id}
            properties={JSON.parse(props.properties, retrocycle())}
            context={props.context}
        />
    );
}

/**
 * Render a root schema (such as the request body or response body).
 */
function OpenAPIRootSchema(props: {
    schema: OpenAPIV3.SchemaObject;
    context: OpenAPIClientContext;
    circularRefs?: CircularRefsIds;
}) {
    const {
        context,
        circularRefs: parentCircularRefs = new Map<OpenAPIV3.SchemaObject, string>(),
    } = props;

    // Normalize the OpenAPI 3.1+ `anyOf`/`oneOf` + `null` nullability idiom into a plain
    // nullable schema before it enters the render pipeline.
    const schema = normalizeNullableUnion(props.schema);

    const id = useId();
    const { schema: effectiveSchema, alternatives } = resolveSchemaAlternatives({
        schema,
        circularRefs: parentCircularRefs,
    });

    const properties = getSchemaProperties(effectiveSchema);
    const description = resolveDescription(effectiveSchema);

    const circularRefs = new Map(parentCircularRefs);
    circularRefs.set(schema, id);

    // Handle root-level oneOf/anyOf/allOf with multiple schemas
    if (alternatives && alternatives.schemas.length > 0) {
        return (
            <>
                {description ? (
                    <Markdown source={description} className="openapi-schema-root-description" />
                ) : null}
                <OpenAPISchemaAlternatives
                    alternatives={alternatives}
                    schema={effectiveSchema}
                    isNested={effectiveSchema !== schema}
                    circularRefs={circularRefs}
                    context={context}
                />
            </>
        );
    }

    if (properties?.length) {
        return (
            <>
                {description ? (
                    <Markdown source={description} className="openapi-schema-root-description" />
                ) : null}
                <OpenAPISchemaProperties
                    properties={properties}
                    circularRefs={circularRefs}
                    context={context}
                />
            </>
        );
    }

    return (
        <OpenAPISchemaProperty
            className="openapi-schema-root"
            property={{ schema }}
            context={context}
            circularRefs={parentCircularRefs}
        />
    );
}

export function OpenAPIRootSchemaFromServer(props: {
    schema: string;
    context: OpenAPIClientContext;
}) {
    return (
        <OpenAPIRootSchema
            schema={JSON.parse(props.schema, retrocycle())}
            context={props.context}
        />
    );
}

/**
 * Get the discriminator value for a schema.
 */
function getDiscriminatorValue(
    schema: OpenAPIV3.SchemaObject,
    discriminator: OpenAPIV3.DiscriminatorObject | undefined
): string | undefined {
    if (!discriminator) {
        return undefined;
    }

    if (discriminator.mapping) {
        const mappingEntry = Object.entries(discriminator.mapping).find(([key, ref]) => {
            if (schema.title === ref || (!!schema.title && ref.endsWith(`/${schema.title}`))) {
                return true;
            }

            // Fallback: check if the title contains the key (normalized)
            if (schema.title?.toLowerCase().replace(/\s/g, '').includes(key.toLowerCase())) {
                return true;
            }

            return false;
        });

        if (mappingEntry) {
            return mappingEntry[0];
        }
    }

    if (!discriminator.propertyName || !schema.properties) {
        return undefined;
    }

    const property = schema.properties[discriminator.propertyName];
    if (!property || checkIsReference(property)) {
        return undefined;
    }

    if (property.const) {
        return String(property.const);
    }

    if (property.enum?.length === 1) {
        return String(property.enum[0]);
    }

    return;
}

/**
 * Render alternatives (oneOf/allOf/anyOf) for a schema.
 */
function OpenAPISchemaAlternatives(props: {
    alternatives: NonNullable<SchemaAlternatives>;
    schema: OpenAPIV3.SchemaObject;
    /** Properties to display before the alternatives. Defaults to the ones of the schema. */
    properties?: OpenAPISchemaPropertyEntry[];
    /** Whether other alternatives are displayed next to these ones. */
    hasSiblings?: boolean;
    isNested?: boolean;
    circularRefs: CircularRefsIds;
    context: OpenAPIClientContext;
    parentDiscriminator?: OpenAPIV3.DiscriminatorObject;
    parentDiscriminatorValue?: string;
}) {
    const {
        alternatives,
        schema,
        hasSiblings,
        isNested,
        circularRefs: parentCircularRefs,
        context,
        parentDiscriminator,
        parentDiscriminatorValue,
    } = props;

    const id = useId();
    const { schemas, discriminator: alternativeDiscriminator, type } = alternatives;
    const parent = getAlternativesParent(schema);
    const parentProperties = omitRepeatedProperties({
        properties: props.properties ?? getParentProperties({ parent, alternatives }),
        alternatives,
    });
    const circularRefs = new Map(parentCircularRefs);
    if (!circularRefs.has(schema)) {
        circularRefs.set(schema, id);
    }

    const list = (
        <div id={id} className="openapi-schema-alternatives">
            {schemas.map((alternativeSchema, index) => {
                // If the alternative has its own discriminator, use it.
                // Otherwise, for allOf, inherit from parent discriminator.
                const effectiveDiscriminator =
                    alternativeDiscriminator ||
                    (type === 'allOf' ? parentDiscriminator : undefined);

                // If we are inheriting and using parent discriminator, pass down the value.
                const effectiveDiscriminatorValue =
                    !alternativeDiscriminator && type === 'allOf'
                        ? parentDiscriminatorValue
                        : undefined;

                const requiredNames = getRequiredOnlyNames({ schema: alternativeSchema, parent });

                return (
                    <div key={index} className="openapi-schema-alternative">
                        {requiredNames.length > 0 ? (
                            <OpenAPISchemaRequiredNames
                                schema={alternativeSchema}
                                names={requiredNames}
                                context={context}
                            />
                        ) : (
                            <OpenAPISchemaAlternative
                                schema={alternativeSchema}
                                discriminator={effectiveDiscriminator}
                                discriminatorValue={effectiveDiscriminatorValue}
                                isNested={isNested}
                                circularRefs={circularRefs}
                                context={context}
                            />
                        )}
                        {index < schemas.length - 1 ? (
                            <OpenAPISchemaAlternativeSeparator type={type} context={context} />
                        ) : null}
                    </div>
                );
            })}
        </div>
    );

    if (parentProperties.length === 0 && !hasSiblings) {
        return list;
    }

    return (
        <>
            <OpenAPISchemaProperties
                properties={parentProperties}
                circularRefs={circularRefs}
                context={context}
            />
            {/* Without its own row, the list looks like the content of the property above it. */}
            <div className="openapi-schema">
                <div className="openapi-schema-presentation">
                    <OpenAPISchemaName
                        type={getSchemaTitle(parent)}
                        required={null}
                        context={context}
                    />
                </div>
                {list}
            </div>
        </>
    );
}

/**
 * Render an alternative that only makes some properties of its parent required.
 */
function OpenAPISchemaRequiredNames(props: {
    schema: OpenAPIV3.SchemaObject;
    names: string[];
    context: OpenAPIClientContext;
}) {
    const { schema, names, context } = props;
    const description = resolveDescription(schema);

    return (
        <div className="openapi-schema-properties">
            {description ? (
                <div className="openapi-schema">
                    <Markdown source={description} className="openapi-schema-description" />
                </div>
            ) : null}
            {names.map((name) => (
                <div key={name} className="openapi-schema">
                    <div className="openapi-schema-presentation">
                        <OpenAPISchemaName propertyName={name} required context={context} />
                    </div>
                </div>
            ))}
        </div>
    );
}

/**
 * Render a tab for an alternative schema.
 * It renders directly the properties if relevant;
 * for primitives, it renders the schema itself.
 */
function OpenAPISchemaAlternative(props: {
    schema: OpenAPIV3.SchemaObject;
    discriminator: OpenAPIV3.DiscriminatorObject | undefined;
    discriminatorValue?: string;
    isNested?: boolean;
    circularRefs: CircularRefsIds;
    context: OpenAPIClientContext;
}) {
    const { schema, discriminator, isNested, circularRefs, context } = props;
    // Schemas nesting each other through unions would take forever to render when all expanded.
    const contentContext = isNested ? { ...context, expandAllModelSections: false } : context;
    const discriminatorValue =
        props.discriminatorValue || getDiscriminatorValue(schema, discriminator);
    const properties = getSchemaProperties(schema, discriminator, discriminatorValue);

    if (!properties?.length) {
        const circularRefId = getCircularUnionId({ schema, circularRefs });
        return circularRefId ? (
            <OpenAPISchemaPresentation
                property={{ schema }}
                circularRefId={circularRefId}
                context={context}
            />
        ) : (
            <OpenAPISchemaProperty
                property={{ schema }}
                discriminator={discriminator}
                discriminatorValue={discriminatorValue}
                circularRefs={circularRefs}
                context={contentContext}
            />
        );
    }

    const unions = getNestedUnions({ schema, circularRefs });

    return (
        <OpenAPIDisclosure
            icon={context.icons.plus}
            header={
                <OpenAPISchemaPresentation
                    // A schema with properties is an object, even if only its `allOf` says so.
                    property={{ schema: schema.type ? schema : { ...schema, type: 'object' } }}
                    context={context}
                />
            }
            label={(isExpanded) => getDisclosureLabel({ schema, isExpanded, context })}
            defaultExpanded={context.expandAllModelSections}
        >
            {unions.length > 0 ? (
                unions.map((union, index) => (
                    <OpenAPISchemaAlternatives
                        key={index}
                        {...union}
                        properties={index === 0 ? properties : []}
                        hasSiblings={unions.length > 1}
                        isNested
                        circularRefs={circularRefs}
                        context={contentContext}
                    />
                ))
            ) : (
                <OpenAPISchemaProperties
                    properties={properties}
                    circularRefs={circularRefs}
                    context={contentContext}
                />
            )}
        </OpenAPIDisclosure>
    );
}

function OpenAPISchemaAlternativeSeparator(props: {
    type: AlternativeType;
    context: OpenAPIClientContext;
}) {
    const { type, context } = props;

    return (
        <span className="openapi-schema-alternative-separator">
            {tString(context.translation, type === 'allOf' ? 'and' : 'or')}
        </span>
    );
}

/**
 * Render a circular reference to a schema.
 */
function OpenAPISchemaCircularRef(props: { id: string; schema: OpenAPIV3.SchemaObject }) {
    const { id, schema } = props;

    return (
        <div className="openapi-schema-circular">
            <span className="openapi-schema-circular-glyph">⤷</span>
            Circular reference to <a href={`#${id}`}>{getSchemaTitle(schema)}</a>{' '}
        </div>
    );
}

/**
 * Render the enum value for a schema.
 */
function OpenAPISchemaEnum(props: {
    schema: OpenAPIV3.SchemaObject & OpenAPICustomOperationProperties;
    context: OpenAPIClientContext;
}) {
    const { schema, context } = props;

    const enumValues = (() => {
        // Render x-gitbook-enum first, as it has a different format
        if (schema['x-gitbook-enum']) {
            return Object.entries(schema['x-gitbook-enum']).map(([name, { description }]) => {
                return {
                    value: name,
                    description,
                };
            });
        }

        if (schema['x-enumDescriptions']) {
            return Object.entries(schema['x-enumDescriptions']).map(([value, description]) => {
                return {
                    value,
                    description,
                };
            });
        }

        return schema.enum?.map((value) => {
            return {
                value,
                description: undefined,
            };
        });
    })();

    if (!enumValues?.length) {
        return null;
    }

    return (
        <span className="openapi-schema-enum">
            {tString(context.translation, 'possible_values')}:{' '}
            {enumValues.map((item, index) => (
                <span key={index} className="openapi-schema-enum-value">
                    <OpenAPICopyButton
                        value={item.value}
                        label={item.description}
                        withTooltip={!!item.description}
                        context={context}
                    >
                        <code>{`${item.value}`}</code>
                    </OpenAPICopyButton>
                </span>
            ))}
        </span>
    );
}

/**
 * Render the top row of a schema. e.g: name, type, and required status.
 */
export function OpenAPISchemaPresentation(props: {
    id?: string;
    property: OpenAPISchemaPropertyEntry;
    context: OpenAPIClientContext;
    circularRefId?: string;
}) {
    const {
        id,
        property: { schema, propertyName, required, isDiscriminatorProperty },
        circularRefId,
        context,
    } = props;

    const description = resolveDescription(schema);
    const example = resolveFirstExample(schema);

    return (
        <div id={id} className="openapi-schema-presentation">
            <OpenAPISchemaName
                schema={schema}
                type={getSchemaTitle(schema, { ignoreAlternatives: !propertyName })}
                propertyName={propertyName}
                isDiscriminatorProperty={isDiscriminatorProperty}
                required={required}
                context={context}
            />
            {circularRefId ? (
                <OpenAPISchemaCircularRef id={circularRefId} schema={schema} />
            ) : (
                <>
                    {typeof schema['x-deprecated-sunset'] === 'string' ? (
                        <div className="openapi-deprecated-sunset openapi-schema-description openapi-markdown">
                            Sunset date:{' '}
                            <span className="openapi-deprecated-sunset-date">
                                {schema['x-deprecated-sunset']}
                            </span>
                        </div>
                    ) : null}
                    {description ? (
                        <Markdown source={description} className="openapi-schema-description" />
                    ) : null}
                    {schema.default !== undefined ? (
                        <span className="openapi-schema-default">
                            Default:{' '}
                            <code>
                                {typeof schema.default === 'string' && schema.default
                                    ? schema.default
                                    : stringifyOpenAPI(schema.default)}
                            </code>
                        </span>
                    ) : null}
                    {typeof example === 'string' ? (
                        <span className="openapi-schema-example">
                            Example: <code>{example}</code>
                        </span>
                    ) : null}
                    {schema.pattern ? (
                        <span className="openapi-schema-pattern">
                            Pattern: <code>{schema.pattern}</code>
                        </span>
                    ) : null}
                    <OpenAPISchemaEnum schema={schema} context={context} />
                </>
            )}
        </div>
    );
}

/**
 * Process properties from a schema object into property entries.
 */
function processSchemaProperties(
    schema: OpenAPIV3.SchemaObject,
    discriminator?: OpenAPIV3.DiscriminatorObject | undefined,
    discriminatorValue?: string | undefined,
    allRequired?: Set<string>
): OpenAPISchemaPropertyEntry[] {
    const result: OpenAPISchemaPropertyEntry[] = [];

    if (schema.properties) {
        Object.entries(schema.properties).forEach(([propertyName, propertySchema]) => {
            const isDiscriminator = discriminator?.propertyName === propertyName;
            if (checkIsReference(propertySchema)) {
                if (!isDiscriminator || !discriminatorValue) {
                    return;
                }
            }

            let finalSchema = propertySchema;
            if (isDiscriminator && discriminatorValue) {
                finalSchema = {
                    ...propertySchema,
                    const: discriminatorValue,
                    enum: [discriminatorValue],
                };
            }

            result.push({
                propertyName,
                required: Array.isArray(schema.required)
                    ? schema.required.includes(propertyName)
                    : allRequired?.has(propertyName)
                      ? true
                      : undefined,
                isDiscriminatorProperty: isDiscriminator,
                schema: finalSchema,
            });
        });
    }

    if (schema.additionalProperties && !checkIsReference(schema.additionalProperties)) {
        result.push({
            propertyName: 'Other properties',
            schema: schema.additionalProperties === true ? {} : schema.additionalProperties,
        });
    }

    return result;
}

/**
 * Merge properties into a result array, deep-merging overlapping schemas.
 */
function mergeProperties(
    result: OpenAPISchemaPropertyEntry[],
    newProperties: OpenAPISchemaPropertyEntry[]
): void {
    for (const prop of newProperties) {
        const existingIndex = result.findIndex((p) => p.propertyName === prop.propertyName);
        if (existingIndex >= 0) {
            const existing = result[existingIndex];
            if (existing) {
                result[existingIndex] = {
                    ...existing,
                    ...prop,
                    schema: deepMergeSchemas(existing.schema, prop.schema),
                    required: prop.required ?? existing.required,
                };
            }
        } else {
            result.push(prop);
        }
    }
}

/**
 * Deep-merge two schemas by combining their properties recursively.
 * schema2 takes precedence for metadata and property order.
 */
function deepMergeSchemas(
    schema1: OpenAPIV3.SchemaObject,
    schema2: OpenAPIV3.SchemaObject,
    seen: WeakSet<OpenAPIV3.SchemaObject> = new WeakSet()
): OpenAPIV3.SchemaObject {
    if (seen.has(schema1) || seen.has(schema2)) {
        return { ...schema1, ...schema2 };
    }
    seen.add(schema1);
    seen.add(schema2);

    if (schema1.properties && schema2.properties) {
        const mergedProperties: Record<string, OpenAPIV3.SchemaObject | OpenAPIV3.ReferenceObject> =
            { ...schema2.properties };

        for (const [key, value] of Object.entries(schema1.properties)) {
            const existing = mergedProperties[key];
            if (existing && !checkIsReference(existing) && !checkIsReference(value)) {
                mergedProperties[key] = deepMergeSchemas(value, existing, seen);
            } else if (!existing) {
                mergedProperties[key] = value;
            }
        }

        return {
            ...schema1,
            ...schema2,
            properties: mergedProperties,
        };
    }

    if (
        schema1.type === 'array' &&
        schema2.type === 'array' &&
        schema1.items &&
        schema2.items &&
        !checkIsReference(schema1.items) &&
        !checkIsReference(schema2.items)
    ) {
        return {
            ...schema1,
            ...schema2,
            items: deepMergeSchemas(schema1.items, schema2.items, seen),
        };
    }

    return { ...schema1, ...schema2 };
}

/**
 * Get the sub-properties of a schema.
 */
export function getSchemaProperties(
    schema: OpenAPIV3.SchemaObject,
    discriminator?: OpenAPIV3.DiscriminatorObject | undefined,
    discriminatorValue?: string | undefined
): null | OpenAPISchemaPropertyEntry[] {
    // check array AND schema.items as this is sometimes null despite what the type indicates
    const arrayInfo = getEffectiveArrayType(schema);
    if (arrayInfo.isArray && schema.items && !checkIsReference(schema.items)) {
        const items = schema.items;
        const itemProperties = getSchemaProperties(items, discriminator, discriminatorValue);
        if (itemProperties) {
            return itemProperties.map((prop) => ({
                ...prop,
                isDiscriminatorProperty: discriminator?.propertyName === prop.propertyName,
            }));
        }

        // If the items are a primitive type, we don't need to display them
        if (
            (items.type === 'string' ||
                items.type === 'number' ||
                items.type === 'boolean' ||
                items.type === 'integer') &&
            !items.enum
        ) {
            return null;
        }

        return [{ propertyName: 'items', schema: items }];
    }

    // Handle allOf by collecting properties from all schemas in the allOf
    if (schema.allOf && Array.isArray(schema.allOf)) {
        const allOfSchemas = schema.allOf.filter(
            (s): s is OpenAPIV3.SchemaObject => !checkIsReference(s)
        );

        if (allOfSchemas.length > 0) {
            const result: OpenAPISchemaPropertyEntry[] = [];
            const allRequired = new Set<string>();

            // Collect required fields and properties from all allOf schemas
            for (const allOfSchema of allOfSchemas) {
                if (Array.isArray(allOfSchema.required)) {
                    allOfSchema.required.forEach((req) => allRequired.add(req));
                }
                const allOfProperties = getSchemaProperties(
                    allOfSchema,
                    discriminator,
                    discriminatorValue
                );
                if (allOfProperties) {
                    mergeProperties(result, allOfProperties);
                }
            }

            // Collect required fields from the schema itself
            if (Array.isArray(schema.required)) {
                schema.required.forEach((req) => allRequired.add(req));
            }

            // Include direct properties from the schema itself
            mergeProperties(
                result,
                processSchemaProperties(schema, discriminator, discriminatorValue, allRequired)
            );

            // Update required status for all properties
            result.forEach((prop) => {
                if (prop.propertyName && allRequired.has(prop.propertyName)) {
                    prop.required = true;
                }
            });

            return result.length > 0 ? result : null;
        }
    }

    if (schema.type === 'object' || schema.properties) {
        return processSchemaProperties(schema, discriminator, discriminatorValue);
    }

    return null;
}

type AlternativeType = 'oneOf' | 'allOf' | 'anyOf';

type SchemaAlternatives = {
    type: AlternativeType;
    schemas: OpenAPIV3.SchemaObject[];
    discriminator?: OpenAPIV3.DiscriminatorObject;
} | null;

/**
 * Get the alternatives to display for a schema.
 */
export function getSchemaAlternatives(
    schema: OpenAPIV3.SchemaObject,
    ancestors: Set<OpenAPIV3.SchemaObject> = new Set()
): SchemaAlternatives {
    const parent = getAlternativesParent(schema);
    if (parent !== schema) {
        return getSchemaAlternatives(parent, ancestors);
    }

    const alternatives:
        | [
              AlternativeType,
              (OpenAPIV3.SchemaObject | OpenAPIV3.ReferenceObject)[],
              OpenAPIV3.DiscriminatorObject?,
          ]
        | null = (() => {
        if (schema.anyOf) {
            return ['anyOf', schema.anyOf, schema.discriminator];
        }
        if (schema.oneOf) {
            return ['oneOf', schema.oneOf, schema.discriminator];
        }
        if (schema.allOf) {
            return ['allOf', schema.allOf, schema.discriminator];
        }
        return null;
    })();

    if (!alternatives) {
        return null;
    }

    const [type, schemas, discriminator] = alternatives;

    const flattened = flattenAlternatives(type, schemas, new Set(ancestors).add(schema));
    const merged = mergeAlternatives(type, flattened) ?? [];

    // For allOf, merge the root schema's properties with the merged alternatives.
    // This handles cases where a schema has both allOf and direct properties/required fields.
    // Example: { allOf: [...], properties: {...}, required: [...] }
    if (type === 'allOf' && merged.length > 0 && (schema.properties || schema.required)) {
        const rootSchema = merged[0];
        if (!rootSchema) {
            return {
                type,
                schemas: merged,
                discriminator,
            };
        }
        // Exclude allOf from the root schema since we've already processed it
        const { allOf: _, ...schemaWithoutAllOf } = schema;

        // Merge root schema properties with the first merged alternative.
        // Root schema properties take precedence (merged second).
        const result = mergeTwoSchemas(rootSchema, schemaWithoutAllOf);

        // Return the merged result as the first schema, keeping any remaining unmerged schemas
        return {
            type,
            schemas: [result, ...merged.slice(1)],
            discriminator,
        };
    }

    return {
        type,
        schemas: merged,
        discriminator,
    };
}

/**
 * Get the schema holding the alternatives, which can be nested in `items`.
 */
function getAlternativesParent(schema: OpenAPIV3.SchemaObject): OpenAPIV3.SchemaObject {
    const { items } = schema;
    if (items && ('oneOf' in items || 'allOf' in items || 'anyOf' in items)) {
        return getAlternativesParent(items);
    }
    return schema;
}

/**
 * Get the schema to display and its alternatives. An `allOf` that fully merges into a single schema
 * is replaced by it, instead of being rendered as an `allOf` with one child.
 */
function resolveSchemaAlternatives({
    schema,
    circularRefs,
}: {
    schema: OpenAPIV3.SchemaObject;
    circularRefs: CircularRefsIds;
}): { schema: OpenAPIV3.SchemaObject; alternatives: SchemaAlternatives } {
    const alternatives = getSchemaAlternatives(schema, new Set(circularRefs.keys()));
    const [merged, ...others] = alternatives?.type === 'allOf' ? alternatives.schemas : [];
    if (!merged || others.length > 0) {
        return { schema, alternatives };
    }
    return {
        schema: replaceAllOf({ schema, merged }),
        alternatives: getUnionAlternatives({ schema: merged, circularRefs }),
    };
}

/**
 * Replace an `allOf`, which can be nested in `items`, by its merged schema.
 * What is written next to it, such as a description, takes precedence.
 */
function replaceAllOf({
    schema,
    merged,
}: {
    schema: OpenAPIV3.SchemaObject;
    merged: OpenAPIV3.SchemaObject;
}): OpenAPIV3.SchemaObject {
    if (getAlternativesParent(schema) !== schema) {
        return { ...schema, items: replaceAllOf({ schema: schema.items, merged }) };
    }
    const { allOf: _allOf, properties: _properties, required: _required, ...own } = schema;
    return { ...merged, ...own };
}

/**
 * Get each `anyOf` or `oneOf` of an alternative that also has properties, on its own or in its `allOf`.
 */
function getNestedUnions({
    schema,
    circularRefs,
}: {
    schema: OpenAPIV3.SchemaObject;
    circularRefs: CircularRefsIds;
}): { schema: OpenAPIV3.SchemaObject; alternatives: NonNullable<SchemaAlternatives> }[] {
    const parent = getAlternativesParent(normalizeNullableUnion(schema));
    if (!getSchemaProperties(parent)?.length) {
        // The union is in the `items` property, which displays it.
        return [];
    }

    const all = getSchemaAlternatives(parent, new Set(circularRefs.keys()));
    return (all?.type === 'allOf' ? all.schemas : [parent]).flatMap((member) => {
        const alternatives = getUnionAlternatives({ schema: member, circularRefs });
        return alternatives?.schemas.length ? [{ schema: member, alternatives }] : [];
    });
}

/**
 * Get the `anyOf` or `oneOf` of a schema, unless an ancestor is already displaying it.
 */
function getUnionAlternatives({
    schema,
    circularRefs,
}: {
    schema: OpenAPIV3.SchemaObject;
    circularRefs: CircularRefsIds;
}): SchemaAlternatives {
    if (!getUnion(schema) || getCircularUnionId({ schema, circularRefs })) {
        return null;
    }
    return getSchemaAlternatives(schema, new Set(circularRefs.keys()));
}

function getUnion(schema: OpenAPIV3.SchemaObject) {
    const parent = normalizeNullableUnion(getAlternativesParent(schema));
    return parent.anyOf || parent.oneOf;
}

/**
 * Get the id of the ancestor already displaying the `anyOf` or `oneOf` of a schema.
 * Merging copies the schemas, so only the list of alternatives identifies a circular reference.
 */
function getCircularUnionId({
    schema,
    circularRefs,
}: {
    schema: OpenAPIV3.SchemaObject;
    circularRefs: CircularRefsIds;
}): string | undefined {
    const union = getUnion(schema);
    return (
        union && Array.from(circularRefs).find(([ancestor]) => getUnion(ancestor) === union)?.[1]
    );
}

/**
 * Get the properties to display before the alternatives.
 */
function getParentProperties({
    parent,
    alternatives,
}: {
    parent: OpenAPIV3.SchemaObject;
    alternatives: NonNullable<SchemaAlternatives>;
}): OpenAPISchemaPropertyEntry[] {
    if (alternatives.type === 'allOf') {
        // Already merged with the alternatives.
        return [];
    }

    const { anyOf: _anyOf, oneOf: _oneOf, ...schema } = parent;
    const allOf = getSchemaAlternatives(schema)?.schemas ?? [];

    return processSchemaProperties(
        allOf.length > 0 ? mergeSchemas(allOf) : schema,
        alternatives.discriminator
    );
}

/**
 * Remove the properties that every alternative repeats.
 */
function omitRepeatedProperties({
    properties,
    alternatives,
}: {
    properties: OpenAPISchemaPropertyEntry[];
    alternatives: NonNullable<SchemaAlternatives>;
}): OpenAPISchemaPropertyEntry[] {
    const repeated = alternatives.schemas.map(
        (alternative) =>
            new Set(getSchemaProperties(alternative)?.map((property) => property.propertyName))
    );
    return properties.filter(
        ({ propertyName }) => !repeated.every((names) => names.has(propertyName))
    );
}

const requiredOnlyKeys = new Set(['required', 'type', 'title', 'description', 'not']);

/**
 * Get the properties required by an alternative that has nothing else to display.
 */
function getRequiredOnlyNames({
    schema,
    parent,
}: {
    schema: OpenAPIV3.SchemaObject;
    parent: OpenAPIV3.SchemaObject;
}): string[] {
    if (
        !Array.isArray(schema.required) ||
        (schema.type && schema.type !== 'object') ||
        !Object.keys(schema).every((key) => requiredOnlyKeys.has(key) || key.startsWith('x-'))
    ) {
        return [];
    }

    // Alternatives inherit the required fields of their parent.
    const parentRequired = Array.isArray(parent.required) ? parent.required : [];
    return schema.required.filter((name) => !parentRequired.includes(name));
}

// These extensions are safe to merge
const safeExtensions = new Set([
    'description',
    'title',
    'example',
    'examples',
    'default',
    'readOnly',
    'writeOnly',
    'deprecated',
]);

/**
 * Determine if a schema is safe to merge based on its properties
 */
function isSafeToMerge(schema: OpenAPIV3.SchemaObject): boolean {
    const keys = Object.keys(schema);

    const safeProperties = new Set(['type', 'properties', 'required', 'nullable']);

    const unknownKeys = keys.filter(
        (key) => !safeProperties.has(key) && !safeExtensions.has(key) && !key.startsWith('x-')
    );

    return unknownKeys.length === 0;
}

/**
 * Merge alternatives of the same type into a single schema.
 * - Merge string enums
 * - Safely merge object schemas with compatible properties
 */
function mergeAlternatives(
    alternativeType: AlternativeType,
    schemasOrRefs: OpenAPIV3.SchemaObject[]
): OpenAPIV3.SchemaObject[] | null {
    switch (alternativeType) {
        case 'oneOf': {
            return schemasOrRefs.reduce<OpenAPIV3.SchemaObject[]>((acc, schemaOrRef) => {
                const latest = acc.at(-1);

                if (
                    latest &&
                    latest.type === 'string' &&
                    latest.enum &&
                    schemaOrRef.type === 'string' &&
                    schemaOrRef.enum
                ) {
                    latest.enum = Array.from(new Set([...latest.enum, ...schemaOrRef.enum]));
                    latest.nullable = latest.nullable || schemaOrRef.nullable;
                    return acc;
                }

                // Clone to avoid mutating shared schema objects from $ref dereferencing
                acc.push({ ...schemaOrRef });
                return acc;
            }, []);
        }
        case 'allOf': {
            return schemasOrRefs.reduce<OpenAPIV3.SchemaObject[]>((acc, schemaOrRef) => {
                const latest = acc.at(-1);

                if (
                    latest &&
                    latest.type === 'string' &&
                    latest.enum &&
                    schemaOrRef.type === 'string' &&
                    schemaOrRef.enum
                ) {
                    const keys = Object.keys(schemaOrRef);
                    if (keys.every((key) => ['type', 'enum', 'nullable'].includes(key))) {
                        latest.enum = Array.from(new Set([...latest.enum, ...schemaOrRef.enum]));
                        latest.nullable = latest.nullable || schemaOrRef.nullable;
                        return acc;
                    }
                }

                if (
                    latest &&
                    latest.type === 'object' &&
                    (!schemaOrRef.type || schemaOrRef.type === 'object')
                ) {
                    const keys = Object.keys(schemaOrRef);

                    if (isSafeToMerge(schemaOrRef)) {
                        const safeKeys = keys.filter((key) => safeExtensions.has(key));
                        const vendorKeys = keys.filter((key) => key.startsWith('x-'));

                        latest.properties = {
                            ...latest.properties,
                            ...schemaOrRef.properties,
                        };
                        latest.required = Array.from(
                            new Set([
                                ...(latest.required && Array.isArray(latest.required)
                                    ? latest.required
                                    : []),
                                ...(schemaOrRef.required && Array.isArray(schemaOrRef.required)
                                    ? schemaOrRef.required
                                    : []),
                            ])
                        );
                        latest.nullable = latest.nullable || schemaOrRef.nullable;

                        // Preserve safe extensions and vendor extensions
                        // Always overwrite (last schema has priority)
                        [...vendorKeys, ...safeKeys].forEach((key) => {
                            if (
                                typeof latest[key] === 'object' &&
                                typeof schemaOrRef[key] === 'object'
                            ) {
                                latest[key] = { ...latest[key], ...schemaOrRef[key] };
                            } else {
                                latest[key] = schemaOrRef[key];
                            }
                        });

                        return acc;
                    }
                }

                // Clone to avoid mutating shared schema objects from $ref dereferencing
                acc.push({ ...schemaOrRef });
                return acc;
            }, []);
        }
        default:
            return schemasOrRefs;
    }
}

function flattenAlternatives(
    alternativeType: AlternativeType,
    schemasOrRefs: (OpenAPIV3.SchemaObject | OpenAPIV3.ReferenceObject)[],
    ancestors: Set<OpenAPIV3.SchemaObject>
): OpenAPIV3.SchemaObject[] {
    // Get the parent schema's required fields from the most recent ancestor
    const latestAncestor = Array.from(ancestors).pop();
    const result: OpenAPIV3.SchemaObject[] = [];

    for (const schemaOrRef of schemasOrRefs) {
        if (checkIsReference(schemaOrRef)) {
            continue;
        }

        const flattened = flattenSchema(schemaOrRef, alternativeType, ancestors, latestAncestor);

        if (flattened) {
            result.push(...flattened);
        }
    }

    return result;
}

/**
 * Flatten a schema that is an alternative of another schema.
 */
function flattenSchema(
    schema: OpenAPIV3.SchemaObject,
    alternativeType: AlternativeType,
    ancestors: Set<OpenAPIV3.SchemaObject>,
    latestAncestor: OpenAPIV3.SchemaObject | undefined
): OpenAPIV3.SchemaObject[] {
    // Flattening a nested union would lose its own properties.
    const canFlatten = alternativeType === 'allOf' || !schema.properties;
    if (schema[alternativeType] && canFlatten && !ancestors.has(schema)) {
        const alternatives = getSchemaAlternatives(schema, ancestors);
        if (alternatives?.schemas) {
            // For nested allOf, merge the flattened alternatives with the schema's own properties.
            // This handles deeply nested allOf structures by flattening and merging them recursively.
            if (alternativeType === 'allOf' && alternatives.schemas.length > 0) {
                // Merge all flattened alternatives into a single schema
                const mergedSchema = mergeSchemas(alternatives.schemas);

                // Merge with the current schema's own properties (excluding allOf since we've already processed it).
                // Current schema properties take precedence (merged second).
                const { allOf: _, ...schemaWithoutAllOf } = schema;
                const result = mergeTwoSchemas(mergedSchema, schemaWithoutAllOf);

                // Merge required fields from ancestor schemas
                const required = mergeRequiredFields(result, latestAncestor);
                return [{ ...result, ...(required ? { required } : {}) }];
            }

            return alternatives.schemas.map((s) => {
                const required = mergeRequiredFields(s, latestAncestor);
                return {
                    ...s,
                    ...(required ? { required } : {}),
                };
            });
        }

        const required = mergeRequiredFields(schema, latestAncestor);
        return [{ ...schema, ...(required ? { required } : {}) }];
    }

    // If a schema has allOf that can be safely merged, merge it.
    if (
        (alternativeType === 'oneOf' || alternativeType === 'anyOf') &&
        schema.allOf &&
        Array.isArray(schema.allOf) &&
        !ancestors.has(schema)
    ) {
        const allOfSchemas = schema.allOf.filter(
            (s): s is OpenAPIV3.SchemaObject => !checkIsReference(s)
        );

        if (allOfSchemas.length > 0) {
            // Circular allOf: a variant references its parent (e.g. Dog allOf: [Pet, ...])
            if (allOfSchemas.some((s) => isAncestorOrCopy(s, ancestors))) {
                return flattenCircularAllOf(schema, allOfSchemas, ancestors, latestAncestor);
            }

            const merged = mergeAlternatives('allOf', allOfSchemas);
            if (merged && merged.length > 0) {
                // Only merge if all schemas were successfully merged into one (safe to merge)
                if (merged.length === 1) {
                    // Merge the parent schema's own fields (title, description, etc.)
                    // onto the merged result, so the parent's overrides take precedence.
                    const { allOf: _, ...schemaWithoutAllOf } = schema;

                    return merged.map((s) => {
                        const result = mergeTwoSchemas(s, schemaWithoutAllOf);
                        const required = mergeRequiredFields(result, latestAncestor);
                        return { ...result, ...(required ? { required } : {}) };
                    });
                }
            }
        }
    }

    const required = mergeRequiredFields(schema, latestAncestor);

    return [
        {
            ...schema,
            ...(required ? { required } : {}),
        },
    ];
}

/**
 * Flatten a circular allOf by stripping ancestor fields and merging the rest.
 */
function flattenCircularAllOf(
    schema: OpenAPIV3.SchemaObject,
    allOfSchemas: OpenAPIV3.SchemaObject[],
    ancestors: Set<OpenAPIV3.SchemaObject>,
    latestAncestor: OpenAPIV3.SchemaObject | undefined
): OpenAPIV3.SchemaObject[] {
    const cleanSchemas = allOfSchemas.map((s) =>
        isAncestorOrCopy(s, ancestors) ? stripAncestorFields(s, ancestors) : s
    );

    const { allOf: _, oneOf: _1, anyOf: _2, discriminator: _3, ...ownProps } = schema;
    let merged = mergeSchemas(cleanSchemas);
    merged = mergeTwoSchemas(merged, ownProps);

    const required = mergeRequiredFields(merged, latestAncestor);
    return [
        {
            ...merged,
            ...(required ? { required } : {}),
            ...(schema.title ? { title: schema.title } : {}),
        },
    ];
}

/**
 * Check if a schema is an ancestor or a structurally matching copy of one.
 */
function isAncestorOrCopy(
    schema: OpenAPIV3.SchemaObject,
    ancestors: Set<OpenAPIV3.SchemaObject>
): boolean {
    if (ancestors.has(schema)) {
        return true;
    }
    const discriminatorName = schema.discriminator?.propertyName;
    if (!discriminatorName) {
        return false;
    }
    for (const ancestor of Array.from(ancestors)) {
        if (ancestor.discriminator?.propertyName === discriminatorName) {
            return true;
        }
    }
    return false;
}

const polymorphicFields = new Set([
    'oneOf',
    'anyOf',
    'discriminator',
    'description',
    'x-gitbook-description-html',
]);

/**
 * Strip polymorphic fields from an ancestor schema, preserving non-circular allOf composition.
 */
function stripAncestorFields(
    schema: OpenAPIV3.SchemaObject,
    ancestors: Set<OpenAPIV3.SchemaObject>
): OpenAPIV3.SchemaObject {
    let base: OpenAPIV3.SchemaObject = schema;

    // Merge non-circular allOf entries so composition properties aren't lost
    if (Array.isArray(schema.allOf)) {
        const safeAllOf = schema.allOf.filter(
            (s): s is OpenAPIV3.SchemaObject =>
                !checkIsReference(s) && !isAncestorOrCopy(s, ancestors)
        );
        if (safeAllOf.length > 0) {
            base = mergeSchemas([schema, ...safeAllOf]);
        }
    }

    const clean = Object.fromEntries(
        Object.entries(base).filter(([key]) => !polymorphicFields.has(key) && key !== 'allOf')
    ) as OpenAPIV3.SchemaObject;
    if (clean.properties) {
        clean.properties = { ...clean.properties };
    }
    if (Array.isArray(clean.required)) {
        clean.required = [...clean.required];
    }
    return clean;
}

/**
 * Merge two schemas by combining their properties and required fields.
 * Later schema properties override earlier ones.
 */
function mergeTwoSchemas(
    schema1: OpenAPIV3.SchemaObject,
    schema2: OpenAPIV3.SchemaObject
): OpenAPIV3.SchemaObject {
    const merged: OpenAPIV3.SchemaObject = {
        ...schema1,
        ...schema2,
        properties: {
            ...schema1.properties,
            ...schema2.properties,
        },
    };

    // Merge required fields
    const allRequired = new Set<string>();
    if (Array.isArray(schema1.required)) {
        schema1.required.forEach((req) => allRequired.add(req));
    }
    if (Array.isArray(schema2.required)) {
        schema2.required.forEach((req) => allRequired.add(req));
    }
    if (allRequired.size > 0) {
        merged.required = Array.from(allRequired);
    }

    return merged;
}

/**
 * Merge multiple schemas into a single schema by combining properties and required fields.
 */
function mergeSchemas(schemas: OpenAPIV3.SchemaObject[]): OpenAPIV3.SchemaObject {
    if (schemas.length === 0) {
        return {};
    }
    const firstSchema = schemas[0];
    if (!firstSchema) {
        return {};
    }
    if (schemas.length === 1) {
        return firstSchema;
    }
    // Start with first schema and merge the rest into it
    return schemas.slice(1).reduce((acc, schema) => mergeTwoSchemas(acc, schema), firstSchema);
}

/**
 * Merge the required fields of a schema with the required fields of its latest ancestor.
 */
function mergeRequiredFields(
    schemaOrRef: OpenAPIV3.SchemaObject | OpenAPIV3.ReferenceObject,
    latestAncestor: OpenAPIV3.SchemaObject | undefined
) {
    const ancestorRequired = Array.isArray(latestAncestor?.required)
        ? latestAncestor.required
        : undefined;

    if (checkIsReference(schemaOrRef)) {
        return ancestorRequired;
    }

    const schemaRequired = Array.isArray(schemaOrRef.required) ? schemaOrRef.required : undefined;

    if (!ancestorRequired && !schemaRequired) {
        return undefined;
    }

    return Array.from(new Set([...(ancestorRequired || []), ...(schemaRequired || [])]));
}
