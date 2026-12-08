'use client';

import { useEffect, useId, useRef } from 'react';

import type { OpenAPIClientContext } from '../context';
import { Section, SectionBody, SectionHeader, SectionHeaderContent } from '../StaticSection';

/** What the dialog decides for each section. */
export interface TryItSectionState {
    open: boolean;
    onToggle: () => void;
    /** Each new value scrolls the section into view and moves the focus to it. */
    revealKey?: number;
    context: OpenAPIClientContext;
}

/** A section of the docs, opened and closed by the dialog. */
export function TryItSection(
    props: TryItSectionState & {
        title: React.ReactNode;
        status?: React.ReactNode;
        controls?: React.ReactNode;
        children: React.ReactNode;
    }
) {
    const { title, status, controls, open, onToggle, revealKey, context, children } = props;
    const titleId = useId();
    const bodyId = useId();
    const toggleRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (revealKey) {
            toggleRef.current?.scrollIntoView({ block: 'start' });
            toggleRef.current?.focus({ preventScroll: true });
        }
    }, [revealKey]);

    return (
        <Section className="openapi-tryit-section">
            <SectionHeader className="openapi-tryit-section" onClick={onToggle}>
                <SectionHeaderContent className="openapi-tryit-section">
                    <button
                        ref={toggleRef}
                        type="button"
                        className="openapi-section-toggle"
                        aria-expanded={open}
                        aria-controls={bodyId}
                        aria-labelledby={titleId}
                    >
                        {context.icons.chevronRight}
                    </button>
                    <span id={titleId}>{title}</span>
                    {status ? <span className="openapi-tryit-section-status">{status}</span> : null}
                </SectionHeaderContent>
                {controls ? (
                    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                    <div
                        className="openapi-section-header-controls"
                        onClick={(event) => event.stopPropagation()}
                    >
                        {controls}
                    </div>
                ) : null}
            </SectionHeader>
            {open ? (
                <SectionBody id={bodyId} className="openapi-tryit-section">
                    {children}
                </SectionBody>
            ) : null}
        </Section>
    );
}
