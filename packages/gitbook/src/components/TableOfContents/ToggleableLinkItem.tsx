'use client';
import { AnimatePresence, motion } from 'motion/react';
import React, { useRef } from 'react';

import { useCurrentPagePath } from '../hooks';
import { Button, Link, type LinkInsightsProps, type LinkProps, ToggleChevron } from '../primitives';

/**
 * Client component for a page document to toggle its children and be marked as active.
 */
export function ToggleableLinkItem(
    props: {
        href: string;
        pathnames: string[];
        /** Show the descendants even when the link is not active. */
        defaultExpanded?: boolean;
        children: React.ReactNode;
        descendants: React.ReactNode;
        icon?: React.ReactNode;
        tag?: React.ReactNode;
    } & LinkInsightsProps
) {
    const { href, children, descendants, pathnames, defaultExpanded, insights, icon, tag } = props;

    const currentPagePath = useCurrentPagePath();
    const isActive = pathnames.some((pathname) => pathname === currentPagePath);
    const defaultIsOpen =
        defaultExpanded ||
        isActive ||
        pathnames.some((pathname) => currentPagePath.startsWith(`${pathname}/`));
    const [isOpen, setIsOpen] = React.useState(defaultIsOpen);
    const hasBeenToggled = useRef(false);
    const linkId = React.useId();

    // Update the visibility of the children if one of the descendants becomes active.
    React.useEffect(() => {
        if (defaultIsOpen && !hasBeenToggled.current) {
            setIsOpen(defaultIsOpen);
        }
    }, [defaultIsOpen]);

    const handleToggle = (newState: boolean | ((prev: boolean) => boolean)) => {
        hasBeenToggled.current = true;
        if (typeof newState === 'function') {
            setIsOpen(newState);
        } else {
            setIsOpen(newState);
        }
    };

    if (!descendants) {
        return (
            <LinkItem href={href} insights={insights} isActive={isActive}>
                {icon}
                {tag ? (
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        {children}
                        {tag}
                    </div>
                ) : (
                    children
                )}
            </LinkItem>
        );
    }

    return (
        <DescendantsRenderer
            descendants={descendants}
            isOpen={isOpen}
            setIsOpen={handleToggle}
            labelledBy={linkId}
        >
            {({ descendants, toggler }) => (
                <>
                    <LinkItem
                        id={linkId}
                        href={href}
                        insights={insights}
                        isActive={isActive}
                        onActiveClick={() => handleToggle(!isOpen)}
                    >
                        {icon}
                        {tag ? (
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                                {children}
                                {tag}
                            </div>
                        ) : (
                            children
                        )}
                        {toggler}
                    </LinkItem>
                    {descendants}
                </>
            )}
        </DescendantsRenderer>
    );
}

function LinkItem(
    props: Pick<LinkProps, 'href' | 'insights' | 'children' | 'id'> & {
        isActive: boolean;
        onActiveClick?: () => void;
    }
) {
    const { id, isActive, href, insights, children, onActiveClick } = props;

    const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (isActive && onActiveClick) {
            event.preventDefault();
            onActiveClick();
        }
    };

    return (
        <Link
            id={id}
            data-active={isActive}
            href={href}
            insights={insights}
            aria-current={isActive ? 'page' : undefined}
            classNames={[
                'ToCLinkItemStyles',
                ...(isActive ? ['ToCLinkItemActiveStyles' as const] : []),
            ]}
            onClick={handleClick}
        >
            {children}
        </Link>
    );
}

function DescendantsRenderer(props: {
    descendants: React.ReactNode;
    isOpen: boolean;
    setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
    /** Id of the link the toggle belongs to, used as its accessible name. */
    labelledBy: string;
    children: (renderProps: {
        descendants: React.ReactNode;
        toggler: React.ReactNode;
    }) => React.ReactNode;
}) {
    const { descendants, isOpen, setIsOpen, labelledBy } = props;

    return props.children({
        toggler: (
            <Toggler
                isLinkActive={isOpen}
                isOpen={isOpen}
                labelledBy={labelledBy}
                onToggle={() => {
                    setIsOpen((prev) => !prev);
                }}
            />
        ),
        descendants: <Descendants isVisible={isOpen}>{descendants}</Descendants>,
    });
}

function Toggler(props: {
    isLinkActive: boolean;
    isOpen: boolean;
    labelledBy: string;
    onToggle: () => void;
}) {
    const { isOpen, labelledBy, onToggle } = props;
    return (
        <Button
            icon={
                <ToggleChevron open={isOpen} orientation="right-to-down" className="m-0! size-3!" />
            }
            onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onToggle();
            }}
            label={undefined}
            size="xsmall"
            iconOnly
            variant="blank"
            // Named after its page and focusable: the link only toggles on the current page, so
            // this is the only keyboard way to expand another page's children.
            aria-labelledby={labelledBy}
            aria-expanded={isOpen}
            // Cancels the Button's expanded highlight: an open chevron must look like a closed one.
            className="-my-0.5 -mr-1 ml-auto min-h-6 min-w-6 text-current hover:bg-tint-base aria-expanded:bg-transparent aria-expanded:text-current aria-expanded:hover:bg-tint-hover"
        />
    );
}

const show = {
    opacity: 1,
    height: 'auto',
};
const hide = {
    opacity: 0,
    height: 0,
};

function Descendants(props: { isVisible: boolean; children: React.ReactNode }) {
    const { isVisible, children } = props;
    return (
        // Render the initially open tree expanded on the server, so it doesn't grow in after hydration.
        <AnimatePresence initial={false}>
            {isVisible ? (
                <motion.div
                    initial={hide}
                    animate={show}
                    exit={hide}
                    className="flex flex-col overflow-hidden"
                >
                    {children}
                </motion.div>
            ) : null}
        </AnimatePresence>
    );
}
