'use client';
import { SiteInsightsAskTrigger } from '@gitbook/api';

import { useAI, useAIChatState, useOpenAssistant } from '../AI';
import { Button, type ButtonProps, Input } from '../primitives';
import { useSetSearchState } from '../Search';
import { tString, useLanguage } from '@/intl/client';

// The Input primitive has no `xsmall`; otherwise it shares the button's size scale.
const INPUT_SIZE_MAP: Record<NonNullable<ButtonProps['size']>, 'small' | 'medium' | 'large'> = {
    xsmall: 'small',
    small: 'small',
    medium: 'medium',
    large: 'large',
};

export function InlineActionButton(
    props: {
        action: 'ask' | 'search';
        query?: string;
        /** Where a search runs: the whole site, or only the space the visitor is reading. */
        scope?: 'site' | 'space';
    } & { buttonProps: ButtonProps } // TODO: Type this properly: Pick<api.DocumentInlineButton, 'action' | 'query'> & { buttonProps: ButtonProps }
) {
    const { action, query, scope, buttonProps } = props;

    const { assistants } = useAI();
    const chatState = useAIChatState();
    const setSearchState = useSetSearchState();
    const language = useLanguage();
    const openAssistant = useOpenAssistant();

    const handleSubmit = (value: string) => {
        if (action === 'ask') {
            const assistant = assistants[0];
            if (assistant) {
                openAssistant({
                    assistant,
                    query: value || query,
                    trigger: SiteInsightsAskTrigger.Inline,
                });
            }
        } else if (action === 'search') {
            setSearchState((prev) => ({
                ...prev,
                ask: null,
                scope: scope === 'space' ? 'current' : 'default',
                query: value ?? query,
                open: true,
            }));
        }
    };

    const icon =
        action === 'ask' && buttonProps.icon === 'gitbook-assistant' && assistants.length > 0
            ? assistants[0]?.icon
            : buttonProps.icon;

    if (!query) {
        return (
            <Input
                inline
                label={buttonProps.label as string}
                sizing={INPUT_SIZE_MAP[buttonProps.size ?? 'medium']}
                className="inline-flex max-w-full grow"
                submitButton={{
                    label: tString(language, action === 'ask' ? 'send' : 'search'),
                }}
                clearButton={{
                    className: 'text-[1em]',
                }}
                maxLength={action === 'ask' ? 2048 : 512}
                disabled={action === 'ask' && chatState.responding}
                aria-busy={action === 'ask' && chatState.responding}
                leading={icon}
                keyboardShortcut={false}
                onSubmit={(value) => handleSubmit(value as string)}
                containerStyle={{
                    width: `${buttonProps.label ? buttonProps.label.toString().length + 10 : 20}ch`,
                }}
            />
        );
    }

    const label = action === 'ask' ? `Ask "${query}"` : `Search for "${query}"`;

    const button = (
        <Button {...buttonProps} onClick={() => handleSubmit(query)} label={label}>
            {label !== buttonProps.label ? buttonProps.label : null}
        </Button>
    );

    return button;
}
