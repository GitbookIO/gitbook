import { Fragment, useState } from 'react';

import { AIMessageRole } from '@gitbook/api';

import {
    type AIChatController,
    type AIChatMessage,
    type AIChatState,
    getAIChatStatus,
} from '../AI';
import { ToggleChevron } from '../primitives';
import { Button } from '../primitives/Button';
import { Collapsible, CollapsibleTrigger } from '../primitives/Collapsible';
import { AIChatFollowupSuggestions } from './AiChatFollowupSuggestions';
import { AIChatReferenceChips } from './AIChatReferenceChips';
import { AIResponseFeedback } from './AIResponseFeedback';
import { useLanguage } from '@/intl/client';
import { t, tString } from '@/intl/translate';
import { tcls } from '@/lib/tailwind';

type MessageGroup = { message: AIChatMessage; originalIndex: number };

export function AIChatMessages(props: { chat: AIChatState; chatController: AIChatController }) {
    const { chat, chatController } = props;
    const status = getAIChatStatus(chat);
    const showLoadingShim = chat.responding && status !== 'working' && status !== 'done';

    // Group messages: user messages start a new group, all following messages until next user message belong to that group
    const messageGroups: MessageGroup[][] = [];
    let currentGroup: MessageGroup[] = [];

    chat.messages.forEach((message, index) => {
        if (message.role === AIMessageRole.User) {
            // Start a new group
            if (currentGroup.length > 0) {
                messageGroups.push(currentGroup);
            }
            currentGroup = [{ message, originalIndex: index }];
        } else {
            // Add to current group
            currentGroup.push({ message, originalIndex: index });
        }
    });

    // Add the last group if it exists
    if (currentGroup.length > 0) {
        messageGroups.push(currentGroup);
    }

    return messageGroups.map((group, groupIndex) => {
        const isLastGroup = group === messageGroups[messageGroups.length - 1];

        const userItems = group.filter(({ message }) => message.role === AIMessageRole.User);
        const assistantItems = group.filter(
            ({ message }) => message.role === AIMessageRole.Assistant
        );

        // Each client-side tool call splits a turn into a separate assistant message, so without
        // aggregating here every tool would render its own "Explored with 1 tool" expandable.
        // We collapse the whole assistant run behind a single expandable instead, reusing the
        // commentary (hidden) vs final-answer (visible) distinction from AIMessageView.
        const toolCount = assistantItems.reduce(
            (acc, { message }) => acc + (message.activity?.toolCount ?? 0),
            0
        );
        const hasCommentary =
            assistantItems.some(({ message }) => message.activity?.hasCommentary) || toolCount > 0;
        const hasFinalAnswer =
            assistantItems.some(({ message }) => message.activity?.hasFinalAnswer) || !isLastGroup;

        const firstAssistantIndex = assistantItems.at(0)?.originalIndex ?? -1;
        const lastAssistantIndex = assistantItems.at(-1)?.originalIndex ?? -1;
        const isLastMessage = lastAssistantIndex === chat.messages.length - 1;

        return (
            <div
                key={groupIndex}
                id={`message-group-${groupIndex}`}
                className={tcls(
                    'flex flex-col gap-2 pt-2',
                    isLastGroup ? 'shrink-0 basis-full' : '',

                    'transition-discrete'
                )}
                style={{ animationDelay: '.2s' }}
            >
                {userItems.map(({ message, originalIndex }) => (
                    <Fragment key={originalIndex}>
                        {message.references?.length ? (
                            <div className="flex max-w-[80%] origin-top-right justify-end self-end">
                                <AIChatReferenceChips references={message.references} />
                            </div>
                        ) : null}
                        <div
                            data-testid="ai-chat-message-user"
                            id={`message-${originalIndex}`}
                            className={tcls(
                                'flex flex-col gap-2',
                                'break-words',
                                'group/message',
                                'animate-blur-in-slow',
                                'mb-4 max-w-[80%] origin-top-right self-end circular-corners:rounded-2xl rounded-corners:rounded-md bg-tint px-4 py-2'
                            )}
                            style={{
                                animationDelay: `${Math.min(originalIndex * 0.1, 0.6)}s`,
                            }}
                        >
                            {message.content}
                        </div>
                    </Fragment>
                ))}

                {assistantItems.length > 0 ? (
                    <AIChatAssistantGroup
                        chat={chat}
                        chatController={chatController}
                        assistantItems={assistantItems}
                        hasCommentary={hasCommentary}
                        hasFinalAnswer={hasFinalAnswer}
                        toolCount={toolCount}
                        firstAssistantIndex={firstAssistantIndex}
                        isLastMessage={isLastMessage}
                        showLoadingShim={showLoadingShim}
                    />
                ) : null}
            </div>
        );
    });
}

