import { build } from 'bun';
import { mkdir, rename, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SCALAR_RUNTIME_PATH } from '../src/components/DocumentView/OpenAPI/scalar-runtime-path';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outputDir = join(scriptDir, '../public/~gitbook/static/scalar');
const temporaryDir = join(outputDir, '.build');
const scalarPackage = createRequire(import.meta.url)('@scalar/api-client/package.json') as {
    version: string;
};

if (SCALAR_RUNTIME_PATH !== `scalar/scalar-api-client@${scalarPackage.version}.mjs`) {
    throw new Error('Update SCALAR_RUNTIME_PATH for the installed @scalar/api-client version');
}

await rm(outputDir, { force: true, recursive: true });
await mkdir(temporaryDir, { recursive: true });

const result = await build({
    entrypoints: [join(scriptDir, 'scalar-runtime.ts')],
    format: 'esm',
    minify: true,
    outdir: temporaryDir,
    define: {
        'process.env.NODE_ENV': '"production"',
        __VUE_OPTIONS_API__: 'true',
        __VUE_PROD_DEVTOOLS__: 'false',
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    },
    target: 'browser',
});

const [output] = result.outputs;
if (!result.success || !output || result.outputs.length !== 1) {
    throw new Error(`Unable to build Scalar runtime: ${result.logs.join('\n')}`);
}

const outputPath = join(outputDir, SCALAR_RUNTIME_PATH.replace('scalar/', ''));
await rename(output.path, outputPath);
await rm(temporaryDir, { force: true, recursive: true });
