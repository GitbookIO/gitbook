'use client';
import * as React from 'react';

import {
    isCookiesTrackingDisabled,
    isGlobalPrivacyControlEnabled,
    setCookiesTracking,
} from '../Insights';
import { getSession } from '../Insights/sessions';
import type { CookieBannerOutcome, CookieBannerVariant } from './cookieBannerEvent';
import { getCookieBannerVariant, reportCookieBannerEvent } from './cookieBannerExperiment';
import { useCustomCookieBanner, useIntegrationsLoaded } from '@/components/Integrations';
import { Button, StyledLink } from '@/components/primitives';
import { useLanguage } from '@/intl/client';
import { t, tString } from '@/intl/translate';
import { isAIUserAgent } from '@/lib/browser';
import { tcls } from '@/lib/tailwind';

/**
 * Toast to accept or reject the use of cookies.
 */
export function CookiesToast(props: {
    privacyPolicy?: string;
    /** Where to report banner events. Set only on sites running the banner experiment. */
    experimentEventURL?: string;
}) {
    const { privacyPolicy = 'https://policies.gitbook.com/privacy/cookies', experimentEventURL } =
        props;
    const experiment = experimentEventURL !== undefined;
    const [show, setShow] = React.useState(false);
    // Without the experiment, everyone gets the current banner and no event is reported.
    const [variant, setVariant] = React.useState<CookieBannerVariant>('current');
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

    const track = React.useCallback(
        (outcome: CookieBannerOutcome) => {
            if (experimentEventURL) {
                const sessionId = getSession().id;
                // Not the `variant` state, which may not be updated yet when `shown` is reported.
                const variant = getCookieBannerVariant(sessionId);
                reportCookieBannerEvent(experimentEventURL, { outcome, variant, sessionId });
            }
        },
        [experimentEventURL]
    );

    React.useEffect(() => {
        if (experiment) {
            setVariant(getCookieBannerVariant(getSession().id));
        }
    }, [experiment]);

    // Impression, counted once the banner is visible and the variant is known.
    const hasTrackedShown = React.useRef(false);
    React.useEffect(() => {
        if (show && !hasTrackedShown.current) {
            hasTrackedShown.current = true;
            track('shown');
        }
    }, [show, track]);

    if (!show) {
        return null;
    }

    const onUpdateState = (enabled: boolean) => {
        // Reported before the reload, which would otherwise drop the event.
        track(enabled ? 'accepted' : 'rejected');
        setCookiesTracking(enabled);
        // Reload the page to take the change in consideration
        window.location.reload();
    };

    // Only an explicit Accept opts in. Reject records the refusal; X, the background and
    // any other click just close the banner without storing a choice.
    const onDismiss = () => {
        track('dismissed');
        setShow(false);
    };

    // The "action-required" variant can only be closed by choosing Accept or Reject.
    const canDismiss = variant !== 'action-required';

    // Only clicks on the scrim itself, not on the panel, dismiss the banner.
    const onScrimClick = (event: React.MouseEvent<HTMLDivElement>) => {
        if (canDismiss && event.target === event.currentTarget) {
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
                // Max 32-bit z-index so the banner stays above Intercom's injected launcher.
                'z-[2147483647]',
                'flex',
                'flex-col',
                'justify-end',
                'bg-black/50',
                // Desktop: the bottom-centered toast, with no scrim and clicks passing through.
                'sm:inset-auto',
                'sm:z-50',
                'sm:block',
                'sm:bg-transparent',
                'sm:pointer-events-none',
                'sm:bottom-[max(env(safe-area-inset-bottom),1rem)]',
                'sm:left-1/2',
                'sm:-translate-x-1/2',
                'sm:w-[calc(100%-2rem)]',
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
                {canDismiss ? (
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
                ) : null}
                <div className="mt-3 flex flex-row gap-2">
                    <Button
                        variant="primary"
                        size="small"
                        aria-label={tString(language, 'cookies_accept')}
                        onClick={() => {
                            onUpdateState(true);
                        }}
                        label={tString(language, 'cookies_accept')}
                    />
                    <Button
                        variant="secondary"
                        size="small"
                        aria-label={tString(language, 'cookies_reject')}
                        onClick={() => {
                            onUpdateState(false);
                        }}
                        label={tString(language, 'cookies_reject')}
                    />
                </div>
            </div>
        </div>
    );
}
