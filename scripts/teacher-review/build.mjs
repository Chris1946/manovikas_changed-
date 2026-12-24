import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
async function bundle(entry, platform) {
  return (
    await build({
      entryPoints: [resolve(dir, entry)],
      bundle: true,
      write: false,
      platform,
      minify: true,
      format: platform === 'node' ? 'esm' : 'iife',
    })
  ).outputFiles[0].text;
}
const { teacherReviewRows } = await import(
  'data:text/javascript;base64,' +
    Buffer.from(
      await bundle(
        '../../src/learning-engine/curriculum/teacherReview.ts',
        'node',
      ),
    ).toString('base64')
);
const data = JSON.stringify(teacherReviewRows()).replaceAll('<', '\\u003c');
const version =
  'review-1-' + createHash('sha256').update(data).digest('hex').slice(0, 16);
const html = await readFile(resolve(dir, 'page.html'), 'utf8');
const js = await bundle('review.js', 'browser');
const out = resolve(dir, '../../teacher-review');
await mkdir(out, { recursive: true });
await writeFile(
  resolve(out, 'Teacher-Review.html'),
  html.replace(
    '<!--APP-->',
    () =>
      '<script>const rows=' +
      data +
      ',version="' +
      version +
      '";' +
      js +
      '</script>',
  ),
);
console.log('Created Teacher-Review.html', version);
