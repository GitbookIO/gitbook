'use client';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { tString } from '../translate';
import { normalizeNullableUnion } from '../utils';
import { getVariantLabel, getVariants, pickVariant, switchVariant } from './schema';
import { fieldId, type TryItLocation, useTryItFormContext } from './TryItFormContext';

/** The `oneOf`/`anyOf` variant a value uses, and the select that picks another. */
export function useTryItVariant(args: {
    location: TryItLocation;
    path: readonly string[];
    schema: OpenAPIV3.SchemaObject;
    value: unknown;
}) {
    const { location, path, schema, value } = args;
    const form = useTryItFormContext();
    const variants = getVariants(schema);
    if (!variants) {
        return {
            schema: normalizeNullableUnion(schema),
            variants: null,
            index: undefined,
            select: null,
        };
    }
    const key = fieldId({ location, path });
    const index = form.variants[key] ?? pickVariant({ variants, value });
    return {
        schema: variants.schemas[index] ?? schema,
        variants,
        index,
        select:
            variants.schemas.length < 2 ? null : (
                <span className="openapi-tryit-select openapi-tryit-variant">
                    <select
                        aria-label={tString(
                            form.context.translation,
                            'tryit_variant',
                            path.join('.')
                        )}
                        value={index}
                        onChange={(event) => {
                            const next = Number(event.target.value);
                            form.setVariant({ key, index: next });
                            form.setValue({
                                location,
                                path,
                                value: switchVariant({
                                    base: schema,
                                    variants,
                                    index: next,
                                    value,
                                }),
                            });
                        }}
                    >
                        {variants.schemas.map((_, option) => (
                            <option key={option} value={option}>
                                {getVariantLabel({ variants, index: option })}
                            </option>
                        ))}
                    </select>
                    {form.context.icons.chevronDown}
                </span>
            ),
    };
}
