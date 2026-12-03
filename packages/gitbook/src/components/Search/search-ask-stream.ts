'use client';

import { readStreamableValue } from 'ai/rsc';

import { getInsightsSession } from '../Insights';
import type { SearchAskState } from './SearchAskAnswer';
import { streamAskQuestion } from './server-actions';

/** Prototype opt-in: set this localStorage key to "1" to show answer previews in the search. */
const ASK_PREVIEW_STORAGE_KEY = 'gitbook:search-ask-preview';
const MAX_ASK_PREVIEWS = 10;

export type AskStreamSnapshot = {
    state: SearchAskState;
    /** True once the answer is complete or failed. */
    done: boolean;
};

export type AskStream = {
    getSnapshot: () => AskStreamSnapshot;
    subscribe: (listener: () => void) => () => void;
};

const askPreviews = new Map<string, AskStream>();

/**
 * Start streaming the answer to a question, keeping its latest state for subscribers.
 */
export function startAskStream(args: {
    question: string;
    asEmbeddable?: boolean;
    withText?: boolean;
}): AskStream {
    const { question, asEmbeddable, withText } = args;
    const listeners = new Set<() => void>();
    let snapshot: AskStreamSnapshot = { state: { type: 'loading' }, done: false };

    const setSnapshot = (next: AskStreamSnapshot) => {
        snapshot = next;
        listeners.forEach((listener) => listener());
    };

    (async () => {
        const { stream } = await streamAskQuestion({
            question,
            asEmbeddable,
            withText,
            session: await getInsightsSession(),
        });
        for await (const chunk of readStreamableValue(stream)) {
            if (chunk) {
                setSnapshot({ state: { type: 'answer', answer: chunk }, done: false });
            }
        }
    })().then(
        () => setSnapshot({ ...snapshot, done: true }),
        () => setSnapshot({ state: { type: 'error' }, done: true })
    );

    return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}

/**
 * Return the preview answer of a question, starting it unless one is streaming or streamed.
 */
export function getOrStartAskPreview(question: string, asEmbeddable?: boolean): AskStream {
    const existing = findAskPreview(question, asEmbeddable);
    if (existing) {
        return existing;
    }

    const key = getAskPreviewKey(question, asEmbeddable);
    const stream = startAskStream({ question, asEmbeddable, withText: true });
    askPreviews.delete(key);
    askPreviews.set(key, stream);

    for (const oldestKey of askPreviews.keys()) {
        if (askPreviews.size <= MAX_ASK_PREVIEWS) {
            break;
        }
        askPreviews.delete(oldestKey);
    }

    return stream;
}

/**
 * Return the preview answer of a question if one is streaming or streamed, so opening the
 * full answer continues it instead of asking again.
 */
export function findAskPreview(question: string, asEmbeddable?: boolean): AskStream | undefined {
    const stream = askPreviews.get(getAskPreviewKey(question, asEmbeddable));
    return stream && stream.getSnapshot().state.type !== 'error' ? stream : undefined;
}

/**
 * Whether answer previews are turned on in this browser.
 */
export function isAskPreviewEnabled(): boolean {
    try {
        return window.localStorage.getItem(ASK_PREVIEW_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function getAskPreviewKey(question: string, asEmbeddable?: boolean) {
    return JSON.stringify([question, Boolean(asEmbeddable)]);
}
