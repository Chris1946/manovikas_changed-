import { readFileSync } from 'node:fs';
const clips = {};
for (const v of ['meera', 'arjun'])
  for (const k of [
    'builtin-pic-identify',
    'builtin-num-recognize',
    'builtin-color-identify',
    'phrase-4',
    'phrase-1',
    'phrase-5',
  ])
    clips[v + '/' + k] =
      'data:audio/mpeg;base64,' +
      readFileSync('public/audio/' + v + '/' + k + '.mp3').toString('base64');
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const result = await build({
  absWorkingDir: dir,
  entryPoints: ['demo.tsx'],
  bundle: true,
  write: false,
  outdir: 'out',
  minify: true,
  define: {
    clips: JSON.stringify(clips),
    'import.meta.env': '{}',
    'process.env.NODE_ENV': '"production"',
  },
  jsx: 'automatic',
});
const get = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text;
await writeFile(
  new URL('../../Manovikas-Preview.html', import.meta.url),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Manovikas · Activity preview</title><style>${get('.css')}</style></head><body><div id="root"></div><script>${get('.js').replaceAll('</script', '<\\/script')}</script></body></html>`,
);
