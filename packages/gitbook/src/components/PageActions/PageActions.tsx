'use client';

import assertNever from 'assert-never';
import QuickLRU from 'quick-lru';
import React from 'react';
import { createStore, useStore } from 'zustand';

import {
    type GitSyncState,
    SiteInsightsAskTrigger,
    SiteInsightsMarkdownSource,
} from '@gitbook/api';
import { Icon, type IconName, IconStyle } from '@gitbook/icons';

import { useAIChatController, useAIChatState } from '@/components/AI';
import type { Assistant } from '@/components/AI';
import { useTrackEvent } from '@/components/Insights';
import { Button } from '@/components/primitives/Button';
import { DropdownMenuItem, useDropdownMenuClose } from '@/components/primitives/DropdownMenu';
import { getURLForLLM } from '@/components/utils';
import { tString, useLanguage } from '@/intl/client';
import { getSiteMcpServerName } from '@/lib/mcp/naming';

type PageActionType = 'button' | 'dropdown-menu-item';

/**
 * Context about the current page, attached to the assistant as a reference when opened.
 */
export type PageActionAssistantContext = {
    id: string;
    title: string;
    path?: string;
    /** Site-relative href of the page, used to navigate back to it from the chip. */
    href?: string;
};

/**
 * Action to open the GitBook Assistant.
 */
export function ActionOpenAssistant(props: {
    assistant: Assistant;
    type: PageActionType;
    page?: PageActionAssistantContext;
}) {
    const { assistant, type, page } = props;
    const chat = useAIChatState();
    const chatController = useAIChatController();
    const trackEvent = useTrackEvent();
    const language = useLanguage();

    return (
        <PageActionWrapper
            type={type}
            icon={assistant.icon}
            label={assistant.label}
            shortLabel={tString(language, 'ask')}
            description={tString(
                language,
                'ai_chat_ask_about',
                assistant.label,
                tString(language, 'this_page')
            )}
            disabled={chat.responding}
            onClick={() => {
                trackEvent({ type: 'ask_trigger_click', trigger: SiteInsightsAskTrigger.Page });
                // Stage a reference to the current page so the assistant is informed about
                // the context the user is asking from. Only the sidebar GitBook Assistant
                // uses the chat reference system.
                if (page && assistant.mode === 'sidebar') {
                    chatController.addReference({
                        type: 'page',
                        id: page.id,
                        label: page.title,
                        path: page.path,
                        href: page.href,
                    });
                }
                assistant.open(undefined, SiteInsightsAskTrigger.Page);
            }}
        />
    );
}

type CopiedStore = {
    copied: boolean;
    loading: boolean;
    setLoading: (loading: boolean) => void;
    copy: (data: string, opts?: { onSuccess?: () => void }) => void;
};

const createCopiedStateStore = () => {
    let timeoutRef: ReturnType<typeof setTimeout> | null = null;
    return createStore<CopiedStore>()((set) => ({
        copied: false,
        loading: false,
        setLoading: (loading: boolean) => set({ loading }),
        copy: async (data, opts) => {
            const { onSuccess } = opts || {};

            if (timeoutRef) {
                clearTimeout(timeoutRef);
            }

            await navigator.clipboard.writeText(data);

            set({ copied: true });

            timeoutRef = setTimeout(() => {
                onSuccess?.();

                // Delay resetting the label past the dropdown's closing animation (`scaleOut`,
                // 200ms) so the "Copied" label doesn't flip back while still visible mid-fade.
                timeoutRef = setTimeout(() => {
                    set({ copied: false });
                    timeoutRef = null;
                }, 200);
            }, 1500);
        },
    }));
};

const copiedStores = new Map<string, ReturnType<typeof createCopiedStateStore>>();

const getOrCreateCopiedStoreByKey = (storeKey: string) => {
    const existing = copiedStores.get(storeKey);
    if (existing) return existing;
    const created = createCopiedStateStore();
    copiedStores.set(storeKey, created);
    return created;
};

function useCopiedStore(stateKey: string) {
    return useStore(getOrCreateCopiedStoreByKey(stateKey));
}

function getReaderMarkdownURL(markdownPageURL: string) {
    return `${markdownPageURL}?displayAgentInstructions=false&markdownSource=${SiteInsightsMarkdownSource.PageAction}`;
}

/**
 * Cache for the markdown version of the page.
 */
const markdownCache = new QuickLRU<string, string>({ maxSize: 10 });

/**
 * Action to copy the markdown version of the page to the clipboard.
 */
