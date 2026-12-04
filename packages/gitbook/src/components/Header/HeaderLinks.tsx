import type React from 'react';

import { type ClassValue, tcls } from '@/lib/tailwind';

interface HeaderLinksProps {
    children: React.ReactNode;
    style?: ClassValue;
}

export async function HeaderLinks({ children, style }: HeaderLinksProps) {
    return (
        <nav
            className={tcls(
                'header-links',
                '@4xl:[&>:is(.button,.header-link-dropdown:has(>.button))+.button]:-ml-2 @4xl:[&>:is(.button,.header-link-dropdown:has(>.button))+.header-link-dropdown>.button]:-ml-2 z-20 ml-auto flex min-w-9 shrink grow @7xl:grow-0 items-center justify-end @4xl:gap-x-6 gap-x-4',
                style
            )}
        >
            {children}
        </nav>
    );
}
