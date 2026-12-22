'use client';

import React from 'react';

import type { ContentKitWebFrame } from '@gitbook/api';
import { Icon } from '@gitbook/icons';

import { type ContentKitClientContextData, useContentKitClientContext } from './context';
import { resolveDynamicBinding } from './dynamic';
import type { ContentKitClientElementProps } from './types';

const MIN_HEIGHT = 32; // minimum height for the iframe in pixels

export function ElementWebframe(props: ContentKitClientElementProps<ContentKitWebFrame>) {
    const { element } = props;

    const [mounted, setMounted] = React.useState(false);
    const renderer = useContentKitClientContext();
    const iframeRef = React.useRef<HTMLIFrameElement>(null);
    const [size, setSize] = React.useState<{
        height?: number;
        aspectRatio?: number;
    }>({});

    const readyRef = React.useRef(false);
    const messagesQueueRef = React.useRef<object[]>([]);

    // Discard pending messages and readiness when a reused webframe switches source URL.
    React.useEffect(() => {
        readyRef.current = false;
        messagesQueueRef.current = [];
    }, [element.source.url]);

    const sendMessage = React.useCallback(
        (message: object) => {
            const target = parseWebframeUrl(element.source.url);

            // For security reasons, only iframe from our integrations domains are allowed
            // to send and receive messages
            if (!target || !isFirstPartyHost(target.host, renderer.security.firstPartyDomains)) {
                return;
            }

            if (readyRef.current) {
                if (!iframeRef.current) {
                    return;
                }

                iframeRef.current.contentWindow?.postMessage(message, target.origin);
            } else {
                if ('state' in message) {
                    messagesQueueRef.current = messagesQueueRef.current.filter(
                        (queued) => !('state' in queued)
                    );
                }
                messagesQueueRef.current.push(message);
            }
        },
        [element.source.url, renderer.security]
    );

    // Listen to messages coming from the webframe
    React.useEffect(() => {
        const target = parseWebframeUrl(element.source.url);

        const callback = (event: MessageEvent) => {
            if (!iframeRef.current || !target) {
                return;
            }

            const message = event.data;

            // Require an exact origin match against the webframe source URL on a trusted domain.
            if (
                !isFirstPartyHost(target.host, renderer.security.firstPartyDomains) ||
                event.origin !== target.origin
            ) {
                return;
            }

            const contentWindow = iframeRef.current.contentWindow;

            // Discard any messages coming other potential webframes on the page.
            if (!contentWindow || event.source !== contentWindow) {
                return;
            }

            if (typeof message === 'string') {
                try {
                    // We support the default oembed iframe protocol
                    // https://docs.embed.ly/reference/provider-height-resizing
                    const parsed = JSON.parse(message);
                    if (parsed.context === 'iframe.resize' && typeof parsed.height === 'number') {
                        const width = iframeRef.current.clientWidth;
                        const height = parsed.height;

                        setSize({
                            aspectRatio: width / height,
                            height: height,
                        });
                    }
                } catch (_err) {
                    return;
                }
            }

            if (message && typeof message === 'object' && message.action) {
                switch (message.action.action) {
                    case '@webframe.ready':
                        readyRef.current = true;
                        messagesQueueRef.current.forEach((message) => {
                            sendMessage(message);
                        });
                        messagesQueueRef.current = [];
                        break;
                    case '@webframe.resize':
                        setSize((size) => ({
                            aspectRatio:
                                typeof message.action.size.aspectRatio !== 'undefined'
                                    ? Number(message.action.size.aspectRatio)
                                    : size.aspectRatio,

                            height: (() => {
                                if (typeof message.action.size.height !== 'undefined') {
                                    return Number(message.action.size.height);
                                }

                                // maxHeight was used prior to moving to height, maintain it for backward compatibility.
                                if (typeof message.action.size.maxHeight !== 'undefined') {
                                    return Number(message.action.size.maxHeight);
                                }

                                return size.height;
                            })(),
                        }));
                        break;
                    case '@webframe.updateQuery': {
                        const query = parseWebframeQueryUpdate(message.action.query);
                        if (query) {
                            renderer.clientContext?.updateQuery?.(query, element.source.url);
                        }
                        break;
                    }
                    case '@webframe.navigate': {
                        // Let the host navigate to another page. The destination is addressed by
                        // `path`; the host resolves it within the current site and gates it.
                        if (typeof message.action.path === 'string') {
                            let anchor: string | undefined;
                            if (typeof message.action.anchor === 'string') {
                                anchor = message.action.anchor;
                            }
                            const query = parseWebframeNavigateQuery(message.action.query);
                            renderer.clientContext?.navigate?.(
                                {
                                    path: message.action.path,
                                    anchor,
                                    query,
                                },
                                element.source.url
                            );
                        }
                        break;
                    }
                    default:
                        // Go through dispatchAction so webframes can trigger the built-in
                        // `@ui.*` actions, like a ContentKit button does.
                        renderer.dispatchAction(message.action);
                }
            }
        };

        window.addEventListener('message', callback);

        // We only load the iframe once we have added the event listener
        // otherwise during SSR, we'll miss messages
        setMounted(true);

        return () => {
            window.removeEventListener('message', callback);
        };
    }, [element.source.url, renderer, sendMessage]);

    // Send data and client-only context (visitor claims, current page) as state to the webframe.
    React.useEffect(() => {
        const abort = { cancelled: false };
        sendWebframeState({
            elementData: element.data,
            sourceUrl: element.source.url,
            rendererState: renderer.state,
            clientContext: renderer.clientContext,
            sendMessage,
            abort,
        });

        return () => {
            abort.cancelled = true;
        };
    }, [element.data, element.source.url, renderer.state, renderer.clientContext, sendMessage]);

    const height = size.height ? Math.max(size.height, MIN_HEIGHT) : undefined;

    const aspectRatio =
        size.aspectRatio ||
        element.aspectRatio ||
        (iframeRef.current?.clientWidth && height
            ? iframeRef.current.clientWidth / height
            : undefined);

    // only use height measurement if no aspect ratio is defined
    const useHeightMeasurement = !aspectRatio && height;

    return (
        <div className="contentkit-webframe-container h-full w-full max-w-full">
            <iframe
                ref={iframeRef}
                // Rendered without a source before mount so it reserves its size in the SSR layout.
                src={mounted ? element.source.url : undefined}
                title={element.source.url}
                // A page can hold hundreds of these, most of them inside collapsed expandables.
                // Loading them all on mount delays the first paint by seconds, so each one waits
                // until it is near the viewport.
                loading="lazy"
                allowFullScreen
                allow="clipboard-write"
                className="contentkit-webframe block h-full w-full max-w-full border-none"
                style={{
                    aspectRatio,
                    height: useHeightMeasurement ? height : undefined,
                    maxHeight: height,
                }}
            />
            {mounted ? null : <Icon icon="spinner" className="contentkit-webframe-loading" />}
        </div>
    );
}

