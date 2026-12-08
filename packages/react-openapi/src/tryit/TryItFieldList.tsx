'use client';

import { memo, useEffect, useMemo, useRef } from 'react';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { isPlainObject } from '../contentTypeChecks';
import { getDisclosureLabel } from '../getDisclosureLabel';
import { OpenAPIDisclosure } from '../OpenAPIDisclosure';
import { t, tString } from '../translate';
import {
    type TryItSchemaField,
    asSchema,
    getInputKind,
    getMapSchema,
    getObjectFields,
    getPlaceholder,
    getVariants,
} from './schema';
import { TryItAddButton, TryItCloseButton } from './TryItButtons';
import { TryItPairRow } from './TryItExtraParameters';
import { TryItFieldLabel, TryItFieldRow } from './TryItFieldRow';
import { type TryItLocation, fieldId, useTryItFormContext } from './TryItFormContext';
import { TryItInput } from './TryItInputs';
import { useTryItVariant } from './useTryItVariant';
import { checkValue } from './validation';
import { isEmptyValue } from './values';

type Schema = OpenAPIV3.SchemaObject;
type FocusTarget = HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;

// Required objects open by themselves only this deep, so a recursive schema never unfolds alone.
const AUTO_OPEN_DEPTH = 3;
const EMPTY_OBJECT: Record<string, unknown> = {};
export const ROOT_PATH: readonly string[] = [];
export const NO_ANCESTORS: readonly Schema[] = [];

export interface TryItFieldItem {
    name: string;
    schema: Schema;
    required: boolean;
    value: unknown;
    description?: string;
    placeholder?: string;
    typeLabel?: string;
    /** Edited as JSON whatever its schema, like a parameter defined with `content`. */
    asJSON?: boolean;
}

/** Fields of one level, with the optional ones folded until asked for. */
export function TryItFieldList(props: {
    location: TryItLocation;
    path: readonly string[];
    items: TryItFieldItem[];
    depth: number;
    ancestors: readonly Schema[];
}) {
    const { location, path, items, depth, ancestors } = props;
    const form = useTryItFormContext();
    const foldKey = `${fieldId({ location, path })}#optional`;
    const showOptional = form.open[foldKey] ?? false;
    const isShown = (item: TryItFieldItem) =>
        showOptional || item.required || !isEmptyValue(item.value);
    const optional = items.filter((item) => !item.required).length;

    return (
        <div className="openapi-schema-properties">
            {items.map((item) =>
                isShown(item) ? (
                    <TryItField
                        key={item.name}
                        {...item}
                        location={location}
                        parent={path}
                        depth={depth}
                        ancestors={ancestors}
                    />
                ) : null
            )}
            {optional > 0 && (showOptional || !items.every(isShown)) ? (
                <button
                    type="button"
                    className="openapi-tryit-fold"
                    aria-expanded={showOptional}
                    onClick={() => form.toggle({ key: foldKey, open: !showOptional })}
                >
                    {form.context.icons.chevronRight}
                    {t(
                        form.context.translation,
                        location !== 'body' && path.length === 0
                            ? 'tryit_optional_parameters'
                            : 'tryit_optional_fields',
                        String(optional)
                    )}
                </button>
            ) : null}
        </div>
    );
}

/** One field: its input, or the fields below it in the docs' disclosure. */
const TryItField = memo(function TryItField(
    props: TryItFieldItem & {
        location: TryItLocation;
        parent: readonly string[];
        depth: number;
        ancestors: readonly Schema[];
    }
) {
    const { location, parent, name, schema, required, value, depth, ancestors } = props;
    const form = useTryItFormContext();
    const path = useMemo(() => [...parent, name], [parent, name]);
    const key = fieldId({ location, path });
    const variant = useTryItVariant({ location, path, schema, value });
    const kind = props.asJSON ? 'json' : getInputKind(variant.schema);
    const inputRef = useRef<FocusTarget>(null);
    useEffect(() => {
        if (form.focus?.key === key) {
            inputRef.current?.focus();
        }
    }, [form.focus, key]);
    const label = {
        name,
        schema,
        required,
        type: props.typeLabel,
        description: props.description,
        context: form.context,
    };

    if (kind === 'object' || kind === 'items') {
        const open =
            form.open[key] ??
            (value !== undefined ||
                (required && depth < AUTO_OPEN_DEPTH && !ancestors.includes(schema)));
        return (
            <OpenAPIDisclosure
                icon={form.context.icons.plus}
                header={<TryItFieldLabel {...label} />}
                label={(isExpanded) =>
                    getDisclosureLabel({
                        schema: variant.schema,
                        isExpanded,
                        context: form.context,
                    })
                }
                open={open}
                onOpenChange={(next) => form.toggle({ key, open: next })}
            >
                <TryItObjectContent
                    location={location}
                    path={path}
                    schema={schema}
                    value={value}
                    depth={depth}
                    ancestors={ancestors}
                    withVariantSelect
                />
            </OpenAPIDisclosure>
        );
    }

    return (
        <TryItFieldRow {...label} warning={checkValue({ schema: variant.schema, value })}>
            {variant.select}
            <TryItInput
                ref={inputRef}
                kind={kind}
                schema={variant.schema}
                value={value}
                label={name}
                placeholder={props.placeholder ?? getPlaceholder(variant.schema)}
                invalid={form.missing.has(key)}
                context={form.context}
                onChange={(next) => form.setValue({ location, path, value: next })}
                onFiles={(files) => form.setFiles({ name, files })}
            />
        </TryItFieldRow>
    );
});

