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
    prefillAuthValues,
    resolveServerURL,
} from './request';
import {
    getTryItApiScope,
    getTryItApiSession,
    getTryItOperationSession,
    saveTryItOperationSession,
} from './session';
import { initialFieldValues, nextExtraId } from './TryItFields';
import type { TryItOperation } from './types';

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
    const [parameters, setParameters] = useState(() => ({
        ...Object.fromEntries(
            operation.parameters
                .filter((parameter) => parameter.defaultValue !== undefined)
                .map((parameter) => [fieldKey(parameter), parameter.defaultValue ?? ''])
        ),
        ...saved.operation?.parameters,
    }));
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
    const [mediaTypeIndex, setMediaTypeIndex] = useState(saved.mediaTypeIndex);
    const mediaType = operation.body?.mediaTypes[mediaTypeIndex];
    const [bodyText, setBodyText] = useState(
        () => saved.body?.bodyText ?? mediaType?.examples[0]?.value ?? ''
    );
    const [bodyFields, setBodyFields] = useState<Record<string, string>>(
        () => saved.body?.bodyFields ?? initialFieldValues(mediaType?.fields ?? [])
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
    const request = useMemo(
        () =>
            buildTryItRequest(operation, {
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
            operation,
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

    return {
        request,
        servers: initial.servers,
        serverIndex,
        server,
        serverURL: resolveServerURL(server, serverVariables),
        serverVariables,
        securityIndex,
        schemes,
        auth,
        parameters,
        enabledParameters,
        extraParameters,
        mediaTypeIndex,
        mediaType,
        bodyText,
        bodyFields,
        setSecurityIndex,
        setExtraParameters,
        setBodyText,
        selectServer: (index: number) => {
            const next = initial.servers[index];
            setServerIndex(index);
            api.serverURL = next?.url ?? null;
            setServerVariables((next?.url ? api.serverVariables[next.url] : undefined) ?? {});
        },
        // API-wide values are saved only when the reader changes them, so prefill and defaults
        // never get frozen into the session.
        updateServerVariables: (variables: Record<string, string>) => {
            setServerVariables(variables);
            if (server?.url) {
                api.serverVariables[server.url] = variables;
            }
        },
        updateAuth: ({ key, value }: { key: string; value: string }) => {
            setAuth((current) => ({ ...current, [key]: value }));
            if (value) {
                api.auth[key] = value;
            } else {
                delete api.auth[key];
            }
        },
        updateParameter: ({ key, value }: { key: string; value: string }) => {
            setParameters((current) => ({ ...current, [key]: value }));
            // Typing into an unchecked optional parameter means the reader wants it sent.
            if (value) {
                setEnabledParameters((current) =>
                    current[key] === false ? { ...current, [key]: true } : current
                );
            }
        },
        toggleParameter: ({ key, enabled }: { key: string; enabled: boolean }) =>
            setEnabledParameters((current) => ({ ...current, [key]: enabled })),
        selectMediaType: (index: number) => {
            const next = operation.body?.mediaTypes[index];
            setMediaTypeIndex(index);
            setBodyText(next?.examples[0]?.value ?? '');
            setBodyFields(initialFieldValues(next?.fields ?? []));
            setBodyFiles({});
        },
        updateBodyField: ({ name, value }: { name: string; value: string }) =>
            setBodyFields((current) => ({ ...current, [name]: value })),
        updateBodyFiles: ({ name, files }: { name: string; files: File[] }) =>
            setBodyFiles((current) => ({ ...current, [name]: files })),
    };
}

export type TryItForm = ReturnType<typeof useTryItForm>;
