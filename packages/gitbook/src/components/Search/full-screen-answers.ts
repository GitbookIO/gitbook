'use client';

import { readStreamableValue } from 'ai/rsc';
import React from 'react';

import {
    type AIChatMessageActivity,
    getDefaultAIChatMessageActivity,
    updateAIChatMessageActivity,
} from '../AI';
import { streamAIChatResponse } from '../AI/server-actions';
import { getInsightsSession } from '../Insights';
import { type AskAnswerResult, streamAskQuestion } from './server-actions';

/**
 * Answers kept per kind, so going back to a recent query shows its answer instead of asking again.
 */
const MAX_CACHED_ANSWERS = 10;

/**
 * Answer of the site's assistant to a query of the full-screen search.
 */
export type FullScreenAssistantAnswer = {
    content: React.ReactNode;
    activity: AIChatMessageActivity;
    /** ID of the response, known once the answer is written. */
    responseId: string | null;
    followUpSuggestions: string[];
    /** Still writing the answer. Follow-up suggestions can arrive after it's done. */
    responding: boolean;
    /** The response stream has ended. */
    settled: boolean;
    error: boolean;
};

/**
 * Answer of AI search (the "ask" mode) to a query of the full-screen search.
 */
export type FullScreenAskAnswer = {
    result: AskAnswerResult | null;
    settled: boolean;
    error: boolean;
};

type CachedAnswer = { settled: boolean; error: boolean };

type AnswerCache<T extends CachedAnswer> = ReturnType<typeof createAnswerCache<T>>;

const assistantAnswers = createAnswerCache<FullScreenAssistantAnswer>();
const askAnswers = createAnswerCache<FullScreenAskAnswer>();

/**
 * Read the assistant's answer to a query, and start it with `startFullScreenAssistantAnswer`.
 */
export function useFullScreenAssistantAnswer(key: string) {
    return useCachedAnswer(assistantAnswers, key);
}

/**
 * Ask the assistant a query, unless it is already answering it or has answered it. Returns true
 * when it was asked.
 */
export function startFullScreenAssistantAnswer(key: string, query: string): boolean {
    return assistantAnswers.start(
        key,
        {
            content: null,
            activity: getDefaultAIChatMessageActivity(),
            responseId: null,
            followUpSuggestions: [],
            responding: true,
            settled: false,
            error: false,
        },
        async (update) => {
            const stream = await streamAIChatResponse({
                message: query,
                // The question is about the whole site, not a page.
                messageContext: {},
                session: await getInsightsSession(),
                // No client tool: the page has nothing to show, navigate to or confirm.
                tools: [],
                options: { withLinkPreviews: true, withToolCalls: true, asEmbeddable: false },
            });

            for await (const data of stream) {
                if (!data) {
                    continue;
                }

                const { content, event } = data;
                update((answer) => ({
                    ...answer,
                    content,
                    activity: updateAIChatMessageActivity(answer.activity, event),
                    ...(event.type === 'response_finish'
                        ? { responseId: event.response.id ?? null, responding: false }
                        : {}),
                    ...(event.type === 'response_followup_suggestion'
                        ? {
                              followUpSuggestions: [
                                  ...answer.followUpSuggestions,
                                  ...event.suggestions,
                              ],
                          }
                        : {}),
                }));
            }

            update((answer) => ({ ...answer, responding: false, settled: true }));
        },
        (answer) => ({ ...answer, responding: false, settled: true, error: true })
    );
}

/**
 * Read the AI search answer to a query, and start it with `startFullScreenAskAnswer`.
 */
export function useFullScreenAskAnswer(key: string) {
    return useCachedAnswer(askAnswers, key);
}

/**
 * Ask AI search a query, unless it is already answering it or has answered it. Returns true when
 * it was asked.
 */
export function startFullScreenAskAnswer(key: string, query: string): boolean {
    return askAnswers.start(
        key,
        { result: null, settled: false, error: false },
        async (update) => {
            const { stream } = await streamAskQuestion({
                question: query,
                session: await getInsightsSession(),
            });

            for await (const result of readStreamableValue(stream)) {
                if (result) {
                    update((answer) => ({ ...answer, result }));
                }
            }

            update((answer) => ({ ...answer, settled: true }));
        },
        (answer) => ({ ...answer, settled: true, error: true })
    );
}

function useCachedAnswer<T extends CachedAnswer>(
    cache: AnswerCache<T>,
    key: string
): T | undefined {
    return React.useSyncExternalStore(
        cache.subscribe,
        () => cache.get(key),
        () => undefined
    );
}

/**
 * Answers being streamed or already streamed, by key. A streamed answer is kept for the session
 * (up to a limit), while a failed one is asked again on the next start.
 */
function createAnswerCache<T extends CachedAnswer>() {
    const entries = new Map<string, { run: object; answer: T }>();
    const listeners = new Set<() => void>();
    const notify = () => {
        for (const listener of listeners) {
            listener();
        }
    };

    const evict = () => {
        for (const [key, entry] of entries) {
            if (entries.size <= MAX_CACHED_ANSWERS) {
                return;
            }
            if (entry.answer.settled) {
                entries.delete(key);
            }
        }
    };

    return {
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },

        get(key: string): T | undefined {
            return entries.get(key)?.answer;
        },

        start(
            key: string,
            initial: T,
            stream: (update: (updater: (answer: T) => T) => void) => Promise<void>,
            fail: (answer: T) => T
        ): boolean {
            const existing = entries.get(key);
            if (existing && !existing.answer.error) {
                return false;
            }

            const run = {};
            const update = (updater: (answer: T) => T) => {
                const entry = entries.get(key);
                // A newer run replaced this one, or the answer was evicted.
                if (entry?.run !== run) {
                    return;
                }
                entries.set(key, { run, answer: updater(entry.answer) });
                notify();
            };

            // Re-inserted last, so the oldest answers are evicted first.
            entries.delete(key);
            entries.set(key, { run, answer: initial });
            evict();
            notify();

            stream(update).catch(() => {
                update(fail);
            });
            return true;
        },
    };
}
