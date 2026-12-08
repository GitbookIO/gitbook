'use client';

import { createContext, useContext } from 'react';

/** Where popups render. A modal dialog must hold them, or they open behind it. */
export const OpenAPIPortalContainer = createContext<HTMLElement | null>(null);

export function useOpenAPIPortalContainer() {
    return useContext(OpenAPIPortalContainer) ?? undefined;
}
