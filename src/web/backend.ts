import {guard,type Staff} from '../../electron/lib/access'
import {preview,downloadVectors} from '../../electron/lib/vectors'
import {teacherResearch} from '../../electron/lib/teacherResearch';
import type { AudioRow, ClipEvent } from '../../electron/lib/audioTypes';
/**
 * Browser backend for Manovikas.
 *
 * When the app is opened in a regular web browser (instead of Electron) there
 * is no preload script, so `window.manovikas` does not exist. This module
 * installs a drop-in replacement that mirrors the Electron IPC API:
 *   • SQLite database (sql.js) persisted to IndexedDB
 *   • files (reports, CSVs, materials, backups) stored as blobs in IndexedDB
 *   • "open file" actions trigger normal browser downloads / new tabs
 */
import { Packer } from 'docx';
import { v4 as uuidv4 } from 'uuid';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { DB, type DBStorage } from '../../electron/lib/db';
import type {
  ActivityTrialRecord,
  AdaptationDecisionRecord,
  AdaptationOutcomeRecord,
  AdaptiveRetentionPolicy,
  ConsentRecordInput,
  InteractionEventRecord,
  LearningProfileRecord,
  LearningSessionRecord,
  PerformanceRecordInput,
  ResearchExportOptions,
  StimulusEventRecord,
  StudentBaselineRecord,
  TeacherObservationRecord,
  VisionObservationInput,
} from '../../electron/lib/adaptiveRepositoryTypes';
import { buildAssessmentDoc } from '../../electron/lib/reportDoc';
import type { ManovikasAPI } from '../../electron/preload';

const DATA_ROOT = '/Manovikas_Data';
const PATHS = {
  userData: DATA_ROOT,
  dataRoot: DATA_ROOT,
  dbDir: `${DATA_ROOT}/Database`,
  dbFile: `${DATA_ROOT}/Database/application.db`,
  learningMaterialsDir: `${DATA_ROOT}/Learning_Materials`,
  studentRecordsDir: `${DATA_ROOT}/Student_Records`,
  backupsDir: `${DATA_ROOT}/Backups`,
  assetsDir: `${DATA_ROOT}/Assets`,
};

// ---------------------------------------------------------------------------
// IndexedDB helpers
// ---------------------------------------------------------------------------
const IDB_NAME = 'manovikas_web';
const IDB_VERSION = 1;
let idbPromise: Promise<IDBDatabase> | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (!idbPromise) {
    idbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains('kv')) idb.createObjectStore('kv');
        if (!idb.objectStoreNames.contains('files')) idb.createObjectStore('files');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return idbPromise;
}

async function idbGet<T = any>(store: string, key: string): Promise<T | undefined> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(store: string, key: string, value: any): Promise<void> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(store: string, key: string): Promise<void> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbKeys(store: string): Promise<string[]> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAllKeys();
    req.onsuccess = () => resolve((req.result || []).map(String));
    req.onerror = () => reject(req.error);
  });
}

// ---------------------------------------------------------------------------
// Database storage (IndexedDB-backed)
// ---------------------------------------------------------------------------
let saveChain: Promise<void> = Promise.resolve();

const storage: DBStorage = {
  locateFile: () => sqlWasmUrl,
  load: async () => {
    const saved = await idbGet<Uint8Array | ArrayBuffer>('kv', 'application.db');
    if (!saved) return null;
    return saved instanceof Uint8Array ? saved : new Uint8Array(saved);
  },
  save: (data: Uint8Array) => {
    const copy = new Uint8Array(data);
    saveChain = saveChain
      .then(() => idbPut('kv', 'application.db', copy))
      .catch(err => console.error('Manovikas: could not save database', err));
    return saveChain;
  },
};

// ---------------------------------------------------------------------------
// Virtual file store (IndexedDB-backed blobs)
// ---------------------------------------------------------------------------
const memoryBlobs = new Map<string, Blob>();
const pendingPicks = new Map<string, File>();

