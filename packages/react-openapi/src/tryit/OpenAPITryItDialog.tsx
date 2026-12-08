'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';

import type { OpenAPIClientContext } from '../context';
import { formatPath } from '../formatPath';
import { OpenAPICopyButton } from '../OpenAPICopyButton';
import { OpenAPIMethodBadge } from '../OpenAPIMethodBadge';
import { OpenAPIPortalContainer } from '../OpenAPIPortalContainer';
import { useOpenAPIPrefillContext } from '../OpenAPIPrefillContextProvider';
import { OpenAPISelect } from '../OpenAPISelect';
import { t, tString } from '../translate';
import type { TranslationKey } from '../translations';
import type { OpenAPICustomSecurityScheme, OpenAPIOperationData } from '../types';
import { interpolateServerURL, isValidServerHost } from '../util/server';
import { resolveTryItPrefillForOperation, resolveTryItServers } from '../util/tryit-prefill';
import { buildTryItOperation } from './buildTryItOperation';
import {
    type TryItExtraParameter,
    type TryItValues,
    buildTryItRequest,
    fieldKey,
    prefillAuthValues,
    resolveServerURL,
    toProxyRequest,
} from './request';
import {
    getStreamKind,
    readTryItResponse,
    readTryItResponseMeta,
    readTryItStream,
} from './response';
import {
    getTryItApiScope,
    getTryItApiSession,
    getTryItOperationSession,
    saveTryItOperationSession,
} from './session';
import { TryItAuth } from './TryItAuth';
import { Field, ParameterTable, initialFieldValues, nextExtraId } from './TryItFields';
import { type TryItCheck, type TryItResponseState, TryItResponsePanel } from './TryItResponse';
import { TryItSection } from './TryItSection';
import type { TryItParameterLocation } from './types';

export interface OpenAPITryItDialogProps {
    data: OpenAPIOperationData;
    withProxy: boolean;
    context: OpenAPIClientContext;
    onClose: () => void;
}

type SectionName = 'server' | 'auth' | TryItParameterLocation | 'body';

// ponytail: a long stream keeps its last events only; add paging if readers need the whole log.
const MAX_STREAM_EVENTS = 500;
const SECTION_TITLES: Record<TryItParameterLocation, TranslationKey> = {
    path: 'path_parameters',
    query: 'query_parameters',
    header: 'header_parameters',
    cookie: 'cookie_parameters',
};

let unscopedDialogs = 0;

