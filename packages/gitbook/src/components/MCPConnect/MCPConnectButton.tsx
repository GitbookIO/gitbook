'use client';

import dynamic from 'next/dynamic';
import * as React from 'react';

import type { MCPConnectDialogProps } from './MCPConnectDialog';
import { Button } from '@/components/primitives';
import { tString, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

// Loaded on demand: every page shows the button, few readers open the dialog.
const MCPConnectDialog = dynamic(
    () => import('./MCPConnectDialog').then((mod) => mod.MCPConnectDialog),
    { ssr: false }
);

function preloadMCPConnectDialog() {
    void import('./MCPConnectDialog');
}

export function useMCPConnectDialog(
    props: (MCPConnectDialogProps & { finalFocus?: React.RefObject<HTMLElement | null> }) | null
) {
    // `null` until the first opening; the dialog then stays mounted so it can animate out.
    const [open, setOpen] = React.useState<boolean | null>(null);

    return {
        openDialog: () => setOpen(true),
        dialog:
            props && open !== null ? (
                <MCPConnectDialog {...props} open={open} onOpenChange={setOpen} />
            ) : null,
    };
}

export function MCPConnectButton(props: MCPConnectDialogProps & { className?: ClassValue }) {
    const { className, ...dialogProps } = props;
    const language = useLanguage();
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const { openDialog, dialog } = useMCPConnectDialog({ ...dialogProps, finalFocus: triggerRef });

    return (
        <>
            <Button
                ref={triggerRef}
                variant="secondary"
                size="medium"
                icon="mcp"
                label={tString(language, 'connect_with_mcp')}
                className={tcls('text-sm font-semibold', className)}
                onPointerEnter={preloadMCPConnectDialog}
                onFocus={preloadMCPConnectDialog}
                onClick={openDialog}
            />
            {dialog}
        </>
    );
}
