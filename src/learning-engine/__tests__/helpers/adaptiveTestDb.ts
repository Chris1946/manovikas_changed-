import path from 'node:path';
import { DB, type DBStorage } from '../../../../electron/lib/db';

export interface MemoryDbState {
  snapshot: Uint8Array | null;
}

const wasmPath = path.resolve(
  process.cwd(),
  'node_modules/sql.js/dist/sql-wasm.wasm',
);

export function createMemoryDbState(): MemoryDbState {
  return { snapshot: null };
}

/** Opens the real sql.js DB class against an in-memory snapshot. */
export async function openMemoryDb(state: MemoryDbState): Promise<DB> {
  const storage: DBStorage = {
    load: () => (state.snapshot ? new Uint8Array(state.snapshot) : null),
    save: (data) => {
      state.snapshot = new Uint8Array(data);
    },
    locateFile: () => wasmPath,
  };
  const db = new DB(storage);
  await db.init();
  return db;
}

export function createSyntheticStudent(
  db: DB,
  id = 'S-1',
  name = 'Synthetic Child One',
): void {
  db.createStudent({
    id,
    name,
    section: 'A',
    grade: '1',
    folder_name: `folder_${id}`,
    folder_path: `/synthetic/${id}`,
  });
}

export interface SessionSeed {
  readonly sessionId: string;
  readonly studentId: string;
  readonly startedAt?: string;
}

export function seedSession(db: DB, seed: SessionSeed): void {
  const repo = db.getAdaptiveRepository();
  repo.saveSession({
    id: seed.sessionId,
    studentId: seed.studentId,
    mode: 'PRACTICE',
    state: 'ACTIVE',
    objectiveIds: ['OBJ-SYNTH-1'],
    activityIds: ['builtin-color-identify'],
    config: { studentId: seed.studentId, mode: 'PRACTICE' },
    startedAt: seed.startedAt ?? '2026-12-21T09:00:00.000Z',
  });
}
