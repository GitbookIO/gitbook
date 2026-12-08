'use client';

import React from 'react';
import { useHotkeys } from 'react-hotkeys-hook';

import { AIMessageStepPhase } from '@gitbook/api';
import { Icon } from '@gitbook/icons';

import { useAI, useAIChatController, useAIChatState } from '../AI';
import { AIChatIcon, AIResponseFeedback, AISearchIcon, getAIChatName } from '../AIChat';
import { useResizeObserver } from '../hooks';
import { useTrackEvent } from '../Insights';
import {
    Button,
    Collapsible,
    CollapsibleTrigger,
    SkeletonParagraph,
    ToggleChevron,
} from '../primitives';
import { Input } from '../primitives/Input';
import { KeyboardShortcut } from '../primitives/KeyboardShortcut';
import { isAIChatEnabled, isAISearchEnabled } from '../utils/isAIChatEnabled';
import {
    type FullScreenAskAnswer,
    type FullScreenAssistantAnswer,
    startFullScreenAskAnswer,
    startFullScreenAssistantAnswer,
    useFullScreenAskAnswer,
    useFullScreenAssistantAnswer,
} from './full-screen-answers';
import { t, tString, useLanguage } from '@/intl/client';
import type { TranslationKey } from '@/intl/translations';
import { type ClassValue, tcls } from '@/lib/tailwind';

/** Height of a long answer until it is expanded, in rem. */
const COLLAPSED_ANSWER_HEIGHT = 24;

/** A long answer is only collapsed when it goes well beyond the collapsed height, in rem. */
const COLLAPSIBLE_ANSWER_HEIGHT = 30;

const FOLLOW_UP_CLASSNAME: ClassValue = [
    'flex w-full items-center gap-3 px-3 py-2 text-left text-tint',
    'rounded-corners:rounded-lg circular-corners:rounded-2xl',
    'hover:bg-tint-hover hover:text-tint-strong focus-visible:bg-tint-hover',
];

type AnswerStatus = 'thinking' | 'exploring' | 'working' | 'done' | 'error';

const ANSWER_STATUS_LABELS: Partial<Record<AnswerStatus, TranslationKey>> = {
    thinking: 'ai_chat_thinking',
    exploring: 'ai_chat_exploring',
    working: 'ai_chat_working',
};

/**
 * AI block at the top of the full-screen search: a prompt to ask the site's AI about the query,
 * replaced by its answer once asked. Assistants from integrations answer in their own UI.
 */
export function SearchFullScreenAnswer(props: {
    query: string;
    siteSpaceId: string;
    /** Ask the assistant at this index of `useAI().assistants`, in its own UI. */
    onAskAssistant: (index: number) => void;
    /** Search for a question, e.g. a follow-up of an AI search answer. */
    onSearch: (query: string) => void;
    /** Close the search, e.g. to continue in the assistant beside the page. */
    onClose: () => Promise<unknown>;
}) {
    const { query, siteSpaceId, onAskAssistant, onSearch, onClose } = props;
    const language = useLanguage();
    const trackEvent = useTrackEvent();
    const { config, assistants } = useAI();
    const kind = isAIChatEnabled(config.aiMode)
        ? 'assistant'
        : isAISearchEnabled(config.aiMode)
          ? 'ask'
          : null;
    // Each query has its own answer, and its own expanded state.
    const answerKey = getAnswerKey(siteSpaceId, query);
    const assistantAnswer = useFullScreenAssistantAnswer(answerKey);
    const askAnswer = useFullScreenAskAnswer(answerKey);

    // The site's own AI comes first in the assistants (see `useAI`) and answers here, the others
    // answer in their own UI.
    const otherAssistants = assistants
        .map((assistant, index) => ({ assistant, index }))
        .slice(kind ? 1 : 0);
    const primaryAssistant = kind ? undefined : otherAssistants[0];
    const secondaryAssistants = kind ? otherAssistants : otherAssistants.slice(1);

    const ask = (question: string) => {
        const key = getAnswerKey(siteSpaceId, question);
        const asked =
            kind === 'assistant'
                ? startFullScreenAssistantAnswer(key, question)
                : kind === 'ask'
                  ? startFullScreenAskAnswer(key, question)
                  : false;
        if (asked) {
            trackEvent({ type: 'ask_question', query: question });
        }
    };

    const primaryAction = kind
        ? () => ask(query)
        : primaryAssistant
          ? () => onAskAssistant(primaryAssistant.index)
          : null;

    useHotkeys(
        'mod+i',
        (event) => {
            event.preventDefault();
            primaryAction?.();
        },
        {
            enableOnFormTags: true,
            // Match the produced key, like the search's other shortcuts.
            useKey: true,
            enabled: Boolean(primaryAction),
        }
    );

    if (!primaryAction) {
        return null;
    }

    return (
        // Each block enters like the results below, including the answer that replaces the card.
        <div className="*:animate-blur-in flex flex-col gap-3">
            {kind === 'assistant' && assistantAnswer ? (
                <AssistantAnswer
                    key={answerKey}
                    answer={assistantAnswer}
                    query={query}
                    onRetry={() => ask(query)}
                    onClose={onClose}
                />
            ) : kind === 'ask' && askAnswer ? (
                <AskAnswer
                    key={answerKey}
                    answer={askAnswer}
                    query={query}
                    onRetry={() => ask(query)}
                    onFollowUp={(question) => {
                        onSearch(question);
                        ask(question);
                    }}
                />
            ) : (
                <AskCard
                    query={query}
                    label={
                        kind === 'assistant'
                            ? (config.assistantName ?? getAIChatName(language, config.trademark))
                            : kind === 'ask'
                              ? tString(language, 'ai_chat_context_badge')
                              : (primaryAssistant?.assistant.label ?? '')
                    }
                    icon={
                        kind === 'assistant' ? (
                            <AIChatIcon trademark={config.trademark} className="size-5" />
                        ) : kind === 'ask' ? (
                            <AISearchIcon className="size-5" />
                        ) : (
                            primaryAssistant?.assistant.icon
                        )
                    }
                    onClick={primaryAction}
                />
            )}
            {secondaryAssistants.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                    {secondaryAssistants.map(({ assistant, index }) => (
                        <Button
                            key={assistant.id}
                            variant="secondary"
                            size="small"
                            icon={assistant.icon}
                            label={tString(language, 'ai_chat_ask_query', assistant.label, query)}
                            onClick={() => onAskAssistant(index)}
                        />
                    ))}
                </div>
            ) : null}
        </div>
    );
}

