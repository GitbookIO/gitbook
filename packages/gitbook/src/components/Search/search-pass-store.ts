import ReactDOM from 'react-dom';

import type { SearchRecordResult, SearchSpaceResult } from '@gitbook/api';

import type { OrderedComputedResult, SearchSiteContentScope } from './search-types';
import { getEmbeddableLinker } from '@/lib/embeddable-linker';
import { createSiteLinker } from '@/lib/links';
import { removeTrailingSlash } from '@/lib/paths';
import {
    type DirectSearchProps,
    computePublishedSearchResults,
    toSearchSiteContentBody,
} from '@/lib/search-results';

const PASS_REQUEST_TIMEOUT_MS = 3_000;
const EXPIRY_MARGIN_MS = 5_000;
const RATE_LIMIT_WAIT_MS = 2_000;
// The longest shared rate limit window of the search API.
const RATE_LIMIT_MAX_WAIT_MS = 60_000;
const DIRECT_SEARCH_TIMEOUT_MS = 5_000;
// Which limit answered a 429: `caller` is the pass's own, `capacity` a saturated index.
const RATE_LIMIT_SCOPE_HEADER = 'x-ratelimit-scope';

type SearchPassState =
    | { status: 'none'; hadRejectedPass: boolean }
    | { status: 'ready'; token: string; expiresAt: number; replacesRejectedPass: boolean }
    | { status: 'route'; cooldownUntil: number };

type DirectSearchOutcome =
    | { type: 'results'; results: OrderedComputedResult[] }
    | { type: 'route' };

type SearchAttempt =
    | { type: 'success'; body: string }
    | { type: 'http'; response: Response }
    | { type: 'failure' };

export type SearchPassStore = ReturnType<typeof createSearchPassStore>;

/**
 * Hold a search pass from the site's search pass route in memory, and search the API with it.
 */
export function createSearchPassStore(directSearch: DirectSearchProps | undefined) {
    let state: SearchPassState = { status: 'none', hadRejectedPass: false };
    let useProxy = false;
    let pendingRequest: Promise<void> | null = null;

    const sendPassRequest = async () => {
        if (!directSearch || state.status === 'route') {
            return;
        }
        // The held pass may belong to a session that has since ended, so it waits for the reply.
        if (state.status === 'ready') {
            state = { status: 'none', hadRejectedPass: state.replacesRejectedPass };
        }
        const request = new AbortController();
        const timeout = setTimeout(() => request.abort(), PASS_REQUEST_TIMEOUT_MS);
        try {
            const response = await fetch(directSearch.passURL, {
                method: 'POST',
                signal: request.signal,
            });
            const { token, expiresIn } =
                response.status === 200
                    ? ((await response.json()) as { token?: unknown; expiresIn?: unknown })
                    : {};
            // A search may have moved the page to the route while this request was in flight.
            const current = state as SearchPassState;
            if (
                current.status !== 'route' &&
                typeof token === 'string' &&
                typeof expiresIn === 'number'
            ) {
                state = {
                    status: 'ready',
                    token,
                    expiresAt: Date.now() + expiresIn,
                    replacesRejectedPass:
                        (current.status === 'none' && current.hadRejectedPass) ||
                        (current.status === 'ready' && current.replacesRejectedPass),
                };
                if (!useProxy) {
                    ReactDOM.preconnect(directSearch.apiURL, { crossOrigin: 'anonymous' });
                }
            } else if (current.status === 'ready') {
                state = { status: 'none', hadRejectedPass: false };
            }
            if (!response.ok) {
                throw new Error(`Search pass request failed: ${response.status}`);
            }
        } catch (error) {
            const current = state as SearchPassState;
            if (current.status === 'ready') {
                state = { status: 'none', hadRejectedPass: current.replacesRejectedPass };
            }
            throw error;
        } finally {
            clearTimeout(timeout);
        }
    };

    const requestPass = () => {
        pendingRequest ??= sendPassRequest().finally(() => {
            pendingRequest = null;
        });
        return pendingRequest;
    };

    const dropPass = (token: string, rejected = false): DirectSearchOutcome => {
        if (state.status === 'ready' && state.token === token) {
            state = { status: 'none', hadRejectedPass: rejected };
            void requestPass().catch(() => undefined);
        } else if (state.status === 'none' && rejected) {
            // The pass was suspended for a pending request: its reply must still see the rejection.
            state = { status: 'none', hadRejectedPass: true };
        }
        return { type: 'route' };
    };

    const fallBack = (): DirectSearchOutcome => {
        state = { status: 'route', cooldownUntil: 0 };
        return { type: 'route' };
    };

    const search = async (input: {
        query: string;
        searchId?: string;
        scope: SearchSiteContentScope;
        signal: AbortSignal;
        asEmbeddable: boolean;
    }): Promise<DirectSearchOutcome> => {
        const { query, searchId, scope, signal, asEmbeddable } = input;
        if (!directSearch) {
            return { type: 'route' };
        }
        if (state.status === 'ready' && state.expiresAt - Date.now() <= EXPIRY_MARGIN_MS) {
            return dropPass(state.token);
        }
        if (state.status === 'route') {
            return waitForCooldown(state, signal);
        }
        if (state.status !== 'ready') {
            return { type: 'route' };
        }
        if (query.length <= 1) {
            return { type: 'results', results: [] };
        }

        let pass = state;
        const { apiURL, organizationId, siteId, proxyURL } = directSearch;
        const usingProxy = useProxy;
        let url = `${removeTrailingSlash(apiURL)}/v1/orgs/${organizationId}/sites/${siteId}/search`;
        if (usingProxy) {
            url = proxyURL;
        }
        const body = JSON.stringify(toSearchSiteContentBody(query, scope, searchId));
        let attempt = await sendSearch(url, usingProxy, pass.token, body, signal);

        if (attempt.type === 'failure' && !usingProxy) {
            const current = state as SearchPassState;
            // TODO: timeout can mean a slow API rather than a blocked host, so consider not sticking to the proxy for the session.
            if (current.status === 'ready') {
                useProxy = true;
                pass = current;
                attempt = await sendSearch(proxyURL, true, pass.token, body, signal);
            } else if (current.status === 'none') {
                useProxy = true;
                return { type: 'route' };
            }
        }

        if (attempt.type === 'failure') {
            const current = state as SearchPassState;
            if (current.status === 'route') {
                return waitForCooldown(current, signal);
            }
            return fallBack();
        }
        if (attempt.type === 'http') {
            const { response } = attempt;
            if (response.status === 401) {
                if (pass.replacesRejectedPass) {
                    return fallBack();
                }
                return dropPass(pass.token, true);
            }
            if (response.status === 429) {
                state = {
                    status: 'route',
                    cooldownUntil: Date.now() + getRateLimitWaitMs(response),
                };
                return waitForCooldown(state, signal);
            }
            return fallBack();
        }

        try {
            const { items } = JSON.parse(attempt.body) as {
                items: (SearchSpaceResult | SearchRecordResult)[];
            };
            let linker = createSiteLinker(directSearch.linker);
            if (asEmbeddable) {
                linker = getEmbeddableLinker(linker);
            }
            const results = computePublishedSearchResults({
                asEmbeddable,
                linker,
                searchResults: items,
                spaces: directSearch.spaces,
            });
            if (!results) {
                return { type: 'route' };
            }
            return { type: 'results', results };
        } catch {
            return fallBack();
        }
    };

    return { requestPass, search };
}