/** Loaded only after a reader opens Try it. */
export function OpenAPITryItDialog(props: OpenAPITryItDialogProps) {
    const { data, withProxy, context, onClose } = props;
    const { securities, servers } = data;
    const { translation } = context;
    const dialogRef = useRef<HTMLDialogElement>(null);
    // Popups of the docs' selects and tooltips render in the dialog, or they open behind it.
    const [portalContainer, setPortalContainer] = useState<HTMLDialogElement | null>(null);
    const titleId = useId();
    const sectionId = (name: SectionName) => `${titleId}-${name}`;
    const getPrefillInputContext = useOpenAPIPrefillContext();
    const [operation] = useState(() => buildTryItOperation({ data, context }));

    // Prefill is read once, when the dialog opens, like a form's initial values.
    const [initial] = useState(() => {
        const prefillInputContext = getPrefillInputContext();
        const prefill = resolveTryItPrefillForOperation({
            operation: { securities, servers },
            prefillInputContext,
        });
        return {
            // The button shows when any server is usable; relative ones can't be called from here.
            servers: resolveTryItServers({ servers, prefillInputContext }).filter((server) =>
                isValidServerHost(interpolateServerURL(server))
            ),
            auth: prefillAuthValues(prefill.authentication?.securitySchemes),
        };
    });

    const [saved] = useState(() => {
        // Without a concrete host, use a scope of its own so nothing is shared or restored.
        const scope = getTryItApiScope(servers) ?? `unscoped:${++unscopedDialogs}`;
        const savedOperation = getTryItOperationSession(scope, operation);
        const savedMediaTypeIndex =
            operation.body?.mediaTypes.findIndex(
                (item) => item.mediaType === savedOperation?.mediaType
            ) ?? -1;
        return {
            scope,
            api: getTryItApiSession(scope),
            operation: savedOperation,
            // Body values only apply to the media type they were typed for.
            mediaTypeIndex: savedMediaTypeIndex >= 0 ? savedMediaTypeIndex : null,
        };
    });
    const { api } = saved;

    const [serverIndex, setServerIndex] = useState(() =>
        Math.max(
            0,
            initial.servers.findIndex((item) => item.url === api.serverURL)
        )
    );
    const server = initial.servers[serverIndex];
    const [serverVariables, setServerVariables] = useState<Record<string, string>>(
        () => (server?.url ? api.serverVariables[server.url] : undefined) ?? {}
    );
    const [securityIndex, setSecurityIndex] = useState(0);
    // What the reader typed earlier wins over prefill.
    const [auth, setAuth] = useState(() => ({ ...initial.auth, ...api.auth }));
    const [parameters, setParameters] = useState(() => {
        const defaults = Object.fromEntries(
            operation.parameters
                .filter((parameter) => parameter.defaultValue !== undefined)
                .map((parameter) => [fieldKey(parameter), parameter.defaultValue ?? ''])
        );
        return { ...defaults, ...saved.operation?.parameters };
    });
    // Optional parameters show their example but start unchecked, as in Scalar.
    const [enabledParameters, setEnabledParameters] = useState<Record<string, boolean>>(
        () =>
            saved.operation?.enabledParameters ??
            Object.fromEntries(
                operation.parameters
                    // Only the query and header tables have checkboxes to turn them back on.
                    .filter(
                        (parameter) =>
                            !parameter.required &&
                            (parameter.in === 'query' || parameter.in === 'header')
                    )
                    .map((parameter) => [fieldKey(parameter), false])
            )
    );
    const [mediaTypeIndex, setMediaTypeIndex] = useState(() => saved.mediaTypeIndex ?? 0);
    const mediaType = operation.body?.mediaTypes[mediaTypeIndex];
    const restoreBody = saved.mediaTypeIndex !== null;
    const [bodyText, setBodyText] = useState(() =>
        restoreBody && saved.operation
            ? saved.operation.bodyText
            : (mediaType?.examples[0]?.value ?? '')
    );
    const [bodyFields, setBodyFields] = useState<Record<string, string>>(() =>
        restoreBody && saved.operation
            ? saved.operation.bodyFields
            : initialFieldValues(mediaType?.fields ?? [])
    );
    const [bodyFiles, setBodyFiles] = useState<Record<string, File[]>>({});
    const [extraParameters, setExtraParameters] = useState<TryItExtraParameter[]>(
        () =>
            saved.operation?.extraParameters ??
            // A default Accept, as in Scalar, unless the operation declares its own.
            (operation.parameters.some(
                (parameter) =>
                    parameter.in === 'header' && parameter.name.toLowerCase() === 'accept'
            )
                ? []
                : [{ id: nextExtraId(), in: 'header', name: 'Accept', value: '*/*' }])
    );
    const [closed, setClosed] = useState<Partial<Record<SectionName, boolean>>>(() => ({
        query: !operation.parameters.some((parameter) => parameter.in === 'query'),
        header: !operation.parameters.some((parameter) => parameter.in === 'header'),
    }));
    const [state, setState] = useState<TryItResponseState>({ type: 'idle' });
    const [showMissing, setShowMissing] = useState(false);
    const abortRef = useRef<AbortController | null>(null);
    const pressedBackdropRef = useRef(false);

    useEffect(() => {
        saveTryItOperationSession(saved.scope, operation, {
            parameters,
            enabledParameters,
            mediaType: mediaType?.mediaType ?? null,
            bodyText,
            bodyFields,
            extraParameters,
        });
    }, [
        saved.scope,
        operation,
        parameters,
        enabledParameters,
        mediaType,
        bodyText,
        bodyFields,
        extraParameters,
    ]);

    // API-wide values are saved only when the reader changes them, so prefill and defaults
    // never get frozen into the session.
    const updateAuth = ({ key, value }: { key: string; value: string }) => {
        setAuth((current) => ({ ...current, [key]: value }));
        if (value) {
            api.auth[key] = value;
        } else {
            delete api.auth[key];
        }
    };
    const updateServerVariables = (variables: Record<string, string>) => {
        setServerVariables(variables);
        if (server?.url) {
            api.serverVariables[server.url] = variables;
        }
    };

    const securityOption = operation.securityOptions[securityIndex];
    const schemes = useMemo(
        () =>
            (securityOption?.schemes ?? []).flatMap(
                (name): [string, OpenAPICustomSecurityScheme][] => {
                    const scheme = securities.find(([key]) => key === name)?.[1];
                    return scheme ? [[name, scheme]] : [];
                }
            ),
        [securityOption, securities]
    );
    const values: TryItValues = useMemo(
        () => ({
            server,
            serverVariables,
            schemes,
            auth,
            parameters,
            enabledParameters,
            mediaType,
            bodyText,
            bodyFields,
            bodyFiles,
            extraParameters,
        }),
        [
            server,
            serverVariables,
            schemes,
            auth,
            parameters,
            enabledParameters,
            mediaType,
            bodyText,
            bodyFields,
            bodyFiles,
            extraParameters,
        ]
    );
    const request = useMemo(() => buildTryItRequest(operation, values), [operation, values]);
    const serverURL = resolveServerURL(server, serverVariables);
    const busy = state.type === 'sending' || (state.type === 'stream' && !state.done);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
        }
        setPortalContainer(dialog);
        return () => abortRef.current?.abort();
    }, []);

    const blobUrl = state.type === 'done' ? state.response.blobUrl : null;
    useEffect(() => {
        return () => {
            if (blobUrl) {
                URL.revokeObjectURL(blobUrl);
            }
        };
    }, [blobUrl]);

    /** Open a section, then bring it into view and focus its first input. */
    const reveal = (name: SectionName) => {
        setClosed((current) => ({ ...current, [name]: false }));
        requestAnimationFrame(() => {
            const section = document.getElementById(sectionId(name));
            section?.scrollIntoView({ block: 'start' });
            section
                ?.querySelector<HTMLElement>('input, select, textarea')
                ?.focus({ preventScroll: true });
        });
    };

    const stop = () => {
        abortRef.current?.abort();
        setState((current) =>
            current.type === 'stream'
                ? { ...current, done: true }
                : current.type === 'sending'
                  ? { type: 'idle' }
                  : current
        );
    };

    const send = async () => {
        if (request.missing.length > 0) {
            setShowMissing(true);
            return;
        }
        setShowMissing(false);
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const finalRequest =
            withProxy && context.proxyUrl ? toProxyRequest(request, context.proxyUrl) : request;
        setState({ type: 'sending' });
        const startedAt = performance.now();
        try {
            const response = await fetch(finalRequest.url, {
                method: finalRequest.method,
                headers: finalRequest.headers,
                body: finalRequest.body,
                signal: controller.signal,
            });
            const streamKind = getStreamKind(response.headers.get('content-type') ?? '');
            if (streamKind && response.body) {
                setState({
                    type: 'stream',
                    meta: readTryItResponseMeta({ response, startedAt }),
                    events: [],
                    size: 0,
                    done: false,
                });
                const size = await readTryItStream({
                    body: response.body,
                    kind: streamKind,
                    onEvent: (event) =>
                        setState((current) =>
                            current.type === 'stream'
                                ? {
                                      ...current,
                                      events: [
                                          ...current.events,
                                          { ...event, time: clock() },
                                      ].slice(-MAX_STREAM_EVENTS),
                                  }
                                : current
                        ),
                });
                setState((current) =>
                    current.type === 'stream' ? { ...current, size, done: true } : current
                );
                return;
            }
            const result = await readTryItResponse(response, startedAt);
            if (controller.signal.aborted) {
                if (result.blobUrl) {
                    URL.revokeObjectURL(result.blobUrl);
                }
                return;
            }
            setState({ type: 'done', response: result });
        } catch (error) {
            if (controller.signal.aborted) {
                return;
            }
            setState({
                type: 'error',
                message: error instanceof Error ? error.message : String(error),
            });
        }
    };

    const updateParameter = ({ key, value }: { key: string; value: string }) => {
        setParameters((current) => ({ ...current, [key]: value }));
        // Typing into an unchecked optional parameter means the reader wants it sent.
        if (value) {
            setEnabledParameters((current) =>
                current[key] === false ? { ...current, [key]: true } : current
            );
        }
    };

    const section = (name: SectionName) => ({
        id: sectionId(name),
        open: !closed[name],
        onToggle: () => setClosed((current) => ({ ...current, [name]: !current[name] })),
        context,
    });

    const renderParameters = (location: TryItParameterLocation) => {
        const declared = operation.parameters.filter((parameter) => parameter.in === location);
        const table = location === 'query' || location === 'header' ? location : null;
        if (declared.length === 0 && !table) {
            return null;
        }
        const added = extraParameters
            .filter((item) => item.in === location && item.name.trim())
            .map((item) => item.name.trim());
        return (
            <TryItSection
                key={location}
                {...section(location)}
                title={t(translation, SECTION_TITLES[location])}
                status={
                    declared.length === 0 && added.length > 0
                        ? t(translation, 'tryit_sends', added.join(', '))
                        : null
                }
            >
                {location === 'cookie' && !(withProxy && context.proxyUrl) ? (
                    <p className="openapi-tryit-hint">
                        {t(translation, 'tryit_cookies_need_proxy')}
                    </p>
                ) : null}
                {table ? (
                    <ParameterTable
                        addLabel={t(
                            translation,
                            table === 'header' ? 'tryit_add_header' : 'tryit_add_query_parameter'
                        )}
                        location={table}
                        declared={declared}
                        values={parameters}
                        enabled={enabledParameters}
                        extras={extraParameters}
                        showMissing={showMissing}
                        translation={translation}
                        onChange={(key, value) => updateParameter({ key, value })}
                        onToggle={(key, enabled) =>
                            setEnabledParameters((current) => ({ ...current, [key]: enabled }))
                        }
                        onExtrasChange={setExtraParameters}
                    />
                ) : (
                    declared.map((parameter) => (
                        <Field
                            key={fieldKey(parameter)}
                            field={parameter}
                            invalid={showMissing}
                            value={parameters[fieldKey(parameter)] ?? ''}
                            onChange={(value) =>
                                updateParameter({ key: fieldKey(parameter), value })
                            }
                        />
                    ))
                )}
            </TryItSection>
        );
    };

    const checks: TryItCheck[] = [
        ...(operation.securityOptions.length ? (['auth'] as const) : []),
        ...(operation.parameters.some((parameter) => parameter.in === 'path')
            ? (['path'] as const)
            : []),
        ...(operation.body ? (['body'] as const) : []),
    ];
    const pathValues = Object.fromEntries(
        operation.parameters
            .filter((parameter) => parameter.in === 'path')
            .map((parameter) => [parameter.name, parameters[fieldKey(parameter)] ?? ''])
    );

    return (
        <dialog
            ref={dialogRef}
            className="openapi-tryit"
            aria-labelledby={titleId}
            onClose={onClose}
            // A click on the backdrop lands on the dialog itself. Both ends must be there, so a
            // text selection dragged out of an input doesn't close the dialog.
            onPointerDown={(event) => {
                pressedBackdropRef.current = event.target === event.currentTarget;
            }}
            onClick={(event) => {
                if (pressedBackdropRef.current && event.target === event.currentTarget) {
                    dialogRef.current?.close();
                }
            }}
        >
            <OpenAPIPortalContainer.Provider value={portalContainer}>
                <form
                    className="openapi-tryit-layout"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void send();
                    }}
                >
                    <header className="openapi-tryit-header">
                        <OpenAPIMethodBadge method={operation.method} size="medium" />
                        {initial.servers.length > 1 ? (
                            <OpenAPISelect
                                stateKey="tryit-server"
                                className="openapi-tryit-server"
                                items={initial.servers.map((item, index) => ({
                                    key: index,
                                    label: item.description
                                        ? `${item.description} · ${resolveServerURL(item, {})}`
                                        : resolveServerURL(item, {}),
                                }))}
                                value={serverIndex}
                                onChange={(key) => {
                                    const index = Number(key);
                                    const next = initial.servers[index];
                                    setServerIndex(index);
                                    api.serverURL = next?.url ?? null;
                                    setServerVariables(
                                        (next?.url ? api.serverVariables[next.url] : undefined) ??
                                            {}
                                    );
                                }}
                                icon={context.icons.chevronDown}
                            >
                                {(item) => item.label}
                            </OpenAPISelect>
                        ) : null}
                        <code id={titleId} className="openapi-tryit-url" title={request.url}>
                            {initial.servers.length > 1 ? null : (
                                <span className="openapi-tryit-url-server">{serverURL}</span>
                            )}
                            {formatPath({ path: operation.path, values: pathValues })}
                        </code>
                        <OpenAPICopyButton
                            value={request.url}
                            label={tString(translation, 'copy_url')}
                            context={context}
                            className="openapi-tryit-icon-button"
                        >
                            {context.icons.copy}
                        </OpenAPICopyButton>
                        {busy ? (
                            <button type="button" className="openapi-tryit-send" onClick={stop}>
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
                            onClick={() => dialogRef.current?.close()}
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

                    <div className="openapi-tryit-body">
                        <div className="openapi-tryit-request">
                            {operation.deprecated ? (
                                <p className="openapi-tryit-deprecated">
                                    {t(translation, 'tryit_deprecated')}
                                </p>
                            ) : null}
                            {showMissing && request.missing.length > 0 ? (
                                <p className="openapi-tryit-alert" role="alert">
                                    {t(
                                        translation,
                                        'tryit_missing_required',
                                        request.missing.join(', ')
                                    )}
                                </p>
                            ) : null}

                            {Object.keys(server?.variables ?? {}).length > 0 ? (
                                <TryItSection
                                    {...section('server')}
                                    title={t(translation, 'server')}
                                >
                                    {Object.entries(server?.variables ?? {}).map(
                                        ([name, variable]) => (
                                            <Field
                                                key={name}
                                                field={{
                                                    name,
                                                    required: true,
                                                    description: variable.description,
                                                    enum: variable.enum?.map(String),
                                                }}
                                                value={
                                                    serverVariables[name] ??
                                                    String(variable.default ?? '')
                                                }
                                                onChange={(value) =>
                                                    updateServerVariables({
                                                        ...serverVariables,
                                                        [name]: value,
                                                    })
                                                }
                                            />
                                        )
                                    )}
                                </TryItSection>
                            ) : null}

                            {operation.securityOptions.length > 0 ? (
                                <TryItAuth
                                    {...section('auth')}
                                    options={operation.securityOptions}
                                    optionIndex={securityIndex}
                                    schemes={schemes}
                                    values={auth}
                                    onOptionChange={setSecurityIndex}
                                    onChange={updateAuth}
                                />
                            ) : null}

                            {(['path', 'query', 'header', 'cookie'] as const).map(renderParameters)}

                            {operation.body && mediaType ? (
                                <TryItSection
                                    {...section('body')}
                                    title={t(translation, 'body')}
                                    controls={
                                        operation.body.mediaTypes.length > 1 ? (
                                            <OpenAPISelect
                                                stateKey="tryit-media-type"
                                                items={operation.body.mediaTypes.map(
                                                    (item, index) => ({
                                                        key: index,
                                                        label: item.mediaType,
                                                    })
                                                )}
                                                value={mediaTypeIndex}
                                                onChange={(key) => {
                                                    const index = Number(key);
                                                    const next = operation.body?.mediaTypes[index];
                                                    setMediaTypeIndex(index);
                                                    setBodyText(next?.examples[0]?.value ?? '');
                                                    setBodyFields(
                                                        initialFieldValues(next?.fields ?? [])
                                                    );
                                                    setBodyFiles({});
                                                }}
                                                icon={context.icons.chevronDown}
                                                placement="bottom end"
                                            >
                                                {(item) => item.label}
                                            </OpenAPISelect>
                                        ) : (
                                            <span className="openapi-tryit-media-type">
                                                {mediaType.mediaType}
                                            </span>
                                        )
                                    }
                                >
                                    {mediaType.kind === 'raw' ? (
                                        <>
                                            {mediaType.examples.length > 1 ? (
                                                <select
                                                    className="openapi-tryit-input openapi-tryit-input-small"
                                                    aria-label="Example"
                                                    key={mediaTypeIndex}
                                                    defaultValue=""
                                                    onChange={(event) => {
                                                        const example =
                                                            mediaType.examples[
                                                                Number(event.target.value)
                                                            ];
                                                        if (example) {
                                                            setBodyText(example.value);
                                                        }
                                                    }}
                                                >
                                                    <option value="" disabled>
                                                        Example
                                                    </option>
                                                    {mediaType.examples.map((example, index) => (
                                                        <option key={index} value={index}>
                                                            {example.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : null}
                                            <textarea
                                                className="openapi-tryit-input openapi-tryit-code"
                                                aria-label={tString(translation, 'body')}
                                                spellCheck={false}
                                                rows={Math.min(
                                                    18,
                                                    Math.max(4, bodyText.split('\n').length + 1)
                                                )}
                                                value={bodyText}
                                                onChange={(event) =>
                                                    setBodyText(event.target.value)
                                                }
                                            />
                                        </>
                                    ) : mediaType.kind === 'binary' ? (
                                        <input
                                            type="file"
                                            className="openapi-tryit-file"
                                            aria-label={tString(translation, 'body')}
                                            onChange={(event) =>
                                                setBodyFiles({
                                                    '': Array.from(event.target.files ?? []),
                                                })
                                            }
                                        />
                                    ) : (
                                        mediaType.fields.map((field) =>
                                            field.binary ? (
                                                <Field
                                                    key={field.name}
                                                    field={field}
                                                    value=""
                                                    onChange={() => {}}
                                                >
                                                    <input
                                                        type="file"
                                                        multiple
                                                        className="openapi-tryit-file"
                                                        onChange={(event) =>
                                                            setBodyFiles((current) => ({
                                                                ...current,
                                                                [field.name]: Array.from(
                                                                    event.target.files ?? []
                                                                ),
                                                            }))
                                                        }
                                                    />
                                                </Field>
                                            ) : (
                                                <Field
                                                    key={field.name}
                                                    field={field}
                                                    invalid={showMissing}
                                                    value={bodyFields[field.name] ?? ''}
                                                    onChange={(value) =>
                                                        setBodyFields((current) => ({
                                                            ...current,
                                                            [field.name]: value,
                                                        }))
                                                    }
                                                />
                                            )
                                        )
                                    )}
                                </TryItSection>
                            ) : null}
                        </div>

                        <div className="openapi-tryit-side">
                            <TryItResponsePanel
                                state={state}
                                examples={operation.responses}
                                checks={checks}
                                host={serverURL.replace(/^https?:\/\//, '')}
                                context={context}
                                onCheck={reveal}
                                onStop={stop}
                            />
                        </div>
                    </div>
                </form>
            </OpenAPIPortalContainer.Provider>
        </dialog>
    );
}

function clock() {
    const now = new Date();
    return `${now.toTimeString().slice(0, 8)}.${String(now.getMilliseconds()).padStart(3, '0')}`;
}
