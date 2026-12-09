'use client';

import { readStreamableValue } from 'ai/rsc';
import React from 'react';

import { Icon } from '@gitbook/icons';

import { AIResponseFeedback, AISearchIcon } from '../AIChat';
import { HoldMessage } from '../AIChat/AIChatMessages';
import { getInsightsSession, useTrackEvent } from '../Insights';
import { PageIcon } from '../PageIcon';
import { Button, DropdownMenu, DropdownMenuItem, Link } from '../primitives';
import { useSearchAskContext } from './SearchAskContext';
import { type AskAnswerResult, type AskAnswerSource, streamAskQuestion } from './server-actions';
import { useSearchLink, useSetSearchState } from './useSearch';
import { useLanguage } from '@/intl/client';
import { t, tString } from '@/intl/translate';
import type { TranslationLanguage } from '@/intl/translations';
import { tcls } from '@/lib/tailwind';

/** Number of source icons shown on the sources button. */
const SOURCES_PREVIEW_COUNT = 3;

export type SearchAskState =
    | {
          type: 'answer';
          answer: AskAnswerResult;
      }
    | {
          type: 'error';
      }
    | {
          type: 'loading';
      };

/**
 * Fetch and render the answers to a question.
 */
export function SearchAskAnswer(props: {
    query: string;
    asEmbeddable?: boolean;
    /** Lay the answer out for the full-screen search. */
    fullScreen?: boolean;
}) {
    const { query, asEmbeddable, fullScreen = false } = props;

    const language = useLanguage();
    const trackEvent = useTrackEvent();
    const [askState, setAskState] = useSearchAskContext();

    React.useEffect(() => {
        let cancelled = false;

        setAskState({ type: 'loading' });

        (async () => {
            trackEvent({
                type: 'ask_question',
                query,
            });

            const { stream } = await streamAskQuestion({
                question: query,
                asEmbeddable,
                session: await getInsightsSession(),
            });
            for await (const chunk of readStreamableValue(stream)) {
                if (cancelled) {
                    return;
                }

                if (chunk) {
                    setAskState({ type: 'answer', answer: chunk });
                }
            }
        })().catch(() => {
            if (cancelled) {
                return;
            }

            setAskState({ type: 'error' });
        });

        return () => {
            // During development, the useEffect is called twice and the second call doesn't process the stream,
            // causing the component to get stuck in the loading state.
            if (process.env.NODE_ENV !== 'development') {
                cancelled = true;
            }
        };
    }, [asEmbeddable, query, setAskState, trackEvent]);

    React.useEffect(() => {
        return () => {
            setAskState(null);
        };
    }, [setAskState]);

    const loading = (
        <div className="flex grow flex-col items-center justify-center">
            <div className="relative">
                <AISearchIcon state="thinking" className="size-6 text-tint/6" />
            </div>
            <HoldMessage breakLines={true} className="text-center" />
        </div>
    );

    return (
        <div className="flex grow p-4">
            {askState?.type === 'answer' ? (
                <React.Suspense fallback={loading}>
                    <TransitionAnswerBody
                        answer={askState.answer}
                        placeholder={loading}
                        query={query}
                        fullScreen={fullScreen}
                    />
                </React.Suspense>
            ) : null}
            {askState?.type === 'error' ? (
                <div className="grow p-4 text-center">{t(language, 'search_ask_error')}</div>
            ) : null}
            {askState?.type === 'loading' ? loading : null}
        </div>
    );
}

/**
 * Since the answer can be an async component that could suspend rendering,
 * we need to wrap it in a transition to avoid flickering.
 */
