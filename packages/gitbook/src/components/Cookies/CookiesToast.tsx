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

    // Only clicks on the scrim itself, not on the panel, dismiss the banner.
    const onScrimClick = (event: React.MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) {
            onDismiss();
        }
    };

    const describedById = 'cookies-description';

    return (
        <div
            role="dialog"
            data-testid="cookies-dialog"
            aria-label={tString(language, 'cookies_title')}
            aria-describedby={describedById}
            onClick={onScrimClick}
            className={tcls(
                // Mobile: a full-width bottom sheet over a half-transparent gray scrim.
                'fixed',
                'inset-0',
                'z-[2147483000]',
                'flex',
                'flex-col',
                'justify-end',
                'bg-black/50',
                // Desktop: the bottom-left toast, with no scrim and clicks passing through.
                'sm:inset-auto',
                'sm:z-50',
                'sm:block',
                'sm:bg-transparent',
                'sm:pointer-events-none',
                'sm:bottom-[max(env(safe-area-inset-bottom),1rem)]',
                'sm:left-[max(env(safe-area-inset-left),1rem)]',
                'sm:right-auto',
                'sm:max-w-md',
                'lg:chat-open:mr-(--ai-chat-width)',
                'transition-all',
                'motion-reduce:transition-none',
                'duration-300'
            )}
        >
            <div
                className={tcls(
                    'pointer-events-auto',
                    'relative',
                    'w-full',
                    'bg-tint-base',
                    'rounded-t-lg',
                    'straight-corners:rounded-none',
                    'circular-corners:rounded-t-2xl',
                    'p-6',
                    'pb-[max(env(safe-area-inset-bottom),1.5rem)]',
                    'text-base',
                    'text-balance',
                    'sm:rounded-sm',
                    'sm:ring-1',
                    'sm:ring-tint-subtle',
                    'sm:shadow-1xs',
                    'depth-flat:sm:shadow-none',
                    'sm:p-4',
                    'sm:pr-8',
                    'sm:pb-4',
                    'sm:text-sm'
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
        </div>
    );
}
