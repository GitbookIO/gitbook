'use client';

import clsx from 'classnames';

import type { OpenAPIClientContext } from '../context';
import { t } from '../translate';
import type { TranslationKey } from '../translations';
import { type TryItExtraParameter, fieldKey } from './request';
import { TryItSection, type TryItSectionState } from './TryItSection';
import type { TryItField, TryItParameter, TryItParameterLocation } from './types';
import type { TryItForm } from './useTryItForm';

const SECTION_TITLES: Record<TryItParameterLocation, TranslationKey> = {
    path: 'path_parameters',
    query: 'query_parameters',
    header: 'header_parameters',
    cookie: 'cookie_parameters',
};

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
    onChange: (args: { key: string; value: string }) => void;
    onToggle: (args: { key: string; enabled: boolean }) => void;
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
                                onChange={(event) =>
                                    props.onToggle({ key, enabled: event.target.checked })
                                }
                            />
                            <FieldLabel field={parameter} />
                            <ValueInput
                                field={parameter}
                                value={value}
                                invalid={invalid}
                                onChange={(next) => props.onChange({ key, value: next })}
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

/** A location's parameters: fields for path and cookies, a table for query and headers. */
export function TryItParameterSection(
    props: TryItSectionState & {
        location: TryItParameterLocation;
        parameters: TryItParameter[];
        form: TryItForm;
        showMissing: boolean;
        canSendCookies: boolean;
    }
) {
    const { location, parameters, form, showMissing, canSendCookies, ...section } = props;
    const { translation } = section.context;
    const table = location === 'query' || location === 'header' ? location : null;
    if (parameters.length === 0 && !table) {
        return null;
    }
    const added = form.extraParameters
        .filter((item) => item.in === location && item.name.trim())
        .map((item) => item.name.trim());

    return (
        <TryItSection
            {...section}
            title={t(translation, SECTION_TITLES[location])}
            status={
                parameters.length === 0 && added.length > 0
                    ? t(translation, 'tryit_sends', added.join(', '))
                    : null
            }
        >
            {location === 'cookie' && !canSendCookies ? (
                <p className="openapi-tryit-hint">{t(translation, 'tryit_cookies_need_proxy')}</p>
            ) : null}
            {table ? (
                <ParameterTable
                    addLabel={t(
                        translation,
                        table === 'header' ? 'tryit_add_header' : 'tryit_add_query_parameter'
                    )}
                    location={table}
                    declared={parameters}
                    values={form.parameters}
                    enabled={form.enabledParameters}
                    extras={form.extraParameters}
                    showMissing={showMissing}
                    translation={translation}
                    onChange={form.updateParameter}
                    onToggle={form.toggleParameter}
                    onExtrasChange={form.setExtraParameters}
                />
            ) : (
                parameters.map((parameter) => (
                    <Field
                        key={fieldKey(parameter)}
                        field={parameter}
                        invalid={showMissing}
                        value={form.parameters[fieldKey(parameter)] ?? ''}
                        onChange={(value) =>
                            form.updateParameter({ key: fieldKey(parameter), value })
                        }
                    />
                ))
            )}
        </TryItSection>
    );
}

/** The variables of the server in use, like the region in `https://{region}.example.com`. */
export function TryItServerSection(props: TryItSectionState & { form: TryItForm }) {
    const { form, ...section } = props;
    const variables = Object.entries(form.server?.variables ?? {});
    if (variables.length === 0) {
        return null;
    }
    return (
        <TryItSection {...section} title={t(section.context.translation, 'server')}>
            {variables.map(([name, variable]) => (
                <Field
                    key={name}
                    field={{
                        name,
                        required: true,
                        description: variable.description,
                        enum: variable.enum?.map(String),
                    }}
                    value={form.serverVariables[name] ?? String(variable.default ?? '')}
                    onChange={(value) =>
                        form.updateServerVariables({ ...form.serverVariables, [name]: value })
                    }
                />
            ))}
        </TryItSection>
    );
}
