'use client';

import dynamic from 'next/dynamic';
import * as React from 'react';

import { Icon, type IconName, IconStyle } from '@gitbook/icons';

import type { MCPConnectDialogProps } from './MCPConnectDialog';
import { Button } from '@/components/primitives';
import { tString, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

// Loaded on demand: every page shows the button, few readers open the dialog.
const MCPConnectDialog = dynamic(
    () => import('./MCPConnectDialog').then((mod) => mod.MCPConnectDialog),
    { ssr: false }
);

const MCP_TOOL_ICONS: IconName[] = ['claude', 'chatgpt', 'mcp'];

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
                size="large"
                // `size-auto!` overrides the fixed size the button gives its leading icon.
                icon={
                    <span aria-hidden className="size-auto! flex">
                        {MCP_TOOL_ICONS.map((icon) => (
                            <span
                                key={icon}
                                className="not-first:-ms-1.5 flex size-5 items-center justify-center border border-tint-subtle bg-tint-base straight-corners:rounded-none rounded-corners:rounded-md circular-corners:rounded-full"
                            >
                                <Icon
                                    icon={icon}
                                    iconStyle={IconStyle.Regular}
                                    className="size-3 fill-transparent stroke-current"
                                />
                            </span>
                        ))}
                    </span>
                }
                label={tString(language, 'connect_with_mcp')}
                trailing={<Icon icon="chevron-right" className="size-3 text-tint-subtle" />}
                className={tcls(
                    'items-center gap-2 border-tint-subtle bg-transparent text-sm font-semibold text-tint depth-subtle:shadow-none',
                    className
                )}
                onPointerEnter={preloadMCPConnectDialog}
                onFocus={preloadMCPConnectDialog}
                onClick={openDialog}
            />
            {dialog}
        </>
    );
}
