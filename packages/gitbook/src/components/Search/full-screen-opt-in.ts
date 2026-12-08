import React from 'react';

import { getLocalStorageItem, setLocalStorageItem } from '@/lib/browser';

const OPT_IN_PARAM = 'full_screen_search';
const OPT_IN_STORAGE_KEY = '@gitbook/fullScreenSearch';

/**
 * Whether the reader turned the full-screen search on, where the deployment allows it:
 * `?full_screen_search=1` on any page turns it on in this browser, `=0` turns it off. Off by
 * default, so the end-to-end suites, which run on preview deployments, keep testing the popover.
 */
export function useFullScreenSearchOptIn(allowed: boolean): boolean {
    return React.useSyncExternalStore(
        subscribe,
        () => allowed && readOptIn(),
        () => false
    );
}

function subscribe() {
    return () => {};
}

function readOptIn(): boolean {
    const param = new URLSearchParams(window.location.search).get(OPT_IN_PARAM);
    if (param !== null) {
        setLocalStorageItem(OPT_IN_STORAGE_KEY, param === '1');
    }
    return getLocalStorageItem(OPT_IN_STORAGE_KEY, false);
}
