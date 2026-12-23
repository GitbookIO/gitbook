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

// Centered on desktop, to stay clear of the chat launcher in the corner.
const desktopPosition = [
    'sm:right-auto',
    'sm:left-1/2',
    'sm:-translate-x-1/2',
    'sm:w-[calc(100%-2rem)]',
    'sm:max-w-md',
    'sm:bottom-[max(env(safe-area-inset-bottom),1rem)]',
];

const toastPosition = [
    'z-50',
    'bottom-[max(env(safe-area-inset-bottom),1rem)]',
    'right-[max(env(safe-area-inset-right),1rem)]',
    'left-[max(env(safe-area-inset-left),4rem)]',
    'max-w-md',
    ...desktopPosition,
];

const toastPanel = [
    'rounded-sm',
    'circular-corners:rounded-2xl',
    'ring-1',
    'ring-tint-subtle',
    'shadow-1xs',
    'depth-flat:shadow-none',
    'p-4',
    'pr-8',
    'text-sm',
];

const sheetPosition = [
    'inset-0',
    // Max 32-bit z-index so the sheet stays above injected chat launchers.
    'z-[2147483647]',
    'flex',
    'flex-col',
    'justify-end',
    'bg-black/50',
    // A rotated phone can be wide enough for the desktop toast.
    'sm:inset-auto',
    'sm:z-50',
    'sm:block',
    'sm:bg-transparent',
    ...desktopPosition,
];

const sheetPanel = [
    'w-full',
    'rounded-t-lg',
    'circular-corners:rounded-t-2xl',
    'p-6',
    'pb-[max(env(safe-area-inset-bottom),1.5rem)]',
    'text-base',
    'sm:rounded-sm',
    'sm:ring-1',
    'sm:ring-tint-subtle',
    'sm:shadow-1xs',
    'depth-flat:sm:shadow-none',
    'sm:p-4',
    'sm:pr-8',
    'sm:pb-4',
    'sm:text-sm',
];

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
    const [show, setShow] = React.useState(false);
    // `null` when the visitor isn't part of the experiment.
    const [variant, setVariant] = React.useState<CookieBannerVariant | null>(null);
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

        // The experiment only runs on mobile. Set with `show`, so both are known together.
        if (experimentEventURL && !window.matchMedia('(min-width: 640px)').matches) {
            setVariant(getCookieBannerVariant(getSession().id));
        }
        setShow(isCookiesTrackingDisabled() === undefined);
    }, [
        hasCustomCookieBanner,
        integrationsLoaded,
        isAI,
        hasGlobalPrivacyControl,
        experimentEventURL,
    ]);

    const track = React.useCallback(
        (outcome: CookieBannerOutcome) => {
            if (experimentEventURL && variant) {
                const sessionId = getSession().id;
                reportCookieBannerEvent(experimentEventURL, { outcome, variant, sessionId });
            }
        },
        [experimentEventURL, variant]
    );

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

    // Only an explicit Accept opts in: closing the banner stores no choice.
    const onDismiss = () => {
        track('dismissed');
        setShow(false);
    };

    // A bottom sheet over a scrim, which only Accept or Reject closes.
    const isSheet = variant === 'action-required';

    const describedById = 'cookies-description';

    return (
        <div
            role="dialog"
            data-testid="cookies-dialog"
            aria-label={tString(language, 'cookies_title')}
            aria-describedby={describedById}
            className={tcls(
                'fixed',
                'lg:chat-open:left-[calc((100%-var(--ai-chat-width))/2)]',
                'transition-all',
                'motion-reduce:transition-none',
                'duration-300',
                isSheet ? sheetPosition : toastPosition
            )}
        >
            <div
                className={tcls(
                    'relative',
                    'bg-tint-base',
                    'straight-corners:rounded-none',
                    'text-balance',
                    isSheet ? sheetPanel : toastPanel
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
                        'top-2',
                        'right-2',
                        'hover:bg-tint-hover',
                        // Still offered if a phone showing the sheet is rotated to a wider layout.
                        isSheet ? 'hidden sm:inline-flex' : null
                    )}
                />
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
