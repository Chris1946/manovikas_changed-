import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import AssessmentReportView from '../../components/reports/AssessmentReportView';
import type { Student, Assessment } from '../../types';
import { fmtDate } from '../../lib/format';

export default function AssessmentHistoryPage() {
  const nav = useNavigate();
  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState('');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [viewing, setViewing] = useState<Assessment | null>(null);

  useEffect(() => { (async () => {
    const s = await window.manovikas.students.list({});
    setStudents(s);
    if (s.length > 0) setStudentId(s[0].id);
  })(); }, []);

  useEffect(() => { (async () => {
    if (!studentId) { setAssessments([]); return; }
    setAssessments(await window.manovikas.assessments.listByStudent(studentId));
  })(); }, [studentId]);

  const openReport = async (id: string) => {
    const p = await window.manovikas.reports.getPath(id);
    if (p) await window.manovikas.openPath(p);
    else await window.manovikas.openPath(await window.manovikas.reports.generateDocx(id));
  };

  const selected = students.find(s => s.id === studentId);

  return (
    <div>
      <PageHeader title="Assessment History" subtitle="Each session runs automatically. Open a visual report to see every round, attempt and observation." />
      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div className="field" style={{ maxWidth: 520, marginBottom: 0 }}>
          <label>Select student</label>
          <select className="select" value={studentId} onChange={e => setStudentId(e.target.value)}>
            {students.map(s => <option key={s.id} value={s.id}>{s.name} ({s.section || 'No section'})</option>)}
          </select>
        </div>
      </div>

      {!studentId ? (
        <div className="empty-state"><h3>No student selected</h3><p>Add a student to see assessment history.</p></div>
      ) : assessments.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🗂️</div>
          <h3>No assessments for {selected?.name}</h3>
          <p>When you start an assessment, it will appear here.</p>
          <button className="btn btn-primary" onClick={() => nav(`/assessment-setup?studentId=${studentId}`)}>Start New Assessment</button>
        </div>
      ) : (
        <div className="card card-pad">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0, color: '#2F5F5B' }}>{selected?.name} – Sessions</h2>
            <button className="btn btn-secondary" onClick={() => nav(`/students/${studentId}`)}>Open Student Profile</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Assessment</th><th>Date</th><th>Question Set</th><th>Progress</th><th>Status</th><th>Actions</th></tr></thead>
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
                        <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => openReport(a.id)}>DOCX</button>
                        <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => window.manovikas.openPath(a.folder_path)}>Folder</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewing && (
        <Modal title={`Assessment report • ${viewing.id}`} onClose={() => setViewing(null)} wide>
          <AssessmentReportView assessmentId={viewing.id} compact />
        </Modal>
      )}
    </div>
  );
}
