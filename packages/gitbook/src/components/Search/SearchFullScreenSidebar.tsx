'use client';

import React from 'react';

import { ToCLinkItemActiveStyles, ToCLinkItemStyles } from '../TableOfContents/styles';
import { type SearchScopeControlProps, useSearchScopeSelection } from './SearchScopeControl';
import { useSearchVariantFilter } from './useSearchVariantFilter';
import { tString, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

/**
 * The site's languages and the variants of the section searched, beside the full-screen search's
 * results on wide screens. Styled like the site's table of contents; nothing while there is none to
 * pick.
 */
export const SearchFullScreenSidebar = React.memo(function SearchFullScreenSidebar(props: {
    scope: SearchScopeControlProps;
    className?: ClassValue;
}) {
    const { scope, className } = props;
    const language = useLanguage();
    const selection = useSearchScopeSelection(scope);
    const variantFilter = useSearchVariantFilter(scope, selection);
    if (!variantFilter) {
        return null;
    }

    return (
        <div className={tcls('flex animate-fade-in flex-col gap-6', className)}>
            {variantFilter.languages.length > 0 ? (
                <SidebarGroup label={tString(language, 'search_filter_languages')}>
                    {variantFilter.languages.map(({ lang, label, disabled }) => (
                        <SidebarItem
                            key={lang}
                            label={label}
                            active={lang === variantFilter.language}
                            disabled={disabled}
                            onClick={() => variantFilter.pickLanguage(lang)}
                        />
                    ))}
                </SidebarGroup>
            ) : null}
            {variantFilter.variantsInLanguage.length > 0 ? (
                <SidebarGroup label={tString(language, 'search_filter_variants')}>
                    <SidebarItem
                        label={tString(language, 'search_scope_variant_all')}
                        active={variantFilter.variantId === null}
                        onClick={variantFilter.pickAllVariants}
                    />
                    {variantFilter.variantsInLanguage.map((variant) => (
                        <SidebarItem
                            key={variant.id}
                            label={variant.title}
                            active={variant.id === variantFilter.variantId}
                            onClick={() => variantFilter.pickVariant(variant.id)}
                        />
                    ))}
                </SidebarGroup>
            ) : null}
        </div>
    );
});

function SidebarGroup(props: React.PropsWithChildren<{ label: string }>) {
    const { label, children } = props;
    const labelId = React.useId();

    return (
        <div role="group" aria-labelledby={labelId} className="flex flex-col gap-y-0.5">
            <div
                id={labelId}
                className="px-3 pb-1 font-heading text-xs font-semibold uppercase tracking-wide text-tint-subtle"
            >
                {label}
            </div>
            {children}
        </div>
    );
}

function SidebarItem(props: {
    label: string;
    active: boolean;
    disabled?: boolean;
    onClick: () => void;
}) {
    const { label, active, disabled = false, onClick } = props;

    return (
        <button
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={onClick}
            className={tcls(
                ToCLinkItemStyles,
                'w-full text-left',
                active ? ToCLinkItemActiveStyles : null,
                disabled ? 'pointer-events-none opacity-6' : null
            )}
        >
            <span className="min-w-0 flex-1">{label}</span>
        </button>
    );
}
