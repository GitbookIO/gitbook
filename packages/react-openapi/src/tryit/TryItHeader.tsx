'use client';

import type { OpenAPIClientContext } from '../context';
import { formatPath } from '../formatPath';
import { OpenAPICopyButton } from '../OpenAPICopyButton';
import { OpenAPIMethodBadge } from '../OpenAPIMethodBadge';
import { OpenAPISelect } from '../OpenAPISelect';
import { t, tString } from '../translate';
import { fieldKey, resolveServerURL } from './request';
import type { TryItOperation } from './types';
import type { TryItForm } from './useTryItForm';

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
            .map((parameter) => [parameter.name, form.parameters[fieldKey(parameter)] ?? ''])
    );

    return (
        <header className="openapi-tryit-header">
            <OpenAPIMethodBadge method={operation.method} size="medium" />
            {form.servers.length > 1 ? (
                <OpenAPISelect
                    stateKey="tryit-server"
                    items={form.servers.map((server, index) => ({
                        key: index,
                        label: server.description
                            ? `${server.description} · ${resolveServerURL(server, {})}`
                            : resolveServerURL(server, {}),
                    }))}
                    value={form.serverIndex}
                    onChange={(key) => form.selectServer(Number(key))}
                    icon={context.icons.chevronDown}
                >
                    {(item) => item.label}
                </OpenAPISelect>
            ) : null}
            <code id={titleId} className="openapi-tryit-url" title={form.request.url}>
                {form.servers.length > 1 ? null : (
                    <span className="openapi-tryit-url-server">{form.serverURL}</span>
                )}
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
            <button
                type="button"
                className="openapi-tryit-icon-button"
                aria-label={tString(translation, 'close')}
                onClick={props.onClose}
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
        </header>
    );
}
