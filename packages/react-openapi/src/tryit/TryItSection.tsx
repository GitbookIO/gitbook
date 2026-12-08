'use client';

import { useId } from 'react';

import type { OpenAPIClientContext } from '../context';
import { Section, SectionBody, SectionHeader, SectionHeaderContent } from '../StaticSection';

/** A section of the docs, opened and closed by the dialog so it can reveal a field. */
export function TryItSection(props: {
    id: string;
    title: React.ReactNode;
    status?: React.ReactNode;
    controls?: React.ReactNode;
    open: boolean;
    onToggle: () => void;
    context: OpenAPIClientContext;
    children: React.ReactNode;
}) {
    const { id, title, status, controls, open, onToggle, context, children } = props;
    const titleId = useId();
    const bodyId = useId();

    return (
        <Section id={id} className="openapi-tryit-section">
            <SectionHeader className="openapi-tryit-section" onClick={onToggle}>
                <SectionHeaderContent className="openapi-tryit-section">
                    <button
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
