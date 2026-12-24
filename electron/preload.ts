import type {Setup,Staff} from './lib/access'
import type {preview} from './lib/vectors'
import type { AudioRow, ClipEvent } from './lib/audioTypes';
import { contextBridge, ipcRenderer } from 'electron';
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
  VisionObservationRow,
} from './lib/adaptiveRepositoryTypes';

const api = {
  paths: () => ipcRenderer.invoke('app:paths'),
  openPath: (target: string) => ipcRenderer.invoke('app:openPath', target),
  selectFile: (options: any) => ipcRenderer.invoke('app:selectFile', options),
  selectDirectory: () => ipcRenderer.invoke('app:selectDirectory'),

  login: (username: string, password: string) => ipcRenderer.invoke('auth:login', { username, password }),
  auth:{
    state:():Promise<{required:boolean;previous:boolean;username:string}>=>ipcRenderer.invoke('auth:state'),
    setup:(v:Setup):Promise<void>=>ipcRenderer.invoke('auth:setup',v),
    session:():Promise<Staff|null>=>ipcRenderer.invoke('auth:session'),
    logout:():Promise<void>=>ipcRenderer.invoke('auth:logout')
  },
  admin:{
    preview:(id:string):Promise<ReturnType<typeof preview>>=>ipcRenderer.invoke('admin:preview',id),
    vectors:(id:string,password:string,confirm:boolean):Promise<string>=>ipcRenderer.invoke('admin:vectors',id,password,confirm)
  },

  students: {
    list: (filters?: any) => ipcRenderer.invoke('students:list', filters),
    get: (id: string) => ipcRenderer.invoke('students:get', id),
    create: (payload: any) => ipcRenderer.invoke('students:create', payload),
    update: (payload: any) => ipcRenderer.invoke('students:update', payload),
  },
  materials: {
    list: () => ipcRenderer.invoke('materials:list'),
    add: (payload: any) => ipcRenderer.invoke('materials:add', payload),
    delete: (id: string) => ipcRenderer.invoke('materials:delete', id),
  },
  activities: {
    list: (filters?: any) => ipcRenderer.invoke('activities:list', filters),
    get: (id: string) => ipcRenderer.invoke('activities:get', id),
    create: (payload: any) => ipcRenderer.invoke('activities:create', payload),
    update: (payload: any) => ipcRenderer.invoke('activities:update', payload),
    delete: (id: string) => ipcRenderer.invoke('activities:delete', id),
    seedDefaults: () => ipcRenderer.invoke('activities:seedDefaults'),
  },
  questionSets: {
    list: () => ipcRenderer.invoke('questionSets:list'),
    get: (id: string) => ipcRenderer.invoke('questionSets:get', id),
    create: (payload: any) => ipcRenderer.invoke('questionSets:create', payload),
    update: (payload: any) => ipcRenderer.invoke('questionSets:update', payload),
    delete: (id: string) => ipcRenderer.invoke('questionSets:delete', id),
  },
  assessments: {
    listByStudent: (studentId: string) => ipcRenderer.invoke('assessments:listByStudent', studentId),
    listRecent: (limit?: number) => ipcRenderer.invoke('assessments:listRecent', limit),
    get: (id: string) => ipcRenderer.invoke('assessments:get', id),
    getReport: (id: string) => ipcRenderer.invoke('assessments:getReport', id),
    create: (payload: any) => ipcRenderer.invoke('assessments:create', payload),
    updateStatus: (payload: any) => ipcRenderer.invoke('assessments:updateStatus', payload),
    getQuestions: (assessmentId: string) => ipcRenderer.invoke('assessments:getQuestions', assessmentId),
    saveObservation: (payload: any) => ipcRenderer.invoke('assessments:saveObservation', payload),
    getObservations: (assessmentId: string) => ipcRenderer.invoke('assessments:getObservations', assessmentId),
    markQuestionStatus: (payload: any) => ipcRenderer.invoke('assessments:markQuestionStatus', payload),
  },
  attempts: {
    list: (assessmentQuestionId: string) => ipcRenderer.invoke('attempts:list', assessmentQuestionId),
    start: (payload: any) => ipcRenderer.invoke('attempts:start', payload),
    complete: (payload: any) => ipcRenderer.invoke('attempts:complete', payload),
  },
  reports: {
    generateDocx: (assessmentId: string) => ipcRenderer.invoke('reports:generateDocx', assessmentId),
    getPath: (assessmentId: string) => ipcRenderer.invoke('reports:getPath', assessmentId),
    exportCsv: (studentId: string) => ipcRenderer.invoke('reports:exportCsv', studentId),
  },
  backup: {
    export: () => ipcRenderer.invoke('backup:export'),
    openDataFolder: () => ipcRenderer.invoke('backup:openDataFolder'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (key: string, value: any) => ipcRenderer.invoke('settings:set', { key, value }),
  },
  adaptive: {
    saveLearningProfile: (payload: LearningProfileRecord) => ipcRenderer.invoke('adaptive:saveLearningProfile', payload),
    getLearningProfile: (studentId: string) => ipcRenderer.invoke('adaptive:getLearningProfile', studentId),
    cameraAllowed:(id:string):Promise<boolean>=>ipcRenderer.invoke('adaptive:cameraAllowed',id),
    ensureResearchId: (studentId: string) => ipcRenderer.invoke('adaptive:ensureResearchId', studentId),
    listConsentRecords: (studentId?: string) => ipcRenderer.invoke('adaptive:listConsentRecords', studentId),
    saveConsentRecord: (payload: ConsentRecordInput) => ipcRenderer.invoke('adaptive:saveConsentRecord', payload),
    hasResearchConsent: (studentId: string, consentType?: string) => ipcRenderer.invoke('adaptive:hasResearchConsent', { studentId, consentType }),

    saveSession: (payload: LearningSessionRecord) => ipcRenderer.invoke('adaptive:saveSession', payload),
    getSession: (sessionId: string) => ipcRenderer.invoke('adaptive:getSession', sessionId),
    saveTrial: (payload: ActivityTrialRecord) => ipcRenderer.invoke('adaptive:saveTrial', payload),
    getTrial: (trialId: string) => ipcRenderer.invoke('adaptive:getTrial', trialId),
    saveInteractionEvents: (payload: readonly InteractionEventRecord[]) => ipcRenderer.invoke('adaptive:saveInteractionEvents', payload),
    saveStimulusEvents: (payload: readonly StimulusEventRecord[]) => ipcRenderer.invoke('adaptive:saveStimulusEvents', payload),
    savePerformanceRecord: (payload: PerformanceRecordInput) => ipcRenderer.invoke('adaptive:savePerformanceRecord', payload),
    savePerformanceRecords: (payload: readonly PerformanceRecordInput[]) => ipcRenderer.invoke('adaptive:savePerformanceRecords', payload),
    saveDecision: (payload: AdaptationDecisionRecord) => ipcRenderer.invoke('adaptive:saveDecision', payload),
    saveDecisionOutcome: (payload: AdaptationOutcomeRecord) => ipcRenderer.invoke('adaptive:saveDecisionOutcome', payload),

    getSessionHistory: (studentId: string, limit?: number) => ipcRenderer.invoke('adaptive:getSessionHistory', { studentId, limit }),
    getGradedWindow: (studentId: string, objectiveId: string, limit: number) => ipcRenderer.invoke('adaptive:getGradedWindow', { studentId, objectiveId, limit }),
    getObjectiveHistory: (studentId: string, objectiveId: string, limit?: number) => ipcRenderer.invoke('adaptive:getObjectiveHistory', { studentId, objectiveId, limit }),
    getStudentBaseline: (studentId: string, objectiveId: string) => ipcRenderer.invoke('adaptive:getStudentBaseline', { studentId, objectiveId }),
    updateStudentBaseline: (payload: StudentBaselineRecord) => ipcRenderer.invoke('adaptive:updateStudentBaseline', payload),
    getRecoverableSession: (studentId?: string) => ipcRenderer.invoke('adaptive:getRecoverableSession', studentId),
    listRecoverableSessions: (studentId?: string) => ipcRenderer.invoke('adaptive:listRecoverableSessions', studentId),
    listInteractionEvents: (sessionId: string, limit?: number) => ipcRenderer.invoke('adaptive:listInteractionEvents', { sessionId, limit }),
    listStimulusEvents: (sessionId: string, limit?: number) => ipcRenderer.invoke('adaptive:listStimulusEvents', { sessionId, limit }),
    listDecisions: (sessionId: string, limit?: number) => ipcRenderer.invoke('adaptive:listDecisions', { sessionId, limit }),
    listDecisionOutcomes: (decisionId: string) => ipcRenderer.invoke('adaptive:listDecisionOutcomes', decisionId),

    saveTeacherObservation: (payload: TeacherObservationRecord) => ipcRenderer.invoke('adaptive:saveTeacherObservation', payload),
    listTeacherObservations: (studentId?: string, limit?: number) => ipcRenderer.invoke('adaptive:listTeacherObservations', { studentId, limit }),

    listAudioProfiles: ():Promise<AudioRow[]> => ipcRenderer.invoke('adaptive:listAudioProfiles'),
    saveAudioProfiles: (payload:AudioRow[]):Promise<void> => ipcRenderer.invoke('adaptive:saveAudioProfiles', payload),
    clearAudioProfiles: ():Promise<void> => ipcRenderer.invoke('adaptive:clearAudioProfiles'),
    saveClipEvent: (payload:ClipEvent):Promise<boolean> => ipcRenderer.invoke('adaptive:saveClipEvent', payload),
    deleteClipEvents: (payload:string):Promise<void> => ipcRenderer.invoke('adaptive:deleteClipEvents', payload),
    saveVisionObservation: (payload: VisionObservationInput) => ipcRenderer.invoke('adaptive:saveVisionObservation', payload),
    getVisionObservation: (id: string) => ipcRenderer.invoke('adaptive:getVisionObservation', id),
    listVisionObservations: (studentId?: string, limit?: number) => ipcRenderer.invoke('adaptive:listVisionObservations', { studentId, limit }),
    deleteVisionObservation: (id: string) => ipcRenderer.invoke('adaptive:deleteVisionObservation', id),

    getRetentionPolicy: () => ipcRenderer.invoke('adaptive:getRetentionPolicy'),
    setRetentionPolicy: (policy: AdaptiveRetentionPolicy) => ipcRenderer.invoke('adaptive:setRetentionPolicy', policy),
    applyRetentionPolicy: (policy?: AdaptiveRetentionPolicy, now?: string) => ipcRenderer.invoke('adaptive:applyRetentionPolicy', { policy, now }),
    deleteStudentAdaptiveData: (studentId: string) => ipcRenderer.invoke('adaptive:deleteStudentAdaptiveData', studentId),

    exportResearchJson: (options: ResearchExportOptions) => ipcRenderer.invoke('adaptive:exportResearchJson', options),
    exportResearchCsv: (options: ResearchExportOptions) => ipcRenderer.invoke('adaptive:exportResearchCsv', options),
    getSchemaSummary: () => ipcRenderer.invoke('adaptive:getSchemaSummary'),
  },
  fs: {
    readTextFile: (p: string) => ipcRenderer.invoke('fs:readTextFile', p),
    listDir: (p: string) => ipcRenderer.invoke('fs:listDir', p),
  },
};

contextBridge.exposeInMainWorld('manovikas', api);

export type ManovikasAPI = typeof api;