function TransitionAnswerBody(props: {
    query: string;
    answer: AskAnswerResult;
    placeholder: React.ReactNode;
    fullScreen: boolean;
}) {
    const { query, answer, placeholder, fullScreen } = props;
    const [display, setDisplay] = React.useState<AskAnswerResult | null>(null);
    const [_isPending, startTransition] = React.useTransition();

    React.useEffect(() => {
        startTransition(() => {
            setDisplay(answer);
        });
    }, [answer]);

    const language = useLanguage();
    const setSearchState = useSetSearchState();

    return display ? (
        <div className={tcls('flex w-full flex-col gap-4')}>
            <div className="relative -mr-2 -mt-2 flex items-center gap-2">
                <Button
                    icon="chevron-left"
                    variant="blank"
                    iconOnly
                    label={tString(language, 'search_back')}
                    className="starting:-mr-2 starting:ml-0 starting:w-0 starting:px-0 starting:opacity-0 transition-discrete -ml-2 transition-[all,margin,padding,width,opacity] delay-[0s,2s,2s,2s,2.5s] duration-[.3s,1s,1s,1s,.5s]"
                    onClick={() => {
                        setSearchState((prev) =>
                            prev ? { ...prev, query: prev.ask, ask: null } : null
                        );
                    }}
                />
                <AISearchIcon state="intro" className="size-4 text-tint/6" />
                <span className="animate-[fadeIn_1s_.5s_both] font-semibold text-tint">
                    {t(language, 'ai_answer')}
                </span>
            </div>
            {fullScreen ? (
                <FullScreenAnswerBody query={query} answer={display} />
            ) : (
                <AnswerBody query={query} answer={display} />
            )}
        </div>
    ) : (
        <>{placeholder}</>
    );
}

function AnswerBody(props: { query: string; answer: AskAnswerResult }) {
    const { query, answer } = props;
    const language = useLanguage();

    return (
        <>
            <div data-testid="search-ask-answer" className="animate-fade-in-slow text-tint-strong">
                {answer.body ?? t(language, 'search_ask_no_answer')}
                {answer.sources.length > 0 ? (
                    // @TODO: Add responseId once search uses new AI endpoint
                    <AIResponseFeedback query={query} className="-ml-1 mt-2" responseId="" />
                ) : null}
                {answer.followupQuestions.length > 0 ? (
                    <AnswerFollowupQuestions followupQuestions={answer.followupQuestions} />
                ) : null}
            </div>
            {answer.sources.length > 0 ? (
                <AnswerSources
                    sources={answer.sources}
                    language={language}
                    hasAnswer={Boolean(answer.body)}
                />
            ) : null}
        </>
    );
}

/**
 * The answer laid out for the full-screen search: the sources that back it come right after it,
 * then the follow-up questions, styled as questions to ask rather than links.
 */
function FullScreenAnswerBody(props: { query: string; answer: AskAnswerResult }) {
    const { query, answer } = props;
    const language = useLanguage();
    const getSearchLinkProps = useSearchLink();

    return (
        <>
            <div data-testid="search-ask-answer" className="animate-fade-in-slow text-tint-strong">
                {answer.body ?? t(language, 'search_ask_no_answer')}
            </div>
            {answer.sources.length > 0 ? (
                <div className="-ml-1 mt-2 flex animate-[heightIn_.5s_ease_both] items-center gap-2">
                    {/* @TODO: Add responseId once search uses new AI endpoint */}
                    <AIResponseFeedback query={query} responseId="" />
                    <AnswerSourcesMenu sources={answer.sources} hasAnswer={Boolean(answer.body)} />
                </div>
            ) : null}
            {answer.followupQuestions.length > 0 ? (
                <section className="mt-8 flex animate-[heightIn_.5s_ease_both] flex-col gap-3">
                    <h3 className="text-sm font-semibold text-tint">
                        {t(language, 'ai_chat_suggested_questions_title')}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                        {answer.followupQuestions.map((question) => (
                            <Link
                                key={question}
                                className="flex items-center gap-2 rounded-lg bg-primary-11/1 px-3 py-1.5 text-sm text-tint-strong transition-colors hover:bg-primary-hover focus-visible:bg-primary-hover straight-corners:rounded-none circular-corners:rounded-full"
                                {...getSearchLinkProps({
                                    ask: question,
                                    open: true,
                                })}
                            >
                                <AISearchIcon className="size-3.5 shrink-0 text-primary-subtle" />
                                {question}
                            </Link>
                        ))}
                    </div>
                </section>
            ) : null}
        </>
    );
}

/**
 * The pages an answer is based on, folded into a button that lists them.
 */
