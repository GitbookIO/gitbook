'use client';

import { Dialog } from '@base-ui/react/dialog';
import * as React from 'react';

import { Icon, type IconName, IconStyle } from '@gitbook/icons';

import { useCopyToClipboard } from '@/components/hooks';
import {
    Button,
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
    Link,
} from '@/components/primitives';
import { tString, useLanguage } from '@/intl/client';
import {
    getCursorMcpInstallURL,
    getMcpCLICommand,
    getVSCodeMcpInstallURL,
    MCP_CLI_CLIENTS,
    type McpCLIClient,
} from '@/lib/mcp/install';

export type MCPConnectDialogProps = {
    mcpURL: string;
    siteTitle: string;
    llmsTxtURL: string;
    llmsFullTxtURL: string;
};

export function MCPConnectDialog(
    props: MCPConnectDialogProps & {
        open: boolean;
        onOpenChange: (open: boolean) => void;
        finalFocus?: React.RefObject<HTMLElement | null>;
    }
) {
    const { mcpURL, siteTitle, llmsTxtURL, llmsFullTxtURL, open, onOpenChange, finalFocus } = props;
    const language = useLanguage();
    const popupRef = React.useRef<HTMLDivElement>(null);
    const oneClickInstall = tString(language, 'mcp_one_click_install');

    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Backdrop className="data-closed:animate-fade-out data-open:animate-fade-in fixed inset-0 z-50 bg-tint-base/3 backdrop-blur-md dark:bg-tint-base/6" />
                <Dialog.Popup
                    ref={popupRef}
                    // Focusing the close button first would pop its tooltip on open.
                    initialFocus={popupRef}
                    finalFocus={finalFocus}
                    className="outline-hidden data-closed:animate-scale-out data-open:animate-scale-in fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden border border-tint-subtle bg-tint-base shadow-2xl rounded-corners:rounded-2xl circular-corners:rounded-3xl"
                >
                    <div className="flex items-start gap-3 border-b border-tint-subtle p-5">
                        <div className="flex size-9 shrink-0 items-center justify-center bg-tint text-tint-strong rounded-corners:rounded-lg circular-corners:rounded-full">
                            <Icon icon="mcp" className="size-4" />
                        </div>
                        <div className="flex flex-1 flex-col gap-1">
                            <Dialog.Title className="text-base font-semibold text-tint-strong">
                                {tString(language, 'connect_with_mcp')}
                            </Dialog.Title>
                            <Dialog.Description className="text-sm text-tint">
                                {tString(language, 'mcp_connect_description')}
                            </Dialog.Description>
                        </div>
                        <Button
                            variant="blank"
                            size="small"
                            iconOnly
                            icon="close"
                            label={tString(language, 'close')}
                            className="-mr-1 -mt-1 shrink-0"
                            onClick={() => onOpenChange(false)}
                        />
                    </div>
                    <div className="flex flex-col gap-6 overflow-y-auto p-5">
                        <ul className="flex flex-col divide-y divide-tint-subtle overflow-hidden border border-tint-subtle bg-tint-subtle rounded-corners:rounded-xl circular-corners:rounded-2xl">
                            {(Object.keys(MCP_CLI_CLIENTS) as McpCLIClient[]).map((client) => (
                                <MCPCommandRow
                                    key={client}
                                    icon={MCP_CLI_CLIENTS[client].icon}
                                    label={MCP_CLI_CLIENTS[client].label}
                                    description={tString(language, 'mcp_command_line')}
                                    command={getMcpCLICommand({ client, siteTitle, mcpURL })}
                                />
                            ))}
                            <MCPClientRow
                                icon="vscode"
                                label="VS Code"
                                description={oneClickInstall}
                            >
                                <MCPConnectLink
                                    client="VS Code"
                                    href={getVSCodeMcpInstallURL({ siteTitle, mcpURL })}
                                />
                            </MCPClientRow>
                            <MCPClientRow
                                icon="cursor"
                                label="Cursor"
                                description={oneClickInstall}
                            >
                                <MCPConnectLink
                                    client="Cursor"
                                    href={getCursorMcpInstallURL({ siteTitle, mcpURL })}
                                />
                            </MCPClientRow>
                        </ul>
                        <section className="flex flex-col gap-2">
                            <h3 className="text-sm font-medium text-tint">
                                {tString(language, 'mcp_server_url')}
                            </h3>
                            <div className="flex items-center gap-3 border border-tint-subtle bg-tint-subtle py-2 pl-4 pr-2 rounded-corners:rounded-xl circular-corners:rounded-2xl">
                                <span
                                    aria-hidden
                                    className="size-2 shrink-0 rounded-full bg-success-solid"
                                />
                                <code className="min-w-0 flex-1 truncate font-mono text-sm text-tint-strong">
                                    {mcpURL}
                                </code>
                                <MCPCopyButton value={mcpURL} />
                            </div>
                        </section>
                    </div>
                    <div className="flex items-center gap-4 border-t border-tint-subtle px-5 py-3.5 text-sm text-tint">
                        <span className="flex-1 font-medium">
                            {tString(language, 'mcp_machine_readable_files')}
                        </span>
                        <MCPFileLink href={llmsTxtURL} label="/llms.txt" />
                        <MCPFileLink href={llmsFullTxtURL} label="/llms-full.txt" />
                    </div>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

type MCPClientInfo = { icon: IconName; label: string; description: string };

function MCPClientLabel(props: MCPClientInfo) {
    const { icon, label, description } = props;
    return (
        <>
            <Icon
                icon={icon}
                iconStyle={IconStyle.Regular}
                className="size-5 shrink-0 fill-transparent stroke-current text-tint-strong"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
                <span className="text-sm font-medium text-tint-strong">{label}</span>
                <span className="text-xs text-tint">{description}</span>
            </span>
        </>
    );
}

function MCPClientRow(props: MCPClientInfo & { children: React.ReactNode }) {
    const { children, ...info } = props;
    return (
        <li className="flex items-center gap-3 px-4 py-3">
            <MCPClientLabel {...info} />
            {children}
        </li>
    );
}

function MCPCommandRow(props: MCPClientInfo & { command: string }) {
    const { command, ...info } = props;
    return (
        <li>
            <Collapsible>
                <div className="flex items-center gap-3 pr-4 transition-colors hover:bg-tint-hover motion-reduce:transition-none">
                    <CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4">
                        <MCPClientLabel {...info} />
                    </CollapsibleTrigger>
                    <MCPCopyButton value={command} />
                </div>
                <CollapsibleContent className="px-4 py-3">
                    <code className="block overflow-x-auto whitespace-nowrap border border-tint-subtle bg-tint-base px-3 py-2 font-mono text-xs text-tint-strong rounded-corners:rounded-lg circular-corners:rounded-xl">
                        {command}
                    </code>
                </CollapsibleContent>
            </Collapsible>
        </li>
    );
}

function MCPConnectLink(props: { client: string; href: string }) {
    const { client, href } = props;
    const language = useLanguage();
    return (
        <Button
            variant="secondary"
            size="xsmall"
            icon="arrow-up-right"
            label={tString(language, 'connect')}
            aria-label={tString(language, 'connect_mcp_to', client)}
            href={href}
            target="_blank"
            className="shrink-0"
        />
    );
}

function MCPFileLink(props: { href: string; label: string }) {
    const { href, label } = props;
    return (
        <Link
            href={href}
            target="_blank"
            prefetch={false}
            className="inline-flex items-center gap-1 font-mono text-xs hover:text-tint-strong"
        >
            {label}
            <Icon icon="arrow-up-right" className="size-2.5 text-tint-subtle" />
        </Link>
    );
}

function MCPCopyButton(props: { value: string }) {
    const { value } = props;
    const language = useLanguage();
    const { copied, copy } = useCopyToClipboard();

    return (
        <>
            <Button
                variant="secondary"
                size="xsmall"
                icon={copied ? 'check' : 'copy'}
                label={tString(language, copied ? 'code_copied' : 'code_copy')}
                className="shrink-0"
                onClick={() => copy(value)}
            />
            {/* A label swap on the focused button isn't announced, the live region is. */}
            <output className="sr-only">{copied ? tString(language, 'code_copied') : null}</output>
        </>
    );
}
