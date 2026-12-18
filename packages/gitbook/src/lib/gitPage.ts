import type { ContentRefGitPage, Space } from '@gitbook/api';

/**
 * Parse a Git page ref in the format of stable Markdown refs: `/git-page/<path>#<anchor>`, each path
 * segment and the anchor percent-encoded.
 */
export function parseGitPageRef(src: string): ContentRefGitPage | null {
    const match = src.match(/^\/git-page\/([^#]+)(?:#(.+))?$/);
    if (!match?.[1]) {
        return null;
    }
    try {
        const path = match[1].split('/').map(decodeURIComponent).join('/');
        const anchor = match[2] ? decodeURIComponent(match[2]) : undefined;
        return { kind: 'git-page', path, ...(anchor ? { anchor } : {}) };
    } catch {
        return null;
    }
}

/** Format a Git page ref as a stable Markdown ref, the inverse of `parseGitPageRef`. */
export function formatGitPageRef(ref: ContentRefGitPage): string {
    const path = ref.path.split('/').map(encodeURIComponent).join('/');
    return `/git-page/${path}${ref.anchor ? `#${encodeURIComponent(ref.anchor)}` : ''}`;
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
    const directory = space.previousGitSync?.projectDirectory;
    return directory === undefined ? null : normalizeDirectory(directory);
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

/** Match an API revision's nested page tree, including directory README links. */
export function findPageByGitPath<T extends { id: string; git?: { path: string }; pages?: T[] }>(
    pages: readonly T[],
    filePath: string
): T | null {
    const paths = new Set([filePath, `${filePath.replace(/\/$/, '')}/README.md`]);
    const matches: T[] = [];
    const visit = (children: readonly T[]) => {
        for (const page of children) {
            if (page.git && paths.has(page.git.path)) {
                matches.push(page);
            }
            visit(page.pages ?? []);
        }
    };
    visit(pages);
    return matches.length === 1 ? (matches[0] ?? null) : null;
}

function normalizeDirectory(directory: string): string {
    return directory.replace(/^\.\//, '').replace(/^\/+|\/+$/g, '');
}