async function putBlob(path: string, blob: Blob): Promise<void> {
  memoryBlobs.set(path, blob);
  await idbPut('files', path, blob);
}

async function getBlob(path: string): Promise<Blob | null> {
  const cached = memoryBlobs.get(path);
  if (cached) return cached;
  const stored = await idbGet<Blob>('files', path);
  if (stored) {
    memoryBlobs.set(path, stored);
    return stored;
  }
  return null;
}

function baseName(p: string): string {
  return String(p || '').split(/[\\/]/).pop() || 'file';
}

function sanitize(s: string): string {
  return String(s || '').replace(/[^a-zA-Z0-9-_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Item';
}

function safeParse(s: any, fallback: any) {
  try { return s ? JSON.parse(s) : fallback; } catch { return fallback; }
}

function nowIso() { return new Date().toISOString(); }

function formatDateForFile(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

let toastTimer: number | null = null;
function showToast(message: string) {
  let el = document.getElementById('manovikas-web-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'manovikas-web-toast';
    el.style.cssText = [
      'position:fixed', 'left:50%', 'bottom:28px', 'transform:translateX(-50%)',
      'background:#2F5F5B', 'color:#fff', 'padding:12px 20px', 'border-radius:14px',
      'font-size:15px', 'box-shadow:0 8px 24px rgba(0,0,0,0.18)', 'z-index:99999',
      'max-width:80vw', 'text-align:center', 'transition:opacity .3s',
    ].join(';');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.opacity = '1';
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { if (el) el.style.opacity = '0'; }, 4200);
}

function pickFile(options: any): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    const exts: string[] | undefined = options?.filters?.[0]?.extensions;
    if (exts && exts.length) input.accept = exts.map(e => `.${e}`).join(',');
    input.style.display = 'none';
    document.body.appendChild(input);
    let done = false;
    const finish = (value: string | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(value);
    };
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return finish(null);
      const vpath = `${DATA_ROOT}/_picked/${Date.now()}_${file.name}`;
      pendingPicks.set(vpath, file);
      finish(vpath);
    };
    input.oncancel = () => finish(null);
    input.click();
  });
}

async function exportReportDocx(db: DB, assessmentId: string): Promise<string> {
  const data = db.getAssessmentReportData(assessmentId);
  if (!data) throw new Error('Assessment not found');
  const outPath = `${data.assessment.folder_path}/Assessment_Report.docx`;
  const blob = await Packer.toBlob(buildAssessmentDoc(data));
  await putBlob(outPath, blob);
  db.markReportGenerated(assessmentId, outPath);
  return outPath;
}

// ---------------------------------------------------------------------------
// Public installer
// ---------------------------------------------------------------------------
let installing: Promise<void> | null = null;

