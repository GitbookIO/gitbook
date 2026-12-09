export interface GitPageURLSpace {
    id: string;
    gitSync?: {
        url?: string;
        installationProjectDirectory?: string;
    };
    previousGitSync?: { url?: string };
}

export interface GitPageURLTarget {
    space: string;
    path: string;
    anchor?: string;
    /** Previous project URLs do not distinguish a slash-containing ref from the file path. */
    pathIncludesRef?: boolean;
    /**
     * Paths in the project directory of the space a URL matched by that directory can stand for,
     * as its ref can contain slashes. A page at one of them is the target.
     */
    candidatePaths?: string[];
}

/** Locate a candidate space; verify repository history before resolving its pages. */
export function findGitPageURLTarget(
    href: string,
    spaces: readonly GitPageURLSpace[]
): GitPageURLTarget | null {
    const url = parseURL(href);
    if (!url || url.search) {
        return null;
    }
    let anchor: string | undefined;
    try {
        anchor = decodeURIComponent(url.hash.slice(1)) || undefined;
    } catch {
        return null;
    }

    const matches = new Map<string, GitPageURLTarget & { root: string; tree?: string }>();
    for (const space of spaces) {
        const directory = space.gitSync?.installationProjectDirectory ?? '';
        let root = directory.replace(/^\.\//, '').replace(/^\/+|\/+$/g, '');
        let filePath: string | null;
        let treeKey: string | undefined;
        if (space.gitSync) {
            const tree = space.gitSync.url ? parseURL(space.gitSync.url) : null;
            if (!tree || (tree.host !== url.host && url.host !== `www.${tree.host}`)) {
                continue;
            }
            const prefix = tree.pathname.replace(/\/$/, '');
            const blobPrefix = prefix
                .replace('/-/tree/', '/-/blob/')
                .replace(/^(\/[^/]+\/[^/]+)\/tree\//, '$1/blob/');
            const matchedPrefix = [prefix, blobPrefix].find((candidate) =>
                url.pathname.startsWith(`${candidate}/`)
            );
            if (!matchedPrefix) {
                continue;
            }
            filePath = decodeGitPath(url.pathname.slice(matchedPrefix.length + 1));
            treeKey = `${tree.host}${prefix}`;
            if (!filePath || (root && filePath !== root && !filePath.startsWith(`${root}/`))) {
                continue;
            }
            root = `${prefix}/${root}`.replace(/\/$/, '');
        } else {
            const previous = space.previousGitSync?.url
                ? parseURL(space.previousGitSync.url)
                : null;
            filePath = previous ? findPreviousGitPath(url, previous) : null;
            if (!filePath || !previous) {
                continue;
            }
            root = previous.pathname.replace(/\/$/, '');
        }
        matches.set(space.id, {
            space: space.id,
            path: filePath,
            anchor,
            root,
            tree: treeKey,
            ...(!space.gitSync ? { pathIncludesRef: true } : {}),
        });
    }

    const candidates = [...matches.values()];
    if (candidates.length === 0) {
        return findGitPageURLTargetByDirectory(url, anchor, spaces);
    }
    if (
        new Set(candidates.flatMap((candidate) => (candidate.tree ? [candidate.tree] : []))).size >
        1
    ) {
        return null;
    }
    const longestRoot = Math.max(...candidates.map((candidate) => candidate.root.length));
    const owners = candidates.filter((candidate) => candidate.root.length === longestRoot);
    if (owners.length !== 1) {
        return null;
    }
    const owner = owners[0]!;
    return {
        space: owner.space,
        path: owner.path,
        anchor: owner.anchor,
        ...(owner.pathIncludesRef ? { pathIncludesRef: true } : {}),
    };
}

/** Match stored page paths after verifying the owning repository URL; callers must reject multiple pages. */
export function matchesGitPageURLTargetPath(target: GitPageURLTarget, filePath: string): boolean {
    return (target.candidatePaths ?? [target.path]).some((candidate) => {
        const paths = [candidate, `${candidate.replace(/\/$/, '')}/README.md`];
        return paths.some((path) =>
            target.pathIncludesRef ? path.endsWith(`/${filePath}`) : path === filePath
        );
    });
}

/** Whether a page URL belongs to a repository recorded by Git Sync, including commit URLs. */
export function isKnownGitPageURL(
    href: string,
    knownURLs: readonly (string | undefined)[]
): boolean {
    const repository = getGitRepositoryIdentity(href);
    return (
        repository !== null &&
        knownURLs.some((url) => url && getGitRepositoryIdentity(url) === repository)
    );
}

/** Match an API revision's nested page tree, including directory README links. */
export function findPageByGitPath<T extends { id: string; git?: { path: string }; pages?: T[] }>(
    pages: readonly T[],
    filePath: string
): T | null {
    const paths = [filePath, `${filePath.replace(/\/$/, '')}/README.md`];
    const matches: T[] = [];
    const visit = (children: readonly T[]) => {
        for (const page of children) {
            if (page.git && paths.includes(page.git.path)) {
                matches.push(page);
            }
            visit(page.pages ?? []);
        }
    };
    visit(pages);
    return matches.length === 1 ? matches[0]! : null;
}

/** Find the only page of an API revision's page tree at the path a target points to. */
export function findPageForGitPageURLTarget<
    T extends { id: string; git?: { path: string }; pages?: T[] },
>(pages: readonly T[], target: GitPageURLTarget): T | null {
    const matches: T[] = [];
    const visit = (children: readonly T[]) => {
        for (const page of children) {
            if (page.git && matchesGitPageURLTargetPath(target, page.git.path)) {
                matches.push(page);
            }
            visit(page.pages ?? []);
        }
    };
    visit(pages);
    return matches.length === 1 ? matches[0]! : null;
}

function parseURL(href: string): URL | null {
    try {
        const url = new URL(href);
        return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
            ? url
            : null;
    } catch {
        return null;
    }
}

function getGitRepositoryIdentity(href: string): string | null {
    const url = parseURL(href);
    if (!url) {
        return null;
    }
    const repository =
        url.pathname.match(/^(.+?)\/-\/(?:tree|blob|commit)\/.+$/)?.[1] ??
        url.pathname.match(/^(\/[^/]+\/[^/]+)\/(?:tree|blob|commit)\/.+$/)?.[1];
    return repository ? `${url.host.replace(/^www\./, '')}${repository}` : null;
}

function decodeGitPath(encoded: string): string | null {
    try {
        // Encoded separators make repository/ref boundaries ambiguous.
        if (/%2f|%5c/i.test(encoded)) {
            return null;
        }
        const decoded = decodeURIComponent(encoded);
        return decoded.includes('\\') ||
            decoded.split('/').some((part) => part === '.' || part === '..')
            ? null
            : decoded;
    } catch {
        return null;
    }
}

function findPreviousGitPath(url: URL, previous: URL): string | null {
    if (
        previous.search ||
        previous.hash ||
        !/\/(?:tree|blob)\/.+/.test(previous.pathname) ||
        (url.host !== previous.host && url.host !== `www.${previous.host}`)
    ) {
        return null;
    }
    const prefix = previous.pathname.replace(/\/$/, '');
    const blobPrefix = prefix
        .replace('/-/tree/', '/-/blob/')
        .replace(/^(\/[^/]+\/[^/]+)\/tree\//, '$1/blob/');
    if (
        ![prefix, blobPrefix].some(
            (candidate) => url.pathname === candidate || url.pathname.startsWith(`${candidate}/`)
        )
    ) {
        return null;
    }
    // Keep the ref until revision lookup: its slash boundary is not recorded separately.
    const suffix = url.pathname.match(/\/(?:tree|blob)\/(.+)$/)?.[1];
    return suffix ? decodeGitPath(suffix) : null;
}

/**
 * Match a tree or blob URL of any host, repository and ref by the project directory its path is
 * in. An import stores a link it cannot resolve as a URL of the space's repository, which must
 * keep resolving once the site syncs with another repository or provider. A space at the
 * repository root is left out, as it would claim the files of every repository.
 */
function findGitPageURLTargetByDirectory(
    url: URL,
    anchor: string | undefined,
    spaces: readonly GitPageURLSpace[]
): GitPageURLTarget | null {
    // GitLab: /group/subgroup/repo/-/tree/<ref>/<path>, GitHub: /owner/repo/tree/<ref>/<path>
    const refAndPath =
        url.pathname.match(/^\/.+?\/-\/(?:tree|blob)\/(.+)$/)?.[1] ??
        url.pathname.match(/^\/[^/]+\/[^/]+\/(?:tree|blob)\/(.+)$/)?.[1];
    if (!refAndPath) {
        return null;
    }

    const directories = spaces.flatMap((space) => {
        const directory = (space.gitSync?.installationProjectDirectory ?? '')
            .replace(/^\.\//, '')
            .replace(/^\/+|\/+$/g, '');
        return directory ? [{ space: space.id, directory }] : [];
    });

    // A ref can contain slashes, so the path may start after any of its segments: keep each one
    // in a project directory and let the page lookup pick the one a page has, as long as they
    // agree on the space.
    const segments = refAndPath.split('/');
    const owners = new Set<string>();
    const candidatePaths: string[] = [];
    for (let index = 1; index < segments.length; index++) {
        const filePath = decodeGitPath(segments.slice(index).join('/'))?.replace(/\/$/, '');
        const matches = filePath
            ? directories.filter(
                  ({ directory }) => filePath === directory || filePath.startsWith(`${directory}/`)
              )
            : [];
        const longest = Math.max(...matches.map(({ directory }) => directory.length));
        for (const { space, directory } of matches) {
            if (directory.length === longest) {
                owners.add(space);
            }
        }
        if (filePath && matches.length > 0) {
            candidatePaths.push(filePath);
        }
    }
    if (owners.size !== 1) {
        return null;
    }
    return { space: [...owners][0]!, path: candidatePaths[0]!, anchor, candidatePaths };
}
