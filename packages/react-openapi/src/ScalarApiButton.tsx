'use client';

import { useEffect, useRef, useState } from 'react';

import type { OpenAPIClientContext } from './context';
import { useOpenAPIOperationContext } from './OpenAPIOperationContext';
import { useOpenAPIPrefillContext } from './OpenAPIPrefillContextProvider';
import type { ScalarRuntime } from './openScalarClient';
import { t } from './translate';
import type { OpenAPIOperationData } from './types';

let scalarRuntimePromise: Promise<ScalarRuntime> | null = null;

/**
 * Button which launches the Scalar API Client
 */
export function ScalarApiButton(props: {
    method: string;
    path: string;
    securities: OpenAPIOperationData['securities'];
    servers: OpenAPIOperationData['servers'];
    specUrl: string;
    withProxy: boolean;
    context: OpenAPIClientContext;
}) {
    const { method, path, securities, servers, specUrl, withProxy, context } = props;
    const [isLoading, setIsLoading] = useState(false);
    const getPrefillInputContextData = useOpenAPIPrefillContext();
    const { onOpenClient } = useOpenAPIOperationContext();

    // The client lives outside of React: it must not stay, or open, over the next page.
    const mountRef = useRef(new AbortController());
    useEffect(() => {
        const mount = new AbortController();
        mountRef.current = mount;
        return () => mount.abort();
    }, []);

    const openClient = async () => {
        const { signal } = mountRef.current;
        setIsLoading(true);
        try {
            // None of it is in the initial bundle.
            const [runtime, { openScalarClient }, prefillInputContext] = await Promise.all([
                loadScalarRuntime(context.scalarRuntimeURL),
                import('./openScalarClient'),
                getPrefillInputContextData(),
            ]);
            await openScalarClient({
                runtime,
                operation: { method, path, securities, servers },
                specUrl,
                proxyUrl: withProxy ? context.proxyUrl : undefined,
                prefillInputContext,
                signal,
            });
            if (!signal.aborted) {
                onOpenClient({ method, path });
            }
        } catch (error) {
            console.error('Unable to load the Scalar API client', error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="scalar scalar-activate">
            <button
                type="button"
                className="scalar-activate-button button"
                aria-busy={isLoading}
                onClick={openClient}
            >
                {t(context.translation, 'test_it')}
                {isLoading ? (
                    <svg
                        className="scalar-activate-spinner"
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                    >
                        <circle
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeOpacity="0.3"
                            strokeWidth="3"
                        />
                        <path
                            d="M12 2a10 10 0 0 1 10 10"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                        />
                    </svg>
                ) : (
                    <svg
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 10 12"
                        fill="currentColor"
                    >
                        <path
                            stroke="currentColor"
                            strokeWidth="1.5"
                            d="M1 10.05V1.43c0-.2.2-.31.37-.22l7.26 4.08c.17.1.17.33.01.43l-7.26 4.54a.25.25 0 0 1-.38-.21Z"
                        />
                    </svg>
                )}
            </button>
        </div>
    );
}

async function loadScalarRuntime(runtimeURL: string): Promise<ScalarRuntime> {
    scalarRuntimePromise ??= import(/* webpackIgnore: true */ runtimeURL).catch((error) => {
        scalarRuntimePromise = null;
        throw error;
    });
    return scalarRuntimePromise as Promise<ScalarRuntime>;
}
