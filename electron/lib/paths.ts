import { app } from 'electron';
import path from 'path';
import fs from 'fs';

export function getAppPaths() {
  // Store data next to the app in a stable location under userData for installed app,
  // but also expose a friendly data root name.
  const userData = app.getPath('userData');
  const dataRoot = path.join(userData, 'Manovikas_Learning_App');
  return {
    userData,
    dataRoot,
    dbDir: path.join(dataRoot, 'Database'),
    dbFile: path.join(dataRoot, 'Database', 'application.db'),
    learningMaterialsDir: path.join(dataRoot, 'Learning_Materials'),
    studentRecordsDir: path.join(dataRoot, 'Student_Records'),
    backupsDir: path.join(dataRoot, 'Backups'),
    assetsDir: path.join(dataRoot, 'Assets'),
  };
}

export function ensureDir(p: string) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

export function ensureAppDirs() {
  const p = getAppPaths();
  [p.dataRoot, p.dbDir, p.learningMaterialsDir, p.studentRecordsDir, p.backupsDir, p.assetsDir].forEach(ensureDir);
}
