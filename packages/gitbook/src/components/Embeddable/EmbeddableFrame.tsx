import React from 'react';

import type { GitBookEmbeddableConfiguration } from '@gitbook/embed';

import { CONTAINER_STYLE } from '../layout';
import { Button } from '../primitives';
import { type ClassValue, tcls } from '@/lib/tailwind';

export type EmbeddableFrameProps = React.ComponentProps<'div'> & {
    children: React.ReactNode;
    background?: GitBookEmbeddableConfiguration['background'];
};

/**
 * Presentation component to display an embeddable frame.
 * It is used for the AI chat window in the docs, but also when embedded in another website.
 */
export const EmbeddableFrame = React.forwardRef<HTMLDivElement, EmbeddableFrameProps>(
    (props, ref) => {
        const { children, background, ...divProps } = props;

        return (
            <div
                {...divProps}
                className={tcls(
                    'flex h-full grow overflow-hidden text-sm text-tint',
                    background !== 'plain' &&
                        'bg-radial-[circle_at_bottom] from-primary to-50% to-transparent',
                    divProps.className
                )}
                ref={ref}
            >
                {children}
            </div>
        );
    }
);

export function EmbeddableFrameMain(
    props: React.ComponentProps<'div'> & { className?: ClassValue }
) {
    const { children, className, ...rest } = props;

    return (
        <div className={tcls('flex flex-1 flex-col overflow-hidden', className)} {...rest}>
            {children}
        </div>
    );
}

export function EmbeddableFrameHeader(props: {
    children: React.ReactNode;
    className?: ClassValue;
}) {
    const { children, className } = props;

    return (
        <div
            className={tcls(
                'relative z-10 flex w-full not-hydrated:animate-blur-in-slow select-none items-center gap-2 py-2.5 text-tint-strong',
                CONTAINER_STYLE,
                className
            )}
        >
            {children}
        </div>
    );
}

export function EmbeddableFrameHeaderMain(props: { children: React.ReactNode }) {
    const { children } = props;

    return <div className="flex h-8 flex-1 flex-col justify-center">{children}</div>;
}

export function EmbeddableFrameBody(props: { children: React.ReactNode; className?: ClassValue }) {
    const { children, className } = props;

    return (
        <div
            className={tcls(
                'flex w-full flex-1 flex-col overflow-hidden',
                CONTAINER_STYLE,
                className
            )}
        >
            {children}
        </div>
    );
}

export function EmbeddableFrameTitle(props: { children: React.ReactNode }) {
    const { children } = props;

    return <div className="font-heading font-bold">{children}</div>;
}

export function EmbeddableFrameClose() {
    return <Button iconOnly icon="x" className="absolute right-1 top-1" />;
}

export function EmbeddableFrameSubtitle(props: { children: React.ReactNode; className?: string }) {
    const { children, className } = props;

    return (
        <div
            className={tcls(
                'origin-left text-tint text-xs leading-none transition-all duration-500',
                className
            )}
        >
            {children}
        </div>
    );
}

export function EmbeddableFrameSidebar(props: { children: React.ReactNode }) {
    const { children } = props;

    return (
        <div className="w-15 not-hydrated:animate-blur-in-slow transition-discrete flex shrink-0 origin-top flex-col gap-2 overflow-hidden border-r border-tint-solid/3 bg-tint-solid/1 p-2 transition-all duration-300 empty:hidden empty:w-0 empty:px-0 motion-reduce:transition-none">
            {children}
        </div>
    );
}

export function EmbeddableFrameButtons(props: { className?: string; children: React.ReactNode }) {
    const { children, className } = props;

    return <div className={tcls('flex gap-2', className)}>{children}</div>;
}
