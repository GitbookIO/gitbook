'use client';

import type React from 'react';

import { Icon } from '@gitbook/icons';

import { Tooltip } from '@/components/primitives';
import { tString, useLanguage } from '@/intl/client';
import type { AnnotationKind } from '@/lib/document';

export function AnnotationPopover(props: {
    children: React.ReactNode;
    body: React.ReactNode;
    kind: AnnotationKind;
}) {
    const { children, body, kind } = props;
    const language = useLanguage();
    const isNote = kind === 'note';

    return (
        <>
            {/* A note leaves its text as is: only the icon after it opens the note. */}
            {isNote ? children : null}
            <Tooltip
                label={body}
                pinOnClick
                popupProps={{
                    role: kind,
                }}
                className="bg-tint-base px-4 py-3 text-sm text-tint-strong shadow-lg shadow-tint-12/4 ring-1 ring-tint-subtle dark:shadow-tint-1"
                arrow={{ className: 'fill-tint-1' }}
            >
                {isNote ? (
                    <button
                        type="button"
                        data-annotation=""
                        aria-label={tString(language, 'annotation_button_label')}
                        className="ml-[0.3em] inline cursor-help align-[-0.125em] leading-none text-tint-subtle transition-colors hover:text-tint-strong focus-visible:text-tint-strong"
                    >
                        <Icon icon="circle-info" className="inline size-[0.85em]" />
                    </button>
                ) : (
                    <dfn
                        data-annotation=""
                        className="cursor-help not-italic underline decoration-dotted decoration-1 underline-offset-2"
                        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- we want to be able to focus the definition to open the tooltip
                        tabIndex={0}
                    >
                        {children}
                    </dfn>
                )}
            </Tooltip>
        </>
    );
}
