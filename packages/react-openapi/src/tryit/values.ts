import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { isPlainObject } from '../contentTypeChecks';
import { scalarTypes } from './schema';

const NUMBER = /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/;

/** Text typed by the reader, as the JSON value its schema asks for. */
export function toScalarValue(args: { schema: OpenAPIV3.SchemaObject; text: string }): unknown {
    const { schema, text } = args;
    if (text === '') {
        return undefined;
    }
    if (text === 'null' && schema.nullable) {
        return null;
    }
    const match = (schema.enum ?? ('const' in schema ? [schema.const] : [])).find(
        (option) => String(option) === text
    );
    if (match !== undefined) {
        return match;
    }
    const [type] = scalarTypes(schema);
    if (type === 'boolean') {
        return text === 'true';
    }
    if ((type === 'number' || type === 'integer') && NUMBER.test(text)) {
        return Number(text);
    }
    return text;
}

export function fromScalarValue(value: unknown): string {
    if (value === undefined) {
        return '';
    }
    return value === null ? 'null' : String(value);
}

/** A copy of `root` with `value` at `path`; `undefined` removes the key. Untouched branches are kept. */
export function setIn(args: { root: unknown; path: readonly string[]; value: unknown }): unknown {
    const { root, path, value } = args;
    const [head, ...rest] = path;
    if (head === undefined) {
        return value;
    }
    if (Array.isArray(root)) {
        const copy = [...root];
        const next = setIn({ root: copy[Number(head)], path: rest, value });
        // An item set to `undefined` is removed from the list.
        if (next === undefined) {
            copy.splice(Number(head), 1);
        } else {
            copy[Number(head)] = next;
        }
        return copy;
    }
    const object = isPlainObject(root) ? root : {};
    const next = setIn({ root: object[head], path: rest, value });
    if (next === undefined) {
        const { [head]: _removed, ...others } = object;
        return others;
    }
    return { ...object, [head]: next };
}

export function isEmptyValue(value: unknown): boolean {
    if (value === undefined || value === '') {
        return true;
    }
    if (Array.isArray(value)) {
        return value.every(isEmptyValue);
    }
    return isPlainObject(value) && Object.values(value).every(isEmptyValue);
}
