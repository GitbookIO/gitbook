import type React from 'react';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from './context';
import { t, tString } from './translate';
import { formatSchemaValue, getEffectiveArrayType } from './utils';

interface OpenAPISchemaNameProps {
    schema?: OpenAPIV3.SchemaObject;
    propertyName?: string | React.JSX.Element;
    required?: boolean | null;
    isDiscriminatorProperty?: boolean;
    isDefaultAlternative?: boolean;
    type?: string;
    context: OpenAPIClientContext;
}

/**
 * Display the schema name row.
 * It includes the property name, type, required and deprecated status.
 */
export function OpenAPISchemaName(props: OpenAPISchemaNameProps) {
    const {
        schema,
        type,
        propertyName,
        required,
        isDiscriminatorProperty,
        isDefaultAlternative,
        context,
    } = props;

    const additionalItems = schema && getAdditionalItems(schema, context);

    return (
        <span className="openapi-schema-name">
            {propertyName ? (
                <span data-deprecated={schema?.deprecated} className="openapi-schema-propertyname">
                    {propertyName}
                </span>
            ) : null}
            {isDiscriminatorProperty ? (
                <span className="openapi-schema-discriminator">
                    {t(context.translation, 'discriminator')}
                </span>
            ) : null}
            {isDefaultAlternative ? (
                <span className="openapi-schema-discriminator">
                    {t(context.translation, 'default')}
                </span>
            ) : null}
            {type || additionalItems ? (
                <span>
                    {schema?.const !== undefined ? (
                        <span className="openapi-schema-type">
                            const: {formatSchemaValue(schema.const)}
                        </span>
                    ) : type ? (
                        <span className="openapi-schema-type">{type}</span>
                    ) : null}
                    {additionalItems ? (
                        <span className="openapi-schema-type">{additionalItems}</span>
                    ) : null}
                </span>
            ) : null}
            {schema?.readOnly ? (
                <span className="openapi-schema-readonly">
                    {t(context.translation, 'read_only')}
                </span>
            ) : null}
            {schema?.writeOnly ? (
                <span className="openapi-schema-writeonly">
                    {t(context.translation, 'write_only')}
                </span>
            ) : null}
            {required === null ? null : required ? (
                <span className="openapi-schema-required">
                    {t(context.translation, 'required')}
                </span>
            ) : (
                <span className="openapi-schema-optional">
                    {t(context.translation, 'optional')}
                </span>
            )}
            {schema?.deprecated ? (
                <span className="openapi-deprecated">{t(context.translation, 'deprecated')}</span>
            ) : null}
        </span>
    );
}

function getAdditionalItems(schema: OpenAPIV3.SchemaObject, context: OpenAPIClientContext): string {
    let additionalItems = '';

    // A minimum length of 0 is the default, unlike a minimum value of 0.
    const min = schema.minimum ?? (schema.minLength || schema.minItems || null);
    if (min !== null) {
        additionalItems += ` · ${tString(context.translation, 'min').toLowerCase()}: ${min}`;
    }

    const max = schema.maximum ?? schema.maxLength ?? schema.maxItems ?? null;
    if (max !== null) {
        additionalItems += ` · ${tString(context.translation, 'max').toLowerCase()}: ${max}`;
    }

    // Check for nullable in both OpenAPI 3.0 (nullable: true) and OpenAPI 3.1 (type: ['null', ...])
    const schemaArrayInfo = getEffectiveArrayType(schema);
    const isNullable = schema.nullable || schemaArrayInfo.hasNull;
    if (isNullable) {
        additionalItems += ` · ${tString(context.translation, 'nullable').toLowerCase()}`;
    }

    return additionalItems;
}
