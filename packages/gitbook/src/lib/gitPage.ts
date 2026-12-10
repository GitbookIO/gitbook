import type { ContentRef, Space } from '@gitbook/api';

/**
 * A reference to a page of the site by the repository path of the Markdown file Git Sync
 * synchronizes it with.
 */
export function getGitPageRef(contentRef: ContentRef): { path: string; anchor?: string } | null {
    // @ts-expect-error -- `git-page` refs aren't in the pinned @gitbook/api yet; remove when bumping it.
    return contentRef.kind === 'git-page' ? contentRef : null;
}

/**
 * Parse a Git page ref in the format of stable Markdown refs: `/git-page/<path>#<anchor>`, each path
 * segment and the anchor percent-encoded.
 */
export function parseGitPageRef(src: string): ContentRef | null {
    const match = src.match(/^\/git-page\/([^#]+)(?:#(.+))?$/);
    if (!match?.[1]) {
        return null;
    }
    try {
        const path = match[1].split('/').map(decodeURIComponent).join('/');
        const anchor = match[2] ? decodeURIComponent(match[2]) : undefined;
        // @ts-expect-error -- `git-page` refs aren't in the pinned @gitbook/api yet; remove when bumping it.
        return { kind: 'git-page', path, ...(anchor ? { anchor } : {}) };
    } catch {
        return null;
    }
}

/**
 * The repository directory a space of the site synchronizes through the site's Git Sync, or last
 * did before it was disconnected: an empty string for the repository root. Null for a space
 * synchronized on its own, or whose directory isn't known.
 */
export function getGitSyncDirectory(
    space: Pick<Space, 'gitSync' | 'previousGitSync'>
): string | null {
    if (space.gitSync) {
        return space.gitSync.parentInstallationId
            ? normalizeDirectory(space.gitSync.installationProjectDirectory ?? '')
            : null;
    }
    // @ts-expect-error -- `projectDirectory` isn't in the pinned @gitbook/api yet; remove when bumping it.
    const directory: unknown = space.previousGitSync?.projectDirectory;
    return typeof directory === 'string' ? normalizeDirectory(directory) : null;
}

/**
 * The space whose directory owns a repository path: the one with the longest directory containing
 * it, a space at the repository root owning what no other one does. Null when no space owns the
 * path, or when distinct spaces have the same directory.
 */
export function findGitPageSpace<T extends { id: string; directory: string | null }>(
    path: string,
    spaces: readonly T[]
): T | null {
    let owners: T[] = [];
    for (const space of spaces) {
        const { directory } = space;
        if (
            directory === null ||
            !(directory === '' || path === directory || path.startsWith(`${directory}/`))
        ) {
            continue;
        }
        const ownerDirectory = owners[0]?.directory ?? null;
        if (ownerDirectory === null || directory.length > ownerDirectory.length) {
            owners = [space];
        } else if (directory.length === ownerDirectory.length) {
            owners.push(space);
        }
    }
    // A space placed several times in the site is listed once per placement.
    return new Set(owners.map((owner) => owner.id)).size === 1 ? (owners[0] ?? null) : null;
}

function normalizeDirectory(directory: string): string {
    return directory.replace(/^\.\//, '').replace(/^\/+|\/+$/g, '');
}
