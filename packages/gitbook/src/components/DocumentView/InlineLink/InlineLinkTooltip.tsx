'use client';
import { Fragment } from 'react';

import { Icon } from '@gitbook/icons';

import { HoverCard, HoverCardRoot, HoverCardTrigger, StyledLink } from '../../primitives';
import { tcls } from '@/lib/tailwind';

export function InlineLinkTooltip(props: {
    /** Whether the target is a URL, which can be long and needs to wrap. */
    isURL: boolean;
    breadcrumbs: { href?: string; label: string; icon?: React.ReactNode }[];
    target: {
        text: string;
        subText?: string;
        icon?: React.ReactNode;
    };
    children: React.ReactNode;
}) {
    const { isURL, target, breadcrumbs, children } = props;

    return (
        <HoverCardRoot>
            <HoverCardTrigger>{children}</HoverCardTrigger>
            <HoverCard className="p-4">
                <div className="flex flex-col">
                    {breadcrumbs && breadcrumbs.length > 0 ? (
                        <div className="mb-1 flex grow flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold uppercase leading-tight tracking-wide text-tint">
                            {breadcrumbs.map((crumb, index) => {
                                const Tag = crumb.href ? StyledLink : 'div';

                                return (
                                    <Fragment key={crumb.label}>
                                        {index !== 0 ? (
                                            <Icon
                                                icon="chevron-right"
                                                className="size-3 text-tint-subtle"
                                            />
                                        ) : null}
                                        <Tag
                                            className={tcls(
                                                'flex gap-1',
                                                crumb.href &&
                                                    'links-default:text-tint no-underline hover:underline contrast-more:underline contrast-more:decoration-current'
                                            )}
                                            href={crumb.href ?? '#'}
                                        >
                                            {crumb.icon ? (
                                                <span className="mt-0.5 text-tint-subtle empty:hidden">
                                                    {crumb.icon}
                                                </span>
                                            ) : null}
                                            {crumb.label}
                                        </Tag>
                                    </Fragment>
                                );
                            })}
                        </div>
                    ) : null}
                    <div
                        className={tcls(
                            'flex gap-2 leading-snug',
                            isURL && 'wrap-anywhere text-sm'
                        )}
                    >
                        {target.icon ? (
                            <div className="mt-1 text-tint-subtle empty:hidden">{target.icon}</div>
                        ) : null}
                        <h5 className="font-semibold">{target.text}</h5>
                    </div>
                </div>
                {target.subText ? <p className="mt-1 text-sm text-tint">{target.subText}</p> : null}
            </HoverCard>
        </HoverCardRoot>
    );
}
