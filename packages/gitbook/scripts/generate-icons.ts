import { existsSync } from 'node:fs';
import { cp, lstat, mkdir, readlink, rename, rm, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOCAL_ICON_STYLES = ['brands', 'duotone', 'solid', 'regular', 'light', 'thin'] as const;

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultOutputDir = join(scriptDir, '../public/~gitbook/static/icons');

/**
 * Decide whether local Font Awesome styles should be linked into public static assets.
 * Only local development and localhost builds link them; self-hosted builds, deployed runtimes,
 * and CI stay on custom-icons unless GITBOOK_ICONS_URL is configured.
 */
export function shouldLinkLocalIconStyles(
    env: Record<string, string | undefined> = process.env
): boolean {
    if (env.GITBOOK_ICONS_URL?.trim()) {
        return false;
    }
    if (isTruthyEnv(env.CI) || isTruthyEnv(env.VERCEL)) {
        return false;
    }
    if (env.GITBOOK_RUNTIME === 'cloudflare' || env.GITBOOK_RUNTIME === 'vercel') {
        return false;
    }
    if (isTruthyEnv(env.GITBOOK_LOCAL_ICONS)) {
        return true;
    }
    return isLocalhostUrl(env.GITBOOK_URL);
}

/**
 * Resolve the installed Font Awesome kit directory from @gitbook/icons.
 */
export function getIconKitPath(): string {
    const require = createRequire(import.meta.url);
    const iconsRequire = createRequire(require.resolve('@gitbook/icons/package.json'));
    const fontawesomePackagePath = iconsRequire.resolve('@gitbook/fontawesome-pro/package.json');
    return resolve(dirname(fontawesomePackagePath), 'icons');
}

/**
 * Prepare icon assets in public/~gitbook/static/icons.
 * Always copies custom-icons and symlinks Font Awesome styles only for local runs without GITBOOK_ICONS_URL.
 */
export async function generateIcons(options?: {
    env?: Record<string, string | undefined>;
    kitPath?: string;
    outputDir?: string;
}): Promise<void> {
    const env = options?.env ?? process.env;
    const kitPath = options?.kitPath ?? getIconKitPath();
    const outputDir = options?.outputDir ?? defaultOutputDir;
    const svgsOutputDir = join(outputDir, 'svgs');
    const spritesOutputDir = join(outputDir, 'sprites');

    await mkdir(svgsOutputDir, { recursive: true });

    const customIconsSource = join(kitPath, 'svgs', 'custom-icons');
    const customIconsTarget = join(svgsOutputDir, 'custom-icons');
    if (existsSync(customIconsSource)) {
        if (await isSymbolicLink(customIconsTarget)) {
            await rm(customIconsTarget, { force: true });
        }
        await cp(customIconsSource, customIconsTarget, { force: true, recursive: true });
    }

    const customIconsSpriteSource = join(kitPath, 'sprites', 'custom-icons.svg');
    if (existsSync(customIconsSpriteSource)) {
        await mkdir(spritesOutputDir, { recursive: true });
        await cp(customIconsSpriteSource, join(spritesOutputDir, 'custom-icons.svg'), {
            force: true,
        });
    }

    const linkLocalStyles = shouldLinkLocalIconStyles(env);

    let symlinkType: 'dir' | 'junction' = 'dir';
    if (process.platform === 'win32') {
        symlinkType = 'junction';
    }

    for (const style of LOCAL_ICON_STYLES) {
        const targetPath = join(svgsOutputDir, style);
        const sourcePath = join(kitPath, 'svgs', style);

        if (!linkLocalStyles || !existsSync(sourcePath)) {
            await rm(targetPath, { force: true, recursive: true });
            await rm(join(spritesOutputDir, `${style}.svg`), { force: true });
            continue;
        }

        await ensureSymlink(sourcePath, targetPath, symlinkType);
    }
}

async function ensureSymlink(
    sourcePath: string,
    targetPath: string,
    symlinkType: 'dir' | 'junction'
): Promise<void> {
    if (await isMatchingSymlink(targetPath, sourcePath)) {
        return;
    }

    const tempPath = `${targetPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    await symlink(sourcePath, tempPath, symlinkType);
    try {
        await rename(tempPath, targetPath);
    } catch (error) {
        if (isErrorCode(error, 'EISDIR') || isErrorCode(error, 'ENOTEMPTY')) {
            try {
                await rm(targetPath, { force: true, recursive: true });
                await rename(tempPath, targetPath);
                return;
            } catch (retryError) {
                await rm(tempPath, { force: true });
                throw retryError;
            }
        }
        await rm(tempPath, { force: true });
        if (await isMatchingSymlink(targetPath, sourcePath)) {
            return;
        }
        throw error;
    }
}

function isTruthyEnv(value: string | undefined): boolean {
    if (!value) {
        return false;
    }
    const normalized = value.trim().toLowerCase();
    return normalized !== '' && normalized !== 'false' && normalized !== '0';
}

function isLocalhostUrl(value: string | undefined): boolean {
    if (!value) {
        return false;
    }
    try {
        const { hostname } = new URL(value);
        return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
    } catch {
        return false;
    }
}

function isErrorCode(error: unknown, code: string): boolean {
    return error instanceof Error && 'code' in error && error.code === code;
}

async function isSymbolicLink(targetPath: string): Promise<boolean> {
    try {
        return (await lstat(targetPath)).isSymbolicLink();
    } catch {
        return false;
    }
}

async function isMatchingSymlink(linkPath: string, expectedTarget: string): Promise<boolean> {
    try {
        const stats = await lstat(linkPath);
        if (!stats.isSymbolicLink()) {
            return false;
        }
        const currentTarget = await readlink(linkPath);
        return resolve(dirname(linkPath), currentTarget) === resolve(expectedTarget);
    } catch {
        return false;
    }
}

if (import.meta.main) {
    await generateIcons();
}
