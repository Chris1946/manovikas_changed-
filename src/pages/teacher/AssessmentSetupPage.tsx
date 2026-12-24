import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader';
import type { Student, QuestionSet } from '../../types';

export default function AssessmentSetupPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const preselect = params.get('studentId') || '';
  const [students, setStudents] = useState<Student[]>([]);
  const [sets, setSets] = useState<QuestionSet[]>([]);
  const [studentId, setStudentId] = useState(preselect);
  const [setId, setSetId] = useState('');
  const [planned, setPlanned] = useState('45');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { (async () => {
    const [st, qs] = await Promise.all([window.manovikas.students.list({}), window.manovikas.questionSets.list()]);
    setStudents(st); setSets(qs);
    if (qs.length > 0) setSetId(qs.find((s: QuestionSet) => s.id === params.get('setId'))?.id || qs[0].id);
  })(); }, []);

  const start = async () => {
    if (!studentId) { setError('Please select a student.'); return; }
    if (!setId) { setError('Please select a question set.'); return; }
    setBusy(true); setError('');
    try {
      const set = sets.find(s => s.id === setId);
      const assessment = await window.manovikas.assessments.create({
        student_id: studentId,
        question_set_id: setId,
        question_set_name: set?.name || '',
        planned_duration_minutes: planned ? Number(planned) : null,
        started_at: new Date().toISOString(),
      });
      nav(`/student/welcome/${assessment.id}`);
    } catch (e: any) { setError(e?.message || 'Could not start assessment.'); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Start Assessment" subtitle="Choose a student and a question set. The teacher controls the session from start to finish." />

      <div className="grid-2">
        <div className="card card-pad">
          <div className="field">
            <label>Student *</label>
            <select className="select input-lg" value={studentId} onChange={e => setStudentId(e.target.value)}>
              <option value="">Select a student...</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.name} ({s.section || 'No section'}{s.grade ? `, Grade ${s.grade}` : ''})</option>)}
            </select>
            <div className="helper">Can't find the student? <button className="btn btn-ghost" style={{ padding: '4px 8px' }} onClick={() => nav('/students')}>Go to Students</button></div>
          </div>
          <div className="field">
            <label>Question Set *</label>
            <select className="select input-lg" value={setId} onChange={e => setSetId(e.target.value)}>
              <option value="">Select a question set...</option>
              {sets.map(s => <option key={s.id} value={s.id}>{s.name} ({s.item_count || 0} activities)</option>)}
            </select>
            <div className="helper">The same question set can be reused for the same student later.</div>
          </div>
          <div className="field">
            <label>Planned session duration (minutes, optional)</label>
            <input className="input" type="number" min={5} max={180} value={planned} onChange={e => setPlanned(e.target.value)} />
            <div className="helper">For scheduling only. It will not stop the student automatically.</div>
          </div>
          {error && <div className="notice notice-danger" style={{ marginBottom: 12 }}>{error}</div>}
          <button className="btn btn-primary btn-xl" onClick={start} disabled={busy || students.length === 0 || sets.length === 0}>
            {busy ? 'Starting...' : 'Start Assessment'}
          </button>
        </div>

        <div className="card card-pad" style={{ background: '#FAFCFB' }}>
          <h3 style={{ marginTop: 0, color: '#2F5F5B' }}>Before you begin</h3>
          <ul style={{ margin: 0, paddingLeft: 20, color: '#5E6F6E', lineHeight: 1.9 }}>
            <li>Make sure the student is comfortable and ready.</li>
            <li>Only one student should use the app at a time.</li>
            <li>Students can pause, listen again and retry.</li>
            <li>Choose Next after feedback, or enable auto-advance in Settings.</li>
            <li>Responses and timing are saved automatically.</li>
          </ul>
          {sets.length === 0 && <div className="notice notice-warn" style={{ marginTop: 16 }}>No question sets found. Create one first in Question Sets.</div>}
          {students.length === 0 && <div className="notice notice-warn" style={{ marginTop: 16 }}>No students found. Add a student first.</div>}
        </div>
      </div>
    </div>
  );
}
