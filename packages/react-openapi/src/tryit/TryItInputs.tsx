'use client';

import clsx from 'classnames';
import { useEffect, useState } from 'react';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from '../context';
import { t, tString } from '../translate';
import { getEffectiveArrayType } from '../utils';
import { parseJSON } from './request';
import { type TryItInputKind, asSchema, getScalarOptions } from './schema';
import { fromScalarValue, toScalarValue } from './values';

type Schema = OpenAPIV3.SchemaObject;
type FocusRef = React.Ref<HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement>;

/** The input of a value without fields of its own. */
export function TryItInput(props: {
    kind: TryItInputKind;
    schema: Schema;
    value: unknown;
    label: string;
    placeholder?: string;
    invalid: boolean;
    context: OpenAPIClientContext;
    onChange: (value: unknown) => void;
    onFiles?: (files: File[]) => void;
    ref?: FocusRef;
}) {
    const { kind, schema, value, label, placeholder, invalid, context, onChange, ref } = props;
    switch (kind) {
        case 'scalar':
            return (
                <TryItScalarInput
                    ref={ref}
                    schema={schema}
                    value={fromScalarValue(value)}
                    label={label}
                    placeholder={placeholder}
                    invalid={invalid}
                    context={context}
                    onChange={(text) => onChange(toScalarValue({ schema, text }))}
                />
            );
        case 'list': {
            const items = asSchema(schema.items) ?? {};
            return (
                <TryItChipsInput
                    ref={ref}
                    items={items}
                    values={Array.isArray(value) ? value.map(fromScalarValue) : []}
                    label={label}
                    placeholder={placeholder}
                    invalid={invalid}
                    context={context}
                    onChange={(list) =>
                        onChange(
                            list.length
                                ? list.map((text) => toScalarValue({ schema: items, text }))
                                : undefined
                        )
                    }
                />
            );
        }
        case 'file':
            return (
                <input
                    ref={ref}
                    type="file"
                    multiple={getEffectiveArrayType(schema).isArray}
                    className={clsx('openapi-tryit-file', invalid && 'openapi-tryit-invalid')}
                    aria-label={label}
                    onChange={(event) => props.onFiles?.(Array.from(event.target.files ?? []))}
                />
            );
        default:
            return (
                <TryItJSONInput
                    ref={ref}
                    value={value}
                    label={label}
                    invalid={invalid}
                    context={context}
                    onChange={onChange}
                />
            );
    }
}

/** Text, or a choice among the schema's values. */
export function TryItScalarInput(props: {
    schema: Schema;
    value: string;
    label: string;
    placeholder?: string;
    invalid?: boolean;
    context: OpenAPIClientContext;
    onChange: (value: string) => void;
    ref?: FocusRef;
}) {
    const { schema, value, label, placeholder, invalid, context, onChange, ref } = props;
    const options = getScalarOptions(schema);
    if (options) {
        return (
            <span className={clsx('openapi-tryit-select', invalid && 'openapi-tryit-invalid')}>
                <select
                    ref={ref}
                    aria-label={label}
                    aria-invalid={invalid || undefined}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                >
                    <option value="">—</option>
                    {options.map((option) => (
                        <option key={option} value={option}>
                            {option}
                        </option>
                    ))}
                    {schema.nullable ? <option value="null">null</option> : null}
                </select>
                {context.icons.chevronDown}
            </span>
        );
    }
    return (
        <input
            ref={ref}
            className={clsx('openapi-tryit-input', invalid && 'openapi-tryit-invalid')}
            aria-label={label}
            aria-invalid={invalid || undefined}
            value={value}
            placeholder={placeholder}
            inputMode={
                schema.type === 'integer'
                    ? 'numeric'
                    : schema.type === 'number'
                      ? 'decimal'
                      : undefined
            }
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => onChange(event.target.value)}
        />
    );
}

