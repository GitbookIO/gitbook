'use server';
import { EventIterator } from 'event-iterator';

import {
    type AIMessage,
    AIMessageRole,
    type AIMessageStep,
    type AIStreamResponse,
} from '@gitbook/api';
import { IconsProvider } from '@gitbook/icons';

import { AIMessageView } from './AIMessageView';
import type { RenderAIMessageOptions } from './types';
import type { GitBookBaseContext } from '@/lib/context';
import { getAIAnswerIconSources } from '@/lib/icons/inline';
import { fetchServerActionSiteContext } from '@/lib/server-actions';
import { traceErrorOnly } from '@/lib/tracing';

/**
 * Stream the generation of a document.
 */
export async function streamRenderAIMessage(
    baseContext: GitBookBaseContext,
    rawStream: AsyncIterable<AIStreamResponse>,
    options?: RenderAIMessageOptions
) {
    return traceErrorOnly('AI.streamRenderAIMessage', async () => {
        const message: AIMessage = {
            id: '',
            role: AIMessageRole.Assistant,
            steps: [],
        };

        const updateProcessingMessageStep = (
            stepIndex: number,
            callback: (step: AIMessageStep) => void
        ) => {
            if (stepIndex > message.steps.length) {
                throw new Error(
                    `Step index out of bounds ${stepIndex} (${message.steps.length} steps)`
                );
            }

            if (message.steps[stepIndex]) {
                message.steps = [...message.steps];
                message.steps[stepIndex] = { ...message.steps[stepIndex] };
                callback(message.steps[stepIndex]);
            } else {
                message.steps = [
                    ...message.steps,
                    {
                        content: {
                            object: 'document',
                            data: {},
                            nodes: [],
                        },
                    },
                ];
                // @ts-expect-error
                callback(message.steps[stepIndex]);
            }
        };

        // Fetch the full-context in the background to avoid blocking the stream.
        const promiseContext = fetchServerActionSiteContext(baseContext);

        return parseResponse<{
            content: React.ReactNode;
            event: AIStreamResponse;
        }>(rawStream, async (event) => {
            switch (event.type) {
                /**
                 * A new step started (phase update).
                 */
                case 'response_step_start': {
                    updateProcessingMessageStep(event.stepIndex, (step) => {
                        step.phase = event.phase;
                    });
                    break;
                }

                /**
                 * The agent is processing a tool call in a new message.
                 */
                case 'response_tool_call': {
                    updateProcessingMessageStep(event.stepIndex, (step) => {
                        step.toolCalls ??= [];
                        step.toolCalls.push(event.toolCall);
                    });
                    break;
                }

                /**
                 * The agent is writing the content of a new message.
                 */
                case 'response_reasoning':
                case 'response_document': {
                    updateProcessingMessageStep(event.stepIndex, (step) => {
                        const container =
                            event.type === 'response_reasoning' ? 'reasoning' : 'content';

                        step[container] ??= {
                            object: 'document',
                            data: {},
                            nodes: [],
                        };
                        step[container] = {
                            ...step[container],
                            nodes: [...step[container].nodes],
                        };
                        if (event.operation === 'insert') {
                            step[container].nodes.push(...event.blocks);
                        } else {
                            step[container].nodes.splice(
                                -event.blocks.length,
                                event.blocks.length,
                                ...event.blocks
                            );
                        }
                    });
                    break;
                }
            }

            const context = await promiseContext;
            const iconSources = await getAIAnswerIconSources(context, {
                documents: message.steps.map((step) => step.content),
            });

            return {
                event,
                content: (
                    <IconsProvider iconSources={iconSources}>
                        <AIMessageView message={message} context={context} {...options} />
                    </IconsProvider>
                ),
            };
        });
    });
}

/**
 * Parse a stream from the API to extract the responseId.
 */
function parseResponse<T>(
    responseStream: EventIterator<AIStreamResponse>,
    parse: (response: AIStreamResponse) => T | undefined | Promise<T | undefined>
): {
    stream: EventIterator<T>;
    response: Promise<{ responseId: string | null }>;
} {
    let resolveResponse: (value: { responseId: string | null }) => void;
    const response = new Promise<{ responseId: string | null }>((resolve) => {
        resolveResponse = resolve;
    });

    const stream = new EventIterator<T>((queue) => {
        (async () => {
            let foundResponse = false;

            for await (const event of responseStream) {
                const parsed = await parse(event);
                if (parsed !== undefined) {
                    queue.push(parsed);
                }

                if (event.type === 'response_finish') {
                    foundResponse = true;
                    resolveResponse({ responseId: event.response.id ?? null });
                }
            }

            if (!foundResponse) {
                throw new Error('No response found');
            }
        })().then(
            () => {
                queue.stop();
            },
            (error) => {
                queue.fail(error);
            }
        );
    });

    return { stream, response };
}