function AIChatAssistantGroup(props: {
    chat: AIChatState;
    chatController: AIChatController;
    assistantItems: MessageGroup[];
    hasCommentary: boolean;
    hasFinalAnswer: boolean;
    toolCount: number;
    firstAssistantIndex: number;
    isLastMessage: boolean;
    showLoadingShim: boolean;
}) {
    const {
        chat,
        chatController,
        assistantItems,
        hasCommentary,
        hasFinalAnswer,
        toolCount,
        firstAssistantIndex,
        isLastMessage,
        showLoadingShim,
    } = props;
    const language = useLanguage();
    // Base UI locks controlled/uncontrolled mode on first render, so once `hasFinalAnswer`
    // flips the trigger over to being interactive, we need our own state to track manual toggles.
    const [manuallyOpened, setManuallyOpened] = useState(false);

    return (
        <Collapsible
            open={!hasFinalAnswer || manuallyOpened}
            onOpenChange={setManuallyOpened}
            disabled={!hasFinalAnswer}
            data-testid="ai-chat-message-assistant"
            // Selecting text here offers "Reply" (see `AskAITextSelection`).
            data-ai-chat-reply-root=""
            id={`message-${firstAssistantIndex}`}
            className={tcls(
                'flex flex-col gap-2',
                'break-words',
                'group/message',
                'animate-blur-in-slow',
                'origin-top-left text-tint-strong',
                isLastMessage ? 'grow' : ''
            )}
            style={{
                animationDelay: `${Math.min(firstAssistantIndex * 0.1, 0.6)}s`,
            }}
        >
            {hasCommentary && hasFinalAnswer ? (
                <CollapsibleTrigger
                    render={
                        <Button
                            variant="blank"
                            size="small"
                            label={tString(language, 'ai_chat_view_activity')}
                            className="group/dropdown animate-blur-in-display-slow -mx-3 -my-1.5 self-start"
                        />
                    }
                >
                    <div className="flex items-center gap-2">
                        <span data-testid="ai-chat-activity-summary">
                            {toolCount > 0
                                ? t(
                                      language,
                                      'ai_chat_explored_with',
                                      tString(
                                          language,
                                          toolCount === 1 ? 'tool_count' : 'tool_count_plural',
                                          toolCount.toString()
                                      )
                                  )
                                : t(language, 'ai_chat_explored')}
                        </span>
                        <ToggleChevron orientation="right-to-down" />
                    </div>
                </CollapsibleTrigger>
            ) : null}

            {assistantItems.map(({ message, originalIndex }) => (
                <Fragment key={originalIndex}>{message.content}</Fragment>
            ))}

            {isLastMessage ? (
                <div
                    className={tcls(
                        'mt-4 flex w-full shrink-0 flex-col gap-2 overflow-hidden starting:opacity-0 transition-all transition-discrete duration-300',
                        showLoadingShim
                            ? 'max-h-48 opacity-11'
                            : 'pointer-events-none max-h-0 opacity-0'
                    )}
                >
                    <HoldMessage
                        className={
                            assistantItems.some(({ message }) => message.content) ? 'hidden' : ''
                        }
                    />
                    <LoadingSkeleton />
                </div>
            ) : null}

            {isLastMessage ? (
                <>
                    {!chat.responding &&
                    !chat.error &&
                    chat.query &&
                    chat.responseId &&
                    !chat.control ? (
                        <AIResponseFeedback
                            responseId={chat.responseId}
                            query={chat.query}
                            className="-ml-1.5 -mt-4 mb-2"
                        />
                    ) : null}
                    <AIChatFollowupSuggestions chat={chat} chatController={chatController} />
                </>
            ) : null}
        </Collapsible>
    );
}

export function HoldMessage({
    breakLines = false,
    className,
}: {
    breakLines?: boolean;
    className?: string;
}) {
    const language = useLanguage();

    return (
        <div
            className={tcls(
                'animate-[heightIn_.5s_5s_ease_both] overflow-hidden py-2 text-tint-subtle [&.hidden]:animate-[heightOut_1s_ease-in_both]',
                className
            )}
        >
            {tString(language, 'ai_chat_hold_message_1')
                .split(' ')
                .map((word, index) => (
                    <span
                        key={index}
                        className="animate-blur-in-slow"
                        style={{
                            animationDelay: `${5000 + index * 200}ms`,
                        }}
                    >
                        {word}{' '}
                    </span>
                ))}
            {breakLines ? <br /> : null}
            {tString(language, 'ai_chat_hold_message_2')
                .split(' ')
                .map((word, index) => (
                    <span
                        key={index}
                        className="animate-blur-in-slow"
                        style={{
                            animationDelay: `${10000 + index * 200}ms`,
                        }}
                    >
                        {word}{' '}
                    </span>
                ))}
        </div>
    );
}

function LoadingSkeleton() {
    return (
        <div className="flex flex-wrap gap-2">
            {Array.from({ length: 7 }).map((_, index) => (
                <div
                    key={index}
                    className="h-4 animate-[blurIn_500ms_ease-out_both,pulse_1.5s_infinite] bg-tint-solid/2 rounded-corners:rounded-md circular-corners:rounded-2xl"
                    style={{
                        width: `calc(${(4 - (index % 4)) * 8 + 14}% - 4px)`,
                        animationDelay: `${index * 0.1}s`,
                    }}
                />
            ))}
        </div>
    );
}
