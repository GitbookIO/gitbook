import { afterEach, describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { lstat, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { generateIcons, getIconKitPath } from './generate-icons';

const LOCAL_STYLES = ['brands', 'duotone', 'solid', 'regular', 'light', 'thin'];
const tempDirs: string[] = [];

async function createTempOutputDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'gitbook-generate-icons-'));
    tempDirs.push(dir);
    return dir;
}

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop();
        if (dir) {
            await rm(dir, { force: true, recursive: true });
        }
    }
});

describe('generateIcons', () => {
    it('copies custom icons and symlinks local Font Awesome styles safely for local builds', async () => {
        const outputDir = await createTempOutputDir();

        await Promise.all(
            Array.from({ length: 10 }, () =>
                generateIcons({ env: { GITBOOK_LOCAL_ICONS: 'true' }, outputDir })
            )
        );

        expect(existsSync(join(outputDir, 'svgs/custom-icons/gitbook.svg'))).toBe(true);
        expect((await lstat(join(outputDir, 'svgs/custom-icons'))).isSymbolicLink()).toBe(false);
        for (const style of LOCAL_STYLES) {
            expect((await lstat(join(outputDir, 'svgs', style))).isSymbolicLink()).toBe(true);
        }
        expect(existsSync(join(outputDir, 'svgs/regular/magnifying-glass.svg'))).toBe(true);
        expect(existsSync(join(outputDir, 'svgs/brands/github.svg'))).toBe(true);

        const localhostOutputDir = await createTempOutputDir();
        await generateIcons({
            env: { GITBOOK_URL: 'http://localhost:3001' },
            outputDir: localhostOutputDir,
        });
        expect((await lstat(join(localhostOutputDir, 'svgs/regular'))).isSymbolicLink()).toBe(true);
    });

    it('removes local Font Awesome symlinks for self-hosted, deployed, and CI builds without touching the source kit', async () => {
        const outputDir = await createTempOutputDir();
        const kitPath = getIconKitPath();

        const nonLocalEnvs: Record<string, string | undefined>[] = [
            {},
            { GITBOOK_URL: 'https://docs.example.com' },
            { GITBOOK_LOCAL_ICONS: 'true', GITBOOK_ICONS_URL: 'https://icons.example.com' },
            { GITBOOK_LOCAL_ICONS: 'true', CI: 'true' },
            { GITBOOK_LOCAL_ICONS: 'true', VERCEL: '1' },
            { GITBOOK_LOCAL_ICONS: 'true', GITBOOK_RUNTIME: 'cloudflare' },
            { GITBOOK_URL: 'http://localhost:8771', GITBOOK_RUNTIME: 'cloudflare' },
            { GITBOOK_LOCAL_ICONS: 'true', GITBOOK_RUNTIME: 'vercel' },
        ];

        for (const env of nonLocalEnvs) {
            await generateIcons({ env: { GITBOOK_LOCAL_ICONS: 'true' }, kitPath, outputDir });
            await generateIcons({ env, kitPath, outputDir });
            expect(existsSync(join(outputDir, 'svgs/custom-icons/gitbook.svg'))).toBe(true);
            for (const style of LOCAL_STYLES) {
                expect(existsSync(join(outputDir, 'svgs', style))).toBe(false);
            }
        }

        expect(existsSync(join(kitPath, 'svgs/regular/magnifying-glass.svg'))).toBe(true);
    });
});