function AnswerSourcesMenu(props: { sources: AskAnswerSource[]; hasAnswer: boolean }) {
    const { sources, hasAnswer } = props;
    const language = useLanguage();
    const previewed = sources.slice(0, SOURCES_PREVIEW_COUNT);

    return (
        <DropdownMenu
            className="w-96 max-w-full gap-0"
            button={
                <button
                    type="button"
                    data-testid="search-ask-sources"
                    className="data-popup-open:bg-tint-hover flex items-center gap-2 rounded-full bg-tint py-1 pl-1 pr-3 text-sm text-tint transition-colors hover:bg-tint-hover"
                >
                    <span className="flex -space-x-1.5">
                        {previewed.map((source) => (
                            <span
                                key={source.id}
                                className="flex size-6 items-center justify-center rounded-full bg-tint-base text-xs text-tint-subtle ring-2 ring-tint-subtle"
                            >
                                <SourceIcon source={source} />
                            </span>
                        ))}
                    </span>
                    {t(language, hasAnswer ? 'search_ask_sources' : 'search_ask_sources_no_answer')}
                    {sources.length > previewed.length ? (
                        <span className="text-tint-subtle">
                            +{sources.length - previewed.length}
                        </span>
                    ) : null}
                </button>
            }
        >
            {sources.map((source, index) => (
                <React.Fragment key={source.id}>
                    {index > 0 ? <hr className="mx-3 my-1 border-tint-subtle" /> : null}
                    <DropdownMenuItem
                        href={source.href}
                        className="flex-col items-stretch gap-0.5 py-2"
                    >
                        <span className="flex min-w-0 items-center gap-1.5 text-xs text-tint-subtle">
                            <SourceIcon source={source} />
                            <span className="truncate">
                                {source.breadcrumbs.length > 0
                                    ? source.breadcrumbs.join(' › ')
                                    : source.title}
                            </span>
                        </span>
                        <span className="font-semibold text-tint-strong">{source.title}</span>
                        {source.description ? (
                            <span className="line-clamp-2 text-tint">{source.description}</span>
                        ) : null}
                    </DropdownMenuItem>
                </React.Fragment>
            ))}
        </DropdownMenu>
    );
}

function SourceIcon(props: { source: AskAnswerSource }) {
    const { source } = props;

    return source.emoji || source.icon ? (
        <PageIcon page={source} style="size-3 shrink-0 leading-none" />
    ) : (
        <Icon icon="file-lines" className="size-3 shrink-0" />
    );
}

function AnswerFollowupQuestions(props: { followupQuestions: string[] }) {
    const { followupQuestions } = props;
    const getSearchLinkProps = useSearchLink();

    return (
        <div
            className={tcls(
                'flex',
                'flex-col',
                'flex-wrap',
                'mt-4',
                'animate-[heightIn_.5s_ease_both]'
            )}
        >
            {followupQuestions.map((question) => (
                <Link
                    key={question}
                    className={tcls(
                        'flex',
                        'items-center',
                        'gap-2',
                        'px-4',
                        '-mx-4',
                        'py-2',
                        'rounded-sm',
                        'straight-corners:rounded-none',
                        'circular-corners:rounded-full',
                        'text-tint',
                        'hover:bg-tint-hover',
                        'focus-within:bg-tint-hover'
                    )}
                    {...getSearchLinkProps({
                        ask: question,
                        open: true,
                    })}
                >
                    <Icon
                        icon="magnifying-glass"
                        className={tcls('size-4', 'shrink-0', 'mr-2', 'text-tint-subtle')}
                    />
                    <span>{question}</span>
                </Link>
            ))}
        </div>
    );
}

function AnswerSources(props: {
    sources: AskAnswerSource[];
    language: TranslationLanguage;
    hasAnswer: boolean;
}) {
    const { sources, language, hasAnswer } = props;

    return (
        <div
            className={tcls(
                'flex',
                'flex-wrap',
                'gap-2',
                'mt-4',
                'sm:mt-6',
                'pt-4',
                'border-t',
                'border-subtle'
            )}
        >
            <span>
                {t(language, hasAnswer ? 'search_ask_sources' : 'search_ask_sources_no_answer')}
            </span>

            {sources.map((source) => (
                <span key={source.id} className={tcls()}>
                    <Link
                        className={tcls(
                            'flex',
                            'flex-wrap',
                            'gap-1',
                            'items-center',
                            'text-tint',
                            'hover:underline',
                            'links-accent:decoration-[3px]',
                            'links-accent:underline-offset-4',
                            'focus-within:text-primary'
                        )}
                        href={source.href}
                    >
                        <Icon
                            icon="arrow-up-right"
                            className={tcls('text-tint-subtle', 'size-4', 'shrink-0')}
                        />
                        {source.title}
                    </Link>
                </span>
            ))}
        </div>
    );
}
