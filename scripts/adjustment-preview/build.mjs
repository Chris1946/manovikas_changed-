import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const result = await build({
  absWorkingDir: dir,
  entryPoints: ['preview.tsx'],
  bundle: true,
  write: false,
  outdir: 'out',
  minify: true,
  define: { 'import.meta.env':'{}', 'process.env.NODE_ENV': '"production"' },
  jsx: 'automatic',
});
const get = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text;
await writeFile(
  new URL('../../Adjustment-Preview.html', import.meta.url),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Manovikas · Activity preview</title><style>${get('.css')}</style></head><body><div id="root"></div><script>${get('.js').replaceAll('</script', '<\\/script')}</script></body></html>`,
);
