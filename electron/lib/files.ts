import fs from 'fs';
import path from 'path';

export function ensureDir(p: string) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

export function saveTextFile(filePath: string, content: string) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content, 'utf-8');
}

export function saveBufferFile(filePath: string, content: Buffer) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content);
}

export function readTextFile(filePath: string) {
  return fs.readFileSync(filePath, 'utf-8');
}

export function listDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) return [];
  return fs.readdirSync(dirPath, { withFileTypes: true }).map((d) => ({
    name: d.name,
    isDirectory: d.isDirectory(),
    path: path.join(dirPath, d.name),
  }));
}
