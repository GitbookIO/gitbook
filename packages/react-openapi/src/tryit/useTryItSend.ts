'use client';

import { useEffect, useRef, useState } from 'react';

import { type TryItRequest, toProxyRequest } from './request';
import {
    getStreamKind,
    readTryItResponse,
    readTryItResponseMeta,
    readTryItStream,
} from './response';
import type { TryItResponseState } from './TryItResponse';

// ponytail: a long stream keeps its last events only; add paging if readers need the whole log.
const MAX_STREAM_EVENTS = 500;

/** Sends a request and follows its response, read at once or as a stream. */
export function useTryItSend(args: { proxyUrl: string | undefined }) {
    const { proxyUrl } = args;
    const [state, setState] = useState<TryItResponseState>({ type: 'idle' });
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => () => abortRef.current?.abort(), []);

    const blobUrl = state.type === 'done' ? state.response.blobUrl : null;
    useEffect(() => {
        return () => {
            if (blobUrl) {
                URL.revokeObjectURL(blobUrl);
            }
        };
    }, [blobUrl]);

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

    const send = async (request: TryItRequest) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const finalRequest = proxyUrl ? toProxyRequest({ request, proxyUrl }) : request;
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

    return {
        state,
        send,
        stop,
        busy: state.type === 'sending' || (state.type === 'stream' && !state.done),
    };
}

function clock() {
    const now = new Date();
    return `${now.toTimeString().slice(0, 8)}.${String(now.getMilliseconds()).padStart(3, '0')}`;
}
