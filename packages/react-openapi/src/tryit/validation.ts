import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { isPlainObject } from '../contentTypeChecks';
import type { TranslationKey } from '../translations';
import { type TryItValues, fieldKey } from './request';
import {
    asSchema,
    getFields,
    getInputKind,
    getObjectFields,
    getVariants,
    pickVariant,
    scalarTypes,
} from './schema';
import type { TryItOperation } from './types';
import { fromScalarValue, isEmptyValue } from './values';

type Schema = OpenAPIV3.SchemaObject;

export interface TryItWarning {
    key: TranslationKey;
    value?: string;
}

/** Keys of the required fields left empty (`fieldKey`s, `body`, `body:<path>`), checked on Send. */
export function findMissing(args: {
    operation: TryItOperation;
    values: TryItValues;
    bodyValue: unknown;
}): string[] {
    const { operation, values, bodyValue } = args;
    const missing = operation.parameters
        .filter(
            (parameter) =>
                parameter.required && isEmptyValue(values.parameters[fieldKey(parameter)])
        )
        .map(fieldKey);
    const { mediaType } = values;
    if (!operation.body || !mediaType) {
        return missing;
    }
    switch (mediaType.kind) {
        case 'json':
        case 'raw':
            if (values.bodyText.trim() === '') {
                return operation.body.required ? [...missing, 'body'] : missing;
            }
            return mediaType.schema && bodyValue !== undefined
                ? [
                      ...missing,
                      ...findMissingFields({ schema: mediaType.schema, value: bodyValue }).map(
                          (path) => `body:${path}`
                      ),
                  ]
                : missing;
        case 'binary':
            return operation.body.required && !values.bodyFiles['']?.length
                ? [...missing, 'body']
                : missing;
        default: {
            const fields = mediaType.schema ? getFields({ schema: mediaType.schema }) : [];
            const empty = fields.filter(
                (field) =>
                    field.required &&
                    (getInputKind(field.schema) === 'file'
                        ? !values.bodyFiles[field.name]?.length
                        : isEmptyValue(values.bodyFields[field.name]))
            );
            return [...missing, ...empty.map((field) => `body:${field.name}`)];
        }
    }
}

/** Dotted paths of the required properties missing from a JSON value. */
export function findMissingFields(args: { schema: Schema; value: unknown }): string[] {
    const { schema, value } = args;
    if (Array.isArray(value)) {
        const items = asSchema(schema.items);
        return items
            ? value.flatMap((item, position) =>
                  findMissingFields({ schema: items, value: item }).map(
                      (path) => `${position}.${path}`
                  )
              )
            : [];
    }
    if (!isPlainObject(value)) {
        return [];
    }
    const variants = getVariants(schema);
    const index = variants ? pickVariant({ variants, value }) : undefined;
    return getObjectFields({ schema, variants, index }).flatMap((field) => {
        const child = value[field.name];
        if (child === undefined) {
            return field.required ? [field.name] : [];
        }
        return findMissingFields({ schema: field.schema, value: child }).map(
            (path) => `${field.name}.${path}`
        );
    });
}

const FORMAT_CHECKS: Record<string, RegExp> = {
    'date-time': /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i,
    date: /^\d{4}-\d{2}-\d{2}$/,
    time: /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    uri: /^[a-z][a-z0-9+.-]*:\S+$/i,
    url: /^https?:\/\/\S+$/i,
    ipv4: /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/,
};

/** A warning for a value, or the first item of a list, that doesn't match its schema. It never blocks sending. */
export function checkValue(args: { schema: Schema; value: unknown }): TryItWarning | null {
    const { schema, value } = args;
    if (Array.isArray(value)) {
        const items = asSchema(schema.items);
        for (const item of items ? value : []) {
            const warning = checkText({ schema: items, value: fromScalarValue(item) });
            if (warning) {
                return warning;
            }
        }
        return null;
    }
    return isPlainObject(value) ? null : checkText({ schema, value: fromScalarValue(value) });
}

function checkText(args: { schema: Schema | undefined; value: string }): TryItWarning | null {
    const { schema, value } = args;
    if (!schema || value === '') {
        return null;
    }
    const [type] = scalarTypes(schema);
    if (type === 'integer' || type === 'number') {
        return checkNumber({ schema, value, integer: type === 'integer' });
    }
    if (type !== 'string') {
        return null;
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
        return { key: 'tryit_check_min_length', value: String(schema.minLength) };
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        return { key: 'tryit_check_max_length', value: String(schema.maxLength) };
    }
    const format = schema.format ? FORMAT_CHECKS[schema.format] : undefined;
    if (format && schema.format && !format.test(value)) {
        return { key: 'tryit_check_format', value: schema.format };
    }
    if (schema.pattern && !testPattern({ pattern: schema.pattern, value })) {
        return { key: 'tryit_check_pattern', value: schema.pattern };
    }
    return null;
}

function checkNumber(args: {
    schema: Schema;
    value: string;
    integer: boolean;
}): TryItWarning | null {
    const { schema, value, integer } = args;
    const number = Number(value);
    if (value.trim() === '' || !Number.isFinite(number)) {
        return { key: 'tryit_check_number' };
    }
    if (integer && !Number.isInteger(number)) {
        return { key: 'tryit_check_integer' };
    }
    // OpenAPI 3.1 gives the exclusive bound itself; 3.0 a flag on `minimum`/`maximum`.
    const exclusiveMinimum: unknown = schema.exclusiveMinimum;
    const exclusiveMaximum: unknown = schema.exclusiveMaximum;
    const above =
        typeof exclusiveMinimum === 'number'
            ? exclusiveMinimum
            : exclusiveMinimum
              ? schema.minimum
              : undefined;
    const below =
        typeof exclusiveMaximum === 'number'
            ? exclusiveMaximum
            : exclusiveMaximum
              ? schema.maximum
              : undefined;
    if (above !== undefined && number <= above) {
        return { key: 'tryit_check_above', value: String(above) };
    }
    if (below !== undefined && number >= below) {
        return { key: 'tryit_check_below', value: String(below) };
    }
    if (schema.minimum !== undefined && above === undefined && number < schema.minimum) {
        return { key: 'tryit_check_minimum', value: String(schema.minimum) };
    }
    if (schema.maximum !== undefined && below === undefined && number > schema.maximum) {
        return { key: 'tryit_check_maximum', value: String(schema.maximum) };
    }
    return null;
}

function testPattern(args: { pattern: string; value: string }) {
    try {
        return new RegExp(args.pattern, 'u').test(args.value);
    } catch {
        // A pattern JavaScript can't compile tells us nothing about the value.
        return true;
    }
}
