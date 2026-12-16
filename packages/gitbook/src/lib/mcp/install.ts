import type { IconName } from '@gitbook/icons';

import { getSiteMcpServerName } from './naming';

export type McpCLIClient = 'claude-code' | 'codex';

export const MCP_CLI_CLIENTS: Record<McpCLIClient, { label: string; icon: IconName }> = {
    'claude-code': { label: 'Claude Code', icon: 'claude' },
    codex: { label: 'Codex', icon: 'chatgpt' },
};

function getSiteMcpServerSlug(siteTitle: string): string {
    return (
        getSiteMcpServerName(siteTitle)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'docs'
    );
}

export function getMcpCLICommand({
    client,
    siteTitle,
    mcpURL,
}: {
    client: McpCLIClient;
    siteTitle: string;
    mcpURL: string;
}): string {
    const slug = getSiteMcpServerSlug(siteTitle);
    switch (client) {
        case 'claude-code':
            return `claude mcp add ${slug} --scope user --transport http ${mcpURL}`;
        case 'codex':
            return `codex mcp add ${slug} --url ${mcpURL}`;
    }
}

export function getVSCodeMcpInstallURL({
    siteTitle,
    mcpURL,
}: {
    siteTitle: string;
    mcpURL: string;
}): string {
    const config = { name: getSiteMcpServerName(siteTitle), url: mcpURL };
    return `vscode:mcp/install?${encodeURIComponent(JSON.stringify(config))}`;
}

export function getCursorMcpInstallURL({
    siteTitle,
    mcpURL,
}: {
    siteTitle: string;
    mcpURL: string;
}): string {
    const params = new URLSearchParams({
        name: getSiteMcpServerSlug(siteTitle),
        // btoa only takes Latin-1, so encode the config as UTF-8 bytes first.
        config: btoa(
            String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ url: mcpURL })))
        ),
    });
    return `cursor://anysphere.cursor-deeplink/mcp/install?${params.toString()}`;
}
