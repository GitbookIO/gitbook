'use client';

import * as React from 'react';

import { type ContentRef, SiteInsightsLinkPosition } from '@gitbook/api';

import type { PickerSelectOption } from './resolveOptions';
import { useAdaptiveVisitorAsync } from '@/components/Adaptive';
import {
    Button,
    DropdownMenu,
    DropdownMenuItem,
    DropdownMenuSeparator,
    ToggleChevron,
} from '@/components/primitives';
import { useResolvedSlug } from '@/components/Select';
import { tString, useLanguage } from '@/intl/client';
import {
    SELECT_DEFAULT_ATTR,
    SELECT_OPTION_ATTR,
    selectSetClassName,
    selectStore,
} from '@/lib/select';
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
 * A picker selecting a slug, so every tab, filter and picker offering it follows. With a
 * `selectKey`, the choice is also saved as the visitor's `selectKey` claim: choosing in the picker
 * reloads the page to adapt to it, and a change made elsewhere is saved in the background.
 */
export function SelectPicker(props: {
    label: string | undefined;
    selectKey: string | undefined;
    options: PickerSelectOption[];
    className?: ClassValue;
}) {
    const { label, selectKey, options, className } = props;
    const language = useLanguage();
    const slugs = options.map((option) => option.slug);
    const slugsKey = slugs.join(',');
    const resolved = useResolvedSlug(slugs);
    const claimed = useVisitorChoice(selectKey);
    // The slug the visitor's saved choice holds, so only a real change is saved.
    const saved = React.useRef<string | null>(null);

    React.useEffect(() => {
        if (!selectKey || claimed === undefined) {
            return;
        }
        const candidates = slugsKey.split(',');
        const claimedSlug = claimed && candidates.includes(claimed) ? claimed : null;
        saved.current = claimedSlug;
        // The claim is what the content adapted to, so tabs and other pickers start from it.
        if (claimedSlug) {
            selectStore.selectInGroup(candidates, claimedSlug);
        }
        // A choice changed elsewhere, such as a cleared filter, is saved too, so it lasts.
        return selectStore.subscribe(() => {
            const live = selectStore.resolveActiveSlug(candidates);
            if (live !== saved.current) {
                saved.current = live;
                saveVisitorChoice(selectKey, live ?? '');
            }
        });
    }, [selectKey, claimed, slugsKey]);

    const choose = (slug: string | null) => {
        // Saved below, so the store change mustn't save it again.
        const previous = saved.current;
        saved.current = slug;
        selectStore.selectInGroup(slugs, slug);
        if (!selectKey) {
            return;
        }
        if (slug !== claimed) {
            // Reloading saves it and adapts the content.
            window.location.assign(
                getVisitorSelectURL(window.location.href, selectKey, slug ?? '')
            );
        } else if (slug !== previous) {
            // Back to what the content adapted to, after a change elsewhere saved another choice.
            saveVisitorChoice(selectKey, slug ?? '');
        }
    };

    return (
        <PickerFrame
            label={label}
            className={className}
            current={
                // The store's choice shows through the CSS, so the label is right before hydration.
                <span className={selectSetClassName(slugs)}>
                    <span {...{ [SELECT_OPTION_ATTR]: '', [SELECT_DEFAULT_ATTR]: '' }}>
                        {tString(language, 'picker_placeholder')}
                    </span>
                    {options.map((option) => (
                        <span key={option.slug} {...{ [SELECT_OPTION_ATTR]: option.slug }}>
                            {option.label}
                        </span>
                    ))}
                </span>
            }
        >
            {options.map((option) => (
                <DropdownMenuItem
                    key={option.slug}
                    active={option.slug === resolved}
                    onClick={() => choose(option.slug)}
                >
                    {option.label}
                </DropdownMenuItem>
            ))}
            {resolved ? (
                <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => choose(null)}>
                        {tString(language, 'table_clear_selection')}
                    </DropdownMenuItem>
                </>
            ) : null}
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
        <div className={tcls('flex flex-col items-start gap-1', className)}>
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

/**
 * Save the visitor's choice for `key` without leaving the page: the middleware saves the param in
 * the visitor's cookie as it redirects, and the redirect itself isn't followed. An empty slug clears
 * the choice.
 */
function saveVisitorChoice(key: string, slug: string) {
    fetch(getVisitorSelectURL(window.location.href, key, slug), {
        redirect: 'manual',
        cache: 'no-store',
    }).catch(() => {});
}