export function ActionCopyMarkdown(props: {
    markdownPageURL: string;
    type: PageActionType;
    isDefaultAction?: boolean;
}) {
    const { markdownPageURL, type, isDefaultAction } = props;
    const language = useLanguage();

    const closeDropdown = useDropdownMenuClose();

    const { copied, loading, setLoading, copy } = useCopiedStore('markdown');

    // Fetch the markdown from the page
    const fetchMarkdown = async () => {
        setLoading(true);

        const humanURL = getReaderMarkdownURL(markdownPageURL);
        const result = await fetch(humanURL).then((res) => res.text());
        markdownCache.set(markdownPageURL, result);

        setLoading(false);

        return result;
    };

    const onClick = async () => {
        copy(markdownCache.get(markdownPageURL) || (await fetchMarkdown()), {
            onSuccess: () => {
                // We close the dropdown menu if the action is a dropdown menu item and not the default action.
                if (type === 'dropdown-menu-item' && !isDefaultAction) {
                    closeDropdown();
                }
            },
        });
    };

    return (
        <PageActionWrapper
            type={type}
            icon={copied ? 'check' : 'copy'}
            label={copied ? tString(language, 'code_copied') : tString(language, 'copy_page')}
            shortLabel={copied ? tString(language, 'code_copied') : tString(language, 'code_copy')}
            description={tString(language, 'copy_page_markdown')}
            onClick={onClick}
            loading={loading}
            closeOnClick={false}
        />
    );
}

/**
 * Redirects to the markdown version of the page.
 */
export function ActionViewAsMarkdown(props: { markdownPageURL: string; type: PageActionType }) {
    const { markdownPageURL, type } = props;
    const language = useLanguage();

    return (
        <PageActionWrapper
            type={type}
            icon="markdown"
            label={tString(language, 'view_page_markdown')}
            description={tString(language, 'view_page_plaintext')}
            href={getReaderMarkdownURL(markdownPageURL)}
        />
    );
}

/**
 * Open the page in a LLM with a pre-filled prompt. Either ChatGPT or Claude.
 */
export function ActionOpenInLLM(props: {
    provider: 'chatgpt' | 'claude';
    url: string;
    type: PageActionType;
}) {
    const { provider, url, type } = props;
    const language = useLanguage();

    const providerLabel = provider === 'chatgpt' ? 'ChatGPT' : 'Claude';
    const prompt = tString(language, 'open_in_llms_pre_prompt', url);
    return (
        <PageActionWrapper
            type={type}
            icon={provider}
            label={tString(language, 'open_in', providerLabel)}
            shortLabel={providerLabel}
            description={tString(
                language,
                'ai_chat_ask_about',
                providerLabel,
                tString(language, 'this_page')
            )}
            href={getURLForLLM(provider, prompt)}
        />
    );
}

/**
 * Action to open the page in the associated Git repository.
 */
export function ActionOpenEditOnGit(props: {
    type: PageActionType;
    provider: GitSyncState['installationProvider'];
    url: string;
}) {
    const { type, provider, url } = props;
    const language = useLanguage();

    const providerName =
        provider === 'github' ? 'GitHub' : provider === 'gitlab' ? 'GitLab' : 'Git';

    return (
        <PageActionWrapper
            type={type}
            icon={provider === 'gitlab' ? 'gitlab' : 'github'}
            label={tString(language, 'edit_on_git', providerName)}
            shortLabel={tString(language, 'edit')}
            href={url}
        />
    );
}

/**
 * Action to copy the MCP URL to the clipboard.
 */
export function ActionCopyMCPURL(props: { mcpURL: string; type: PageActionType }) {
    const { mcpURL, type } = props;
    const language = useLanguage();

    return (
        <CopyToClipboard
            type={type}
            data={mcpURL}
            label={tString(language, 'connect_with_mcp')}
            description={tString(language, 'copy_mcp_url')}
            icon="mcp"
        />
    );
}

/**
 * Action to open the MCP server in a specific editor.
 */
export function ActionOpenMCP(props: {
    siteTitle: string;
    mcpURL: string;
    provider: 'vscode';
    type: PageActionType;
}) {
    const { siteTitle, provider, mcpURL, type } = props;
    const language = useLanguage();

    const providerInfo = React.useMemo<{ label: string; icon: IconName; url: string }>(() => {
        switch (provider) {
            case 'vscode': {
                const vscodeConfig = { name: getSiteMcpServerName(siteTitle), url: mcpURL };
                return {
                    label: 'VSCode',
                    icon: 'vscode',
                    url: `vscode:mcp/install?${encodeURIComponent(JSON.stringify(vscodeConfig))}`,
                };
            }
            default:
                assertNever(provider);
        }
    }, [provider, mcpURL, siteTitle]);

    return (
        <PageActionWrapper
            type={type}
            href={providerInfo.url}
            label={tString(language, 'connect_mcp_to', providerInfo.label)}
            description={tString(language, 'install_mcp_on', providerInfo.label)}
            icon={providerInfo.icon}
        />
    );
}

/**
 * Action to copy the MCP install command for a CLI-based provider.
 */
