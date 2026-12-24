import {digest,matches,type Setup,type Staff} from './access';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import { v4 as uuidv4 } from 'uuid';
import { AdaptiveRepository } from './adaptiveRepository';
import type { AdaptiveSqlValue } from './adaptiveRepositoryTypes';

type Row = Record<string, any>;

function nowIso() { return new Date().toISOString(); }

/**
 * Persistence backend for the database. Implemented for Node/Electron
 * (see electron/lib/storage.ts) and for the browser (IndexedDB).
 */
export type DBStorage = {
  load(): Promise<Uint8Array | null> | Uint8Array | null;
  save(data: Uint8Array): Promise<void> | void;
  locateFile?: (file: string) => string;
};

export class DB {
  private db!: SqlJsDatabase;
  private storage: DBStorage;
  private ready: Promise<void> | null = null;
  private adaptiveRepo: AdaptiveRepository | null = null;

  constructor(storage: DBStorage) {
    this.storage = storage;
  }

  async init() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const SQL = await initSqlJs({
        locateFile: this.storage.locateFile ?? ((file: string) => file),
      });
      const existing = await this.storage.load();
      if (existing) {
        this.db = new SQL.Database(existing);
      } else {
        this.db = new SQL.Database();
      }
      this.migrate();
      this.db.run("PRAGMA secure_delete=ON");
      if(!this.all<Row>('PRAGMA table_info(teachers)').some(x=>x.name==='role')){
        const rows=this.all<Row>('SELECT id,password FROM teachers')
        const upgrades=await Promise.all(rows.map(async r=>[await digest(r.password),r.id]))
        this.transaction(()=>{
          this.db.run("ALTER TABLE teachers ADD COLUMN role TEXT NOT NULL DEFAULT 'teacher'")
          for(const item of upgrades)this.db.run('UPDATE teachers SET password=? WHERE id=?',item)
        })
      }
      this.adaptiveRepo = new AdaptiveRepository({
        exec: (sql) => {
          this.db.run(sql);
        },
        run: (sql, params) => {
          this.db.run(sql, params.length > 0 ? [...params] : undefined);
          return this.db.getRowsModified();
        },
        get: <T>(sql: string, params: readonly AdaptiveSqlValue[]): T | null =>
          this.get<T>(sql, params.length > 0 ? [...params] : []),
        all: <T>(sql: string, params: readonly AdaptiveSqlValue[]): T[] =>
          this.all<T>(sql, params.length > 0 ? [...params] : []),
        transaction: <T>(work: () => T): T => this.transaction(work),
      });
      this.seedDefaultActivities();
      this.seedDefaultQuestionSets();
      await this.storage.save(this.db.export());
    })();
    return this.ready;
  }

  /** Narrow, typed adaptive persistence surface (not generic SQL access). */
  getAdaptiveRepository(): AdaptiveRepository {
    if (!this.adaptiveRepo) throw new Error('Database not initialized.');
    return this.adaptiveRepo;
  }

  private transaction<T>(work: () => T): T {
    this.db.run('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.run('COMMIT');
      this.persist();
      return result;
    } catch (error) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // Ignore rollback failures; the original error is more useful.
      }
      throw error;
    }
  }

  /** Full database snapshot (used for backups). */
  exportSnapshot(): Uint8Array {
    return this.db.export();
  }

  private persist() {
    void this.storage.save(this.db.export());
  }

  private exec(sql: string) {
    this.db.run(sql);
    this.persist();
  }

  private run(sql: string, params: any[] = []) {
    this.db.run(sql, params);
    this.persist();
  }

  private get<T = Row>(sql: string, params: any[] = []): T | null {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    let row: any = null;
    if (stmt.step()) row = stmt.getAsObject();
    stmt.free();
    return row as T | null;
  }

  private all<T = Row>(sql: string, params: any[] = []): T[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: any[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows as T[];
  }

  private migrate() {
    this.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS teachers (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        display_name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        section TEXT,
        grade TEXT,
        notes TEXT,
        folder_name TEXT NOT NULL,
        folder_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS materials (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT,
        topic TEXT,
        type TEXT,
        file_name TEXT,
        stored_path TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        instructions TEXT,
        instructions_ml TEXT,
        config_json TEXT,
        is_builtin INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS question_sets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS question_set_items (
        id TEXT PRIMARY KEY,
        question_set_id TEXT NOT NULL,
        activity_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        instructions_override TEXT,
        config_json TEXT,
        FOREIGN KEY(question_set_id) REFERENCES question_sets(id),
        FOREIGN KEY(activity_id) REFERENCES activities(id)
      );
      CREATE TABLE IF NOT EXISTS assessments (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        question_set_id TEXT NOT NULL,
        question_set_name TEXT,
        folder_name TEXT NOT NULL,
        folder_path TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT,
        ended_at TEXT,
        planned_duration_minutes INTEGER,
        report_path TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(student_id) REFERENCES students(id),
        FOREIGN KEY(question_set_id) REFERENCES question_sets(id)
      );
      CREATE TABLE IF NOT EXISTS assessment_questions (
        id TEXT PRIMARY KEY,
        assessment_id TEXT NOT NULL,
        question_number INTEGER NOT NULL,
        activity_id TEXT NOT NULL,
        question_set_item_id TEXT,
        folder_path TEXT NOT NULL,
        status TEXT NOT NULL,
        total_active_ms INTEGER NOT NULL DEFAULT 0,
        started_at TEXT,
        completed_at TEXT,
        FOREIGN KEY(assessment_id) REFERENCES assessments(id),
        FOREIGN KEY(activity_id) REFERENCES activities(id)
      );
      CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        assessment_question_id TEXT NOT NULL,
        attempt_number INTEGER NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        duration_ms INTEGER,
        response_text TEXT,
        response_json TEXT,
        drawing_path TEXT,
        is_correct INTEGER,
        notes TEXT,
        FOREIGN KEY(assessment_question_id) REFERENCES assessment_questions(id)
      );
      CREATE TABLE IF NOT EXISTS observations (
        id TEXT PRIMARY KEY,
        assessment_id TEXT NOT NULL,
        assessment_question_id TEXT,
        observation_type TEXT,
        assistance_level TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY(assessment_id) REFERENCES assessments(id)
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );
    `);
    this.exec(`
      -- Task 5 adaptive persistence (additive, idempotent; existing tables preserved).
      CREATE TABLE IF NOT EXISTS learning_profiles (
        student_id TEXT PRIMARY KEY,
        research_id TEXT UNIQUE,
        communication_method TEXT NOT NULL DEFAULT 'UNSPECIFIED',
        instruction_language TEXT NOT NULL DEFAULT 'both',
        narration_enabled INTEGER,
        narration_language TEXT,
        preferences_json TEXT NOT NULL DEFAULT '{}',
        accessibility_json TEXT NOT NULL DEFAULT '{}',
        teacher_verified INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS learning_sessions (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        assessment_id TEXT,
        mode TEXT NOT NULL,
        state TEXT NOT NULL,
        objective_ids_json TEXT NOT NULL DEFAULT '[]',
        activity_ids_json TEXT NOT NULL DEFAULT '[]',
        config_json TEXT NOT NULL DEFAULT '{}',
        current_trial_id TEXT,
        resume_state_json TEXT,
        started_at TEXT,
        paused_at TEXT,
        ended_at TEXT,
        last_heartbeat_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(assessment_id) REFERENCES assessments(id) ON DELETE SET NULL
      );
      CREATE TABLE IF NOT EXISTS activity_trials (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        activity_id TEXT,
        objective_id TEXT,
        phase TEXT NOT NULL,
        status TEXT NOT NULL,
        assistance_type TEXT NOT NULL DEFAULT 'NONE',
        outcome TEXT,
        first_attempt_correct INTEGER,
        attempt_number INTEGER,
        started_at TEXT NOT NULL,
        paused_at TEXT,
        ended_at TEXT,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS interaction_events (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        trial_id TEXT,
        objective_id TEXT,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL DEFAULT '{}',
        effective_config_hash TEXT,
        stimulus_id TEXT,
        occurred_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        dedupe_key TEXT,
        source TEXT,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS stimulus_events (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        trial_id TEXT,
        activity_id TEXT,
        objective_id TEXT,
        stimulus_type TEXT NOT NULL,
        language TEXT,
        content_json TEXT NOT NULL DEFAULT '{}',
        adaptation_decision_id TEXT,
        presented_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        dedupe_key TEXT,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS performance_records (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        trial_id TEXT NOT NULL,
        objective_id TEXT NOT NULL,
        outcome TEXT NOT NULL,
        assistance_type TEXT NOT NULL,
        attempt_number INTEGER NOT NULL,
        is_first_attempt INTEGER NOT NULL,
        assistance_requested INTEGER NOT NULL,
        response_classification TEXT,
        adaptation_decision_ids_json TEXT NOT NULL DEFAULT '[]',
        recorded_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        dedupe_key TEXT,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE,
        FOREIGN KEY(trial_id) REFERENCES activity_trials(id) ON DELETE CASCADE
      );
      -- Task 8B: aggregated camera observation records (additive; only
      -- aggregate measurements are stored, never frames or landmarks).

      CREATE TABLE IF NOT EXISTS audio_feature_profiles (
        asset_id TEXT PRIMARY KEY, content_hash TEXT NOT NULL, analysis_version TEXT NOT NULL,
        profile_json TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audio_playback_events (
        id TEXT PRIMARY KEY, student_id TEXT NOT NULL, session_id TEXT NOT NULL,
        trial_id TEXT NOT NULL REFERENCES activity_trials(id) ON DELETE CASCADE,
        activity_id TEXT NOT NULL, asset_id TEXT NOT NULL, source TEXT NOT NULL,
        requested INTEGER NOT NULL, started INTEGER, ended INTEGER NOT NULL,
        status TEXT NOT NULL, volume REAL NOT NULL, rate REAL NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_clip_trial ON audio_playback_events(student_id,session_id,trial_id,started);
      CREATE TRIGGER IF NOT EXISTS delete_trial_clips AFTER DELETE ON activity_trials
        BEGIN DELETE FROM audio_playback_events WHERE trial_id=OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS delete_student_clips AFTER DELETE ON students
        BEGIN DELETE FROM audio_playback_events WHERE student_id=OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS delete_session_clips AFTER DELETE ON learning_sessions
        BEGIN DELETE FROM audio_playback_events WHERE session_id=OLD.id; END;
      CREATE VIEW IF NOT EXISTS audio_response_associations AS
        SELECT p.id AS playback_id, i.id AS interaction_id, i.event_type,
          ROUND((julianday(i.occurred_at)-2440587.5)*86400000)-p.started AS latency_ms,
          t.outcome, t.attempt_number
        FROM audio_playback_events p JOIN interaction_events i
          ON p.student_id=i.student_id AND p.session_id=i.session_id AND p.trial_id=i.trial_id
        JOIN activity_trials t ON t.id=p.trial_id AND t.activity_id=p.activity_id
        WHERE p.started IS NOT NULL AND p.source NOT LIKE '%FEEDBACK'
          AND i.event_type IN ('TARGET_SELECTED','ANSWER_SUBMITTED','ATTEMPT_COMPLETED','SKIPPED','ASSISTANCE_REQUESTED','INSTRUCTION_REPLAYED')
          AND ROUND((julianday(i.occurred_at)-2440587.5)*86400000)>=p.started
          AND NOT EXISTS(SELECT 1 FROM audio_playback_events n WHERE n.trial_id=p.trial_id
            AND n.session_id=p.session_id AND n.student_id=p.student_id AND n.started>p.started
            AND n.started<=ROUND((julianday(i.occurred_at)-2440587.5)*86400000));
      CREATE TABLE IF NOT EXISTS vision_observations (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        trial_id TEXT,
        activity_id TEXT,
        research_participant_id TEXT,
        stimulus_id TEXT,
        window_start INTEGER NOT NULL,
        window_end INTEGER NOT NULL,
        valid_sample_count INTEGER NOT NULL DEFAULT 0,
        missing_sample_count INTEGER NOT NULL DEFAULT 0,
        mean_yaw REAL,
        mean_pitch REAL,
        mean_roll REAL,
        orientation_change REAL,
        movement_magnitude REAL,
        movement_frequency REAL,
        relative_face_size_change REAL,
        tracking_quality TEXT NOT NULL DEFAULT 'UNKNOWN',
        observation_status TEXT NOT NULL DEFAULT 'UNKNOWN',
        configuration_version TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        dedupe_key TEXT,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_vision_observations_dedupe
        ON vision_observations(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_vision_session ON vision_observations(session_id);
      CREATE INDEX IF NOT EXISTS idx_vision_student ON vision_observations(student_id);
      CREATE TRIGGER IF NOT EXISTS vision_delete_student AFTER DELETE ON students
        BEGIN DELETE FROM vision_observations WHERE student_id = OLD.id; END;
      CREATE TRIGGER IF NOT EXISTS vision_delete_session AFTER DELETE ON learning_sessions
        BEGIN DELETE FROM vision_observations WHERE session_id = OLD.id; END;
      CREATE TABLE IF NOT EXISTS adaptation_decisions (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        trial_id TEXT,
        objective_id TEXT,
        rule_id TEXT NOT NULL,
        rule_version TEXT NOT NULL,
        priority INTEGER NOT NULL,
        recommended_action TEXT NOT NULL,
        reason TEXT NOT NULL,
        evidence_json TEXT NOT NULL DEFAULT '{}',
        previous_configuration_json TEXT NOT NULL DEFAULT '{}',
        proposed_configuration_json TEXT NOT NULL DEFAULT '{}',
        changed_variables_json TEXT NOT NULL DEFAULT '[]',
        requires_teacher_approval INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        evidence_key TEXT,
        decided_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY(session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS adaptation_outcomes (
        id TEXT PRIMARY KEY,
        decision_id TEXT NOT NULL,
        outcome_status TEXT NOT NULL,
        teacher_id TEXT,
        reason TEXT,
        observed_effect_json TEXT NOT NULL DEFAULT 'null',
        resolved_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        dedupe_key TEXT,
        FOREIGN KEY(decision_id) REFERENCES adaptation_decisions(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS student_baselines (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        objective_id TEXT NOT NULL,
        window_size INTEGER NOT NULL,
        sample_size INTEGER NOT NULL,
        success_rate REAL NOT NULL,
        band TEXT NOT NULL,
        computed_at TEXT NOT NULL,
        evidence_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(student_id, objective_id),
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS consent_records (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        consent_type TEXT NOT NULL,
        granted INTEGER NOT NULL,
        granted_by TEXT,
        granted_at TEXT NOT NULL,
        expires_at TEXT,
        withdrawn_at TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        dedupe_key TEXT,
        FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
      );

      -- Teacher observations reuse the existing observations table (no duplicate table).
      CREATE VIEW IF NOT EXISTS teacher_observations AS
      SELECT
        o.id AS id,
        a.student_id AS student_id,
        o.assessment_id AS assessment_id,
        o.assessment_question_id AS assessment_question_id,
        o.observation_type AS observation_type,
        o.assistance_level AS assistance_level,
        o.notes AS notes,
        o.created_at AS created_at
      FROM observations o
      LEFT JOIN assessments a ON a.id = o.assessment_id;

      CREATE INDEX IF NOT EXISTS idx_learning_sessions_student_time ON learning_sessions(student_id, started_at);
      CREATE INDEX IF NOT EXISTS idx_learning_sessions_state ON learning_sessions(state);
      CREATE INDEX IF NOT EXISTS idx_activity_trials_session ON activity_trials(session_id, started_at);
      CREATE INDEX IF NOT EXISTS idx_activity_trials_student_objective ON activity_trials(student_id, objective_id, started_at);
      CREATE INDEX IF NOT EXISTS idx_interaction_events_student_time ON interaction_events(student_id, occurred_at);
      CREATE INDEX IF NOT EXISTS idx_interaction_events_session_time ON interaction_events(session_id, occurred_at);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_interaction_events_dedupe ON interaction_events(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_stimulus_events_session_time ON stimulus_events(session_id, presented_at);
      CREATE INDEX IF NOT EXISTS idx_stimulus_events_student_objective ON stimulus_events(student_id, objective_id, presented_at);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_stimulus_events_dedupe ON stimulus_events(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_performance_records_student_objective ON performance_records(student_id, objective_id, recorded_at);
      CREATE INDEX IF NOT EXISTS idx_performance_records_session ON performance_records(session_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_performance_records_natural ON performance_records(session_id, trial_id, objective_id, attempt_number);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_performance_records_dedupe ON performance_records(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_adaptation_decisions_session_time ON adaptation_decisions(session_id, decided_at);
      CREATE INDEX IF NOT EXISTS idx_adaptation_decisions_student_objective ON adaptation_decisions(student_id, objective_id, decided_at);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_adaptation_decisions_evidence ON adaptation_decisions(session_id, evidence_key, status) WHERE evidence_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_adaptation_outcomes_decision ON adaptation_outcomes(decision_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_adaptation_outcomes_unique ON adaptation_outcomes(decision_id, outcome_status);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_adaptation_outcomes_dedupe ON adaptation_outcomes(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_student_baselines_student ON student_baselines(student_id, objective_id);
      CREATE INDEX IF NOT EXISTS idx_consent_records_student ON consent_records(student_id, consent_type, granted_at);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_consent_records_dedupe ON consent_records(dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_observations_assessment ON observations(assessment_id);
    `);
  }

  // --- Auth ---
  private settingUp=false
  setupState(){
    const hasAdmin=!!this.get("SELECT id FROM teachers WHERE role='admin'")
    const legacy=this.get<Row>("SELECT username FROM teachers WHERE role='teacher' ORDER BY created_at LIMIT 1")
    return {required:!hasAdmin,previous:!hasAdmin&&!!legacy,username:legacy?.username??'teacher'}
  }
  async setup(input:Setup){
    const state=this.setupState()
    if(!state.required||this.settingUp)throw Error('Setup unavailable')
    this.settingUp=true
    try{
      const {teacherPassword,adminPassword,previous}=input
      if([teacherPassword,adminPassword].some(x=>typeof x!=='string'||x.trim().length<12||x.length>128)||teacherPassword===adminPassword)throw Error('Choose distinct passwords of 12–128 characters')
      const legacy=this.get<Row>("SELECT * FROM teachers WHERE username=?",[state.username])
      if(legacy&&(!previous||!await matches(previous,legacy.password)))throw Error('Existing teacher password required')
      const [t,a]=await Promise.all([digest(teacherPassword),digest(adminPassword)])
      this.transaction(()=>{
        const insert=(username:string,hash:string,role:string)=>this.db.run('INSERT INTO teachers(id,username,password,display_name,created_at,role) VALUES(?,?,?,?,?,?)',[uuidv4(),username,hash,role==='admin'?'Administrator':'Teacher',nowIso(),role])
        if(legacy)this.db.run('UPDATE teachers SET password=? WHERE id=?',[t,legacy.id])
        else insert('teacher',t,'teacher')
        insert('admin',a,'admin')
      })
    }finally{this.settingUp=false}
  }
  private failures=0
  private blockedUntil=0
  async loginTeacher(username:string,password:string):Promise<Staff|null>{
    if(this.setupState().required||Date.now()<this.blockedUntil||typeof username!=='string'||typeof password!=='string')return null
    const row=this.get<Row>('SELECT * FROM teachers WHERE username=?',[username])
    if(!row||!await matches(password,row.password)){
      if(++this.failures>=6){this.blockedUntil=Date.now()+30000;this.failures=0}
      return null
    }
    this.failures=0
    return {id:row.id,username:row.username,display_name:row.display_name,role:row.role}
  }
  async verifyAdmin(id:string,username:string,password:string){
    const user=await this.loginTeacher(username,password)
    return !!user&&user.role==='admin'&&user.id===id
  }

  // --- Students ---
  listStudents(filters: { search?: string; section?: string; grade?: string }) {
    let sql = 'SELECT * FROM students WHERE is_active = 1';
    const params: any[] = [];
    if (filters.search) { sql += ' AND lower(name) LIKE ?'; params.push(`%${filters.search.toLowerCase()}%`); }
    if (filters.section) { sql += ' AND section = ?'; params.push(filters.section); }
    if (filters.grade) { sql += ' AND grade = ?'; params.push(filters.grade); }
    sql += ' ORDER BY created_at DESC';
    return this.all(sql, params);
  }

  getStudent(id: string) { return this.get('SELECT * FROM students WHERE id = ?', [id]); }

  createStudent(payload: any) {
    const now = nowIso();
    this.run(
      `INSERT INTO students (id, name, section, grade, notes, folder_name, folder_path, created_at, updated_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [payload.id, payload.name, payload.section || '', payload.grade || '', payload.notes || '', payload.folder_name, payload.folder_path, now, now]
    );
    return this.getStudent(payload.id);
  }

  updateStudent(payload: any) {
    this.run(
      `UPDATE students SET name=?, section=?, grade=?, notes=?, updated_at=? WHERE id=?`,
      [payload.name, payload.section || '', payload.grade || '', payload.notes || '', nowIso(), payload.id]
    );
    return this.getStudent(payload.id);
  }

  // --- Materials ---
  listMaterials() { return this.all('SELECT * FROM materials ORDER BY created_at DESC'); }
  addMaterial(payload: any) {
    const id = uuidv4();
    this.run(`INSERT INTO materials (id,title,subject,topic,type,file_name,stored_path,created_at) VALUES (?,?,?,?,?,?,?,?)`,
      [id, payload.title, payload.subject || '', payload.topic || '', payload.type || '', payload.file_name || '', payload.stored_path || '', nowIso()]);
    return this.get('SELECT * FROM materials WHERE id = ?', [id]);
  }
  deleteMaterial(id: string) { this.run('DELETE FROM materials WHERE id=?', [id]); return true; }

  // --- Activities ---
  listActivities(filters: { category?: string; search?: string }) {
    let sql = 'SELECT * FROM activities WHERE 1=1';
    const params: any[] = [];
    if (filters.category) { sql += ' AND category = ?'; params.push(filters.category); }
    if (filters.search) { sql += ' AND lower(title) LIKE ?'; params.push(`%${filters.search.toLowerCase()}%`); }
    sql += ' ORDER BY category, created_at DESC';
    const rows = this.all(sql, params);
    return rows.map(r => ({ ...r, config: safeParse(r.config_json, {}) }));
  }
  getActivity(id: string) {
    const r = this.get<any>('SELECT * FROM activities WHERE id = ?', [id]);
    if (!r) return null;
    return { ...r, config: safeParse(r.config_json, {}) };
  }
  createActivity(payload: any) {
    const id = payload.id || uuidv4();
    const now = nowIso();
    this.run(`INSERT INTO activities (id,category,title,instructions,instructions_ml,config_json,is_builtin,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`,
      [id, payload.category, payload.title, payload.instructions || '', payload.instructions_ml || '', JSON.stringify(payload.config || {}), payload.is_builtin ? 1 : 0, now, now]);
    return this.getActivity(id);
  }
  updateActivity(payload: any) {
    this.run(`UPDATE activities SET category=?, title=?, instructions=?, instructions_ml=?, config_json=?, updated_at=? WHERE id=?`,
      [payload.category, payload.title, payload.instructions || '', payload.instructions_ml || '', JSON.stringify(payload.config || {}), nowIso(), payload.id]);
    return this.getActivity(payload.id);
  }
  deleteActivity(id: string) { this.run('DELETE FROM activities WHERE id=?', [id]); return true; }

  seedDefaultActivities() {
    const defaults = defaultActivities();
    for (const a of defaults) {
      const exists = this.get<any>('SELECT id, is_builtin FROM activities WHERE id = ?', [a.id]);
      if (!exists) this.createActivity(a);
      else if (exists.is_builtin) {
        // Built-in activities are read-only in the UI, so it is safe (and useful)
        // to refresh them with improved colours, Malayalam text and new modes.
        this.run(
          `UPDATE activities SET category=?, title=?, instructions=?, instructions_ml=?, config_json=?, updated_at=? WHERE id=?`,
          [a.category, a.title, a.instructions || '', a.instructions_ml || '', JSON.stringify(a.config || {}), nowIso(), a.id]
        );
      }
    }
    return this.listActivities({});
  }

  seedDefaultQuestionSets() {
    const existing = this.get<any>('SELECT COUNT(*) as c FROM question_sets');
    if ((existing?.c || 0) > 0) return this.listQuestionSets();
    this.createQuestionSet({
      name: 'Colours & Fun (5 rounds)',
      description: 'Auto-running colour activities with Malayalam audio and cheerful feedback.',
      items: [
        { activity_id: 'builtin-color-identify' },
        { activity_id: 'builtin-color-hunt' },
        { activity_id: 'builtin-color-match' },
        { activity_id: 'builtin-color-picture' },
        { activity_id: 'builtin-color-fill-heart' },
      ],
    });
    this.createQuestionSet({
      name: 'Everyday Skills (8 rounds)',
      description: 'A friendly mix of mouse, keyboard, number and drawing activities.',
      items: [
        { activity_id: 'builtin-mouse-single-click' },
        { activity_id: 'builtin-mouse-double-click' },
        { activity_id: 'builtin-kb-type-name' },
        { activity_id: 'builtin-num-recognize' },
        { activity_id: 'builtin-num-count' },
        { activity_id: 'builtin-alpha-recognize' },
        { activity_id: 'builtin-pic-identify' },
        { activity_id: 'builtin-draw-color-shape' },
      ],
    });
    return this.listQuestionSets();
  }

  // --- Question sets ---
  listQuestionSets() {
    const sets = this.all<any>('SELECT * FROM question_sets ORDER BY updated_at DESC');
    return sets.map(s => ({ ...s, item_count: this.get<any>('SELECT COUNT(*) as c FROM question_set_items WHERE question_set_id=?', [s.id])?.c || 0 }));
  }
  getQuestionSet(id: string) {
    const set = this.get<any>('SELECT * FROM question_sets WHERE id=?', [id]);
    if (!set) return null;
    const items = this.getQuestionSetItems(id);
    return { ...set, items };
  }
  getQuestionSetItems(questionSetId: string) {
    const rows = this.all<any>(`SELECT qsi.*, a.title as activity_title, a.category as activity_category, a.instructions as activity_instructions, a.config_json as activity_config_json
      FROM question_set_items qsi JOIN activities a ON a.id = qsi.activity_id WHERE qsi.question_set_id=? ORDER BY qsi.position ASC`, [questionSetId]);
    return rows.map(r => ({ ...r, config: safeParse(r.config_json, {}), activity_config: safeParse(r.activity_config_json, {}) }));
  }
  createQuestionSet(payload: any) {
    const id = payload.id || uuidv4();
    const now = nowIso();
    this.run(`INSERT INTO question_sets (id,name,description,created_at,updated_at) VALUES (?,?,?,?,?)`,
      [id, payload.name, payload.description || '', now, now]);
    this.replaceQuestionSetItems(id, payload.items || []);
    return this.getQuestionSet(id);
  }
  updateQuestionSet(payload: any) {
    this.run(`UPDATE question_sets SET name=?, description=?, updated_at=? WHERE id=?`,
      [payload.name, payload.description || '', nowIso(), payload.id]);
    this.replaceQuestionSetItems(payload.id, payload.items || []);
    return this.getQuestionSet(payload.id);
  }
  replaceQuestionSetItems(setId: string, items: any[]) {
    this.run('DELETE FROM question_set_items WHERE question_set_id=?', [setId]);
    items.forEach((item: any, idx: number) => {
      this.run(`INSERT INTO question_set_items (id,question_set_id,activity_id,position,instructions_override,config_json) VALUES (?,?,?,?,?,?)`,
        [uuidv4(), setId, item.activity_id, idx + 1, item.instructions_override || '', JSON.stringify(item.config || {})]);
    });
    this.persist();
  }
  deleteQuestionSet(id: string) {
    this.run('DELETE FROM question_set_items WHERE question_set_id=?', [id]);
    this.run('DELETE FROM question_sets WHERE id=?', [id]);
    return true;
  }

  // --- Assessments ---
  nextAssessmentId(studentId: string): string {
    const uuid = uuidv4();
    const existing = this.get<any>('SELECT id FROM assessments WHERE id=? AND student_id=?', [uuid, studentId]);
    if (existing) return this.nextAssessmentId(studentId);
    return uuid;
  }
  createAssessment(payload: any) {
    const now = nowIso();
    this.run(`INSERT INTO assessments (id,student_id,question_set_id,question_set_name,folder_name,folder_path,status,started_at,ended_at,planned_duration_minutes,report_path,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [payload.id, payload.student_id, payload.question_set_id, payload.question_set_name || '', payload.folder_name, payload.folder_path, payload.status, payload.started_at || null, payload.ended_at || null, payload.planned_duration_minutes || null, payload.report_path || null, now, now]);
    return this.getAssessment(payload.id);
  }
  getAssessment(id: string) { return this.get<any>('SELECT * FROM assessments WHERE id=?', [id]); }
  listAssessmentsByStudent(studentId: string) {
    return this.all<any>(`SELECT a.*,
      (SELECT COUNT(*) FROM attempts t JOIN assessment_questions q ON q.id=t.assessment_question_id WHERE q.assessment_id=a.id AND t.is_correct IN (0,1)) AS graded_count,
      (SELECT COUNT(*) FROM attempts t JOIN assessment_questions q ON q.id=t.assessment_question_id WHERE q.assessment_id=a.id AND t.is_correct=1) AS correct_count, (SELECT COUNT(*) FROM assessment_questions q WHERE q.assessment_id=a.id) as question_count,
      (SELECT COUNT(*) FROM assessment_questions q WHERE q.assessment_id=a.id AND q.status='completed') as completed_count
      FROM assessments a WHERE a.student_id=? ORDER BY a.created_at DESC`, [studentId]);
  }
  listRecentAssessments(limit = 12) {
    return this.all<any>(`SELECT a.*, s.name as student_name, s.section as student_section, s.grade as student_grade,
      (SELECT COUNT(*) FROM assessment_questions q WHERE q.assessment_id=a.id) as question_count,
      (SELECT COUNT(*) FROM assessment_questions q WHERE q.assessment_id=a.id AND q.status='completed') as completed_count,
      (SELECT COALESCE(SUM(q.total_active_ms),0) FROM assessment_questions q WHERE q.assessment_id=a.id) as total_active_ms,
      (SELECT COUNT(*) FROM attempts at JOIN assessment_questions q2 ON q2.id=at.assessment_question_id WHERE q2.assessment_id=a.id AND at.is_correct IN (0,1)) as graded_count,
      (SELECT COUNT(*) FROM attempts at JOIN assessment_questions q2 ON q2.id=at.assessment_question_id WHERE q2.assessment_id=a.id) as attempt_count,
      (SELECT COUNT(*) FROM attempts at JOIN assessment_questions q2 ON q2.id=at.assessment_question_id WHERE q2.assessment_id=a.id AND at.is_correct=1) as correct_count
      FROM assessments a JOIN students s ON s.id = a.student_id
      ORDER BY a.created_at DESC, a.updated_at DESC LIMIT ?`, [Math.max(1, limit)]);
  }
  updateAssessmentStatus(id: string, status: string, endedAt?: string, startedAt?: string) {
    const existing = this.getAssessment(id);
    const nextStartedAt = startedAt ?? existing?.started_at ?? null;
    const nextEndedAt = endedAt ?? existing?.ended_at ?? null;
    this.run(
      `UPDATE assessments SET status=?, started_at=?, ended_at=?, updated_at=? WHERE id=?`,
      [status, nextStartedAt, nextEndedAt, nowIso(), id]
    );
    return this.getAssessment(id);
  }
  markReportGenerated(id: string, reportPath: string) {
    this.run('UPDATE assessments SET report_path=?, updated_at=? WHERE id=?', [reportPath, nowIso(), id]);
  }
  createAssessmentQuestion(payload: any) {
    const id = uuidv4();
    this.run(`INSERT INTO assessment_questions (id,assessment_id,question_number,activity_id,question_set_item_id,folder_path,status,total_active_ms)
      VALUES (?,?,?,?,?,?,?,0)`, [id, payload.assessment_id, payload.question_number, payload.activity_id, payload.question_set_item_id || null, payload.folder_path, payload.status || 'pending']);
    return id;
  }
  getAssessmentQuestions(assessmentId: string) {
    const rows = this.all<any>(`SELECT aq.*, a.title as activity_title, a.category as activity_category, a.instructions as activity_instructions, a.instructions_ml as activity_instructions_ml, a.config_json as activity_config_json, qsi.config_json as item_config_json, qsi.instructions_override as item_instructions_override
      FROM assessment_questions aq
      JOIN activities a ON a.id = aq.activity_id
      LEFT JOIN question_set_items qsi ON qsi.id = aq.question_set_item_id
      WHERE aq.assessment_id=? ORDER BY aq.question_number ASC`, [assessmentId]);
    return rows.map(r => {
      const baseConfig = safeParse(r.activity_config_json, {});
      const itemConfig = safeParse(r.item_config_json, {});
      const override = typeof r.item_instructions_override === 'string' ? r.item_instructions_override.trim() : '';
      return {
        ...r,
        activity_instructions: override || r.activity_instructions,
        config: { ...baseConfig, ...itemConfig },
      };
    });
  }
  getAssessmentQuestion(id: string) { return this.get<any>('SELECT * FROM assessment_questions WHERE id=?', [id]); }
  updateAssessmentQuestionStatus(id: string, status: string) {
    const q = this.getAssessmentQuestion(id);
    const completedAt = status === 'completed' ? nowIso() : q?.completed_at || null;
    const startedAt = q?.started_at || nowIso();
    this.run('UPDATE assessment_questions SET status=?, started_at=?, completed_at=? WHERE id=?', [status, startedAt, completedAt, id]);
  }
  addQuestionActiveTime(id: string, deltaMs: number) {
    this.run('UPDATE assessment_questions SET total_active_ms = COALESCE(total_active_ms,0) + ? WHERE id=?', [Math.max(0, Math.round(deltaMs)), id]);
  }

  // --- Attempts ---
  listAttempts(assessmentQuestionId: string) {
    return this.all<any>('SELECT * FROM attempts WHERE assessment_question_id=? ORDER BY attempt_number ASC', [assessmentQuestionId]);
  }
  startAttempt(payload: any) {
    const id = uuidv4();
    const countRow = this.get<any>('SELECT COUNT(*) as c FROM attempts WHERE assessment_question_id=?', [payload.assessment_question_id]);
    const attemptNumber = (countRow?.c || 0) + 1;
    const startedAt = payload.started_at || nowIso();
    this.run(`INSERT INTO attempts (id,assessment_question_id,attempt_number,started_at) VALUES (?,?,?,?)`,
      [id, payload.assessment_question_id, attemptNumber, startedAt]);
    // mark question in progress
    this.updateAssessmentQuestionStatus(payload.assessment_question_id, 'in_progress');
    return this.get('SELECT * FROM attempts WHERE id=?', [id]);
  }
  completeAttempt(payload: any) {
    const attempt = this.get<any>('SELECT * FROM attempts WHERE id=?', [payload.attempt_id]);
    if (!attempt) throw new Error('Attempt not found');
    const completedAt = payload.completed_at || nowIso();
    const started = new Date(attempt.started_at).getTime();
    const ended = new Date(completedAt).getTime();
    const duration = typeof payload.duration_ms === 'number' ? Math.max(0, Math.round(payload.duration_ms)) : Math.max(0, ended - started);
    this.run(`UPDATE attempts SET completed_at=?, duration_ms=?, response_text=?, response_json=?, drawing_path=?, is_correct=?, notes=? WHERE id=?`,
      [completedAt, duration, payload.response_text ?? null, payload.response_json ? JSON.stringify(payload.response_json) : null, payload.drawing_path ?? null,
        payload.is_correct === true || payload.is_correct === 1
          ? 1
          : payload.is_correct === false || payload.is_correct === 0
            ? 0
            : null, payload.notes ?? null, payload.attempt_id]);
    this.addQuestionActiveTime(payload.assessment_question_id, duration);
    // also mark question completed/answered at least once
    this.run('UPDATE assessment_questions SET status=?, started_at=COALESCE(started_at, ?) WHERE id=?', ['attempted', attempt.started_at, payload.assessment_question_id]);
    return this.get('SELECT * FROM attempts WHERE id=?', [payload.attempt_id]);
  }

  // --- Observations ---
  saveObservation(payload: any) {
    const id = payload.id || uuidv4();
    this.run(`INSERT INTO observations (id,assessment_id,assessment_question_id,observation_type,assistance_level,notes,created_at)
      VALUES (?,?,?,?,?,?,?)`, [id, payload.assessment_id, payload.assessment_question_id || null, payload.observation_type || '', payload.assistance_level || '', payload.notes || '', nowIso()]);
    return this.get('SELECT * FROM observations WHERE id=?', [id]);
  }
  getObservations(assessmentId: string) {
    return this.all<any>('SELECT * FROM observations WHERE assessment_id=? ORDER BY created_at DESC', [assessmentId]);
  }

  // --- Settings ---
  getSettings() {
    const rows = this.all<any>('SELECT key, value FROM settings');
    const out: Record<string, any> = {
      reduceMotion: false,
      language: 'ml',
      teacherName: 'Teacher',
      musicEnabled: false,
      soundEffects: false,
      voiceNarration: true,
      narrationLanguage: 'ml',
      autoAdvance: true,
    };
    for (const r of rows) {
      try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; }
    }
    return out;
  }
  setSetting(key: string, value: any) {
    this.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, JSON.stringify(value)]);
    return this.getSettings();
  }

  // --- Report data / export ---
  getAssessmentReportData(assessmentId: string) {
    const assessment = this.get<any>('SELECT * FROM assessments WHERE id=?', [assessmentId]);
    if (!assessment) return null;
    const student = this.get<any>('SELECT * FROM students WHERE id=?', [assessment.student_id]);
    const questions = this.getAssessmentQuestions(assessmentId).map((q: any) => {
      const attempts = this.listAttempts(q.id);
      return { ...q, attempts };
    });
    const observations = this.getObservations(assessmentId);
    return { assessment, student, questions, observations };
  }

  exportStudentCsv(studentId: string) {
    const student = this.get<any>('SELECT * FROM students WHERE id=?', [studentId]);
    const assessments = this.listAssessmentsByStudent(studentId);
    const rows: string[] = [];
    rows.push(['Student Name','Student ID','Section','Grade','Assessment ID','Assessment Date','Question Number','Category','Activity','Attempt Number','Duration (seconds)','Response','Status','Result'].join(','));
    for (const a of assessments) {
      const data = this.getAssessmentReportData(a.id);
      if (!data) continue;
      for (const q of data.questions) {
        if (!q.attempts || q.attempts.length === 0) {
          rows.push([student?.name, student?.id, student?.section, student?.grade, a.id, a.started_at || a.created_at, q.question_number, q.activity_category, q.activity_title, '', '', '', q.status, ''].map(csvEsc).join(','));
        } else {
          for (const at of q.attempts) {
            rows.push([student?.name, student?.id, student?.section, student?.grade, a.id, a.started_at || a.created_at, q.question_number, q.activity_category, q.activity_title, at.attempt_number, at.duration_ms ? (at.duration_ms/1000).toFixed(1) : '', (at.response_text || '').replace(/\n/g,' '), q.status, csvAttemptResult(at)].map(csvEsc).join(','));
          }
        }
      }
    }
    return rows.join('\n');
  }
}

function csvEsc(v: any) {
  const s = String(v ?? '');
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function csvAttemptResult(at: any): string {
  let status = '';
  try {
    const parsed = at?.response_json ? JSON.parse(at.response_json) : {};
    status = typeof parsed.answer_status === 'string' ? parsed.answer_status : '';
  } catch {
    status = '';
  }
  if (status === 'PENDING_TEACHER_REVIEW') return 'Teacher review';
  if (status === 'INVALID_CONFIGURATION') return 'Needs setup';
  if (status === 'SKIPPED') return 'Skipped';
  if (status === 'PARTIALLY_CORRECT') return 'Partly correct';
  if (status === 'UNANSWERED') return 'No answer';
  if (at?.is_correct === 1) return 'Correct';
  if (at?.is_correct === 0) return 'Incorrect';
  return 'Not graded';
}

function safeParse(s: any, fallback: any) { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } }

function defaultActivities() {
  const now = nowIso();
  return [
    // Computer awareness
    { id: 'builtin-ca-identify-parts', category: 'Computer Awareness', title: 'Identify computer parts', instructions: 'Look at the pictures. Tap the correct computer part.', instructions_ml: 'ചിത്രങ്ങൾ നോക്കുക. ശരിയായ കമ്പ്യൂട്ടർ ഭാഗം തിരഞ്ഞെടുക്കുക.', is_builtin: 1, config: { mode:'identify', items:[
      { label:'Monitor', image:'monitor', prompt:'Which one is the Monitor?' },
      { label:'Keyboard', image:'keyboard', prompt:'Which one is the Keyboard?' },
      { label:'Mouse', image:'mouse', prompt:'Which one is the Mouse?' },
      { label:'CPU', image:'cpu', prompt:'Which one is the CPU?' }
    ] }, created_at: now, updated_at: now },
    { id: 'builtin-ca-match-parts', category: 'Computer Awareness', title: 'Match computer parts with names', instructions: 'Match each picture with its name.', instructions_ml: 'ഓരോ ചിത്രവും അതിന്റെ പേരുമായി ചേർക്കുക.', is_builtin: 1, config: { mode:'match', pairs:[
      { left:'Monitor', right:'Monitor' },{ left:'Keyboard', right:'Keyboard' },{ left:'Mouse', right:'Mouse' },{ left:'CPU', right:'CPU' }
    ] }, created_at: now, updated_at: now },

    // Mouse
    { id: 'builtin-mouse-single-click', category: 'Mouse Operations', title: 'Single click practice', instructions: 'Click the big button once.', instructions_ml: 'വലിയ ബട്ടൺ ഒരിക്കൽ ക്ലിക്ക് ചെയ്യുക.', is_builtin: 1, config: { mode:'single-click', targetLabel:'Click me' }, created_at: now, updated_at: now },
    { id: 'builtin-mouse-double-click', category: 'Mouse Operations', title: 'Double click practice', instructions: 'Double-click the big button.', instructions_ml: 'വലിയ ബട്ടൺ ഇരട്ട ക്ലിക്ക് ചെയ്യുക.', is_builtin: 1, config: { mode:'double-click', targetLabel:'Double click me' }, created_at: now, updated_at: now },
    { id: 'builtin-mouse-right-click', category: 'Mouse Operations', title: 'Right click practice', instructions: 'Right-click the big button.', instructions_ml: 'വലിയ ബട്ടണിൽ റൈറ്റ് ക്ലിക്ക് ചെയ്യുക.', is_builtin: 1, config: { mode:'right-click', targetLabel:'Right click me' }, created_at: now, updated_at: now },
    { id: 'builtin-mouse-group-select', category: 'Mouse Operations', title: 'Select multiple objects', instructions: 'Select all the stars by clicking them.', instructions_ml: 'എല്ലാ നക്ഷത്രങ്ങളും ക്ലിക്ക് ചെയ്ത് തിരഞ്ഞെടുക്കുക.', is_builtin: 1, config: { mode:'group-select', targets:['Star','Star','Star','Circle','Square'], selectLabel:'Star' }, created_at: now, updated_at: now },

    // Keyboard
    { id: 'builtin-kb-type-name', category: 'Keyboard Operations', title: 'Type your name', instructions: 'Type your name in the box.', instructions_ml: 'പെട്ടിയിൽ നിങ്ങളുടെ പേര് ടൈപ്പ് ചെയ്യുക.', is_builtin: 1, config: { mode:'free-text', placeholder:'Type name here' }, created_at: now, updated_at: now },
    { id: 'builtin-kb-type-number', category: 'Keyboard Operations', title: 'Type numbers 1 to 5', instructions: 'Type the numbers: 1 2 3 4 5', instructions_ml: '1 2 3 4 5 എന്ന സംഖ്യകൾ ടൈപ്പ് ചെയ്യുക.', is_builtin: 1, config: { mode:'type-target', targetText:'1 2 3 4 5' }, created_at: now, updated_at: now },
    { id: 'builtin-kb-space', category: 'Keyboard Operations', title: 'Use space bar', instructions: 'Type the two words with a space: red ball', instructions_ml: 'സ്പേസ് ബാർ ഉപയോഗിച്ച് ടൈപ്പ് ചെയ്യുക: red ball', is_builtin: 1, config: { mode:'type-target', targetText:'red ball' }, created_at: now, updated_at: now },
    { id: 'builtin-kb-enter', category: 'Keyboard Operations', title: 'Use Enter key', instructions: 'Type your name and press Enter.', instructions_ml: 'നിങ്ങളുടെ പേര് ടൈപ്പ് ചെയ്ത് Enter അമർത്തുക.', is_builtin: 1, config: { mode:'enter-key' }, created_at: now, updated_at: now },
    { id: 'builtin-kb-backspace', category: 'Keyboard Operations', title: 'Use Backspace key', instructions: 'Fix the word by removing the extra letter. Make it: cat', instructions_ml: 'അധിക അക്ഷരം മാറ്റുക. cat ആക്കുക.', is_builtin: 1, config: { mode:'backspace-fix', startText:'catt', targetText:'cat' }, created_at: now, updated_at: now },
    { id: 'builtin-kb-small-word', category: 'Keyboard Operations', title: 'Type a small word', instructions: 'Type the word: sun', instructions_ml: 'sun എന്ന വാക്ക് ടൈപ്പ് ചെയ്യുക.', is_builtin: 1, config: { mode:'type-target', targetText:'sun' }, created_at: now, updated_at: now },

    // Colours
    { id: 'builtin-color-identify', category: 'Colour Activities', title: 'Identify the colour', instructions: 'Look at the colours. Tap the RED colour.', instructions_ml: 'നിറങ്ങൾ നോക്കുക. ചുവപ്പ് നിറം തിരഞ്ഞെടുക്കുക.', is_builtin: 1, config: {
      mode: 'identify-color',
      prompt: 'Tap RED',
      prompt_ml: 'ചുവപ്പ് നിറത്തിൽ തൊടൂ',
      answer: 'Red',
      options: [
        { name: 'Red', value: '#E86C6C', name_ml: 'ചുവപ്പ്' },
        { name: 'Blue', value: '#5B8DEF', name_ml: 'നീല' },
        { name: 'Green', value: '#6CCB8A', name_ml: 'പച്ച' },
        { name: 'Yellow', value: '#F2D266', name_ml: 'മഞ്ഞ' },
        { name: 'Orange', value: '#F2A65A', name_ml: 'ഓറഞ്ച്' },
        { name: 'Purple', value: '#8E7CC3', name_ml: 'പർപ്പിൾ' },
        { name: 'Pink', value: '#F49AC1', name_ml: 'പിങ്ക്' },
        { name: 'Brown', value: '#A97C50', name_ml: 'തവിട്ട്' }
      ]
    }, created_at: now, updated_at: now },
    { id: 'builtin-color-hunt', category: 'Colour Activities', title: 'Tap all the red things', instructions: 'Tap every RED card. Leave the other colours.', instructions_ml: 'ചുവപ്പ് നിറമുള്ള എല്ലാ കാർഡുകളിലും തൊടൂ. മറ്റ് നിറങ്ങൾ വേണ്ട.', is_builtin: 1, config: {
      mode: 'group-select',
      selectLabel: 'Red',
      targets: [
        { label: 'Red', color: 'Red' },
        { label: 'Blue', color: 'Blue' },
        { label: 'Red', color: 'Red' },
        { label: 'Green', color: 'Green' },
        { label: 'Red', color: 'Red' },
        { label: 'Yellow', color: 'Yellow' }
      ]
    }, created_at: now, updated_at: now },
    { id: 'builtin-color-match', category: 'Colour Activities', title: 'Match the colours', instructions: 'Tap a colour on the left, then its twin on the right.', instructions_ml: 'ഇടതുവശത്തുള്ള നിറത്തിലും പിന്നീട് അതേ നിറത്തിലും തൊടൂ.', is_builtin: 1, config: {
      mode: 'match',
      pairs: [
        { left: 'Red', right: 'Red', leftColor: '#E86C6C', rightColor: '#E86C6C' },
        { left: 'Blue', right: 'Blue', leftColor: '#5B8DEF', rightColor: '#5B8DEF' },
        { left: 'Green', right: 'Green', leftColor: '#6CCB8A', rightColor: '#6CCB8A' },
        { left: 'Yellow', right: 'Yellow', leftColor: '#F2D266', rightColor: '#F2D266' },
        { left: 'Orange', right: 'Orange', leftColor: '#F2A65A', rightColor: '#F2A65A' }
      ]
    }, created_at: now, updated_at: now },
    { id: 'builtin-color-picture', category: 'Colour Activities', title: 'Find the red picture', instructions: 'Which picture is RED? Tap it.', instructions_ml: 'ചുവപ്പ് നിറമുള്ള ചിത്രം ഏതാണ്? അതിൽ തൊടൂ.', is_builtin: 1, config: {
      mode: 'identify-picture',
      prompt: 'Which one is RED?',
      prompt_ml: 'ചുവപ്പ് നിറമുള്ള ചിത്രം ഏതാണ്?',
      answer: 'Apple',
      options: [
        { label: 'Apple', emoji: '🍎', color: 'Red' },
        { label: 'Banana', emoji: '🍌', color: 'Yellow' },
        { label: 'Grapes', emoji: '🍇', color: 'Purple' },
        { label: 'Broccoli', emoji: '🥦', color: 'Green' }
      ]
    }, created_at: now, updated_at: now },
    { id: 'builtin-color-fill-heart', category: 'Colour Activities', title: 'Colour the heart', instructions: 'Pick your favourite colour and fill the heart.', instructions_ml: 'നിങ്ങൾക്ക് ഇഷ്ടമുള്ള നിറം തിരഞ്ഞെടുത്ത് ഹൃദയം നിറയ്ക്കൂ.', is_builtin: 1, config: { mode: 'color-shape', shape: 'heart' }, created_at: now, updated_at: now },

    // Picture matching
    { id: 'builtin-pic-match', category: 'Picture Matching & Identification', title: 'Match picture with name', instructions: 'Match the picture with the correct name.', instructions_ml: 'ചിത്രം ശരിയായ പേരുമായി ചേർക്കുക.', is_builtin: 1, config: { mode:'match', pairs:[{left:'Apple',right:'Apple'},{left:'Ball',right:'Ball'},{left:'Cat',right:'Cat'}] }, created_at: now, updated_at: now },
    { id: 'builtin-pic-identify', category: 'Picture Matching & Identification', title: 'Identify the object', instructions: 'Which one is the Apple?', instructions_ml: 'ഏതാണ് ആപ്പിൾ?', is_builtin: 1, config: { mode:'identify-picture', prompt:'Which one is the Apple?', options:[{label:'Apple',emoji:'🍎'},{label:'Ball',emoji:'⚽'},{label:'Car',emoji:'🚗'},{label:'Fish',emoji:'🐟'}], answer:'Apple' }, created_at: now, updated_at: now },

    // Numbers
    { id: 'builtin-num-recognize', category: 'Number Activities', title: 'Number recognition', instructions: 'Select the number 3.', instructions_ml: '3 എന്ന സംഖ്യ തിരഞ്ഞെടുക്കുക.', is_builtin: 1, config: { mode:'identify-number', prompt:'Select number 3', options:['1','2','3','4','5'], answer:'3' }, created_at: now, updated_at: now },
    { id: 'builtin-num-count', category: 'Number Activities', title: 'Count the objects', instructions: 'Count the stars and select the number.', instructions_ml: 'നക്ഷത്രങ്ങൾ എണ്ണി ശരിയായ സംഖ്യ തിരഞ്ഞെടുക്കുക.', is_builtin: 1, config: { mode:'counting', prompt:'How many stars?', symbol:'⭐', count:4, options:['2','3','4','5'] , answer:'4' }, created_at: now, updated_at: now },
    { id: 'builtin-num-order', category: 'Number Activities', title: 'Arrange numbers in order', instructions: 'Arrange the numbers from small to big.', instructions_ml: 'ചെറുതിൽ നിന്ന് വലുതിലേക്ക് ക്രമീകരിക്കുക.', is_builtin: 1, config: { mode:'order', items:['3','1','4','2'], answer:['1','2','3','4'] }, created_at: now, updated_at: now },

    // English letters
    { id: 'builtin-alpha-recognize', category: 'English Letters & Words', title: 'Identify the letter', instructions: 'Select the letter A.', instructions_ml: 'A എന്ന അക്ഷരം തിരഞ്ഞെടുക്കുക.', is_builtin: 1, config: { mode:'identify-letter', prompt:'Select letter A', options:['A','B','C','D'], answer:'A' }, created_at: now, updated_at: now },
    { id: 'builtin-alpha-match-case', category: 'English Letters & Words', title: 'Match capital and small letters', instructions: 'Match the capital letter with the small letter.', instructions_ml: 'വലിയ അക്ഷരവും ചെറിയ അക്ഷരവും ചേർക്കുക.', is_builtin: 1, config: { mode:'match', pairs:[{left:'A',right:'a'},{left:'B',right:'b'},{left:'C',right:'c'}] }, created_at: now, updated_at: now },
    { id: 'builtin-alpha-order', category: 'English Letters & Words', title: 'Arrange letters', instructions: 'Arrange the letters in order: A B C D', instructions_ml: 'അക്ഷരങ്ങൾ ക്രമത്തിൽ വെക്കുക: A B C D', is_builtin: 1, config: { mode:'order', items:['C','A','D','B'], answer:['A','B','C','D'] }, created_at: now, updated_at: now },
    { id: 'builtin-word-type', category: 'English Letters & Words', title: 'Type a word', instructions: 'Type the word: cat', instructions_ml: 'cat എന്ന വാക്ക് ടൈപ്പ് ചെയ്യുക.', is_builtin: 1, config: { mode:'type-target', targetText:'cat' }, created_at: now, updated_at: now },

    // Drawing
    { id: 'builtin-draw-free', category: 'Drawing & Colouring', title: 'Free drawing', instructions: 'Draw a picture you like.', instructions_ml: 'നിങ്ങൾക്ക് ഇഷ്ടമുള്ള ചിത്രം വരക്കുക.', is_builtin: 1, config: { mode:'free-draw' }, created_at: now, updated_at: now },
    { id: 'builtin-draw-color-shape', category: 'Drawing & Colouring', title: 'Colour the shape', instructions: 'Colour the circle using your favourite colour.', instructions_ml: 'നിങ്ങൾക്ക് ഇഷ്ടമുള്ള നിറം ഉപയോഗിച്ച് വൃത്തം നിറക്കുക.', is_builtin: 1, config: { mode:'color-shape', shape:'circle' }, created_at: now, updated_at: now },
  ];
}
