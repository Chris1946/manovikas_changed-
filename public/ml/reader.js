// The runtime is served from the installed npm dependency by vite.config.ts.
import engine from './espeak-ng.js';
let binary;
self.onmessage = async ({ data }) => {
  try {
    binary ??= fetch(new URL('./espeak-ng.wasm', self.location.href))
      .then((r) => r.arrayBuffer())
      .then((b) => new Uint8Array(b));
    const instance = await engine({
      wasmBinary: await binary,
      arguments: [
        '-v',
        'ml',
        '-s',
        String(data.wpm),
        '-p', String(data.enginePitch),
        '-g', String(data.gap),
        '-w',
        'read.wav',
        data.text,
      ],
    });
    const bytes = instance.FS.readFile('read.wav');
    if (bytes.length < 48) throw Error();
    self.postMessage({ bytes }, [bytes.buffer]);
  } catch {
    self.postMessage({ failed: true });
  }
};
