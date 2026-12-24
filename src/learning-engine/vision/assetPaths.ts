// Task 8B.1 — resolve locally bundled MediaPipe asset URLs.
//
// In the browser (Vite dev / packaged via dist served over http) the
// assets are served from '/models/...' and '/wasm/...'. In a packaged
// Electron window loading file:// the same relative paths must resolve
// against the document URL.

export function resolveAssetUrl(path: string): string {
  if (typeof location === 'undefined') return path;
  if (location.protocol === 'file:') {
    // Strip the leading slash and resolve relative to the document URL
    // (e.g. file:///.../dist/index.html).
    return new URL(path.replace(/^\//, ''), location.href).href;
  }
  return path;
}

export function resolveWasmBasePath(basePath: string): string {
  return resolveAssetUrl(basePath);
}

export function resolveModelAssetPath(modelPath: string): string {
  return resolveAssetUrl(modelPath);
}
