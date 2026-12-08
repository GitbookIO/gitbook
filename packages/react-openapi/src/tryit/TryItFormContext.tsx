'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import type { OpenAPIClientContext } from '../context';

export type TryItLocation = 'server' | 'path' | 'query' | 'header' | 'cookie' | 'body';

/** How fields write what the reader types; both must be stable. */
export interface TryItFormActions {
    setValue: (args: { location: TryItLocation; path: readonly string[]; value: unknown }) => void;
    setFiles: (args: { name: string; files: File[] }) => void;
}

interface TryItFormState extends TryItFormActions {
    context: OpenAPIClientContext;
    missing: ReadonlySet<string>;
    focus: { key: string; count: number } | null;
    open: Readonly<Record<string, boolean>>;
    variants: Readonly<Record<string, number>>;
    toggle: (args: { key: string; open: boolean }) => void;
    setVariant: (args: { key: string; index: number }) => void;
}

const FormContext = createContext<TryItFormState | null>(null);

/** The key of a field, as missing fields and focus requests name it. */
export function fieldId(args: { location: TryItLocation; path: readonly string[] }) {
    return `${args.location}:${args.path.join('.')}`;
}

export function TryItFormProvider(props: {
    context: OpenAPIClientContext;
    actions: TryItFormActions;
    missing: ReadonlySet<string>;
    /** Each new value opens the field's parents and focuses it. */
    focus: { key: string; count: number } | null;
    children: React.ReactNode;
}) {
    const { context, actions, missing, focus, children } = props;
    const [open, setOpen] = useState<Record<string, boolean>>({});
    const [variants, setVariants] = useState<Record<string, number>>({});

    useEffect(() => {
        if (!focus) {
            return;
        }
        const [location, path = ''] = focus.key.split(/:(.*)/);
        const parents = path.split('.').slice(0, -1);
        setOpen((current) => ({
            ...current,
            ...Object.fromEntries(
                parents.map((_, index) => [
                    `${location}:${parents.slice(0, index + 1).join('.')}`,
                    true,
                ])
            ),
        }));
    }, [focus]);

    const value = useMemo<TryItFormState>(
        () => ({
            ...actions,
            context,
            missing,
            focus,
            open,
            variants,
            toggle: ({ key, open }) => setOpen((current) => ({ ...current, [key]: open })),
            setVariant: ({ key, index }) =>
                setVariants((current) => ({ ...current, [key]: index })),
        }),
        [actions, context, missing, focus, open, variants]
    );
    return <FormContext.Provider value={value}>{children}</FormContext.Provider>;
}

export function useTryItFormContext() {
    const form = useContext(FormContext);
    if (!form) {
        throw new Error('Try it fields need a TryItFormProvider');
    }
    return form;
}
