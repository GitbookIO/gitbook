'use client';

import * as React from 'react';

import { type ContentRef, SiteInsightsLinkPosition } from '@gitbook/api';

import type { PickerSelectOption } from './resolveOptions';
import { useAdaptiveVisitorAsync } from '@/components/Adaptive';
import { Button, DropdownMenu, DropdownMenuItem, ToggleChevron } from '@/components/primitives';
import { useResolvedSlug, useSelect } from '@/components/Select';
import { tString, useLanguage } from '@/intl/client';
import { SELECT_DEFAULT_ATTR, SELECT_OPTION_ATTR, selectSetClassName } from '@/lib/select';
import { type ClassValue, tcls } from '@/lib/tailwind';
import { getVisitorSelectURL } from '@/lib/visitor-select';

/**
 * A picker opening links: the option pointing at the current content shows as chosen.
 */
export function LinkPicker(props: {
    label: string | undefined;
    options: { label: string; href: string | undefined; active: boolean; ref: ContentRef }[];
    className?: ClassValue;
}) {
    const { label, options, className } = props;
    const language = useLanguage();
    const current = options.find((option) => option.active);

    return (
        <PickerFrame
            label={label}
            className={className}
            current={current?.label ?? tString(language, 'picker_placeholder')}
        >
            {options.map((option, index) => (
                <DropdownMenuItem
                    key={index}
                    href={option.href}
                    disabled={!option.href}
                    active={option.active}
                    insights={{
                        type: 'link_click',
                        link: { target: option.ref, position: SiteInsightsLinkPosition.Content },
                    }}
                >
                    {option.label}
                </DropdownMenuItem>
            ))}
        </PickerFrame>
    );
}

/**
 * A picker selecting a slug, so every tab and picker offering it follows. With a `selectKey`, the
 * choice is also saved as the visitor's `selectKey` claim and the page reloads to adapt to it.
 */
export function SelectPicker(props: {
    label: string | undefined;
    selectKey: string | undefined;
    options: PickerSelectOption[];
    className?: ClassValue;
}) {
    const { label, selectKey, options, className } = props;
    const language = useLanguage();
    const { activate } = useSelect();
    const slugs = options.map((option) => option.slug);
    const placeholder = tString(language, 'picker_placeholder');
    // Without a key, nothing chosen shows the first option, as a tab group shows its first tab.
    const resolved = useResolvedSlug(slugs, selectKey ? null : (slugs[0] ?? null));
    const claimed = useVisitorChoice(selectKey);
    const claimedOption = claimed ? options.find((option) => option.slug === claimed) : undefined;

    // The claim is what the content adapted to, so tabs and other pickers start from it.
    React.useEffect(() => {
        if (claimedOption) {
            activate(claimedOption.slug);
        }
    }, [claimedOption, activate]);

    const choose = (slug: string) => {
        activate(slug);
        if (selectKey && slug !== claimed) {
            window.location.assign(getVisitorSelectURL(window.location.href, selectKey, slug));
        }
    };

    return (
        <PickerFrame
            label={label}
            className={className}
            current={
                claimed === undefined ? (
                    // Until claims load, or on a site without adaptive content, the store's choice
                    // shows through the CSS so the label is right before hydration.
                    <span className={selectSetClassName(slugs)}>
                        {selectKey ? (
                            <span {...{ [SELECT_OPTION_ATTR]: '', [SELECT_DEFAULT_ATTR]: '' }}>
                                {placeholder}
                            </span>
                        ) : null}
                        {options.map((option, index) => (
                            <span
                                key={option.slug}
                                {...{
                                    [SELECT_OPTION_ATTR]: option.slug,
                                    ...(!selectKey && index === 0
                                        ? { [SELECT_DEFAULT_ATTR]: '' }
                                        : {}),
                                }}
                            >
                                {option.label}
                            </span>
                        ))}
                    </span>
                ) : (
                    (claimedOption?.label ?? placeholder)
                )
            }
        >
            {options.map((option) => {
                const active =
                    claimed === undefined ? option.slug === resolved : option === claimedOption;
                return (
                    <DropdownMenuItem
                        key={option.slug}
                        active={active}
                        onClick={() => choose(option.slug)}
                    >
                        {option.label}
                    </DropdownMenuItem>
                );
            })}
        </PickerFrame>
    );
}

function PickerFrame(props: {
    label: string | undefined;
    current: React.ReactNode;
    className?: ClassValue;
    children: React.ReactNode;
}) {
    const { label, current, className, children } = props;
    return (
        <div className={tcls('flex flex-wrap items-center gap-2', className)}>
            {label ? <span className="font-semibold text-tint-strong">{label}</span> : null}
            <DropdownMenu
                button={
                    <Button
                        variant="secondary"
                        size="small"
                        label={current}
                        trailing={<ToggleChevron />}
                    />
                }
            >
                {children}
            </DropdownMenu>
        </div>
    );
}

/**
 * The visitor's choice for `selectKey`, from their claims: `undefined` until they load or when the
 * site has no adaptive content, `null` when the visitor hasn't chosen.
 */
function useVisitorChoice(selectKey: string | undefined): string | null | undefined {
    const loadClaims = useAdaptiveVisitorAsync();
    const [choice, setChoice] = React.useState<string | null | undefined>(undefined);

    React.useEffect(() => {
        if (!selectKey) {
            return;
        }
        let cancelled = false;
        loadClaims().then((claims) => {
            if (cancelled || !claims) {
                return;
            }
            const value = claims.visitor.claims.unsigned?.[selectKey];
            setChoice(typeof value === 'string' ? value : null);
        });
        return () => {
            cancelled = true;
        };
    }, [selectKey, loadClaims]);

    return choice;
}