type WebframeState = Record<string, unknown>;

/**
 * Resolve configured webframe data bindings against the current ContentKit state.
 */
function resolveWebframeState(
    elementData: ContentKitWebFrame['data'],
    rendererState: object
): WebframeState {
    const state: WebframeState = {};

    if (!elementData) {
        return state;
    }

    Object.entries(elementData).forEach(([key, value]) => {
        state[key] = resolveDynamicBinding(rendererState, value);
    });

    return state;
}

/**
 * Match a normalized URL host against configured first-party domains.
 */
function isFirstPartyHost(host: string, firstPartyDomains: string[]): boolean {
    const normalized = host.toLowerCase();
    return firstPartyDomains.some((domain) => domain.toLowerCase() === normalized);
}

/**
 * Parse a webframe URL safely without throwing on malformed input.
 */
function parseWebframeUrl(url: string): URL | null {
    if (!URL.canParse(url)) {
        return null;
    }

    return new URL(url);
}

/**
 * Validate a `@webframe.updateQuery` payload, keeping only string or null entries.
 */
function parseWebframeQueryUpdate(raw: unknown): Record<string, string | null> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return null;
    }

    const result: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(raw)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
            continue;
        }
        if (typeof value === 'string' || value === null) {
            result[key] = value;
        }
    }

    return result;
}

/**
 * Validate a `@webframe.navigate` query payload, keeping only string entries.
 */
function parseWebframeNavigateQuery(raw: unknown): Record<string, string> | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return undefined;
    }

    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
            continue;
        }
        if (typeof value === 'string') {
            result[key] = value;
        }
    }

    return result;
}

/**
 * Resolve the optional client-only contexts (visitor claims, current page)
 * to merge into the webframe state.
 */
async function resolveClientContexts(
    clientContext: ContentKitClientContextData | undefined,
    sourceUrl: string
) {
    return await Promise.all([
        clientContext?.getVisitorContext?.(sourceUrl),
        clientContext?.getPageContext?.(sourceUrl),
    ]);
}

/**
 * Send the combined webframe state once client-only contexts have been resolved.
 */
async function sendWebframeState(args: {
    elementData: ContentKitWebFrame['data'];
    sourceUrl: string;
    rendererState: object;
    clientContext: ContentKitClientContextData | undefined;
    sendMessage: (message: object) => void;
    abort: { cancelled: boolean };
}) {
    const { elementData, sourceUrl, rendererState, clientContext, sendMessage, abort } = args;
    const state = resolveWebframeState(elementData, rendererState);
    const clientContexts = await resolveClientContexts(clientContext, sourceUrl);

    if (abort.cancelled) {
        return;
    }

    for (const context of clientContexts) {
        if (context) {
            Object.assign(state, context);
        }
    }

    if (Object.keys(state).length > 0) {
        sendMessage({ state });
    }
}
