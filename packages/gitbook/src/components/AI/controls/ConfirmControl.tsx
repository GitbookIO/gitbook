'use client';

import { z } from 'zod';

import { AIToolContainer } from './common';
import { type GetAIControlProps, createAIControl } from './helpers';
import { Button } from '@/components/primitives';
import { tString, useLanguage } from '@/intl/client';

/** Fits the built-in feedback tools' full text and target page, so they never ask to approve unseen text. */
export const AI_CONFIRMATION_CONTEXT_MAX_LENGTH = 4096;

export const ConfirmControlOutputSchema = z.object({
    result: z.enum(['confirmed', 'cancelled']),
});

export const ConfirmControlDef = createAIControl({
    name: 'confirm',
    exposeAsTool: false,
    description:
        'Display a confirmation prompt to the user (Confirm / Cancel) to approve or abort a pending action. Use this when an operation is irreversible, sensitive, or should only proceed with explicit user consent. Returns either a `confirmed` or `cancelled` result based on the user’s click.',
    inputSchema: z.object({
        context: z
            .string()
            .max(AI_CONFIRMATION_CONTEXT_MAX_LENGTH)
            .optional()
            .describe(
                'Supporting context shown above the prompt to help the user understand what they are approving or rejecting.'
            ),
        icon: z
            .string()
            .optional()
            .describe('Icon to be shown in the confirm button (any Fontawesome icon name).'),
        label: z.string().describe('Label to be shown in the confirm button.'),
    }),
    outputSchema: ConfirmControlOutputSchema,
    render: (props) => {
        return <ConfirmControl {...props} />;
    },
});

function ConfirmControl(props: GetAIControlProps<typeof ConfirmControlDef>) {
    const { label, icon, context, onSubmit } = props;
    const language = useLanguage();
    return (
        <AIToolContainer className="flex w-full flex-col gap-2">
            {context ? (
                <p className="max-h-64 min-h-0 overflow-y-auto whitespace-pre-line break-words px-2 pt-1 text-sm text-tint">
                    {context}
                </p>
            ) : null}
            <div className="flex w-full flex-wrap gap-2">
                <Button
                    data-testid="ai-chat-tool-confirm-cancel"
                    onClick={() => {
                        onSubmit({ result: 'cancelled' });
                    }}
                    truncate={false}
                    variant="secondary"
                    icon="xmark"
                    label={tString(language, 'cancel')}
                    className="shrink-0 grow justify-center"
                />
                <Button
                    data-testid="ai-chat-tool-confirm-accept"
                    onClick={() => {
                        onSubmit({ result: 'confirmed' });
                    }}
                    variant="primary"
                    truncate={false}
                    icon={icon}
                    label={label}
                    className="min-w-1/2 shrink-0 grow justify-center"
                />
            </div>
        </AIToolContainer>
    );
}