export function ActionCopyMCPCommand(props: {
    siteTitle: string;
    mcpURL: string;
    provider: 'claude-code' | 'codex';
    type: PageActionType;
}) {
    const { siteTitle, provider, mcpURL, type } = props;
    const language = useLanguage();

    const slug =
        getSiteMcpServerName(siteTitle)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'docs';

    const providerInfo = React.useMemo<{ label: string; icon: IconName; command: string }>(() => {
        switch (provider) {
            case 'claude-code':
                return {
                    label: 'Claude Code',
                    icon: 'claude',
                    command: `claude mcp add ${slug} --scope user --transport http ${mcpURL}`,
                };
            case 'codex':
                return {
                    label: 'Codex',
                    icon: 'chatgpt',
                    command: `codex mcp add ${slug} --url ${mcpURL}`,
                };
            default:
                assertNever(provider);
        }
    }, [provider, slug, mcpURL]);

    return (
        <CopyToClipboard
            type={type}
            data={providerInfo.command}
            label={tString(language, 'connect_mcp_to', providerInfo.label)}
            description={tString(language, 'copy_mcp_install_command', providerInfo.label)}
            icon={providerInfo.icon}
        />
    );
}

/**
 * Action to view the page as a PDF.
 */
export function ActionViewAsPDF(props: { url: string; type: PageActionType }) {
    const { url, type } = props;
    const language = useLanguage();

    return (
        <PageActionWrapper
            type={type}
            icon="file-pdf"
            label={tString(language, 'pdf_download')}
            href={url}
            target="_self"
        />
    );
}

/**
 * Action to view the page as an RSS feed.
 */
export function ActionViewAsRSS(props: { url: string; type: PageActionType }) {
    const { url, type } = props;
    const language = useLanguage();

    return (
        <PageActionWrapper
            type={type}
            icon="rss"
            label={tString(language, 'rss_feed')}
            description={tString(language, 'open_rss_feed')}
            href={url}
            target="_blank"
        />
    );
}

/**
 * Action to copy a string to the clipboard.
 */
export function CopyToClipboard(props: {
    type: PageActionType;
    data: string;
    label: string;
    description: string;
    icon: IconName;
}) {
    const { type, data, label, description, icon } = props;

    const closeDropdown = useDropdownMenuClose();

    const language = useLanguage();
    const labelKey = label.toLowerCase().replace(/\s+/g, '_');
    const { copied, copy } = useCopiedStore(labelKey);

    return (
        <PageActionWrapper
            type={type}
            icon={copied ? 'check' : icon}
            label={copied ? tString(language, 'code_copied') : label}
            description={description}
            onClick={() => {
                copy(data, {
                    onSuccess: () => {
                        if (type === 'dropdown-menu-item') {
                            closeDropdown();
                        }
                    },
                });
            }}
            closeOnClick={false}
        />
    );
}

/**
 * Wraps an action in a button (for the default action) or dropdown menu item.
 */
function PageActionWrapper(props: {
    type: PageActionType;
    icon: IconName | React.ReactNode;
    label: string;
    /**
     * The label to display in the button. If not provided, the `label` will be used.
     */
    shortLabel?: string;
    onClick?: (e: React.MouseEvent) => void;
    description?: string;
    href?: string;
    target?: React.HTMLAttributeAnchorTarget;
    disabled?: boolean;
    loading?: boolean;
    closeOnClick?: boolean;
}) {
    const {
        type,
        icon,
        label,
        shortLabel,
        onClick,
        href,
        target = '_blank',
        description,
        disabled,
        loading,
        closeOnClick,
    } = props;

    if (type === 'button') {
        return (
            <Button
                icon={
                    loading ? <Icon icon="spinner-third" className="size-4 animate-spin" /> : icon
                }
                size="xsmall"
                variant="secondary"
                label={label ?? shortLabel}
                aria-label={shortLabel}
                // `relative z-20` keeps the button above the breadcrumbs, whose container can sit on
                // top of it over a page cover. `disabled:bg-tint-base` preserves the background while
                // busy — the `secondary` variant would otherwise reset it via `disabled:bg-transparent`.
                className="relative z-20 bg-tint-base disabled:bg-tint-base"
                onClick={onClick}
                href={href}
                target={href ? target : undefined}
                disabled={disabled || loading}
            >
                {shortLabel}
            </Button>
        );
    }

    return (
        <DropdownMenuItem
            className="flex items-stretch gap-2.5 p-2"
            href={href}
            target={target}
            onClick={onClick}
            disabled={disabled || loading}
            closeOnClick={closeOnClick}
        >
            <div className="flex size-5 items-center justify-center text-tint">
                {loading ? (
                    <Icon icon="spinner-third" className="size-4 shrink-0 animate-spin" />
                ) : icon ? (
                    typeof icon === 'string' ? (
                        <Icon
                            icon={icon as IconName}
                            iconStyle={IconStyle.Regular}
                            className="size-4 shrink-0 fill-transparent stroke-current"
                        />
                    ) : (
                        icon
                    )
                ) : null}
            </div>

            <div className="flex flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-1 text-tint-strong">
                    <span className="truncate text-sm font-medium">{label}</span>
                    {href && target === '_blank' ? (
                        <Icon icon="arrow-up-right" className="size-3 shrink-0 text-tint-subtle" />
                    ) : null}
                </span>
                {description && <span className="text-xs text-tint">{description}</span>}
            </div>
        </DropdownMenuItem>
    );
}
