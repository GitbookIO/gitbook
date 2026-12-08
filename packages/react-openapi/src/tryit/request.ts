import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { CodeSampleInput } from '../code-samples';
import { isFormData, isPlainObject } from '../contentTypeChecks';
import type { OpenAPICustomSecurityScheme } from '../types';
import type { TryItPrefillAuthValue } from '../util/tryit-prefill';
import { getFields, getInputKind } from './schema';
import type { TryItMediaType, TryItOperation, TryItParameter } from './types';
import { isEmptyValue } from './values';

/** Values typed by the reader, keyed by `fieldKey`/`authKey`. */
export interface TryItValues {
    server: OpenAPIV3.ServerObject | undefined;
    serverVariables: Record<string, string>;
    /** Schemes of the selected security option. */
    schemes: [string, OpenAPICustomSecurityScheme][];
    auth: Record<string, string>;
    /** JSON values, turned into text by each parameter's style. */
    parameters: Record<string, unknown>;
    mediaType: TryItMediaType | undefined;
    bodyText: string;
    bodyFields: Record<string, unknown>;
    bodyFiles: Record<string, File[]>;
    /** Headers and query parameters the spec doesn't declare, added by the reader. */
    extraParameters?: TryItExtraParameter[];
}

export interface TryItExtraParameter {
    /** Stable React key for the row. */
    id?: number;
    in: 'header' | 'query';
    name: string;
    value: string;
}

export interface TryItRequest {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: string | FormData | URLSearchParams | File | undefined;
    /** Cookies can't be set from the browser; only the proxy can forward them. */
    cookies: string;
    /** Credentials as they appear in the request, to mask them on screen. */
    secrets: string[];
}

export function fieldKey(parameter: Pick<TryItParameter, 'in' | 'name'>) {
    return `${parameter.in}:${parameter.name}`;
}

export function authKey(args: { scheme: string; part?: 'value' | 'username' | 'password' }) {
    return `${args.scheme}:${args.part ?? 'value'}`;
}

/** Turn prefilled auth into initial input values. */
export function prefillAuthValues(
    securitySchemes: Record<string, TryItPrefillAuthValue> | undefined
): Record<string, string> {
    const values: Record<string, string> = {};
    for (const [scheme, value] of Object.entries(securitySchemes ?? {})) {
        if ('token' in value) {
            values[authKey({ scheme })] = value.token;
        } else if ('username' in value) {
            values[authKey({ scheme, part: 'username' })] = value.username ?? '';
            values[authKey({ scheme, part: 'password' })] = value.password ?? '';
        } else {
            values[authKey({ scheme })] = value.value;
        }
    }
    return values;
}

export function resolveServerURL(args: {
    server: OpenAPIV3.ServerObject | undefined;
    variables: Record<string, string>;
}): string {
    const { server, variables } = args;
    if (!server?.url) {
        return '';
    }
    const url = server.url.replace(/{([^}]+)}/g, (match, name: string) => {
        return variables[name] ?? server.variables?.[name]?.default?.toString() ?? match;
    });
    // `hasValidServerHost` also accepts a bare host (`api.example.com`); default those to HTTPS.
    const absolute = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return absolute.replace(/\/+$/, '');
}

/**
 * Build the HTTP request from the operation and what the reader typed.
 */
export function buildTryItRequest(args: {
    operation: TryItOperation;
    values: TryItValues;
}): TryItRequest {
    const { operation, values } = args;
    const secrets: string[] = [];
    const headers: Record<string, string> = {};
    const query = new URLSearchParams();
    const cookies: string[] = [];

    let path = operation.path;
    for (const parameter of operation.parameters) {
        const value = values.parameters[fieldKey(parameter)];
        if (isEmptyValue(value)) {
            continue;
        }
        switch (parameter.in) {
            case 'path':
                path = path.replaceAll(`{${parameter.name}}`, serializePath({ parameter, value }));
                break;
            case 'query':
                appendQuery({ query, parameter, value });
                break;
            case 'header':
                setHeader({
                    headers,
                    name: parameter.name,
                    value: serializeSimple({ parameter, value }),
                });
                break;
            case 'cookie':
                cookies.push(
                    `${parameter.name}=${encodeURIComponent(serializeSimple({ parameter, value }))}`
                );
                break;
        }
    }

    for (const extra of values.extraParameters ?? []) {
        const name = extra.name.trim();
        if (!name) {
            continue;
        }
        if (extra.in === 'header') {
            setHeader({ headers, name, value: extra.value });
        } else {
            query.append(name, extra.value);
        }
    }

    for (const [name, scheme] of values.schemes) {
        applyAuth({
            name,
            scheme,
            auth: values.auth,
            target: { headers, query, cookies, secrets },
        });
    }

    const { body, contentType } = buildBody(values);
    if (contentType && !hasHeader({ headers, name: 'content-type' })) {
        headers['Content-Type'] = contentType;
    }

    const search = query.toString();
    return {
        url: `${resolveServerURL({ server: values.server, variables: values.serverVariables })}${path}${search ? `?${search}` : ''}`,
        method: operation.method.toUpperCase(),
        headers,
        body,
        cookies: cookies.join('; '),
        secrets,
    };
}

