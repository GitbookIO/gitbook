import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { isPlainObject } from '../contentTypeChecks';
import {
    getDiscriminatorValue,
    getSchemaAlternatives,
    getSchemaProperties,
} from '../OpenAPISchema';
import {
    checkIsReference,
    extractNonNullTypes,
    getEffectiveArrayType,
    getSchemaTitle,
    normalizeNullableUnion,
} from '../utils';

type Schema = OpenAPIV3.SchemaObject;

export interface TryItSchemaField {
    name: string;
    required: boolean;
    schema: Schema;
}

export interface TryItVariants {
    schemas: Schema[];
    discriminator?: OpenAPIV3.DiscriminatorObject;
}

/** How a value is typed: fields of its own, a list of objects, a list of values, a value, a file or JSON. */
export type TryItInputKind = 'object' | 'items' | 'list' | 'scalar' | 'file' | 'json';

const SCALAR_TYPES = new Set(['string', 'number', 'integer', 'boolean']);
// The docs' helpers clone schemas they merge; caching keeps identities stable across renders.
const fieldsCache = new WeakMap<Schema, TryItSchemaField[]>();
const variantsCache = new WeakMap<Schema, TryItVariants | null>();

export function asSchema(value: unknown): Schema | undefined {
    return isPlainObject(value) && !checkIsReference(value) ? (value as Schema) : undefined;
}

/** Writable properties, with `allOf` merged the way the docs merge it. */
export function getFields(args: {
    schema: Schema;
    discriminator?: OpenAPIV3.DiscriminatorObject;
    discriminatorValue?: string;
}): TryItSchemaField[] {
    const { schema, discriminator, discriminatorValue } = args;
    const cacheable = !discriminator;
    const cached = cacheable ? fieldsCache.get(schema) : undefined;
    if (cached) {
        return cached;
    }
    const properties = getSchemaProperties(
        normalizeNullableUnion(schema),
        discriminator,
        discriminatorValue
    );
    const fields = (properties ?? []).flatMap((entry): TryItSchemaField[] =>
        entry.propertyName && !entry.isAdditionalProperties && !entry.schema.readOnly
            ? [
                  {
                      name: entry.propertyName,
                      required: Boolean(entry.required),
                      schema: entry.schema,
                  },
              ]
            : []
    );
    if (cacheable) {
        fieldsCache.set(schema, fields);
    }
    return fields;
}

/** Schema of the free-form keys of a map. */
export function getMapSchema(schema: Schema): Schema | undefined {
    const { additionalProperties } = normalizeNullableUnion(schema);
    return additionalProperties === true ? {} : asSchema(additionalProperties);
}

/** `oneOf` and `anyOf` alternatives, even a single one; an alternative with `null` only makes the schema nullable. */
export function getVariants(schema: Schema): TryItVariants | null {
    const cached = variantsCache.get(schema);
    if (cached !== undefined) {
        return cached;
    }
    const alternatives = getEffectiveArrayType(schema).isArray
        ? null
        : getSchemaAlternatives(normalizeNullableUnion(schema));
    const variants =
        alternatives && alternatives.type !== 'allOf' && alternatives.schemas.length > 0
            ? { schemas: alternatives.schemas, discriminator: alternatives.discriminator }
            : null;
    variantsCache.set(schema, variants);
    return variants;
}

export function getVariantLabel(args: { variants: TryItVariants; index: number }) {
    const { variants, index } = args;
    const schema = variants.schemas[index];
    if (!schema) {
        return '';
    }
    return (
        getDiscriminatorValue(schema, variants.discriminator) ??
        schema.title ??
        `${getSchemaTitle(schema, { ignoreAlternatives: true })} ${index + 1}`
    );
}

/** The variant a value matches best: by discriminator, then by the properties it has. */
export function pickVariant(args: { variants: TryItVariants; value: unknown }): number {
    const { variants, value } = args;
    const tagName = variants.discriminator?.propertyName;
    if (tagName && isPlainObject(value)) {
        const index = variants.schemas.findIndex(
            (schema) => getDiscriminatorValue(schema, variants.discriminator) === value[tagName]
        );
        if (index >= 0) {
            return index;
        }
    }
    let best = 0;
    let bestScore = -1;
    variants.schemas.forEach((schema, index) => {
        const score = isPlainObject(value)
            ? getFields({ schema }).filter((field) => field.name in value).length
            : matchesType({ schema, value })
              ? 1
              : 0;
        if (score > bestScore) {
            best = index;
            bestScore = score;
        }
    });
    return best;
}