/**
 * Prompt to ask the AI about the query, in the place of its answer.
 */
function AskCard(props: {
    query: string;
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
}) {
    const { query, label, icon, onClick } = props;
    const language = useLanguage();

    return (
        <button
            type="button"
            data-testid="search-full-screen-ask"
            onClick={onClick}
            className={tcls(
                'flex w-full items-center gap-4 border border-primary-subtle bg-primary-subtle p-4 text-left transition-colors sm:px-5',
                'rounded-corners:rounded-2xl circular-corners:rounded-3xl',
                'hover:border-primary hover:bg-primary',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover'
            )}
        >
            <span className="shadow-xs flex size-10 shrink-0 items-center justify-center rounded-full bg-tint-base text-primary">
                {icon}
            </span>
            <span className="flex min-w-0 grow flex-col gap-0.5">
                <span className="line-clamp-2 font-semibold text-tint-strong">
                    {t(language, 'search_ask', query)}
                </span>
                <span className="text-sm text-tint">
                    {t(language, 'search_ask_description', label)}
                </span>
            </span>
            <KeyboardShortcut keys={['mod', 'i']} className="shrink-0 bg-tint-base max-md:hidden" />
        </button>
    );
}

function AssistantAnswer(props: {
    answer: FullScreenAssistantAnswer;
    query: string;
    onRetry: () => void;
    onClose: () => Promise<unknown>;
}) {
    const { answer, query, onRetry, onClose } = props;
    const language = useLanguage();
    const { config } = useAI();
    const chat = useAIChatState();
    const chatController = useAIChatController();
    // Base UI locks the controlled mode on first render, so manual toggles need their own state.
    const [activityOpened, setActivityOpened] = React.useState(false);

    const status = getAssistantAnswerStatus(answer);
    const { activity } = answer;
    const hasFinalAnswer = activity.hasFinalAnswer;
    const hasCommentary = activity.hasCommentary || activity.toolCount > 0;
    const continuable = status === 'done' && answer.responseId ? answer : null;

    // Follow-ups continue in the assistant, from this answer.
    const continueInAssistant = async (message: string) => {
        if (!continuable?.responseId) {
            return;
        }
        // The assistant opens beside the page, which the search covers. It updates the search
        // state too, so only once the close has been applied.
        await onClose();
        if (chat.initialQuery !== query) {
            chatController.loadConversation({
                query,
                answer: continuable.content,
                activity: continuable.activity,
                responseId: continuable.responseId,
                followUpSuggestions: continuable.followUpSuggestions,
            });
        }
        chatController.open('site');
        chatController.postMessage({ message });
    };

    return (
        <AnswerFrame
            icon={
                <AIChatIcon
                    state={status}
                    trademark={config.trademark}
                    className="size-5 text-tint"
                />
            }
            status={status}
        >
            {answer.error ? (
                <AnswerError onRetry={onRetry} />
            ) : (
                <Collapsible
                    open={!hasFinalAnswer || activityOpened}
                    onOpenChange={setActivityOpened}
                    disabled={!hasFinalAnswer}
                    className="flex flex-col gap-2 text-tint-strong"
                >
                    {hasCommentary && hasFinalAnswer ? (
                        <CollapsibleTrigger
                            render={
                                <Button
                                    variant="blank"
                                    size="small"
                                    label={tString(language, 'ai_chat_view_activity')}
                                    className="group/dropdown -mx-3 -my-1.5 self-start"
                                />
                            }
                        >
                            <div className="flex items-center gap-2">
                                <span>
                                    {activity.toolCount > 0
                                        ? t(
                                              language,
                                              'ai_chat_explored_with',
                                              tString(
                                                  language,
                                                  activity.toolCount === 1
                                                      ? 'tool_count'
                                                      : 'tool_count_plural',
                                                  activity.toolCount.toString()
                                              )
                                          )
                                        : t(language, 'ai_chat_explored')}
                                </span>
                                <ToggleChevron orientation="right-to-down" />
                            </div>
                        </CollapsibleTrigger>
                    ) : null}

                    <CollapsedAnswer>{answer.content}</CollapsedAnswer>

                    {status === 'thinking' || status === 'exploring' ? (
                        <SkeletonParagraph lines={3} className="mt-2" />
                    ) : null}
                </Collapsible>
            )}

            {continuable?.responseId ? (
                <>
                    <AnswerFooter query={query} responseId={continuable.responseId} />
                    <FollowUps
                        questions={continuable.followUpSuggestions}
                        onSelect={continueInAssistant}
                    />
                    <Input
                        label={tString(language, 'ai_chat_input_placeholder')}
                        leading="arrow-turn-down-right"
                        submitButton={{
                            label: tString(
                                language,
                                'ai_chat_ask',
                                config.assistantName ?? getAIChatName(language, config.trademark)
                            ),
                        }}
                        onSubmit={continueInAssistant}
                        maxLength={2048}
                    />
                </>
            ) : null}
        </AnswerFrame>
    );
}