/** What a value holds: the fields of an object, the items of a list, or the input of a variant. */
export function TryItObjectContent(props: {
    location: TryItLocation;
    path: readonly string[];
    schema: Schema;
    value: unknown;
    depth: number;
    ancestors: readonly Schema[];
    withVariantSelect?: boolean;
}) {
    const { location, path, schema, value, depth, ancestors, withVariantSelect } = props;
    const form = useTryItFormContext();
    const { translation } = form.context;
    const childAncestors = useMemo(() => [...ancestors, schema], [ancestors, schema]);
    const variant = useTryItVariant({ location, path, schema, value });
    const kind = getInputKind(variant.schema);
    const select = withVariantSelect ? variant.select : null;

    if (kind === 'items') {
        const items = asSchema(variant.schema.items) ?? {};
        const list = Array.isArray(value) ? value : [];
        const blank = getInputKind(getVariants(items)?.schemas[0] ?? items) === 'object' ? {} : '';
        return (
            <>
                {select}
                {list.map((item, index) => (
                    <TryItListItem
                        key={index}
                        location={location}
                        parent={path}
                        index={index}
                        schema={items}
                        value={item}
                        depth={depth + 1}
                        ancestors={childAncestors}
                    />
                ))}
                <TryItAddButton
                    context={form.context}
                    onClick={() => form.setValue({ location, path, value: [...list, blank] })}
                >
                    {t(translation, 'tryit_add_item')}
                </TryItAddButton>
            </>
        );
    }

    if (kind !== 'object') {
        return (
            <>
                {select}
                <TryItInput
                    kind={kind}
                    schema={variant.schema}
                    value={value}
                    label={path.join('.') || tString(translation, 'body')}
                    placeholder={getPlaceholder(variant.schema)}
                    invalid={form.missing.has(fieldId({ location, path }))}
                    context={form.context}
                    onChange={(next) => form.setValue({ location, path, value: next })}
                />
            </>
        );
    }

    const object = isPlainObject(value) ? value : EMPTY_OBJECT;
    const fields = getObjectFields({ schema, variants: variant.variants, index: variant.index });
    const mapSchema = getMapSchema(variant.schema);
    return (
        <>
            {select}
            <TryItFieldList
                location={location}
                path={path}
                items={fields.map((field) => ({ ...field, value: object[field.name] }))}
                depth={depth + 1}
                ancestors={childAncestors}
            />
            {mapSchema ? (
                <TryItMapEntries
                    location={location}
                    path={path}
                    schema={mapSchema}
                    object={object}
                    declared={fields}
                />
            ) : null}
        </>
    );
}

const TryItListItem = memo(function TryItListItem(props: {
    location: TryItLocation;
    parent: readonly string[];
    index: number;
    schema: Schema;
    value: unknown;
    depth: number;
    ancestors: readonly Schema[];
}) {
    const { location, parent, index, schema, value, depth, ancestors } = props;
    const form = useTryItFormContext();
    const { translation } = form.context;
    const path = useMemo(() => [...parent, String(index)], [parent, index]);
    const key = fieldId({ location, path });
    const open = form.open[key] ?? true;

    return (
        <div className="openapi-tryit-item">
            <div className="openapi-tryit-item-header">
                <button
                    type="button"
                    className="openapi-tryit-fold"
                    aria-expanded={open}
                    onClick={() => form.toggle({ key, open: !open })}
                >
                    {form.context.icons.chevronRight}
                    {t(translation, 'tryit_item', String(index + 1))}
                </button>
                <TryItCloseButton
                    label={tString(translation, 'tryit_remove_item', String(index + 1))}
                    onClick={() => form.setValue({ location, path, value: undefined })}
                />
            </div>
            {open ? (
                <TryItObjectContent
                    location={location}
                    path={path}
                    schema={schema}
                    value={value}
                    depth={depth}
                    ancestors={ancestors}
                    withVariantSelect
                />
            ) : null}
        </div>
    );
});

/** Free-form keys, from `additionalProperties`. */
function TryItMapEntries(props: {
    location: TryItLocation;
    path: readonly string[];
    schema: Schema;
    object: Record<string, unknown>;
    declared: TryItSchemaField[];
}) {
    const { location, path, schema, object, declared } = props;
    const form = useTryItFormContext();
    const { translation } = form.context;
    const keys = Object.keys(object).filter((key) => !declared.some((field) => field.name === key));
    const kind = getInputKind(schema);
    const rename = (args: { from: string; to: string }) => {
        if (args.to !== args.from && args.to in object) {
            return;
        }
        form.setValue({
            location,
            path,
            value: Object.fromEntries(
                Object.entries(object).map(([key, item]) => [
                    key === args.from ? args.to : key,
                    item,
                ])
            ),
        });
    };

    return (
        <>
            {keys.map((key, position) => (
                <TryItPairRow
                    key={position}
                    name={key}
                    context={form.context}
                    onNameChange={(name) => rename({ from: key, to: name })}
                    onRemove={() =>
                        form.setValue({ location, path: [...path, key], value: undefined })
                    }
                >
                    <TryItInput
                        kind={kind === 'scalar' || kind === 'list' ? kind : 'json'}
                        schema={schema}
                        value={object[key]}
                        label={key || tString(translation, 'value')}
                        invalid={false}
                        context={form.context}
                        onChange={(next) =>
                            form.setValue({ location, path: [...path, key], value: next ?? '' })
                        }
                    />
                </TryItPairRow>
            ))}
            <TryItAddButton
                disabled={'' in object}
                context={form.context}
                onClick={() => form.setValue({ location, path: [...path, ''], value: '' })}
            >
                {t(translation, 'tryit_add_property')}
            </TryItAddButton>
        </>
    );
}
