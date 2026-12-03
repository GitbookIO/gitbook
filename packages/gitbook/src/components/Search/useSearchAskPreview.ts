'use client';

import React from 'react';

import { isQuestion } from './isQuestion';
import {
    type AskStream,
    type AskStreamSnapshot,
    findAskPreview,
    getOrStartAskPreview,
    isAskPreviewEnabled,
} from './search-ask-stream';

/** How long the query must stay unchanged before its answer is requested. */
const ASK_PREVIEW_DELAY_MS = 700;

/**
 * Stream a preview answer once the query reads as a question and has stopped changing.
 * Returns null while there is no preview for the current query.
 */
export function useSearchAskPreview(
    question: string,
    options: { enabled: boolean; asEmbeddable?: boolean }
): AskStreamSnapshot | null {
    const { enabled, asEmbeddable } = options;
    const [preview, setPreview] = React.useState<{ question: string; stream: AskStream } | null>(
        null
    );

    React.useEffect(() => {
        if (!enabled || !isQuestion(question) || !isAskPreviewEnabled()) {
            return;
        }

        const delay = findAskPreview(question, asEmbeddable) ? 0 : ASK_PREVIEW_DELAY_MS;
        const timeout = setTimeout(() => {
            setPreview({ question, stream: getOrStartAskPreview(question, asEmbeddable) });
        }, delay);

        return () => {
            clearTimeout(timeout);
        };
    }, [question, enabled, asEmbeddable]);

    const stream = enabled && preview?.question === question ? preview.stream : null;

    return React.useSyncExternalStore(
        stream?.subscribe ?? subscribeNothing,
        () => stream?.getSnapshot() ?? null,
        () => null
    );
}

function subscribeNothing() {
    return () => {};
}