function AskAnswer(props: {
    answer: FullScreenAskAnswer;
    query: string;
    onRetry: () => void;
    onFollowUp: (question: string) => void;
}) {
    const { answer, query, onRetry, onFollowUp } = props;
    const language = useLanguage();
    const status = getAskAnswerStatus(answer);
    const { result } = answer;

    return (
        <AnswerFrame
            icon={<AISearchIcon state={status} className="size-5 text-tint" />}
            status={status}
        >
            {answer.error ? (
                <AnswerError onRetry={onRetry} />
            ) : result ? (
                <div className="flex flex-col gap-4 text-tint-strong">
                    <CollapsedAnswer>
                        {result.body ?? t(language, 'search_ask_no_answer')}
                    </CollapsedAnswer>
                    {result.sources.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-tint">
                                {t(
                                    language,
                                    result.body
                                        ? 'search_ask_sources'
                                        : 'search_ask_sources_no_answer'
                                )}
                            </span>
                            {result.sources.map((source) => (
                                <Button
                                    key={source.id}
                                    href={source.href}
                                    variant="secondary"
                                    size="xsmall"
                                    icon="file-lines"
                                    label={source.title}
                                />
                            ))}
                        </div>
                    ) : null}
                </div>
            ) : status === 'done' ? (
                <p className="text-tint">{t(language, 'search_ask_no_answer')}</p>
            ) : (
                <SkeletonParagraph lines={3} className="mt-2" />
            )}

            {status === 'done' && result ? (
                <>
                    {result.sources.length > 0 ? (
                        // AI search has no response ID to rate yet.
                        <AnswerFooter query={query} responseId="" />
                    ) : null}
                    <FollowUps questions={result.followupQuestions} onSelect={onFollowUp} />
                </>
            ) : null}
        </AnswerFrame>
    );
}

function AnswerFrame(props: {
    icon: React.ReactNode;
    status: AnswerStatus;
    children: React.ReactNode;
}) {
    const { icon, status, children } = props;
    const language = useLanguage();
    const titleId = React.useId();
    const generating = status === 'thinking' || status === 'exploring' || status === 'working';
    const statusLabel = ANSWER_STATUS_LABELS[status];

    return (
        <section
            aria-labelledby={titleId}
            aria-busy={generating}
            data-testid="search-full-screen-answer"
            className={tcls(
                'relative flex flex-col gap-4 border border-tint-subtle bg-tint-base p-5 sm:p-6',
                'rounded-corners:rounded-2xl circular-corners:rounded-3xl',
                'depth-subtle:shadow-sm shadow-tint/6 dark:shadow-tint-1'
            )}
        >
            {/* Breathing border while the answer is written. */}
            <div
                aria-hidden
                className={tcls(
                    'pointer-events-none absolute -inset-px rounded-[inherit] border-2 border-primary-hover transition-opacity duration-500',
                    generating ? 'animate-pulse opacity-100' : 'opacity-0'
                )}
            />
            <header className="flex items-center gap-2">
                {icon}
                <h2 id={titleId} className="font-semibold text-tint-strong">
                    {t(language, 'ai_answer')}
                </h2>
                {statusLabel ? (
                    <span key={status} className="animate-blur-in-slow text-sm text-tint-subtle">
                        {t(language, statusLabel)}
                    </span>
                ) : null}
            </header>
            {children}
        </section>
    );
}

