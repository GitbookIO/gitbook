'use client';
import * as React from 'react';

import {
    isCookiesTrackingDisabled,
    isGlobalPrivacyControlEnabled,
    setCookiesTracking,
} from '../Insights';
import { setIntercomLauncherHidden } from '@/components/AI/intercom';
import { useCustomCookieBanner, useIntegrationsLoaded } from '@/components/Integrations';
import { Button, StyledLink } from '@/components/primitives';
import { useLanguage } from '@/intl/client';
import { t, tString } from '@/intl/translate';
import { isAIUserAgent } from '@/lib/browser';
import { tcls } from '@/lib/tailwind';

/**
 * Toast to accept or reject the use of cookies.
 */
export function CookiesToast(props: { privacyPolicy?: string }) {
    const { privacyPolicy = 'https://policies.gitbook.com/privacy/cookies' } = props;
    const [show, setShow] = React.useState(false);
    const language = useLanguage();
    const integrationsLoaded = useIntegrationsLoaded();
    const { hasCustomCookieBanner } = useCustomCookieBanner();
    const isAI = isAIUserAgent();
    const hasGlobalPrivacyControl = isGlobalPrivacyControlEnabled();

    React.useEffect(() => {
        // If global privacy control is enabled, reject cookies
        if (hasGlobalPrivacyControl && !isCookiesTrackingDisabled()) {
            setCookiesTracking(false);
            return;
        }

        // Always wait for integrations to load, and if a custom banner is registered, hide the built-in banner
        if (!integrationsLoaded || hasCustomCookieBanner || isAI) {
            setShow(false);
            return;
        }

        setShow(isCookiesTrackingDisabled() === undefined);
    }, [hasCustomCookieBanner, integrationsLoaded, isAI, hasGlobalPrivacyControl]);

    // Keep Intercom's launcher out of the way while the banner is open.
    React.useEffect(() => {
        if (!show) {
            return;
        }
        setIntercomLauncherHidden(true);
        return () => setIntercomLauncherHidden(false);
    }, [show]);

    if (!show) {
        return null;
    }

    const onUpdateState = (enabled: boolean) => {
        setCookiesTracking(enabled);
        // Reload the page to take the change in consideration
        window.location.reload();
    };

    // Only an explicit Accept opts in. Reject records the refusal; X, the background and
    // any other click just close the banner without storing a choice.
    const onDismiss = () => setShow(false);

    const onPanelClick = (event: React.MouseEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;
        // Buttons and links handle their own clicks.
        if (target.closest('button, a')) {
            return;
        }
        onDismiss();
    };

    const describedById = 'cookies-description';

    return (
        <div
            role="dialog"
            data-testid="cookies-dialog"
            aria-label={tString(language, 'cookies_title')}
            aria-describedby={describedById}
            onClick={onPanelClick}
            className={tcls(
                // Mobile: full-screen gray panel with no margin, above the chat launcher.
                'fixed',
                'inset-0',
                'z-[2147483000]',
                'flex',
                'flex-col',
                'justify-center',
                'bg-tint-hover',
                'p-6',
                'pt-16',
                'text-base',
                // Desktop: the bottom-left toast.
                'sm:inset-auto',
                'sm:z-50',
                'sm:block',
                'sm:bg-tint-base',
                'sm:rounded-sm',
                'straight-corners:sm:rounded-none',
                'circular-corners:sm:rounded-2xl',
                'sm:ring-1',
                'sm:ring-tint-subtle',
                'sm:shadow-1xs',
                'depth-flat:sm:shadow-none',
                'sm:p-4',
                'sm:pr-8',
                'sm:bottom-[max(env(safe-area-inset-bottom),1rem)]',
                'sm:left-[max(env(safe-area-inset-left),1rem)]',
                'sm:right-auto',
                'sm:max-w-md',
                'sm:text-sm',
                'text-balance',
                'lg:chat-open:mr-(--ai-chat-width)',
                'transition-all',
                'motion-reduce:transition-none',
                'duration-300'
            )}
        >
            <p id={describedById}>
                {t(
                    language,
                    'cookies_prompt',
                    <StyledLink href={privacyPolicy}>
                        {t(language, 'cookies_prompt_privacy')}
                    </StyledLink>
                )}
            </p>
            <Button
                iconOnly
                icon="close"
                size="small"
                label={tString(language, 'close')}
                variant="blank"
                onClick={onDismiss}
                className={tcls(
                    'absolute',
                    'top-4',
                    'right-4',
                    'sm:top-2',
                    'sm:right-2',
                    'hover:bg-tint-hover'
                )}
            />
            <div className="mt-6 flex flex-row gap-3 sm:mt-3 sm:gap-2">
                <Button
                    variant="primary"
                    size="small"
                    aria-label={tString(language, 'cookies_accept')}
                    onClick={() => {
                        onUpdateState(true);
                    }}
                    label={tString(language, 'cookies_accept')}
                    className={tcls('flex-1', 'sm:flex-initial')}
                />
                <Button
                    variant="secondary"
                    size="small"
                    aria-label={tString(language, 'cookies_reject')}
                    onClick={() => {
                        onUpdateState(false);
                    }}
                    label={tString(language, 'cookies_reject')}
                    className={tcls('flex-1', 'sm:flex-initial')}
                />
            </div>
        </div>
    );
}
