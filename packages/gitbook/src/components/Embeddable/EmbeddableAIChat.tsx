'use client';

import React from 'react';

import * as api from '@gitbook/api';

import { useTrackEvent } from '../Insights';
import { LinkContext } from '../primitives';
import { useIsVisible } from '../VisibilityContext';
import {
    EmbeddableFrameBody,
    EmbeddableFrameButtons,
    EmbeddableFrameHeader,
    EmbeddableFrameHeaderMain,
    EmbeddableFrameMain,
    EmbeddableFrameSidebar,
    EmbeddableFrameTitle,
} from './EmbeddableFrame';
import {
    EmbeddableIframeButtons,
    EmbeddableIframeCloseButton,
    EmbeddableIframeFrame,
    EmbeddableIframeTabs,
    useEmbeddableLinkContext,
} from './EmbeddableIframeAPI';
import { useAI, useAIChatController, useAIChatState } from '@/components/AI';
import {
    AIChatBody,
    AIChatControlButton,
    AIChatDynamicIcon,
    AIChatSubtitle,
    getAIChatName,
} from '@/components/AIChat';
import { useLanguage } from '@/intl/client';

type EmbeddableAIChatProps = {
    baseURL: string;
    siteTitle: string;
};

/**
 * Embeddable AI chat window in an iframe.
 */
export function EmbeddableAIChat(props: EmbeddableAIChatProps) {
    const { baseURL, siteTitle } = props;
    const chat = useAIChatState();
    const { config: siteConfig } = useAI();
    const chatController = useAIChatController();
    const language = useLanguage();

    React.useEffect(() => {
        chatController.open(api.SiteInsightsAskTrigger.Embed);
    }, [chatController]);

    // Track the view of the AI chat, once the reader is actually shown the frame
    const trackEvent = useTrackEvent();
    const isVisible = useIsVisible();
    React.useEffect(() => {
        if (!isVisible) {
            return;
        }

        trackEvent(
            { type: 'ask_view', trigger: api.SiteInsightsAskTrigger.Embed },
            {
                pageId: null,
                displayContext: api.SiteInsightsDisplayContext.Embed,
            }
        );
    }, [trackEvent, isVisible]);

    const tabsRef = React.useRef<HTMLDivElement>(null);
    const trademark = siteConfig.trademark;
    const { linkContext } = useEmbeddableLinkContext();

    return (
        <EmbeddableIframeFrame>
            <EmbeddableFrameSidebar>
                <EmbeddableIframeTabs
                    ref={tabsRef}
                    active="assistant"
                    baseURL={baseURL}
                    siteTitle={siteTitle}
                />
                <EmbeddableIframeButtons />
                <EmbeddableIframeCloseButton />
            </EmbeddableFrameSidebar>
            <EmbeddableFrameMain data-testid="ai-chat" aria-busy={chat.loading}>
                <EmbeddableFrameHeader>
                    {!tabsRef.current ? (
                        <AIChatDynamicIcon className="animate-blur-in-slow" trademark={trademark} />
                    ) : null}
                    <EmbeddableFrameHeaderMain>
                        <EmbeddableFrameTitle>
                            {siteConfig.assistantName ?? getAIChatName(language, trademark)}
                        </EmbeddableFrameTitle>
                        <AIChatSubtitle chat={chat} />
                    </EmbeddableFrameHeaderMain>
                    <EmbeddableFrameButtons>
                        <AIChatControlButton />
                    </EmbeddableFrameButtons>
                </EmbeddableFrameHeader>
                <EmbeddableFrameBody>
                    <LinkContext value={linkContext}>
                        <AIChatBody
                            chatController={chatController}
                            chat={chat}
                            suggestions={siteConfig.suggestions}
                            greeting={siteConfig.greeting}
                            trademark={trademark}
                            assistantName={siteConfig.assistantName}
                        />
                    </LinkContext>
                </EmbeddableFrameBody>
            </EmbeddableFrameMain>
        </EmbeddableIframeFrame>
    );
}
