import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import AssessmentReportView from '../../components/reports/AssessmentReportView';
import type { Student, Assessment } from '../../types';
import { fmtDate, fmtDuration } from '../../lib/format';

export default function ReportsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState('');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [busy, setBusy] = useState('');
  const [viewing, setViewing] = useState<Assessment | null>(null);

  useEffect(() => { (async () => { const s = await window.manovikas.students.list({}); setStudents(s); if (s[0]) setStudentId(s[0].id); })(); }, []);
  useEffect(() => { (async () => { if (!studentId) return setAssessments([]); setAssessments(await window.manovikas.assessments.listByStudent(studentId)); })(); }, [studentId]);

  const gen = async (id: string) => { setBusy(id); try { const p = await window.manovikas.reports.generateDocx(id); await window.manovikas.openPath(p); const s = await window.manovikas.assessments.listByStudent(studentId); setAssessments(s); } finally { setBusy(''); } };
  const open = async (id: string) => { const p = await window.manovikas.reports.getPath(id); if (p) await window.manovikas.openPath(p); else await gen(id); };
  const exportCsv = async () => { if (!studentId) return; const p = await window.manovikas.reports.exportCsv(studentId); await window.manovikas.openPath(p); };

  const completed = assessments.filter(a => a.status === 'completed').length;
  const inProgress = assessments.filter(a => a.status !== 'completed').length;

  return (
    <div>
      <PageHeader title="Reports" subtitle="Every assessment report is saved automatically. View a visual summary here or open the DOCX copy." action={<button className="btn btn-secondary" onClick={exportCsv} disabled={!studentId}>Export Student CSV</button>} />
      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div className="field" style={{ maxWidth: 520, marginBottom: 0 }}>
          <label>Student</label>
          <select className="select" value={studentId} onChange={e => setStudentId(e.target.value)}>
            {students.map(s => <option key={s.id} value={s.id}>{s.name} ({s.id})</option>)}
          </select>
        </div>
      </div>

      {assessments.length > 0 && (
        <div className="grid-3" style={{ marginBottom: 18 }}>
          <div className="card card-pad"><div className="muted" style={{ fontWeight: 700, fontSize: 12 }}>SESSIONS</div><div style={{ fontSize: 32, fontWeight: 800, color: '#4F9D94' }}>{assessments.length}</div></div>
          <div className="card card-pad"><div className="muted" style={{ fontWeight: 700, fontSize: 12 }}>COMPLETED</div><div style={{ fontSize: 32, fontWeight: 800, color: '#3F8F64' }}>{completed}</div></div>
          <div className="card card-pad"><div className="muted" style={{ fontWeight: 700, fontSize: 12 }}>IN PROGRESS</div><div style={{ fontSize: 32, fontWeight: 800, color: '#B07C2F' }}>{inProgress}</div></div>
        </div>
      )}

      <div className="card card-pad">
        {assessments.length === 0 ? (
          <div className="empty-state"><h3>No assessments found</h3><p>Start an assessment to generate a report.</p></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Assessment</th><th>Date</th><th>Question Set</th><th>Progress</th><th>Status</th><th>Report</th></tr></thead>
              <tbody>
                {assessments.map(a => (
                  <tr key={a.id}>
                    <td title={a.id} style={{ fontWeight: 700 }}>{a.id.slice(0,8)}</td>
                    <td>{fmtDate(a.started_at || a.created_at)}</td>
                    <td>{a.question_set_name || '-'}</td>
                    <td>{a.completed_count ?? 0} / {a.question_count ?? 0}</td>
                    <td><span className={`badge ${a.status === 'completed' ? 'badge-success' : 'badge-warn'}`}>{a.status.replaceAll('_',' ')}</span></td>
                    <td>
                      <div className="row wrap">
                        <button className="btn btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setViewing(a)}>View report</button>
                        <button className="btn btn-primary" style={{ padding: '8px 12px' }} onClick={() => gen(a.id)} disabled={busy === a.id}>{busy === a.id ? 'Generating...' : 'Generate DOCX'}</button>
                        <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => open(a.id)}>Open</button>
                        <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => window.manovikas.openPath(a.folder_path)}>Folder</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {viewing && (
        <Modal title={`Assessment report • ${viewing.id}`} onClose={() => setViewing(null)} wide>
          <AssessmentReportView assessmentId={viewing.id} compact />
        </Modal>
      )}
    </div>
  );
}
