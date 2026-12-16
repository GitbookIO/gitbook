'use client';

import {
    type CustomizationAnnouncement,
    SiteInsightsLinkPosition,
    type TranslationLanguage,
} from '@gitbook/api';
import { Icon, type IconName } from '@gitbook/icons';

import { CONTAINER_STYLE } from '../layout';
import { Button, Link } from '../primitives';
import { LinkStyles } from '../primitives/styles';
import { ANNOUNCEMENT_CSS_CLASS, ANNOUNCEMENT_STORAGE_KEY } from './constants';
import { tString, useLanguage } from '@/intl/client';
import { setLocalStorageItem } from '@/lib/browser';
import type { ResolvedContentRef } from '@/lib/references';
import { getLocalizedMessage, getLocalizedTitle } from '@/lib/sites';
import { tcls } from '@/lib/tailwind';

/**
 * Client-side component to enable closing the banner
 */
export function AnnouncementBanner(props: {
    announcement: CustomizationAnnouncement;
    locale: TranslationLanguage | undefined;
    contentRef: Pick<ResolvedContentRef, 'href' | 'icon' | 'external'> | null;
}) {
    const { announcement, locale, contentRef } = props;

    const language = useLanguage();
    const message = getLocalizedMessage(announcement, locale);
    const linkTitle = announcement.link ? getLocalizedTitle(announcement.link, locale) : undefined;

    const hasLink = announcement.link && contentRef?.href;
    const closeable = announcement.style !== 'danger';

    const Tag = hasLink ? Link : 'div';
    const style = BANNER_STYLES[announcement.style];

    return (
        <div
            data-gb-announcement-banner
            className="pb-2 pt-4 theme-bold:bg-header-background"
            data-nosnippet=""
        >
            <div className="lg:chat-open:pr-(--ai-chat-width) transition-all duration-300 motion-reduce:transition-none">
                <div className={tcls('relative', CONTAINER_STYLE)}>
                    <Tag
                        href={contentRef?.href ?? ''}
                        className={tcls(
                            'flex w-full items-start justify-center overflow-hidden circular-corners:rounded-xl rounded-md straight-corners:rounded-none px-4 py-3 text-neutral-strong text-sm theme-bold:ring-1 theme-gradient:ring-1 ring-inset transition-colors',
                            style.container,
                            closeable && 'pr-12',
                            hasLink && style.hover
                        )}
                        insights={
                            announcement.link
                                ? {
                                      type: 'link_click',
                                      link: {
                                          target: announcement.link.to,
                                          position: SiteInsightsLinkPosition.Announcement,
                                      },
                                  }
                                : undefined
                        }
                    >
                        <Icon
                            icon={style.icon as IconName}
                            className={`mr-3 mt-0.5 size-4 shrink-0 ${style.iconColor}`}
                        />
                        <div>
                            {message}
                            {hasLink ? (
                                <div className={tcls(LinkStyles, style.link, 'ml-1 inline')}>
                                    {contentRef?.icon ? (
                                        <span className="ml-2 mr-1 *:inline">
                                            {contentRef?.icon}
                                        </span>
                                    ) : null}
                                    {linkTitle ? <span className="mr-1">{linkTitle}</span> : null}
                                    <Icon
                                        icon={
                                            contentRef?.external
                                                ? 'arrow-up-right'
                                                : 'chevron-right'
                                        }
                                        className={tcls('mb-0.5 inline size-3')}
                                    />
                                </div>
                            ) : null}
                        </div>
                    </Tag>
                    {closeable ? (
                        <Button
                            iconOnly
                            icon="close"
                            label={tString(language, 'close')}
                            variant="blank"
                            size="small"
                            onClick={dismissAnnouncement}
                            className={`absolute right-4 top-0 mr-1.5 mt-1.5 rounded-sm p-1.5 transition-all hover:ring-1 straight-corners:rounded-none circular-corners:rounded-lg sm:right-6 md:right-8 ${style.close}`}
                        />
                    ) : null}
                </div>
            </div>
        </div>
    );
}

/**
 * Dismiss the announcement banner and store the dismissal state in local storage.
 * @see AnnouncementScript
 */
function dismissAnnouncement() {
    setLocalStorageItem(ANNOUNCEMENT_STORAGE_KEY, {
        visible: false,
        at: Date.now(),
    });

    document.documentElement.classList.add(ANNOUNCEMENT_CSS_CLASS);
}

const BANNER_STYLES = {
    info: {
        container: 'bg-info ring-info-subtle',
        hover: 'hover:bg-info-hover active:bg-info-active',
        icon: 'circle-info',
        iconColor: 'text-info-subtle',
        close: 'hover:bg-tint-base hover:ring-info-subtle',
        link: '',
    },
    warning: {
        container: 'bg-warning decoration-warning/6 ring-warning-subtle',
        hover: 'hover:bg-warning-hover',
        icon: 'circle-exclamation',
        iconColor: 'text-warning-subtle',
        close: 'hover:bg-tint-base hover:ring-warning-subtle',
        link: 'links-default:text-warning hover:links-default:text-warning-strong links-default:decoration-warning/6 links-accent:decoration-warning',
    },
    danger: {
        container: 'bg-danger decoration-danger/6 ring-danger-subtle',
        hover: 'hover:bg-danger-hover',
        icon: 'triangle-exclamation',
        iconColor: 'text-danger-subtle',
        close: 'hover:bg-tint-base hover:ring-danger-subtle',
        link: 'links-default:text-danger hover:links-default:text-danger-strong links-default:decoration-danger/6 links-accent:decoration-danger',
    },
    success: {
        container: 'bg-success decoration-success/6 ring-success-subtle',
        hover: 'hover:bg-success-hover',
        icon: 'circle-check',
        iconColor: 'text-success-subtle',
        close: 'hover:bg-tint-base hover:ring-success-subtle',
        link: 'links-default:text-success hover:links-default:text-success-strong links-default:decoration-success/6 links-accent:decoration-success',
    },
};
