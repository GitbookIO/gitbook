'use client';

import clsx from 'classnames';

import type { OpenAPIClientContext } from '../context';
import { t } from '../translate';
import { type TryItExtraParameter, fieldKey } from './request';
import type { TryItField, TryItParameter } from './types';

let extraIds = 0;
export const nextExtraId = () => ++extraIds;

export function ParameterTable(props: {
    addLabel: React.ReactNode;
    location: 'query' | 'header';
    declared: TryItParameter[];
    values: Record<string, string>;
    enabled: Record<string, boolean>;
    extras: TryItExtraParameter[];
    showMissing: boolean;
    translation: OpenAPIClientContext['translation'];
    onChange: (key: string, value: string) => void;
    onToggle: (key: string, enabled: boolean) => void;
    onExtrasChange: (extras: TryItExtraParameter[]) => void;
}) {
    const { declared, extras, location, values, enabled, translation, onExtrasChange } = props;
    const updateExtra = (index: number, patch: Partial<TryItExtraParameter>) =>
        onExtrasChange(extras.map((item, i) => (i === index ? { ...item, ...patch } : item)));

    return (
        <>
            <div className="openapi-tryit-table">
                {declared.map((parameter) => {
                    const key = fieldKey(parameter);
                    const value = values[key] ?? '';
                    const checked = parameter.required || enabled[key] !== false;
                    const invalid = props.showMissing && parameter.required && value === '';
                    return (
                        <div key={key} className="openapi-tryit-row">
                            <input
                                type="checkbox"
                                className="openapi-tryit-check"
                                aria-label={parameter.name}
                                checked={checked}
                                disabled={parameter.required}
                                onChange={(event) => props.onToggle(key, event.target.checked)}
                            />
                            <FieldLabel field={parameter} />
                            <ValueInput
                                field={parameter}
                                value={value}
                                invalid={invalid}
                                onChange={(next) => props.onChange(key, next)}
                            />
                            <span />
                        </div>
                    );
                })}
                {extras.map((item, index) =>
                    item.in === location ? (
                        <div key={item.id ?? `extra-${index}`} className="openapi-tryit-row">
                            <input
                                type="checkbox"
                                className="openapi-tryit-check"
                                aria-label={item.name || String(t(translation, 'name'))}
                                checked={item.enabled !== false}
                                onChange={(event) =>
                                    updateExtra(index, { enabled: event.target.checked })
                                }
                            />
                            <input
                                className="openapi-tryit-input"
                                aria-label={String(t(translation, 'name'))}
                                placeholder={String(t(translation, 'name'))}
                                spellCheck={false}
                                autoComplete="off"
                                value={item.name}
                                onChange={(event) =>
                                    updateExtra(index, { name: event.target.value })
                                }
                            />
                            <input
                                className="openapi-tryit-input"
                                aria-label={String(t(translation, 'value'))}
                                placeholder={String(t(translation, 'value'))}
                                spellCheck={false}
                                autoComplete="off"
                                value={item.value}
                                onChange={(event) =>
                                    updateExtra(index, { value: event.target.value })
                                }
                            />
                            <button
                                type="button"
                                className="openapi-tryit-row-remove"
                                aria-label={String(t(translation, 'tryit_remove'))}
                                onClick={() => onExtrasChange(extras.filter((_, i) => i !== index))}
                            >
                                <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
                                    <path
                                        d="M4 4l8 8M12 4l-8 8"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="round"
                                    />
                                </svg>
                            </button>
                        </div>
                    ) : null
                )}
            </div>
            <button
                type="button"
                className="openapi-tryit-add"
                onClick={() =>
                    onExtrasChange([
                        ...extras,
                        { id: nextExtraId(), in: location, name: '', value: '' },
                    ])
                }
            >
                + {props.addLabel}
            </button>
        </>
    );
}

export function FieldLabel(props: { field: TryItField }) {
    const { field } = props;
    return (
        <span className="openapi-tryit-field-label">
            <span className="openapi-tryit-field-name">{field.name}</span>
            {field.required ? (
                <span className="openapi-tryit-field-required" aria-hidden="true">
                    *
                </span>
            ) : null}
            {field.description ? (
                <span className="openapi-tryit-field-description">{field.description}</span>
            ) : null}
        </span>
    );
}

export function Field(props: {
    field: TryItField;
    value: string;
    invalid?: boolean;
    onChange: (value: string) => void;
    children?: React.ReactNode;
}) {
    const { field, value, invalid, onChange } = props;
    return (
        <label className="openapi-tryit-field">
            <FieldLabel field={field} />
            {props.children ?? (
                <ValueInput
                    field={field}
                    value={value}
                    invalid={Boolean(invalid && field.required && value === '')}
                    onChange={onChange}
                />
            )}
        </label>
    );
}

export function ValueInput(props: {
    field: TryItField;
    value: string;
    invalid: boolean;
    onChange: (value: string) => void;
}) {
    const { field, value, invalid, onChange } = props;
    const className = clsx('openapi-tryit-input', invalid && 'openapi-tryit-invalid');
    if (field.enum) {
        return (
            <select
                className={className}
                aria-label={field.name}
                value={value}
                required={field.required}
                onChange={(event) => onChange(event.target.value)}
            >
                <option value="">{field.placeholder ? `${field.placeholder}…` : '—'}</option>
                {value && !field.enum.includes(value) ? (
                    <option value={value}>{value}</option>
                ) : null}
                {field.enum.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
        );
    }
    return (
        <input
            className={className}
            aria-label={field.name}
            value={value}
            placeholder={field.placeholder}
            aria-invalid={invalid || undefined}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => onChange(event.target.value)}
        />
    );
}

export function initialFieldValues(fields: TryItField[]) {
    return Object.fromEntries(
        fields
            .filter((field) => field.required && field.defaultValue !== undefined)
            .map((field) => [field.name, field.defaultValue ?? ''])
    );
}