export function installWebBackend(): Promise<void> {
  if (window.manovikas) return Promise.resolve();
  if (!installing) {
    installing = (async () => {
      const db = new DB(storage);
      await db.init();
      const adaptive = db.getAdaptiveRepository();

      let staff:Staff|null=null,epoch=0
      const api: ManovikasAPI = {
        paths: (async () => PATHS) as ManovikasAPI['paths'],
        openPath: (async (target: string) => {
          if (!target) return true;
          if(target.startsWith(PATHS.backupsDir+'/')&&staff?.role!=='admin')throw Error('Administrator access required')
          const blob = await getBlob(target);
          const name = baseName(target);
          if (blob) {
            if (/\.(docx|csv|db)$/i.test(name)) {
              triggerDownload(blob, name);
            } else {
              const url = URL.createObjectURL(blob);
              window.open(url, '_blank', 'noopener');
              window.setTimeout(() => URL.revokeObjectURL(url), 60000);
            }
          } else {
            showToast('In browser mode, data is kept inside this browser. Generated reports and exports are downloaded to your Downloads folder.');
          }
          return true;
        }) as ManovikasAPI['openPath'],
        selectFile: ((options: any) => pickFile(options)) as ManovikasAPI['selectFile'],
        selectDirectory: (async () => null) as ManovikasAPI['selectDirectory'],

        login:async(username,password)=>{
          staff=null
          const version=++epoch
          const user=await db.loginTeacher(username,password)
          if(version!==epoch)return null
          staff=user
          return user
        },
        auth:{session:async()=>staff?{...staff}:null,state:async()=>db.setupState(),setup:async v=>{await db.setup(v);await saveChain},logout:async()=>{++epoch;staff=null}},
        admin:{preview:async id=>preview(db,id),vectors:(id,password,confirm)=>downloadVectors(db,staff,id,password,confirm)},
        students: {
          list: (async (filters?: any) => db.listStudents(filters || {})) as ManovikasAPI['students']['list'],
          get: (async (id: string) => db.getStudent(id)) as ManovikasAPI['students']['get'],
          create: (async (payload: any) => {
            const id = payload.id || `S-${uuidv4().slice(0, 8).toUpperCase()}`;
            const folderName = `${sanitize(payload.name)}_${sanitize(payload.section || 'General')}_${id}`.replace(/\s+/g, '_');
            const folderPath = `${PATHS.studentRecordsDir}/${folderName}`;
            const student = db.createStudent({ ...payload, id, folder_name: folderName, folder_path: folderPath });
            const profile = {
              id,
              name: payload.name,
              section: payload.section || '',
              grade: payload.grade || '',
              created_at: nowIso(),
            };
            await putBlob(
              `${folderPath}/Student_Profile.json`,
              new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' }),
            );
            return student;
          }) as ManovikasAPI['students']['create'],
          update: (async (payload: any) => db.updateStudent(payload)) as ManovikasAPI['students']['update'],
        },

        materials: {
          list: (async () => db.listMaterials()) as ManovikasAPI['materials']['list'],
          add: (async (payload: any) => {
            const src = payload.source_path as string;
            const base = baseName(src);
            const destDir = `${PATHS.learningMaterialsDir}/${sanitize(payload.subject || 'General')}`;
            const stored = `${destDir}/${Date.now()}_${base}`;
            const picked = pendingPicks.get(src);
            if (picked) {
              await putBlob(stored, picked);
              pendingPicks.delete(src);
            } else {
              const existing = await getBlob(src);
              if (existing) await putBlob(stored, existing);
            }
            return db.addMaterial({ ...payload, stored_path: stored, file_name: base });
          }) as ManovikasAPI['materials']['add'],
          delete: (async (id: string) => db.deleteMaterial(id)) as ManovikasAPI['materials']['delete'],
        },

        activities: {
          list: (async (filters?: any) => db.listActivities(filters || {})) as ManovikasAPI['activities']['list'],
          get: (async (id: string) => db.getActivity(id)) as ManovikasAPI['activities']['get'],
          create: (async (payload: any) => db.createActivity(payload)) as ManovikasAPI['activities']['create'],
          update: (async (payload: any) => db.updateActivity(payload)) as ManovikasAPI['activities']['update'],
          delete: (async (id: string) => db.deleteActivity(id)) as ManovikasAPI['activities']['delete'],
          seedDefaults: (async () => db.seedDefaultActivities()) as ManovikasAPI['activities']['seedDefaults'],
        },

        questionSets: {
          list: (async () => db.listQuestionSets()) as ManovikasAPI['questionSets']['list'],
          get: (async (id: string) => db.getQuestionSet(id)) as ManovikasAPI['questionSets']['get'],
          create: (async (payload: any) => db.createQuestionSet(payload)) as ManovikasAPI['questionSets']['create'],
          update: (async (payload: any) => db.updateQuestionSet(payload)) as ManovikasAPI['questionSets']['update'],
          delete: (async (id: string) => db.deleteQuestionSet(id)) as ManovikasAPI['questionSets']['delete'],
        },

        assessments: {
          listByStudent: (async (studentId: string) => db.listAssessmentsByStudent(studentId)) as ManovikasAPI['assessments']['listByStudent'],
          listRecent: (async (limit?: number) => db.listRecentAssessments(limit || 12)) as ManovikasAPI['assessments']['listRecent'],
          get: (async (id: string) => db.getAssessment(id)) as ManovikasAPI['assessments']['get'],
          getReport: (async (id: string) => db.getAssessmentReportData(id)) as ManovikasAPI['assessments']['getReport'],
          create: (async (payload: any) => {
            const student = db.getStudent(payload.student_id);
            if (!student) throw new Error('Student not found');
            const assessmentId = db.nextAssessmentId(payload.student_id);
            const assessmentFolder = `${student.folder_path}/${assessmentId}`;
            const assessment = db.createAssessment({
              ...payload,
              id: assessmentId,
              folder_name: assessmentId,
              folder_path: assessmentFolder,
              status: 'not_started',
              started_at: null,
            });
            const items = db.getQuestionSetItems(payload.question_set_id);
            for (let i = 0; i < items.length; i++) {
              const item = items[i];
              const qFolder = `${assessmentFolder}/Question_${String(i + 1).padStart(2, '0')}`;
              const activity = db.getActivity(item.activity_id);
              const qDetail = {
                question_number: i + 1,
                activity_id: item.activity_id,
                category: activity?.category || '',
                title: activity?.title || '',
                instructions: item.instructions_override || activity?.instructions || '',
                config: safeParse(activity?.config_json, {}),
                item_config: safeParse(item.config_json, {}),
              };
              await putBlob(
                `${qFolder}/Question_Details.json`,
                new Blob([JSON.stringify(qDetail, null, 2)], { type: 'application/json' }),
              );
              db.createAssessmentQuestion({
                assessment_id: assessment.id,
                question_number: i + 1,
                activity_id: item.activity_id,
                question_set_item_id: item.id,
                folder_path: qFolder,
                status: 'pending',
              });
            }
            return db.getAssessment(assessmentId);
          }) as ManovikasAPI['assessments']['create'],
          updateStatus: (async (payload: any) => db.updateAssessmentStatus(payload.id, payload.status, payload.ended_at, payload.started_at)) as ManovikasAPI['assessments']['updateStatus'],
          getQuestions: (async (assessmentId: string) => db.getAssessmentQuestions(assessmentId)) as ManovikasAPI['assessments']['getQuestions'],
          saveObservation: (async (payload: any) => db.saveObservation(payload)) as ManovikasAPI['assessments']['saveObservation'],
          getObservations: (async (assessmentId: string) => db.getObservations(assessmentId)) as ManovikasAPI['assessments']['getObservations'],
          markQuestionStatus: (async (payload: any) => {
            db.updateAssessmentQuestionStatus(payload.assessment_question_id, payload.status);
            return true;
          }) as ManovikasAPI['assessments']['markQuestionStatus'],
        },

        attempts: {
          list: (async (assessmentQuestionId: string) => db.listAttempts(assessmentQuestionId)) as ManovikasAPI['attempts']['list'],
          start: (async (payload: any) => db.startAttempt(payload)) as ManovikasAPI['attempts']['start'],
          complete: (async (payload: any) => {
            const attempt = db.completeAttempt(payload);
            const q = db.getAssessmentQuestion(payload.assessment_question_id);
            if (q) {
              const attemptNo = payload.attempt_number || (attempt as any)?.attempt_number;
              const text = (s: string) => new Blob([s], { type: 'text/plain' });
              if (payload.response_text !== undefined && payload.response_text !== null) {
                await putBlob(`${q.folder_path}/Answer_Attempt_${attemptNo}.txt`, text(String(payload.response_text)));
                await putBlob(`${q.folder_path}/Answer.txt`, text(String(payload.response_text)));
              }
              if (payload.drawing_data_url) {
                const base64 = String(payload.drawing_data_url).split(',').pop() || '';
                const bin = atob(base64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                const png = new Blob([bytes], { type: 'image/png' });
                await putBlob(`${q.folder_path}/Drawing_Attempt_${attemptNo}.png`, png);
                await putBlob(`${q.folder_path}/Drawing.png`, png);
              }
              if (payload.response_json) {
                const json = JSON.stringify(payload.response_json, null, 2);
                await putBlob(`${q.folder_path}/Response_Attempt_${attemptNo}.json`, text(json));
                await putBlob(`${q.folder_path}/Response.json`, text(json));
              }
            }
            return attempt;
          }) as ManovikasAPI['attempts']['complete'],
        },

        reports: {
          generateDocx: (async (assessmentId: string) => exportReportDocx(db, assessmentId)) as ManovikasAPI['reports']['generateDocx'],
          getPath: (async (assessmentId: string) => {
            const a = db.getAssessment(assessmentId);
            if (!a) return null;
            const p = a.report_path || `${a.folder_path}/Assessment_Report.docx`;
            if(p.startsWith(PATHS.backupsDir+'/')&&staff?.role!=='admin')throw Error('Administrator access required')
            const blob = await getBlob(p);
            return blob ? p : null;
          }) as ManovikasAPI['reports']['getPath'],
          exportCsv: (async (studentId: string) => {
            const csv = db.exportStudentCsv(studentId);
            const student = db.getStudent(studentId);
            if (!student) throw new Error('Student not found');
            const out = `${student.folder_path}/Assessments_Export_${Date.now()}.csv`;
            await putBlob(out, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            return out;
          }) as ManovikasAPI['reports']['exportCsv'],
        },

        backup: {
          export: (async () => {
            const snapshot = db.exportSnapshot();
            const name = `Manovikas_Backup_${formatDateForFile(new Date())}.db`;
            const dest = `${PATHS.backupsDir}/${name}`;
            const bytes = snapshot.buffer.slice(snapshot.byteOffset, snapshot.byteOffset + snapshot.byteLength) as ArrayBuffer;
            const blob = new Blob([bytes], { type: 'application/octet-stream' });
            await putBlob(dest, blob);
            triggerDownload(blob, name);
            return dest;
          }) as ManovikasAPI['backup']['export'],
          openDataFolder: (async () => {
            showToast('In browser mode, your data is stored inside this browser (IndexedDB). Use "Create Backup" to download a copy.');
            return true;
          }) as ManovikasAPI['backup']['openDataFolder'],
        },

        settings: {
          get: (async () => db.getSettings()) as ManovikasAPI['settings']['get'],
          set: (async (key: string, value: any) => db.setSetting(key, value)) as ManovikasAPI['settings']['set'],
        },

        adaptive: {
          saveLearningProfile: (async (payload: LearningProfileRecord) => adaptive.saveLearningProfile(payload)) as ManovikasAPI['adaptive']['saveLearningProfile'],
          getLearningProfile: (async (studentId: string) => adaptive.getLearningProfile(studentId)) as ManovikasAPI['adaptive']['getLearningProfile'],
          cameraAllowed:async id=>adaptive.hasResearchConsent(id,'CAMERA_OBSERVATION'),
          ensureResearchId: (async (studentId: string) => adaptive.ensureResearchId(studentId)) as ManovikasAPI['adaptive']['ensureResearchId'],
          listConsentRecords: (async (studentId?: string) => adaptive.listConsentRecords(studentId)) as ManovikasAPI['adaptive']['listConsentRecords'],
          saveConsentRecord: (async (payload: ConsentRecordInput) => adaptive.saveConsentRecord({...payload,grantedBy:staff!.id})) as ManovikasAPI['adaptive']['saveConsentRecord'],
          hasResearchConsent: (async (studentId: string, consentType?: string) => adaptive.hasResearchConsent(studentId, consentType)) as ManovikasAPI['adaptive']['hasResearchConsent'],

          saveSession: (async (payload: LearningSessionRecord) => adaptive.saveSession(payload)) as ManovikasAPI['adaptive']['saveSession'],
          getSession: (async (sessionId: string) => adaptive.getSession(sessionId)) as ManovikasAPI['adaptive']['getSession'],
          saveTrial: (async (payload: ActivityTrialRecord) => adaptive.saveTrial(payload)) as ManovikasAPI['adaptive']['saveTrial'],
          getTrial: (async (trialId: string) => adaptive.getTrial(trialId)) as ManovikasAPI['adaptive']['getTrial'],
          saveInteractionEvents: (async (payload: readonly InteractionEventRecord[]) => adaptive.saveInteractionEvents(payload)) as ManovikasAPI['adaptive']['saveInteractionEvents'],
          saveStimulusEvents: (async (payload: readonly StimulusEventRecord[]) => adaptive.saveStimulusEvents(payload)) as ManovikasAPI['adaptive']['saveStimulusEvents'],
          savePerformanceRecord: (async (payload: PerformanceRecordInput) => adaptive.savePerformanceRecord(payload)) as ManovikasAPI['adaptive']['savePerformanceRecord'],
          savePerformanceRecords: (async (payload: readonly PerformanceRecordInput[]) => adaptive.savePerformanceRecords(payload)) as ManovikasAPI['adaptive']['savePerformanceRecords'],
          saveDecision: (async (payload: AdaptationDecisionRecord) => adaptive.saveDecision(payload)) as ManovikasAPI['adaptive']['saveDecision'],
          saveDecisionOutcome: (async (payload: AdaptationOutcomeRecord) => adaptive.saveDecisionOutcome(payload)) as ManovikasAPI['adaptive']['saveDecisionOutcome'],

          getSessionHistory: (async (studentId: string, limit?: number) => adaptive.getSessionHistory(studentId, limit)) as ManovikasAPI['adaptive']['getSessionHistory'],
          getGradedWindow: (async (studentId: string, objectiveId: string, limit: number) => adaptive.getGradedWindow(studentId, objectiveId, limit)) as ManovikasAPI['adaptive']['getGradedWindow'],
          getObjectiveHistory: (async (studentId: string, objectiveId: string, limit?: number) => adaptive.getObjectiveHistory(studentId, objectiveId, limit)) as ManovikasAPI['adaptive']['getObjectiveHistory'],
          getStudentBaseline: (async (studentId: string, objectiveId: string) => adaptive.getStudentBaseline(studentId, objectiveId)) as ManovikasAPI['adaptive']['getStudentBaseline'],
          updateStudentBaseline: (async (payload: StudentBaselineRecord) => adaptive.updateStudentBaseline(payload)) as ManovikasAPI['adaptive']['updateStudentBaseline'],
          getRecoverableSession: (async (studentId?: string) => adaptive.getRecoverableSession(studentId)) as ManovikasAPI['adaptive']['getRecoverableSession'],
          listRecoverableSessions: (async (studentId?: string) => adaptive.listRecoverableSessions(studentId)) as ManovikasAPI['adaptive']['listRecoverableSessions'],
          listInteractionEvents: (async (sessionId: string, limit?: number) => adaptive.listInteractionEvents(sessionId, limit)) as ManovikasAPI['adaptive']['listInteractionEvents'],
          listStimulusEvents: (async (sessionId: string, limit?: number) => adaptive.listStimulusEvents(sessionId, limit)) as ManovikasAPI['adaptive']['listStimulusEvents'],
          listDecisions: (async (sessionId: string, limit?: number) => adaptive.listDecisions(sessionId, limit)) as ManovikasAPI['adaptive']['listDecisions'],
          listDecisionOutcomes: (async (decisionId: string) => adaptive.listDecisionOutcomes(decisionId)) as ManovikasAPI['adaptive']['listDecisionOutcomes'],

          saveTeacherObservation: (async (payload: TeacherObservationRecord) => adaptive.saveTeacherObservation(payload)) as ManovikasAPI['adaptive']['saveTeacherObservation'],
          listTeacherObservations: (async (studentId?: string, limit?: number) => adaptive.listTeacherObservations(studentId, limit)) as ManovikasAPI['adaptive']['listTeacherObservations'],

          listAudioProfiles: async ()=>adaptive.listAudioProfiles(),
          saveAudioProfiles: async (payload:AudioRow[])=>adaptive.saveAudioProfiles(payload),
          clearAudioProfiles: async ()=>adaptive.clearAudioProfiles(),
          saveClipEvent: async (payload:ClipEvent)=>adaptive.saveClipEvent(payload),
          deleteClipEvents: async (payload:string)=>adaptive.deleteClipEvents(payload),
          saveVisionObservation: (async (payload: VisionObservationInput) => adaptive.saveVisionObservation(payload)) as ManovikasAPI['adaptive']['saveVisionObservation'],
          getVisionObservation: (async (id: string) => adaptive.getVisionObservation(id)) as ManovikasAPI['adaptive']['getVisionObservation'],
          listVisionObservations: (async (studentId?: string, limit?: number) => adaptive.listVisionObservations(studentId, limit)) as ManovikasAPI['adaptive']['listVisionObservations'],
          deleteVisionObservation: (async (id: string) => adaptive.deleteVisionObservation(id)) as ManovikasAPI['adaptive']['deleteVisionObservation'],

          getRetentionPolicy: (async () => adaptive.getRetentionPolicy()) as ManovikasAPI['adaptive']['getRetentionPolicy'],
          setRetentionPolicy: (async (policy: AdaptiveRetentionPolicy) => adaptive.setRetentionPolicy(policy)) as ManovikasAPI['adaptive']['setRetentionPolicy'],
          applyRetentionPolicy: (async (policy?: AdaptiveRetentionPolicy, now?: string) => adaptive.applyRetentionPolicy(policy, now)) as ManovikasAPI['adaptive']['applyRetentionPolicy'],
          deleteStudentAdaptiveData: (async (studentId: string) => adaptive.deleteStudentAdaptiveData(studentId)) as ManovikasAPI['adaptive']['deleteStudentAdaptiveData'],

          exportResearchJson: (async (options: ResearchExportOptions) => teacherResearch(db,options,'json')) as ManovikasAPI['adaptive']['exportResearchJson'],
          exportResearchCsv: (async (options: ResearchExportOptions) => teacherResearch(db,options,'csv')) as ManovikasAPI['adaptive']['exportResearchCsv'],
          getSchemaSummary: (async () => adaptive.getSchemaSummary()) as ManovikasAPI['adaptive']['getSchemaSummary'],
        },

        fs: {
          readTextFile: (async (p: string) => {
            if(p.startsWith(PATHS.backupsDir+'/')&&staff?.role!=='admin')throw Error('Administrator access required')
            const blob = await getBlob(p);
            return blob ? blob.text() : null;
          }) as ManovikasAPI['fs']['readTextFile'],
          listDir: (async (p: string) => {
            const prefix = p.endsWith('/') ? p : `${p}/`;
            const keys = await idbKeys('files');
            return keys.filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length).split('/')[0]);
          }) as ManovikasAPI['fs']['listDir'],
        },
      };

      function wrap(obj:Record<string,unknown>,prefix=''){
        for(const [name,fn] of Object.entries(obj)){
          if(typeof fn==='function'){
            const channel=prefix?prefix+':'+name:name==='login'?'auth:login':'app:'+name
            obj[name]=async(...args:unknown[])=>{
              guard(staff,channel)
              const version=epoch
              const result=await fn(...args)
              if(!channel.startsWith('auth:')&&version!==epoch)throw Error('Session ended')
              return channel==='auth:login'&&result?{...result}:result
            }
          }else if(fn&&typeof fn==='object')wrap(fn as Record<string,unknown>,name)
        }
      }
      wrap(api)
      window.manovikas=api;
    })();
  }
  return installing;
}

// Keep a reference so unused import warnings do not trip stricter TS configs.
void idbDelete;
