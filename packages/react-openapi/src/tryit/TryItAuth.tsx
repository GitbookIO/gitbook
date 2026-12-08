'use client';

import { useState } from 'react';

import type { OpenAPIClientContext } from '../context';
import { OpenAPISelect } from '../OpenAPISelect';
import { t, tString } from '../translate';
import type { OpenAPICustomSecurityScheme } from '../types';
import { authKey } from './request';
import { Field } from './TryItFields';
import { TryItSection } from './TryItSection';
import type { TryItSecurityOption } from './types';

export function TryItAuth(props: {
    id: string;
    open: boolean;
    onToggle: () => void;
    context: OpenAPIClientContext;
    options: TryItSecurityOption[];
    optionIndex: number;
    schemes: [string, OpenAPICustomSecurityScheme][];
    values: Record<string, string>;
    onOptionChange: (index: number) => void;
    onChange: (args: { key: string; value: string }) => void;
}) {
    const { options, optionIndex, schemes, values, context, onChange } = props;
    const { translation } = context;
    const keys = schemes.flatMap(([name, scheme]) =>
        isBasic(scheme) ? [authKey(name, 'username'), authKey(name, 'password')] : [authKey(name)]
    );
    const secret = (args: { key: string; scheme: OpenAPICustomSecurityScheme; label: string }) => (
        <SecretInput
            label={args.label}
            prefix={prefixForScheme(args.scheme)}
            placeholder={placeholderForScheme(args.scheme)}
            value={values[args.key] ?? ''}
            context={context}
            onChange={(value) => onChange({ key: args.key, value })}
        />
    );

    return (
        <TryItSection
            id={props.id}
            open={props.open}
            onToggle={props.onToggle}
            context={context}
            title={t(translation, 'authorizations')}
            status={
                keys.length > 0 && keys.every((key) => values[key])
                    ? t(translation, 'tryit_auth_set')
                    : null
            }
            controls={
                options.length > 1 ? (
                    <OpenAPISelect
                        stateKey="tryit-security-option"
                        items={options.map((option, index) => ({
                            key: index,
                            label: option.label || tString(translation, 'tryit_no_auth'),
                        }))}
                        value={optionIndex}
                        onChange={(key) => props.onOptionChange(Number(key))}
                        icon={context.icons.chevronDown}
                        placement="bottom end"
                    >
                        {(item) => item.label}
                    </OpenAPISelect>
                ) : null
            }
        >
            {schemes.length === 0 ? (
                <p className="openapi-tryit-hint">{t(translation, 'tryit_no_auth')}</p>
            ) : null}
            {schemes.map(([name, scheme]) => {
                if (isBasic(scheme)) {
                    const username = authKey(name, 'username');
                    const password = authKey(name, 'password');
                    return (
                        <div key={name} className="openapi-tryit-auth">
                            <Field
                                field={{ name: tString(translation, 'username'), required: false }}
                                value={values[username] ?? ''}
                                onChange={(value) => onChange({ key: username, value })}
                            />
                            <Field
                                field={{ name: tString(translation, 'password'), required: false }}
                                value={values[password] ?? ''}
                                onChange={(value) => onChange({ key: password, value })}
                            >
                                {secret({
                                    key: password,
                                    scheme,
                                    label: tString(translation, 'password'),
                                })}
                            </Field>
                        </div>
                    );
                }
                const label = scheme.type === 'apiKey' ? (scheme.name ?? name) : 'Authorization';
                return (
                    <Field
                        key={name}
                        field={{ name: label, required: false, description: scheme.description }}
                        value={values[authKey(name)] ?? ''}
                        onChange={(value) => onChange({ key: authKey(name), value })}
                    >
                        {secret({ key: authKey(name), scheme, label })}
                    </Field>
                );
            })}
        </TryItSection>
    );
}

function SecretInput(props: {
    label: string;
    value: string;
    prefix?: string;
    placeholder?: string;
    context: OpenAPIClientContext;
    onChange: (value: string) => void;
}) {
    const { label, value, prefix, placeholder, context, onChange } = props;
    const [visible, setVisible] = useState(false);
    return (
        <span className="openapi-tryit-secret">
            {prefix ? <span className="openapi-tryit-secret-prefix">{prefix}</span> : null}
            <input
                type={visible ? 'text' : 'password'}
                className="openapi-tryit-input"
                aria-label={label}
                autoComplete="off"
                spellCheck={false}
                placeholder={placeholder}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
            <button
                type="button"
                className="openapi-tryit-icon-button"
                aria-label={tString(
                    context.translation,
                    visible ? 'tryit_hide_value' : 'tryit_show_value'
                )}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
            >
                <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                >
                    <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
                    <circle cx="8" cy="8" r="2" />
                    {visible ? <path d="M2.5 13.5l11-11" strokeLinecap="round" /> : null}
                </svg>
            </button>
        </span>
    );
}

function isBasic(scheme: OpenAPICustomSecurityScheme) {
    return scheme.type === 'http' && Boolean(scheme.scheme?.toLowerCase().includes('basic'));
}

function prefixForScheme(scheme: OpenAPICustomSecurityScheme) {
    switch (scheme.type) {
        case 'apiKey':
            return scheme['x-gitbook-prefix'];
        case 'http':
            return scheme.scheme?.toLowerCase().includes('bearer') ? 'Bearer' : undefined;
        case 'oauth2':
        case 'openIdConnect':
            return scheme['x-gitbook-prefix'] ?? 'Bearer';
        default:
            return undefined;
    }
}

function placeholderForScheme(scheme: OpenAPICustomSecurityScheme) {
    switch (scheme.type) {
        case 'apiKey':
            return 'YOUR_API_KEY';
        case 'oauth2':
        case 'openIdConnect':
            return 'YOUR_OAUTH2_TOKEN';
        default:
            return 'YOUR_SECRET_TOKEN';
    }
}
