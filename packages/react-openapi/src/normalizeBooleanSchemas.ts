import type { AnyObject } from '@gitbook/openapi-parser';

import { isPlainObject } from './contentTypeChecks';

const SCHEMA_COLLECTIONS = ['properties', 'patternProperties', 'allOf', 'anyOf', 'oneOf'];

// JSON Schema allows a boolean wherever a schema is expected. Rewriting them once in the
// dereferenced document lets every reader rely on objects: `true` becomes `{}`, `false` is removed.
export function normalizeBooleanSchemas(document: unknown): void {
    const visited = new WeakSet<object>();
    const forbiddenBySchema = new WeakMap<object, Set<string>>();

    function normalizeNode(node: unknown): void {
        if (typeof node !== 'object' || node === null || visited.has(node)) {
            return;
        }
        visited.add(node);

        for (const [key, value] of Object.entries(node)) {
            if (key === 'schema') {
                Object.assign(node, { schema: normalizeCollection([value])[0] });
            } else if (key === 'schemas' && isPlainObject(value)) {
                Object.assign(node, { schemas: normalizeCollection(value) });
            } else if (key !== 'example' && key !== 'examples') {
                normalizeNode(value);
            }
        }
    }

    /** Normalize a schema in place and return the names of the properties it forbids. */
    function normalizeSchema(schema: unknown): Set<string> {
        const forbidden = new Set<string>();
        if (!isPlainObject(schema)) {
            return forbidden;
        }
        const known = forbiddenBySchema.get(schema);
        if (known) {
            return known;
        }
        forbiddenBySchema.set(schema, forbidden);

        for (const [name, property] of Object.entries(schema.properties ?? {})) {
            if (property === false) {
                forbidden.add(name);
            }
        }

        for (const key of SCHEMA_COLLECTIONS) {
            const collection = schema[key];
            if (isPlainObject(collection) || Array.isArray(collection)) {
                schema[key] = normalizeCollection(collection);
            }
        }

        // Readers already handle `items: false` and a boolean `additionalProperties`.
        if (schema.items === true) {
            schema.items = {};
        }
        normalizeSchema(schema.items);
        normalizeSchema(schema.additionalProperties);

        if (Array.isArray(schema.allOf)) {
            for (const member of schema.allOf) {
                normalizeSchema(member).forEach((name) => forbidden.add(name));
            }
            if (forbidden.size > 0) {
                Object.assign(schema, omitProperties({ schema, names: forbidden }));
            }
        }

        return forbidden;
    }

    function normalizeCollection<T extends AnyObject | unknown[]>(collection: T): T {
        const entries = Object.entries(collection);
        for (const [, schema] of entries) {
            normalizeSchema(schema);
        }

        // Schemas made from the same `$ref` share this object, which is then serialized only once.
        if (!entries.some(([, schema]) => typeof schema === 'boolean')) {
            return collection;
        }

        const normalized = entries
            .filter(([, schema]) => schema !== false)
            .map(([key, schema]) => [key, schema === true ? {} : schema]);
        return (
            Array.isArray(collection)
                ? normalized.map(([, schema]) => schema)
                : Object.fromEntries(normalized)
        ) as T;
    }

    normalizeNode(document);
}

/** Copy a schema without some properties, which `allOf` forbids as soon as one member does. */
function omitProperties({
    schema,
    names,
    ancestors = [],
}: {
    schema: AnyObject;
    names: Set<string>;
    ancestors?: AnyObject[];
}): AnyObject {
    if (!isPlainObject(schema) || ancestors.includes(schema)) {
        return schema;
    }

    const result: AnyObject = { ...schema };
    if (isPlainObject(schema.properties)) {
        result.properties = Object.fromEntries(
            Object.entries(schema.properties).filter(([name]) => !names.has(name))
        );
    }
    if (Array.isArray(schema.allOf)) {
        result.allOf = schema.allOf.map((member) =>
            omitProperties({ schema: member, names, ancestors: [...ancestors, schema] })
        );
    }
    return result;
}