/**
 * A long answer is cut at a fixed height with a fade, and expanded on demand, so the results stay
 * in view below it.
 */
function CollapsedAnswer(props: { children: React.ReactNode }) {
    // Answers stream in through an external store, whose updates render urgently: a chunk that
    // suspends would hide the whole search. Deferred, the previous content stays up meanwhile.
    const children = React.useDeferredValue(props.children);
    const language = useLanguage();
    const contentRef = React.useRef<HTMLDivElement>(null);
    const [collapsible, setCollapsible] = React.useState(false);
    const [expanded, setExpanded] = React.useState(false);

    useResizeObserver(contentRef, () => {
        const element = contentRef.current;
        if (!element) {
            return;
        }
        const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        setCollapsible(element.offsetHeight > COLLAPSIBLE_ANSWER_HEIGHT * rem);
    });

    const collapsed = collapsible && !expanded;

    return (
        <>
            <div
                className={collapsed ? 'overflow-hidden' : undefined}
                style={
                    collapsed
                        ? {
                              maxHeight: `${COLLAPSED_ANSWER_HEIGHT}rem`,
                              maskImage: 'linear-gradient(to bottom, #000 60%, transparent)',
                          }
                        : undefined
                }
            >
                <div ref={contentRef}>
                    <React.Suspense fallback={null}>{children}</React.Suspense>
                </div>
            </div>
            {collapsible ? (
                <Button
                    variant="secondary"
                    size="small"
                    label={tString(
                        language,
                        expanded ? 'ai_answer_show_less' : 'ai_answer_show_more'
                    )}
                    trailing={<ToggleChevron open={expanded} />}
                    aria-expanded={expanded}
                    onClick={() => setExpanded((value) => !value)}
                    className="w-full justify-center"
                />
            ) : null}
        </>
    );
}

function AnswerFooter(props: { query: string; responseId: string }) {
    const { query, responseId } = props;
    const language = useLanguage();

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <AIResponseFeedback query={query} responseId={responseId} className="-ml-1.5" />
            <p className="text-xs text-tint-subtle">{t(language, 'ai_chat_context_disclaimer')}</p>
        </div>
    );
}

/**
 * Questions to go further from an answer.
 */
function FollowUps(props: { questions: string[]; onSelect: (question: string) => void }) {
    const { questions, onSelect } = props;

    if (questions.length === 0) {
        return null;
    }

    return (
        <ul className="-mx-3 flex flex-col border-t border-tint-subtle pt-2">
            {questions.map((question, index) => (
                <li
                    key={question}
                    className="animate-blur-in-slow"
                    style={{ animationDelay: `${index * 50}ms` }}
                >
                    <button
                        type="button"
                        className={tcls(FOLLOW_UP_CLASSNAME)}
                        onClick={() => onSelect(question)}
                    >
                        <Icon
                            icon="arrow-turn-down-right"
                            className="size-3.5 shrink-0 text-tint-subtle"
                        />
                        <span>{question}</span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

function AnswerError(props: { onRetry: () => void }) {
    const { onRetry } = props;
    const language = useLanguage();

    return (
        <div className="flex flex-wrap items-center gap-3">
            <p className="text-tint">{t(language, 'search_ask_error')}</p>
            <Button
                variant="secondary"
                size="small"
                icon="arrow-rotate-right"
                label={tString(language, 'unexpected_error_retry')}
                onClick={onRetry}
            />
        </div>
    );
}

function getAnswerKey(siteSpaceId: string, query: string) {
    return `${siteSpaceId}:${query}`;
}

function getAssistantAnswerStatus(answer: FullScreenAssistantAnswer): AnswerStatus {
    if (answer.error) {
        return 'error';
    }
    if (!answer.responding) {
        return 'done';
    }
    switch (answer.activity.currentPhase) {
        case AIMessageStepPhase.Commentary:
            return 'exploring';
        case AIMessageStepPhase.FinalAnswer:
            return 'working';
        default:
            return 'thinking';
    }
}

function getAskAnswerStatus(answer: FullScreenAskAnswer): AnswerStatus {
    if (answer.error) {
        return 'error';
    }
    if (answer.settled) {
        return 'done';
    }
    return answer.result ? 'working' : 'thinking';
}