function toText(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
}

function listOf(value: unknown): string[] {
    return (Array.isArray(value) ? value : [value])
        .filter((item) => !isEmptyValue(item))
        .map(toText);
}

function entriesOf(value: unknown): [string, string][] {
    return isPlainObject(value)
        ? Object.entries(value).flatMap(([key, item]): [string, string][] =>
              isEmptyValue(item) ? [] : [[key, toText(item)]]
          )
        : [];
}

function appendQuery(args: { query: URLSearchParams; parameter: TryItParameter; value: unknown }) {
    const { query, parameter, value } = args;
    if (parameter.contentType) {
        query.append(parameter.name, JSON.stringify(value));
        return;
    }
    if (isPlainObject(value)) {
        const entries = entriesOf(value);
        if (parameter.style === 'deepObject') {
            for (const [key, item] of entries) {
                query.append(`${parameter.name}[${key}]`, item);
            }
        } else if (parameter.explode) {
            for (const [key, item] of entries) {
                query.append(key, item);
            }
        } else {
            query.append(parameter.name, entries.flat().join(','));
        }
        return;
    }
    const items = listOf(value);
    if (parameter.style === 'spaceDelimited') {
        query.append(parameter.name, items.join(' '));
    } else if (parameter.style === 'pipeDelimited') {
        query.append(parameter.name, items.join('|'));
    } else if (parameter.explode) {
        for (const item of items) {
            query.append(parameter.name, item);
        }
    } else {
        query.append(parameter.name, items.join(','));
    }
}

/** `simple` style, used by headers and cookies: lists and objects are comma-separated. */
function serializeSimple(args: { parameter: TryItParameter; value: unknown }): string {
    const { parameter, value } = args;
    if (parameter.contentType) {
        return JSON.stringify(value);
    }
    if (isPlainObject(value)) {
        const entries = entriesOf(value);
        return parameter.explode
            ? entries.map(([key, item]) => `${key}=${item}`).join(',')
            : entries.flat().join(',');
    }
    return listOf(value).join(',');
}

function serializePath(args: { parameter: TryItParameter; value: unknown }): string {
    const { parameter, value } = args;
    const { name, style, explode } = parameter;
    const isObject = isPlainObject(value);
    const parts = isObject
        ? entriesOf(value).flatMap(([key, item]) => {
              const pair = [encodeURIComponent(key), encodeURIComponent(item)];
              return explode ? [pair.join('=')] : pair;
          })
        : listOf(value).map(encodeURIComponent);

    if (style === 'label') {
        return `.${parts.join(explode ? '.' : ',')}`;
    }
    if (style === 'matrix') {
        if (!explode) {
            return `;${name}=${parts.join(',')}`;
        }
        return parts.map((part) => (isObject ? `;${part}` : `;${name}=${part}`)).join('');
    }
    return parts.join(',');
}

function applyAuth(args: {
    name: string;
    scheme: OpenAPICustomSecurityScheme;
    auth: Record<string, string>;
    target: {
        headers: Record<string, string>;
        query: URLSearchParams;
        cookies: string[];
        secrets: string[];
    };
}) {
    const { name, scheme, auth, target } = args;
    switch (scheme.type) {
        case 'http': {
            const httpScheme = scheme.scheme?.toLowerCase() ?? '';
            if (httpScheme.includes('basic')) {
                const username = auth[authKey({ scheme: name, part: 'username' })] ?? '';
                const password = auth[authKey({ scheme: name, part: 'password' })] ?? '';
                if (username || password) {
                    const encoded = encodeBase64(`${username}:${password}`);
                    setHeader({
                        headers: target.headers,
                        name: 'Authorization',
                        value: `Basic ${encoded}`,
                    });
                    target.secrets.push(encoded);
                }
                return;
            }
            const token = auth[authKey({ scheme: name })];
            if (token) {
                const prefix = httpScheme.includes('bearer')
                    ? 'Bearer'
                    : (scheme.scheme ?? 'Bearer');
                setHeader({
                    headers: target.headers,
                    name: 'Authorization',
                    value: `${prefix} ${token}`,
                });
                target.secrets.push(token);
            }
            return;
        }
        case 'apiKey': {
            const value = auth[authKey({ scheme: name })];
            if (!value || !scheme.name) {
                return;
            }
            const prefix = scheme['x-gitbook-prefix'];
            const full = prefix ? `${prefix} ${value}` : value;
            target.secrets.push(value, encodeURIComponent(value));
            if (scheme.in === 'query') {
                target.query.append(scheme.name, full);
            } else if (scheme.in === 'cookie') {
                target.cookies.push(`${scheme.name}=${encodeURIComponent(full)}`);
            } else {
                setHeader({ headers: target.headers, name: scheme.name, value: full });
            }
            return;
        }
        case 'oauth2':
        case 'openIdConnect': {
            const token = auth[authKey({ scheme: name })];
            if (token) {
                setHeader({
                    headers: target.headers,
                    name: 'Authorization',
                    value: `${scheme['x-gitbook-prefix'] ?? 'Bearer'} ${token}`,
                });
                target.secrets.push(token);
            }
            return;
        }
    }
}