async function sendSearch(
    url: string,
    useProxy: boolean,
    token: string,
    body: string,
    signal: AbortSignal
): Promise<SearchAttempt> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let mode: RequestMode | undefined;
    let credentials: RequestCredentials = 'omit';
    if (useProxy) {
        mode = 'same-origin';
        credentials = 'same-origin';
        headers['x-gitbook-search-pass'] = token;
    } else {
        headers.Authorization = `Bearer ${token}`;
    }

    const request = new AbortController();
    const abort = () => request.abort();
    if (signal.aborted) {
        abort();
    }
    signal.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, DIRECT_SEARCH_TIMEOUT_MS);
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers,
            body,
            credentials,
            mode,
            signal: request.signal,
        });
        if (!response.ok) {
            return { type: 'http', response };
        }
        return { type: 'success', body: await response.text() };
    } catch (error) {
        if (signal.aborted) {
            throw error;
        }
        return { type: 'failure' };
    } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
    }
}

/**
 * Hold a search until a short rate limit cooldown ends, then send it to the route.
 * During a longer cooldown the search fails at once, as the route would.
 */
async function waitForCooldown(
    route: Extract<SearchPassState, { status: 'route' }>,
    signal: AbortSignal
): Promise<DirectSearchOutcome> {
    const waitMs = route.cooldownUntil - Date.now();
    if (waitMs > RATE_LIMIT_WAIT_MS) {
        throw new Error('Search is rate limited');
    }
    if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        if (signal.aborted) {
            throw new DOMException('Search aborted', 'AbortError');
        }
    }
    return { type: 'route' };
}

/**
 * How long to hold searches after a 429: until the API's rate limit resets, when it says so.
 */
function getRateLimitWaitMs(response: Response): number {
    switch (response.headers.get(RATE_LIMIT_SCOPE_HEADER)) {
        // The route does not use the pass, and an unnamed limit may come from an older API.
        case null:
        case 'caller':
        case 'capacity':
            return RATE_LIMIT_WAIT_MS;
        default: {
            const resetSeconds = Number(response.headers.get('x-ratelimit-reset'));
            if (!resetSeconds) {
                return RATE_LIMIT_WAIT_MS;
            }
            return Math.min(Math.max(resetSeconds * 1000 - Date.now(), 0), RATE_LIMIT_MAX_WAIT_MS);
        }
    }
}
