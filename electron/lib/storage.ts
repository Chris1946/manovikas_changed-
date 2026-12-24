import fs from 'fs';
import path from 'path';
import type { DBStorage } from './db';

/** File-backed storage for the sql.js database, used by the Electron main process. */
export function createNodeStorage(file: string): DBStorage {
  return {
    locateFile: (name: string) => {
      const candidates = [
        path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', name),
        path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', name),
        path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', name),
        path.join(__dirname, name),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) return c;
      }
      return name;
    },
    load: () => {
      if (!fs.existsSync(file)) return null;
      return new Uint8Array(fs.readFileSync(file));
    },
    save: (data: Uint8Array) => {
      const dir = path.dirname(file);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, Buffer.from(data));
    },
  };
}