/** A list of values typed one by one, or picked from the enum. */
function TryItChipsInput(props: {
    items: Schema;
    values: string[];
    label: string;
    placeholder?: string;
    invalid?: boolean;
    context: OpenAPIClientContext;
    onChange: (values: string[]) => void;
    ref?: FocusRef;
}) {
    const { items, values, label, placeholder, invalid, context, onChange, ref } = props;
    const [draft, setDraft] = useState('');
    const options = getScalarOptions(items);
    const remaining = options?.filter((option) => !values.includes(option)) ?? [];
    const add = (text: string) => {
        const added = text
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
        if (added.length) {
            onChange([...values, ...added]);
        }
        setDraft('');
    };

    return (
        <div className={clsx('openapi-tryit-chips', invalid && 'openapi-tryit-invalid')}>
            {values.map((item, index) => (
                <span key={`${item}-${index}`} className="openapi-tryit-chip">
                    {item}
                    <button
                        type="button"
                        aria-label={tString(context.translation, 'tryit_remove_value', item)}
                        onClick={() => onChange(values.filter((_, position) => position !== index))}
                    >
                        ×
                    </button>
                </span>
            ))}
            {options ? (
                remaining.length > 0 ? (
                    <select
                        ref={ref}
                        className="openapi-tryit-chips-input"
                        aria-label={label}
                        value=""
                        onChange={(event) => {
                            if (event.target.value) {
                                onChange([...values, event.target.value]);
                            }
                        }}
                    >
                        <option value="">{tString(context.translation, 'tryit_add_value')}</option>
                        {remaining.map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                ) : null
            ) : (
                <input
                    ref={ref}
                    className="openapi-tryit-chips-input"
                    aria-label={label}
                    value={draft}
                    placeholder={values.length ? undefined : placeholder}
                    spellCheck={false}
                    autoComplete="off"
                    onChange={(event) => {
                        const text = event.target.value;
                        if (text.endsWith(',')) {
                            add(text);
                        } else {
                            setDraft(text);
                        }
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            // Enter would submit the form and send the request.
                            event.preventDefault();
                            add(draft);
                        } else if (event.key === 'Backspace' && !draft && values.length) {
                            onChange(values.slice(0, -1));
                        }
                    }}
                    onBlur={() => add(draft)}
                />
            )}
        </div>
    );
}

/** Any JSON value, typed as JSON; what doesn't parse yet stays a draft. */
function TryItJSONInput(props: {
    value: unknown;
    label: string;
    invalid: boolean;
    context: OpenAPIClientContext;
    onChange: (value: unknown) => void;
    ref?: FocusRef;
}) {
    const { value, label, invalid, context, onChange, ref } = props;
    const serialized = value === undefined ? '' : JSON.stringify(value);
    const [draft, setDraft] = useState<string | null>(null);
    useEffect(() => {
        // Drop the draft once the value changes from elsewhere, like the JSON view.
        setDraft((current) => {
            const parsed = current === null ? null : parseJSON(current);
            return parsed?.ok && JSON.stringify(parsed.value) !== serialized ? null : current;
        });
    }, [serialized]);
    const parsed = draft?.trim() ? parseJSON(draft) : null;

    return (
        <TryItCodeEditor
            ref={ref}
            value={draft ?? serialized}
            label={label}
            invalid={invalid}
            error={parsed && !parsed.ok ? '' : null}
            context={context}
            onChange={(next) => {
                setDraft(next);
                if (next.trim() === '') {
                    onChange(undefined);
                    return;
                }
                const result = parseJSON(next);
                if (result.ok) {
                    onChange(result.value);
                }
            }}
        />
    );
}

/** Code typed by the reader: the body, or the JSON of a single field. */
export function TryItCodeEditor(props: {
    value: string;
    label: string;
    invalid?: boolean;
    /** An empty string flags invalid JSON without details. */
    error?: string | null;
    lineNumbers?: boolean;
    toolbar?: React.ReactNode;
    context: OpenAPIClientContext;
    onChange: (value: string) => void;
    onBlur?: () => void;
    ref?: FocusRef;
}) {
    const { value, label, invalid, error, lineNumbers, toolbar, context, onChange, onBlur, ref } =
        props;
    const lines = value.split('\n').length;
    const broken = error !== null && error !== undefined;
    return (
        <div
            className={clsx(
                'openapi-tryit-editor',
                !lineNumbers && 'openapi-tryit-editor-inline',
                (invalid || broken) && 'openapi-tryit-invalid'
            )}
        >
            {toolbar ? <div className="openapi-tryit-editor-toolbar">{toolbar}</div> : null}
            <div className="openapi-tryit-editor-code">
                {lineNumbers ? (
                    <pre className="openapi-tryit-editor-gutter" aria-hidden="true">
                        {Array.from({ length: lines }, (_, index) => index + 1).join('\n')}
                    </pre>
                ) : null}
                <textarea
                    ref={ref}
                    className="openapi-tryit-editor-input"
                    aria-label={label}
                    aria-invalid={invalid || broken || undefined}
                    spellCheck={false}
                    wrap="off"
                    rows={lineNumbers ? Math.max(4, lines) : Math.min(8, lines)}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    onBlur={onBlur}
                />
            </div>
            {broken ? (
                <p className="openapi-tryit-field-warning" role="status">
                    {t(context.translation, 'tryit_invalid_json', error)}
                </p>
            ) : null}
        </div>
    );
}
