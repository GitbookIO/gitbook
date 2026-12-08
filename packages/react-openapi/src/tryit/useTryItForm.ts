'use client';

import { useEffect, useId, useMemo, useState } from 'react';

import { useOpenAPIPrefillContext } from '../OpenAPIPrefillContextProvider';
import type { OpenAPICustomSecurityScheme, OpenAPIOperationData } from '../types';
import { interpolateServerURL, isValidServerHost } from '../util/server';
import { resolveTryItPrefillForOperation, resolveTryItServers } from '../util/tryit-prefill';
import {
    type TryItExtraParameter,
    buildTryItRequest,
    fieldKey,
    parseJSON,
    prefillAuthValues,
    resolveServerURL,
} from './request';
import {
    getTryItApiScope,
    getTryItApiSession,
    getTryItOperationSession,
    saveTryItOperationSession,
} from './session';
import type { TryItFormActions } from './TryItFormContext';
import type { TryItMediaType, TryItOperation } from './types';
import { setIn } from './values';

/** The body as typed, and its value when it is valid JSON. */
export interface TryItBodyState {
    text: string;
    value: unknown;
    error: string | null;
}

export function readBody(args: {
    text: string;
    mediaType: TryItMediaType | undefined;
}): TryItBodyState {
    const { text, mediaType } = args;
    if (mediaType?.kind !== 'json' || !text.trim()) {
        return { text, value: undefined, error: null };
    }
    const parsed = parseJSON(text);
    return parsed.ok
        ? { text, value: parsed.value, error: null }
        : { text, value: undefined, error: parsed.error };
}

/** What the reader types: prefilled, restored from the session, and kept in it. */
export function useTryItForm(args: { data: OpenAPIOperationData; operation: TryItOperation }) {
    const { data, operation } = args;
    const { securities, servers } = data;
    const unscopedId = useId();
    const getPrefillInputContext = useOpenAPIPrefillContext();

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
        const scope = getTryItApiScope(servers) ?? `unscoped:${unscopedId}`;
        const savedOperation = getTryItOperationSession({ scope, operation });
        const savedMediaTypeIndex =
            operation.body?.mediaTypes.findIndex(
                (item) => item.mediaType === savedOperation?.mediaType
            ) ?? -1;
        return {
            scope,
            api: getTryItApiSession(scope),
            operation: savedOperation,
            // Body values only apply to the media type they were typed for.
            body: savedMediaTypeIndex >= 0 ? savedOperation : undefined,
            mediaTypeIndex: Math.max(0, savedMediaTypeIndex),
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
    const [parameters, setParameters] = useState<Record<string, unknown>>(
        () =>
            saved.operation?.parameters ??
            Object.fromEntries(
                operation.parameters
                    .filter(
                        (parameter) => parameter.required && parameter.defaultValue !== undefined
                    )
                    .map((parameter) => [fieldKey(parameter), parameter.defaultValue])
            )
    );
    const [mediaTypeIndex, setMediaTypeIndex] = useState(saved.mediaTypeIndex);
    const mediaType = operation.body?.mediaTypes[mediaTypeIndex];
    const [body, setBody] = useState<TryItBodyState>(() =>
        readBody({ text: saved.body?.bodyText ?? mediaType?.examples[0]?.value ?? '', mediaType })
    );
    const [bodyFields, setBodyFields] = useState<Record<string, unknown>>(
        () => saved.body?.bodyFields ?? {}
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
                : [{ in: 'header', name: 'Accept', value: '*/*' }])
    );

    useEffect(() => {
        saveTryItOperationSession({
            scope: saved.scope,
            operation,
            value: {
                parameters,
                mediaType: mediaType?.mediaType ?? null,
                bodyText: body.text,
                bodyFields,
                extraParameters,
            },
        });
    }, [saved.scope, operation, parameters, mediaType, body.text, bodyFields, extraParameters]);

    // API-wide values are saved only once the reader changes them, so prefill and defaults
    // never get frozen into the session.
    const actions = useMemo<TryItFormActions>(
        () => ({
            setValue: ({ location, path, value }) => {
                const [head = '', ...rest] = path;
                switch (location) {
                    case 'server':
                        setServerVariables((current) => {
                            const next = { ...current, [head]: String(value ?? '') };
                            if (server?.url) {
                                api.serverVariables[server.url] = next;
                            }
                            return next;
                        });
                        return;
                    case 'body':
                        if (mediaType?.kind === 'json') {
                            setBody((current) => {
                                const next = setIn({ root: current.value, path, value });
                                return {
                                    text: next === undefined ? '' : JSON.stringify(next, null, 2),
                                    value: next,
                                    error: null,
                                };
                            });
                        } else {
                            setBodyFields(
                                (current) => setIn({ root: current, path, value }) as typeof current
                            );
                        }
                        return;
                    default:
                        setParameters(
                            (current) =>
                                setIn({
                                    root: current,
                                    path: [fieldKey({ in: location, name: head }), ...rest],
                                    value,
                                }) as typeof current
                        );
                }
            },
            setFiles: ({ name, files }) =>
                setBodyFiles((current) => ({ ...current, [name]: files })),
        }),
        [api, server, mediaType]
    );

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
    const values = useMemo(
        () => ({
            server,
            serverVariables,
            schemes,
            auth,
            parameters,
            mediaType,
            bodyText: body.text,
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
            mediaType,
            body.text,
            bodyFields,
            bodyFiles,
            extraParameters,
        ]
    );
    const request = useMemo(() => buildTryItRequest({ operation, values }), [operation, values]);

    return {
        request,
        values,
        actions,
        body,
        servers: initial.servers,
        serverIndex,
        serverURL: resolveServerURL({ server, variables: serverVariables }),
        securityIndex,
        mediaTypeIndex,
        setSecurityIndex,
        setExtraParameters,
        setBodyText: (text: string) => setBody(readBody({ text, mediaType })),
        selectServer: (index: number) => {
            const next = initial.servers[index];
            setServerIndex(index);
            api.serverURL = next?.url ?? null;
            setServerVariables((next?.url ? api.serverVariables[next.url] : undefined) ?? {});
        },
        updateAuth: ({ key, value }: { key: string; value: string }) => {
            setAuth((current) => ({ ...current, [key]: value }));
            if (value) {
                api.auth[key] = value;
            } else {
                delete api.auth[key];
            }
        },
        selectMediaType: (index: number) => {
            const next = operation.body?.mediaTypes[index];
            setMediaTypeIndex(index);
            setBody(readBody({ text: next?.examples[0]?.value ?? '', mediaType: next }));
            setBodyFields({});
            setBodyFiles({});
        },
    };
}

export type TryItForm = ReturnType<typeof useTryItForm>;
