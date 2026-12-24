import Passport from "./Passport";
import ObjectiveProgress from "./ObjectiveProgress";
import LearningProfilePanel from './LearningProfilePanel';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader';
import type { Student, Assessment } from '../../types';
import { fmtDate, fmtDuration } from '../../lib/format';

export default function StudentProfilePage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [student, setStudent] = useState<Student | null>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const [s, a] = await Promise.all([
      window.manovikas.students.get(id),
      window.manovikas.assessments.listByStudent(id),
    ]);
    setStudent(s);
    setAssessments(a || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, [id]);

  const openFolder = async () => { if (student) await window.manovikas.openPath(student.folder_path); };
  const openAssessmentFolder = async (p: string) => { await window.manovikas.openPath(p); };
  const openReport = async (assessmentId: string) => {
    const p = await window.manovikas.reports.getPath(assessmentId);
    if (p) await window.manovikas.openPath(p);
    else {
      const gen = await window.manovikas.reports.generateDocx(assessmentId);
      await window.manovikas.openPath(gen);
      load();
    }
  };
  const exportCsv = async () => {
    if (!student) return;
    const p = await window.manovikas.reports.exportCsv(student.id);
    await window.manovikas.openPath(p);
  };

  if (loading) return <div className="page"><p className="muted">Loading student...</p></div>;
  if (!student) return <div className="page"><p>Student not found.</p><button className="btn btn-secondary" onClick={() => nav('/students')}>Back to Students</button></div>;

  return (
    <div>
      <PageHeader
        title={student.name}
        subtitle={`${student.section || 'Section not set'}${student.grade ? ` • Grade ${student.grade}` : ''} • ID: ${student.id}`}
        action={<>
          <button className="btn btn-secondary" onClick={() => nav('/students')}>Back</button>
          <button className="btn btn-ghost" onClick={openFolder}>Open Student Folder</button>
          <button className="btn btn-primary btn-lg" onClick={() => nav(`/assessment-setup?studentId=${student.id}`)}>Start New Assessment</button>
        </>}
      />

      <div className="grid-3" style={{ marginBottom: 24 }}>
        <div className="card card-pad">
          <div className="muted" style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>STUDENT PROFILE</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: '#2F5654', marginBottom: 8 }}>{student.name}</div>
          <div className="muted">Section: {student.section || '-'}</div>
          <div className="muted">Grade: {student.grade || '-'}</div>
          <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>Folder: {student.folder_name}</div>
        </div>
        <div className="card card-pad">
          <div className="muted" style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>ASSESSMENTS</div>
          <div style={{ fontSize: 36, fontWeight: 800, color: '#4F9D94' }}>{assessments.length}</div>
          <div className="muted">Total saved assessment sessions</div>
        </div>
        <div className="card card-pad">
          <div className="muted" style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>ACTIONS</div>
          <div className="stack" style={{ gap: 10 }}>
            <button className="btn btn-secondary" onClick={exportCsv}>Export CSV (Excel)</button>
            <button className="btn btn-ghost" onClick={openFolder}>Open student folder</button>
          </div>
        </div>
      </div>

      <Passport key={student.id+"-passport"} id={student.id}/>
      <ObjectiveProgress key={"progress-"+student.id} studentId={student.id} />
      <LearningProfilePanel key={student.id} studentId={student.id} />

      <div className="card card-pad">
        <div className="row-between" style={{ marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: 0, color: '#2F5F5B' }}>Assessment History</h2>
            <p className="muted" style={{ margin: '4px 0 0 0' }}>Every assessment is saved separately. Previous records are never overwritten.</p>
          </div>
        </div>

        {assessments.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🗂️</div>
            <h3>No assessments yet</h3>
            <p>Start a new assessment for this student. It will be saved in a new folder.</p>
            <button className="btn btn-primary" onClick={() => nav(`/assessment-setup?studentId=${student.id}`)}>Start New Assessment</button>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Assessment</th>
                  <th>Date</th>
                  <th>Question Set</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map(a => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 700, color: '#355251' }}>{a.id}</td>
                    <td>{fmtDate(a.started_at || a.created_at)}</td>
                    <td>{a.question_set_name || '-'}</td>
                    <td>{a.completed_count ?? 0} / {a.question_count ?? 0} activities</td>
                    <td>
                      <span className={`badge ${a.status === 'completed' ? 'badge-success' : 'badge-warn'}`}>
                        {a.status === 'completed' ? 'Completed' : 'In progress'}
                      </span>
                    </td>
                    <td>
                      <div className="row wrap">
                        <button className="btn btn-secondary" style={{ padding: '8px 12px' }} onClick={() => openReport(a.id)}>Report</button>
                        <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => openAssessmentFolder(a.folder_path)}>Folder</button>
                        {a.status !== 'completed' && (
                          <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => nav(`/student/welcome/${a.id}`)}>Continue</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
