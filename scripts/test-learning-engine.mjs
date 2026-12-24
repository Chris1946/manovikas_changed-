#!/usr/bin/env node
/**
 * Runs the adaptive learning engine unit tests with Node's built-in test
 * runner. TypeScript is bundled on the fly with esbuild (already available
 * through Vite), so no extra test dependency is required.
 *
 * Every `src/learning-engine/__tests__/**\/*.test.ts` file is run.
 * Run with:  npm run test:engine
 */
import { build } from 'esbuild';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testsDir = path.join(root, 'src/learning-engine/__tests__');
const testFiles = (await readdir(testsDir))
  .filter((name) => name.endsWith('.test.ts'))
  .sort();

if (testFiles.length === 0) {
  console.error('No learning-engine test files found.');
  process.exit(1);
}

// Keep the temp output inside the project so Node can resolve the external
// `sql.js` package used by the persistence tests from `node_modules`.
const tempRoot = path.join(root, 'node_modules', '.cache');
await mkdir(tempRoot, { recursive: true });
const tempDir = await mkdtemp(path.join(tempRoot, 'manovikas-engine-test-'));

try {
  await build({
    entryPoints: testFiles.map((name) => path.join(testsDir, name)),
    outdir: tempDir,
    bundle: true,
    platform: 'node',
    format: 'esm',
    outExtension: { '.js': '.mjs' },
    entryNames: '[name]',
    // sql.js ships CommonJS that uses `__dirname`/`require('node:fs')`; leave it
    // external so Node loads it natively instead of bundling it into ESM.
    external: ['sql.js'],
    logLevel: 'silent',
  });

  const outfiles = testFiles.map((name) =>
    path.join(tempDir, name.replace(/\.ts$/, '.mjs')),
  );
  const result = spawnSync(process.execPath, ['--test', ...outfiles], {
    stdio: 'inherit',
  });
  process.exitCode = result.status ?? 1;
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