function buildBody(values: TryItValues): { body: TryItRequest['body']; contentType?: string } {
    const { mediaType } = values;
    if (!mediaType) {
        return { body: undefined };
    }

    switch (mediaType.kind) {
        case 'json':
        case 'raw':
            return values.bodyText.trim() === ''
                ? { body: undefined }
                : {
                      body: values.bodyText,
                      // A multipart Content-Type without its boundary would make the body unparseable.
                      contentType: isFormData(mediaType.mediaType)
                          ? undefined
                          : mediaType.mediaType,
                  };
        case 'binary': {
            const file = values.bodyFiles['']?.[0];
            return file ? { body: file, contentType: mediaType.mediaType } : { body: undefined };
        }
        case 'form':
        case 'multipart': {
            const form = mediaType.kind === 'form' ? new URLSearchParams() : new FormData();
            const fields = mediaType.schema ? getFields({ schema: mediaType.schema }) : [];
            for (const field of fields) {
                if (form instanceof FormData && getInputKind(field.schema) === 'file') {
                    for (const file of values.bodyFiles[field.name] ?? []) {
                        form.append(field.name, file);
                    }
                    continue;
                }
                for (const item of listOf(values.bodyFields[field.name])) {
                    form.append(field.name, item);
                }
            }
            // No Content-Type for multipart: the browser has to add the boundary itself.
            return {
                body: form,
                contentType: form instanceof FormData ? undefined : mediaType.mediaType,
            };
        }
    }
}

export function parseJSON(
    text: string
): { ok: true; value: unknown } | { ok: false; error: string } {
    try {
        return { ok: true, value: JSON.parse(text) };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
}

/** The request in the shape `codeSampleGenerators` take, so the code matches the docs'. */
export function toCodeSampleInput(args: {
    request: TryItRequest;
    mediaType: TryItMediaType | undefined;
}): CodeSampleInput {
    const { request, mediaType } = args;
    const url = new URL(request.url);
    const headers = { ...request.headers };
    // The browser adds the multipart type with its boundary; outside a browser, the code must.
    if (mediaType && isFormData(mediaType.mediaType)) {
        headers['Content-Type'] = mediaType.mediaType;
    }
    if (request.cookies) {
        headers.Cookie = request.cookies;
    }
    return {
        method: request.method,
        url: { origin: url.origin, path: `${url.pathname}${url.search}` },
        headers,
        body: toCodeSampleBody(request.body),
    };
}

function toCodeSampleBody(body: TryItRequest['body']): unknown {
    if (body === undefined) {
        return undefined;
    }
    if (typeof body === 'string') {
        const parsed = parseJSON(body);
        return parsed.ok ? parsed.value : body;
    }
    if (body instanceof File) {
        return body.name;
    }
    const entries: Record<string, string> = {};
    body.forEach((value, key) => {
        entries[key] = typeof value === 'string' ? value : value.name;
    });
    return entries;
}

/** Hide credentials, keeping their last characters so the reader can tell them apart. */
export function maskSecrets(args: { text: string; secrets: string[] }): string {
    return args.secrets
        .filter((secret) => secret.length > 0)
        .sort((a, b) => b.length - a.length)
        .reduce(
            (result, secret) =>
                result.replaceAll(secret, `••••••${secret.length > 8 ? secret.slice(-4) : ''}`),
            args.text
        );
}

/** Route the request through GitBook's proxy, for APIs that don't allow CORS. */
export function toProxyRequest(args: { request: TryItRequest; proxyUrl: string }): TryItRequest {
    const { request, proxyUrl } = args;
    const url = new URL(proxyUrl);
    url.searchParams.set('scalar_url', request.url);
    const headers = { ...request.headers };
    if (request.cookies) {
        headers['X-Scalar-Cookie'] = request.cookies;
    }
    return { ...request, url: url.toString(), headers };
}

function hasHeader(args: { headers: Record<string, string>; name: string }) {
    const { headers, name } = args;
    return Object.keys(headers).some((key) => key.toLowerCase() === name);
}

/** Header names are case-insensitive; a later value (auth) replaces an earlier one. */
function setHeader(args: { headers: Record<string, string>; name: string; value: string }) {
    const { headers, name, value } = args;
    for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === name.toLowerCase()) {
            delete headers[key];
        }
    }
    headers[name] = value;
}

function encodeBase64(value: string) {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (let index = 0; index < bytes.length; index++) {
        binary += String.fromCharCode(bytes[index] ?? 0);
    }
    return btoa(binary);
}