/** Fields of an object: its own, then those of the picked variant, which set the discriminator. */
export function getObjectFields(args: {
    schema: Schema;
    variants?: TryItVariants | null;
    index?: number;
}): TryItSchemaField[] {
    const { schema, variants, index } = args;
    const base = getFields({ schema });
    const variant = variants && index !== undefined ? variants.schemas[index] : undefined;
    if (!variants || !variant) {
        return base;
    }
    const extra = getFields({
        schema: variant,
        discriminator: variants.discriminator,
        discriminatorValue: getDiscriminatorValue(variant, variants.discriminator),
    });
    const names = new Set(extra.map((field) => field.name));
    return [...base.filter((field) => !names.has(field.name)), ...extra];
}

/** An object once another variant is picked: only the keys it declares, with its fixed values set. */
export function switchVariant(args: {
    base: Schema;
    variants: TryItVariants;
    index: number;
    value: unknown;
}): unknown {
    const { base, variants, index, value } = args;
    const target = variants.schemas[index];
    if (!target || getInputKind(target) !== 'object') {
        return isPlainObject(value) ? undefined : value;
    }
    const fields = getObjectFields({ schema: base, variants, index });
    const declared = new Set(fields.map((field) => field.name));
    const result = Object.fromEntries(
        Object.entries(isPlainObject(value) ? value : {}).filter(
            ([key]) => getMapSchema(target) || declared.has(key)
        )
    );
    for (const field of fields) {
        const fixed = getFixedValue(field.schema);
        if (fixed !== undefined) {
            result[field.name] = fixed;
        }
    }
    return result;
}

export function getInputKind(raw: Schema): TryItInputKind {
    const schema = normalizeNullableUnion(raw);
    if (isFileSchema(schema)) {
        return 'file';
    }
    if (getEffectiveArrayType(schema).isArray) {
        const items = asSchema(schema.items);
        if (!items) {
            return 'json';
        }
        if (isFileSchema(items)) {
            return 'file';
        }
        if (getVariants(items) || hasOwnFields(items)) {
            return 'items';
        }
        return isScalar(items) ? 'list' : 'json';
    }
    if (hasOwnFields(schema)) {
        return 'object';
    }
    return isScalar(schema) ? 'scalar' : 'json';
}

function hasOwnFields(schema: Schema) {
    return getFields({ schema }).length > 0 || getMapSchema(schema) !== undefined;
}

function isScalar(schema: Schema) {
    if (schema.enum || 'const' in schema) {
        return true;
    }
    const [type, ...others] = scalarTypes(schema);
    return others.length === 0 && type !== undefined && SCALAR_TYPES.has(type);
}

export function scalarTypes(schema: Schema): string[] {
    const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
    return extractNonNullTypes(types as string[]).nonNullTypes;
}

export function isFileSchema(schema: Schema) {
    return schema.format === 'binary' || 'contentMediaType' in schema;
}

/** The label the docs show for this type. */
export function getTypeLabel(schema: Schema) {
    return getSchemaTitle(normalizeNullableUnion(schema));
}

export function getScalarOptions(schema: Schema): string[] | undefined {
    const values =
        schema.enum ??
        ('const' in schema ? [schema.const] : undefined) ??
        (scalarTypes(schema)[0] === 'boolean' ? [true, false] : undefined);
    return values?.filter((value) => value !== null).map(String);
}

function getFixedValue(schema: Schema): unknown {
    if ('const' in schema) {
        return schema.const;
    }
    return schema.enum?.length === 1 ? schema.enum[0] : undefined;
}

export function getPlaceholder(schema: Schema): string | undefined {
    const sample =
        schema.example ??
        schema.default ??
        (Array.isArray(schema.examples) ? schema.examples[0] : undefined);
    if (sample === undefined || sample === null || typeof sample === 'object') {
        return Array.isArray(sample) ? sample.join(', ') : schema.format;
    }
    return String(sample);
}

function matchesType(args: { schema: Schema; value: unknown }) {
    const { schema, value } = args;
    const [type] = scalarTypes(schema);
    switch (type) {
        case undefined:
            return true;
        case 'array':
            return Array.isArray(value);
        case 'object':
            return isPlainObject(value);
        case 'integer':
            return Number.isInteger(value);
        default:
            return typeof value === type;
    }
}
