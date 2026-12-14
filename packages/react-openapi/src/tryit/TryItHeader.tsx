'use client';

import type { OpenAPIClientContext } from '../context';
import { formatPath } from '../formatPath';
import { OpenAPICopyButton } from '../OpenAPICopyButton';
import { OpenAPIMethodBadge } from '../OpenAPIMethodBadge';
import { OpenAPISelect } from '../OpenAPISelect';
import { t, tString } from '../translate';
import { fieldKey, resolveServerURL } from './request';
import { TryItCloseButton } from './TryItButtons';
import type { TryItOperation } from './types';
import type { TryItForm } from './useTryItForm';
import { fromScalarValue } from './values';

/** Method, server and URL of the request, with Send. */
export function TryItHeader(props: {
    titleId: string;
    operation: TryItOperation;
    form: TryItForm;
    busy: boolean;
    context: OpenAPIClientContext;
    onStop: () => void;
    onClose: () => void;
}) {
    const { titleId, operation, form, busy, context } = props;
    const { translation } = context;
    const pathValues = Object.fromEntries(
        operation.parameters
            .filter((parameter) => parameter.in === 'path')
            .map((parameter) => [
                parameter.name,
                fromScalarValue(form.values.parameters[fieldKey(parameter)]),
            ])
    );

    return (
        <header className="openapi-tryit-header">
            <OpenAPIMethodBadge method={operation.method} size="medium" />
            <code id={titleId} className="openapi-tryit-url" title={form.request.url}>
                <TryItServerURL form={form} context={context} />
                {formatPath({ path: operation.path, values: pathValues })}
            </code>
            <OpenAPICopyButton
                value={form.request.url}
                label={tString(translation, 'copy_url')}
                context={context}
                className="openapi-tryit-icon-button"
            >
                {context.icons.copy}
            </OpenAPICopyButton>
            {busy ? (
                <button type="button" className="openapi-tryit-send" onClick={props.onStop}>
                    {t(translation, 'cancel')}
                </button>
            ) : (
                <button type="submit" className="openapi-tryit-send">
                    {t(translation, 'send')}
                </button>
            )}
            <TryItCloseButton label={tString(translation, 'close')} onClick={props.onClose} />
        </header>
    );
}

/** The server as the docs' path shows it, with its variables editable in place. */
function TryItServerURL(props: { form: TryItForm; context: OpenAPIClientContext }) {
    const { form, context } = props;
    const { server, serverVariables } = form.values;
    const setVariable = (args: { name: string; value: string }) =>
        form.actions.setValue({ location: 'server', path: [args.name], value: args.value });

    return (
        <span className="openapi-tryit-url-server">
            {server?.url
                ?.replace(/\/+$/, '')
                .split(/({[^}]+})/)
                .map((part, index) => {
                    const name = /^{(.+)}$/.exec(part)?.[1];
                    if (!name) {
                        return part;
                    }
                    const variable = server.variables?.[name];
                    const value = serverVariables[name] ?? String(variable?.default ?? '');
                    return variable?.enum ? (
                        <OpenAPISelect
                            key={index}
                            className="openapi-select-unstyled openapi-tryit-url-select"
                            stateKey={`tryit-server-${name}`}
                            items={variable.enum.map((option) => ({
                                key: String(option),
                                label: String(option),
                            }))}
                            value={value}
                            onChange={(key) => setVariable({ name, value: String(key) })}
                            icon={context.icons.chevronDown}
                        >
                            {(item) => item.label}
                        </OpenAPISelect>
                    ) : (
                        <input
                            key={index}
                            className="openapi-path-variable openapi-tryit-url-variable"
                            aria-label={name}
                            title={variable?.description}
                            placeholder={name}
                            spellCheck={false}
                            autoComplete="off"
                            size={Math.max(1, (value || name).length)}
                            value={value}
                            onChange={(event) => setVariable({ name, value: event.target.value })}
                        />
                    );
                })}
            {form.servers.length > 1 ? (
                <OpenAPISelect
                    className="openapi-select-unstyled openapi-tryit-url-servers"
                    stateKey="tryit-server"
                    itemClassName="openapi-select-item-column"
                    items={form.servers.map((item, index) => ({
                        key: index,
                        label: resolveServerURL({ server: item, variables: {} }),
                        description: item.description,
                    }))}
                    value={form.serverIndex}
                    onChange={(key) => form.selectServer(Number(key))}
                    icon={context.icons.chevronDown}
                    tooltip={t(context.translation, 'server')}
                >
                    {(item) => (
                        <>
                            <span slot="label">{item.label}</span>
                            {item.description ? (
                                <span slot="description">{item.description}</span>
                            ) : null}
                        </>
                    )}
                </OpenAPISelect>
            ) : null}
        </span>
    );
}
