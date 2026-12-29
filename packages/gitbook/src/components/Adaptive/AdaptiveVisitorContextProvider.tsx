'use client';

import * as React from 'react';
import { createContext, useContext } from 'react';

import { OpenAPIPrefillContextProvider } from '@gitbook/react-openapi';

import type { AdaptiveVisitorClaims } from './types';
import type { GitBookSiteContext } from '@/lib/context';

/**
 * In-memory cache of visitor claim readers keyed by contextId.
 */
const adaptiveVisitorReaderCache = new Map<
    string,
    ReturnType<typeof createResourceReader<AdaptiveVisitorClaims | null>>
>();

function createResourceReader<T>(promise: Promise<T>) {
    let result: T | null | undefined;

    const settled = (async () => {
        try {
            result = await promise;
        } catch {
            result = null;
        }
        return result;
    })();

    return {
        read() {
            if (result === undefined) {
                throw settled;
            }
            return result;
        },
        load() {
            return settled;
        },
    };
}

/**
 * Return an adaptive visitor claims cached reader for a given endpoint URL and contextId.
 */
function getAdaptiveVisitorClaimsReader(url: string, contextId: string) {
    let reader = adaptiveVisitorReaderCache.get(contextId);
    if (!reader) {
        const promise = (async () => {
            try {
                const res = await fetch(url);
                if (!res.ok) {
                    return null;
                }
                return await res.json<AdaptiveVisitorClaims>();
            } catch {
                return null;
            }
        })();

        reader = createResourceReader(promise);
        adaptiveVisitorReaderCache.set(contextId, reader);
    }
    return reader;
}

export type AdaptiveVisitorContextValue = () => AdaptiveVisitorClaims | null;

const AdaptiveVisitorContext = createContext<AdaptiveVisitorContextValue>(() => null);

export type AdaptiveVisitorAsyncContextValue = () => Promise<AdaptiveVisitorClaims | null>;

const AdaptiveVisitorAsyncContext = createContext<AdaptiveVisitorAsyncContextValue>(
    async () => null
);

/**
 * Provide context to adapt site based on visitor claims.
 */
export function AdaptiveVisitorContextProvider(
    props: React.PropsWithChildren<{
        visitorClaimsURL: string;
        contextId: GitBookSiteContext['contextId'] | undefined;
    }>
) {
    const { visitorClaimsURL, contextId, children } = props;

    const getAdaptiveVisitorClaims = React.useCallback(() => {
        if (!contextId) {
            return null;
        }
        return getAdaptiveVisitorClaimsReader(visitorClaimsURL, contextId).read();
    }, [visitorClaimsURL, contextId]);

    const loadAdaptiveVisitorClaims = React.useCallback(async () => {
        if (!contextId) {
            return null;
        }
        return getAdaptiveVisitorClaimsReader(visitorClaimsURL, contextId).load();
    }, [visitorClaimsURL, contextId]);

    return (
        <AdaptiveVisitorContext.Provider value={getAdaptiveVisitorClaims}>
            <AdaptiveVisitorAsyncContext.Provider value={loadAdaptiveVisitorClaims}>
                <OpenAPIPrefillContextProvider
                    getPrefillInputContextData={loadAdaptiveVisitorClaims}
                >
                    {children}
                </OpenAPIPrefillContextProvider>
            </AdaptiveVisitorAsyncContext.Provider>
        </AdaptiveVisitorContext.Provider>
    );
}

/**
 * Hook that returns a suspensable getter for adaptive visitor claims data.
 */
export function useAdaptiveVisitor(): AdaptiveVisitorContextValue {
    return useContext(AdaptiveVisitorContext);
}

/**
 * Hook that returns an async getter for adaptive visitor claims data, for use outside of render.
 */
export function useAdaptiveVisitorAsync(): AdaptiveVisitorAsyncContextValue {
    return useContext(AdaptiveVisitorAsyncContext);
}
