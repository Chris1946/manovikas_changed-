import {guard,type Staff,type Setup} from './lib/access'
import {preview,downloadVectors} from './lib/vectors'
let staff:Staff|null=null
let epoch=0
const approvedFiles=new Set<string>()
function logout(){staff=null;approvedFiles.clear();epoch++}
import {teacherResearch} from './lib/teacherResearch';
import type { AudioRow, ClipEvent } from './lib/audioTypes';
import { app, BrowserWindow, ipcMain, dialog, shell, systemPreferences } from 'electron';
import path from 'path';
import fs from 'fs';
import { ensureAppDirs, getAppPaths } from './lib/paths';
import { DB } from './lib/db';
import { createNodeStorage } from './lib/storage';
import { saveBufferFile, saveTextFile, readTextFile, listDir, ensureDir } from './lib/files';
import { generateAssessmentDocx } from './lib/report';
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
} from './lib/adaptiveRepositoryTypes';
import { v4 as uuidv4 } from 'uuid';

let mainWindow: BrowserWindow | null = null;
let db: DB;

const isDev = !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#FBF6EF',
    title: 'Manovikas',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());

  mainWindow.webContents.session.setPermissionRequestHandler(
    (contents, permission, callback, details) => {
      if (contents !== mainWindow?.webContents) return callback(false);
      if (permission !== 'media') return callback(true);
      const types =
        (details as { mediaTypes?: Array<'video' | 'audio'> }).mediaTypes ??
        [];
      if (!types.length || types.some((type) => type !== 'video'))
        return callback(false);
      if (process.platform === 'darwin') {
        void systemPreferences
          .askForMediaAccess('camera')
          .then(callback)
          .catch(() => callback(false));
        return;
      }
      callback(true);
    },
  );

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.on('will-navigate',(event)=>event.preventDefault())
  mainWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  mainWindow.webContents.on('did-start-navigation',(_event,_url,inPlace,main)=>{if(main&&!inPlace)logout()})
  mainWindow.on('closed', () => {logout();
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  ensureAppDirs();
  db = new DB(createNodeStorage(getAppPaths().dbFile));
  await db.init();
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function registerIpc() {
  const handle:typeof ipcMain.handle=(channel,listener)=>ipcMain.handle(channel,async(e,...args)=>{
    if(e.sender!==mainWindow?.webContents||e.senderFrame!==e.sender.mainFrame)throw Error('Untrusted window')
    guard(staff,channel)
    const version=epoch
    const result=await listener(e,...args)
    if(!channel.startsWith('auth:')&&epoch!==version)throw Error('Session ended')
    return result
  })
  handle('auth:state',()=>db.setupState())
  handle('auth:setup',(_,v:Setup)=>db.setup(v))
  handle('auth:session',()=>staff)
  handle('auth:logout',logout)
  handle('admin:preview',(_,id:string)=>preview(db,id))
  handle('admin:vectors',(_,id:string,password:string,confirm:boolean)=>downloadVectors(db,staff,id,password,confirm))
  handle('adaptive:cameraAllowed',(_,id:string)=>db.getAdaptiveRepository().hasResearchConsent(id,'CAMERA_OBSERVATION'))

  function checkPath(target:string){
    const paths=getAppPaths()
    const real=fs.realpathSync(target)
    if(![paths.learningMaterialsDir,paths.studentRecordsDir].some(root=>real===root||real.startsWith(root+path.sep)))throw Error('Outside classroom folders')
  }
  handle('app:paths', () => getAppPaths());
  handle('app:openPath', async (_e, target: string) => {
    checkPath(target);await shell.openPath(target);
    return true;
  });
  handle('app:selectFile', async (_e, options: any) => {
    const res = await dialog.showOpenDialog(mainWindow!, options);
    if (res.canceled || res.filePaths.length === 0) return null;
    approvedFiles.add(res.filePaths[0]);return res.filePaths[0];
  });
  handle('app:selectDirectory', async () => {
    const res = await dialog.showOpenDialog(mainWindow!, { properties: ['openDirectory'] });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  // Auth (simple local)
  handle('auth:login', async (_e, { username, password }) => {
    logout()
    const version=epoch
    const user=await db.loginTeacher(username,password)
    if(version!==epoch)return null
    staff=user
    return staff
  });

  // Students
  handle('students:list', async (_e, filters) => db.listStudents(filters || {}));
  handle('students:get', async (_e, id: string) => db.getStudent(id));
  handle('students:create', async (_e, payload) => {
    const id = payload.id || `S-${uuidv4().slice(0, 8).toUpperCase()}`;
    const folderName = `${sanitize(payload.name)}_${sanitize(payload.section || 'General')}_${id}`.replace(/\s+/g, '_');
    const folderPath = path.join(getAppPaths().studentRecordsDir, folderName);
    ensureDir(folderPath);
    const student = db.createStudent({ ...payload, id, folder_name: folderName, folder_path: folderPath });
    const profile = {
      id,
      name: payload.name,
      section: payload.section || '',
      grade: payload.grade || '',
      created_at: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(folderPath, 'Student_Profile.json'), JSON.stringify(profile, null, 2), 'utf-8');
    return student;
  });
  handle('students:update', async (_e, payload) => db.updateStudent(payload));

  // Materials / subjects / topics
  handle('materials:list', async () => db.listMaterials());
  handle('materials:add', async (_e, payload) => {
    // copy file into Learning_Materials
    const src = payload.source_path as string;
    if(!approvedFiles.has(src)||!/[.](pdf|png|jpe?g|mp3|wav|mp4|docx|pptx)$/i.test(fs.realpathSync(src)))throw Error('Choose an approved learning material in the file picker.')
    const base = path.basename(src);
    const destDir = path.join(getAppPaths().learningMaterialsDir, sanitize(payload.subject || 'General'));
    ensureDir(destDir);
    const dest = path.join(destDir, `${Date.now()}_${base}`);
    fs.copyFileSync(src, dest);
    return db.addMaterial({ ...payload, stored_path: dest, file_name: base });
  });
  handle('materials:delete', async (_e, id: string) => db.deleteMaterial(id));

  // Activity library
  handle('activities:list', async (_e, filters) => db.listActivities(filters || {}));
  handle('activities:get', async (_e, id: string) => db.getActivity(id));
  handle('activities:create', async (_e, payload) => db.createActivity(payload));
  handle('activities:update', async (_e, payload) => db.updateActivity(payload));
  handle('activities:delete', async (_e, id: string) => db.deleteActivity(id));
  handle('activities:seedDefaults', async () => db.seedDefaultActivities());

  // Question sets
  handle('questionSets:list', async () => db.listQuestionSets());
  handle('questionSets:get', async (_e, id: string) => db.getQuestionSet(id));
  handle('questionSets:create', async (_e, payload) => db.createQuestionSet(payload));
  handle('questionSets:update', async (_e, payload) => db.updateQuestionSet(payload));
  handle('questionSets:delete', async (_e, id: string) => db.deleteQuestionSet(id));

  // Assessments
  handle('assessments:listByStudent', async (_e, studentId: string) => db.listAssessmentsByStudent(studentId));
  handle('assessments:listRecent', async (_e, limit?: number) => db.listRecentAssessments(limit || 12));
  handle('assessments:get', async (_e, id: string) => db.getAssessment(id));
  handle('assessments:getReport', async (_e, id: string) => db.getAssessmentReportData(id));
  handle('assessments:create', async (_e, payload) => {
    const student = db.getStudent(payload.student_id);
    if (!student) throw new Error('Student not found');
    const assessmentId = db.nextAssessmentId(payload.student_id);
    const folderName = assessmentId;
    const assessmentFolder = path.join(student.folder_path, folderName);
    ensureDir(assessmentFolder);
    const assessment = db.createAssessment({
      ...payload,
      id: assessmentId,
      folder_name: folderName,
      folder_path: assessmentFolder,
      status: 'not_started',
      started_at: null,
    });
    // create question folders/files
    const items = db.getQuestionSetItems(payload.question_set_id);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const qFolder = path.join(assessmentFolder, `Question_${String(i + 1).padStart(2, '0')}`);
      ensureDir(qFolder);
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
      fs.writeFileSync(path.join(qFolder, 'Question_Details.json'), JSON.stringify(qDetail, null, 2), 'utf-8');
      db.createAssessmentQuestion({
        assessment_id: assessment.id,
        question_number: i + 1,
        activity_id: item.activity_id,
        question_set_item_id: item.id,
        folder_path: qFolder,
        status: 'pending',
      });
    }
    writeAssessmentMetadata(assessment.id);
    return db.getAssessment(assessment.id);
  });
  handle('assessments:updateStatus', async (_e, payload) => {
    const res = db.updateAssessmentStatus(payload.id, payload.status, payload.ended_at, payload.started_at);
    writeAssessmentMetadata(payload.id);
    return res;
  });
  handle('assessments:getQuestions', async (_e, assessmentId: string) => db.getAssessmentQuestions(assessmentId));

  // Attempts / responses / timing
  handle('attempts:list', async (_e, assessmentQuestionId: string) => db.listAttempts(assessmentQuestionId));
  handle('attempts:start', async (_e, payload) => {
    const attempt = db.startAttempt(payload);
    appendAttemptLog(payload.assessment_question_id, { event: 'start', ...attempt });
    return attempt;
  });
  handle('attempts:complete', async (_e, payload) => {
    const attempt = db.completeAttempt(payload);
    appendAttemptLog(payload.assessment_question_id, { event: 'complete', ...attempt });

    // persist response files
    const q = db.getAssessmentQuestion(payload.assessment_question_id);
    if (q) {
      const attemptNo = payload.attempt_number || (attempt as any).attempt_number;
      if (payload.response_text !== undefined && payload.response_text !== null) {
        saveTextFile(path.join(q.folder_path, `Answer_Attempt_${attemptNo}.txt`), String(payload.response_text));
        saveTextFile(path.join(q.folder_path, 'Answer.txt'), String(payload.response_text));
      }
      if (payload.drawing_data_url) {
        const data = String(payload.drawing_data_url).replace(/^data:image\/png;base64,/, '');
        const buf = Buffer.from(data, 'base64');
        saveBufferFile(path.join(q.folder_path, `Drawing_Attempt_${attemptNo}.png`), buf);
        saveBufferFile(path.join(q.folder_path, 'Drawing.png'), buf);
      }
      if (payload.response_json) {
        saveTextFile(path.join(q.folder_path, `Response_Attempt_${attemptNo}.json`), JSON.stringify(payload.response_json, null, 2));
        saveTextFile(path.join(q.folder_path, 'Response.json'), JSON.stringify(payload.response_json, null, 2));
      }
    }
    return attempt;
  });
  handle('assessments:saveObservation', async (_e, payload) => {
    const r = db.saveObservation(payload);
    writeAssessmentMetadata(payload.assessment_id);
    return r;
  });
  handle('assessments:getObservations', async (_e, assessmentId: string) => db.getObservations(assessmentId));
  handle('assessments:markQuestionStatus', async (_e, payload) => {
    db.updateAssessmentQuestionStatus(payload.assessment_question_id, payload.status);
    writeAssessmentMetadata(payload.assessment_id);
    return true;
  });

  // Reports
  handle('reports:generateDocx', async (_e, assessmentId: string) => {
    const data = db.getAssessmentReportData(assessmentId);
    if (!data) throw new Error('Assessment not found');
    const outPath = path.join(data.assessment.folder_path, 'Assessment_Report.docx');
    await generateAssessmentDocx(data, outPath);
    db.markReportGenerated(assessmentId, outPath);
    writeAssessmentMetadata(assessmentId);
    return outPath;
  });
  handle('reports:getPath', async (_e, assessmentId: string) => {
    const a = db.getAssessment(assessmentId);
    if (!a) return null;
    const p = path.join(a.folder_path, 'Assessment_Report.docx');
    return fs.existsSync(p) ? p : null;
  });
  handle('reports:exportCsv', async (_e, studentId: string) => {
    const csv = db.exportStudentCsv(studentId);
    const student = db.getStudent(studentId);
    if (!student) throw new Error('Student not found');
    const out = path.join(student.folder_path, `Assessments_Export_${Date.now()}.csv`);
    fs.writeFileSync(out, csv, 'utf-8');
    return out;
  });

  // Backup
  handle('backup:export', async () => {
    const destRoot = dialog.showOpenDialogSync(mainWindow!, { properties: ['openDirectory'], title: 'Select backup destination folder' });
    if (!destRoot || destRoot.length === 0) return null;
    if((fs.realpathSync(destRoot[0])+path.sep).startsWith(fs.realpathSync(getAppPaths().dataRoot)+path.sep))throw Error('Choose a destination outside application storage.')
    const dest = path.join(destRoot[0], `Manovikas_Backup_${formatDateForFile(new Date())}`);
    ensureDir(dest);
    // copy db and data dirs
    copyDir(getAppPaths().dataRoot, dest);
    return dest;
  });
  handle('backup:openDataFolder', async () => {
    await shell.openPath(getAppPaths().dataRoot);
    return true;
  });

  // Settings
  handle('settings:get', async () => db.getSettings());
  handle('settings:set', async (_e, payload) => db.setSetting(payload.key, payload.value));

  // Adaptive persistence (Task 5) — narrow typed repository methods only.
  handle('adaptive:saveLearningProfile', async (_e, payload: LearningProfileRecord) =>
    db.getAdaptiveRepository().saveLearningProfile(payload));
  handle('adaptive:getLearningProfile', async (_e, studentId: string) =>
    db.getAdaptiveRepository().getLearningProfile(studentId));
  handle('adaptive:ensureResearchId', async (_e, studentId: string) =>
    db.getAdaptiveRepository().ensureResearchId(studentId));
  handle('adaptive:listConsentRecords', async (_e, studentId?: string) =>
    db.getAdaptiveRepository().listConsentRecords(studentId));
  handle('adaptive:saveConsentRecord', async (_e, payload: ConsentRecordInput) =>
    db.getAdaptiveRepository().saveConsentRecord({...payload,grantedBy:staff!.id}));
  handle('adaptive:hasResearchConsent', async (_e, payload: { studentId: string; consentType?: string }) =>
    db.getAdaptiveRepository().hasResearchConsent(payload.studentId, payload.consentType));

  handle('adaptive:saveSession', async (_e, payload: LearningSessionRecord) =>
    db.getAdaptiveRepository().saveSession(payload));
  handle('adaptive:getSession', async (_e, sessionId: string) =>
    db.getAdaptiveRepository().getSession(sessionId));
  handle('adaptive:saveTrial', async (_e, payload: ActivityTrialRecord) =>
    db.getAdaptiveRepository().saveTrial(payload));
  handle('adaptive:getTrial', async (_e, trialId: string) =>
    db.getAdaptiveRepository().getTrial(trialId));
  handle('adaptive:saveInteractionEvents', async (_e, payload: readonly InteractionEventRecord[]) =>
    db.getAdaptiveRepository().saveInteractionEvents(payload));
  handle('adaptive:saveStimulusEvents', async (_e, payload: readonly StimulusEventRecord[]) =>
    db.getAdaptiveRepository().saveStimulusEvents(payload));
  handle('adaptive:savePerformanceRecord', async (_e, payload: PerformanceRecordInput) =>
    db.getAdaptiveRepository().savePerformanceRecord(payload));
  handle('adaptive:savePerformanceRecords', async (_e, payload: readonly PerformanceRecordInput[]) =>
    db.getAdaptiveRepository().savePerformanceRecords(payload));
  handle('adaptive:saveDecision', async (_e, payload: AdaptationDecisionRecord) =>
    db.getAdaptiveRepository().saveDecision(payload));
  handle('adaptive:saveDecisionOutcome', async (_e, payload: AdaptationOutcomeRecord) =>
    db.getAdaptiveRepository().saveDecisionOutcome(payload));

  handle('adaptive:getSessionHistory', async (_e, payload: { studentId: string; limit?: number }) =>
    db.getAdaptiveRepository().getSessionHistory(payload.studentId, payload.limit));
  handle('adaptive:getGradedWindow', async (_e, payload: { studentId: string; objectiveId: string; limit: number }) =>
    db.getAdaptiveRepository().getGradedWindow(payload.studentId, payload.objectiveId, payload.limit));
  handle('adaptive:getObjectiveHistory', async (_e, payload: { studentId: string; objectiveId: string; limit?: number }) =>
    db.getAdaptiveRepository().getObjectiveHistory(payload.studentId, payload.objectiveId, payload.limit));
  handle('adaptive:getStudentBaseline', async (_e, payload: { studentId: string; objectiveId: string }) =>
    db.getAdaptiveRepository().getStudentBaseline(payload.studentId, payload.objectiveId));
  handle('adaptive:updateStudentBaseline', async (_e, payload: StudentBaselineRecord) =>
    db.getAdaptiveRepository().updateStudentBaseline(payload));
  handle('adaptive:getRecoverableSession', async (_e, studentId?: string) =>
    db.getAdaptiveRepository().getRecoverableSession(studentId));
  handle('adaptive:listRecoverableSessions', async (_e, studentId?: string) =>
    db.getAdaptiveRepository().listRecoverableSessions(studentId));
  handle('adaptive:listInteractionEvents', async (_e, payload: { sessionId: string; limit?: number }) =>
    db.getAdaptiveRepository().listInteractionEvents(payload.sessionId, payload.limit));
  handle('adaptive:listStimulusEvents', async (_e, payload: { sessionId: string; limit?: number }) =>
    db.getAdaptiveRepository().listStimulusEvents(payload.sessionId, payload.limit));
  handle('adaptive:listDecisions', async (_e, payload: { sessionId: string; limit?: number }) =>
    db.getAdaptiveRepository().listDecisions(payload.sessionId, payload.limit));
  handle('adaptive:listDecisionOutcomes', async (_e, decisionId: string) =>
    db.getAdaptiveRepository().listDecisionOutcomes(decisionId));

  handle('adaptive:saveTeacherObservation', async (_e, payload: TeacherObservationRecord) =>
    db.getAdaptiveRepository().saveTeacherObservation(payload));
  handle('adaptive:listTeacherObservations', async (_e, payload: { studentId?: string; limit?: number }) =>
    db.getAdaptiveRepository().listTeacherObservations(payload.studentId, payload.limit));

  handle('adaptive:listAudioProfiles', async (_e) => db.getAdaptiveRepository().listAudioProfiles());
  handle('adaptive:saveAudioProfiles', async (_e, payload:AudioRow[]) => db.getAdaptiveRepository().saveAudioProfiles(payload));
  handle('adaptive:clearAudioProfiles', async (_e) => db.getAdaptiveRepository().clearAudioProfiles());
  handle('adaptive:saveClipEvent', async (_e, payload:ClipEvent) => db.getAdaptiveRepository().saveClipEvent(payload));
  handle('adaptive:deleteClipEvents', async (_e, payload:string) => db.getAdaptiveRepository().deleteClipEvents(payload));
  handle('adaptive:saveVisionObservation', async (_e, payload: VisionObservationInput) =>
    db.getAdaptiveRepository().saveVisionObservation(payload));
  handle('adaptive:getVisionObservation', async (_e, id: string) =>
    db.getAdaptiveRepository().getVisionObservation(id));
  handle('adaptive:listVisionObservations', async (_e, payload: { studentId?: string; limit?: number }) =>
    db.getAdaptiveRepository().listVisionObservations(payload.studentId, payload.limit));
  handle('adaptive:deleteVisionObservation', async (_e, id: string) =>
    db.getAdaptiveRepository().deleteVisionObservation(id));

  handle('adaptive:getRetentionPolicy', async () =>
    db.getAdaptiveRepository().getRetentionPolicy());
  handle('adaptive:setRetentionPolicy', async (_e, policy: AdaptiveRetentionPolicy) =>
    db.getAdaptiveRepository().setRetentionPolicy(policy));
  handle('adaptive:applyRetentionPolicy', async (_e, payload: { policy?: AdaptiveRetentionPolicy; now?: string }) =>
    db.getAdaptiveRepository().applyRetentionPolicy(payload.policy, payload.now));
  handle('adaptive:deleteStudentAdaptiveData', async (_e, studentId: string) =>
    db.getAdaptiveRepository().deleteStudentAdaptiveData(studentId));

  handle('adaptive:exportResearchJson', async (_e, options: ResearchExportOptions) =>
    teacherResearch(db,options,'json'));
  handle('adaptive:exportResearchCsv', async (_e, options: ResearchExportOptions) =>
    teacherResearch(db,options,'csv'));
  handle('adaptive:getSchemaSummary', async () =>
    db.getAdaptiveRepository().getSchemaSummary());

  handle('fs:readTextFile', async (_e, p: string) => {checkPath(p);return readTextFile(p)});
  handle('fs:listDir', async (_e, p: string) => {checkPath(p);return listDir(p)});
}

function writeAssessmentMetadata(assessmentId: string) {
  const data = db.getAssessmentReportData(assessmentId);
  if (!data) return;
  const meta = {
    assessment: data.assessment,
    student: data.student,
    questions: data.questions,
    observations: data.observations,
    exported_at: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(data.assessment.folder_path, 'Assessment_Metadata.json'), JSON.stringify(meta, null, 2), 'utf-8');
}

function appendAttemptLog(assessmentQuestionId: string, entry: any) {
  const q = db.getAssessmentQuestion(assessmentQuestionId);
  if (!q) return;
  const logPath = path.join(q.folder_path, 'Attempts_Log.json');
  let arr: any[] = [];
  if (fs.existsSync(logPath)) {
    try { arr = JSON.parse(fs.readFileSync(logPath, 'utf-8')); } catch { arr = []; }
  }
  arr.push({ ...entry, logged_at: new Date().toISOString() });
  fs.writeFileSync(logPath, JSON.stringify(arr, null, 2), 'utf-8');
}

function sanitize(s: string) {
  return String(s || '').replace(/[^a-zA-Z0-9-_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Item';
}

function safeParse(s: any, fallback: any) {
  try { return s ? JSON.parse(s) : fallback; } catch { return fallback; }
}

function formatDateForFile(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

function copyDir(src: string, dest: string) {
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}
