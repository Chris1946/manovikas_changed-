import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { existsSync, readFileSync, readdirSync, createReadStream } from 'node:fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const recordings = path.resolve(__dirname, 'public/audio/rounds');
export default defineConfig({
  define: {
    __ROUND_CLIPS__: JSON.stringify(existsSync(recordings) ? readdirSync(recordings).filter(name => name.endsWith('.mp3')) : []),
  },
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
  plugins: [react(),{
    name:'offline-ml-reader',
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const asset=req.url?.split('?')[0]
        if(asset!=='/ml/espeak-ng.js'&&asset!=='/ml/espeak-ng.wasm')return next()
        res.setHeader('Content-Type',asset.endsWith('.js')?'text/javascript':'application/wasm')
        createReadStream(path.resolve(__dirname,'node_modules/espeak-ng/dist',path.basename(asset))).on('error',next).pipe(res)
      })
    },
    generateBundle(){
      for(const name of ['dist/espeak-ng.js','dist/espeak-ng.wasm','LICENSE']){
        this.emitFile({type:'asset',fileName:'ml/'+path.basename(name),source:readFileSync(path.resolve(__dirname,'node_modules/espeak-ng',name))})
      }
    }
  },{
    name:'local-vision-module',
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const name='vision_wasm_module_internal.js';
        if(req.url?.split('?')[0]!=='/wasm/'+name)return next();
        res.setHeader('Content-Type','text/javascript');
        createReadStream(path.resolve(__dirname,'public/wasm',name)).on('error',next).pipe(res);
      });
    },
  }],
  root: '.',
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
