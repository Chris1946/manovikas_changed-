import { Brand, Icon } from './Focus';
import { useApp } from '../../state/AppContext';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Assessment, AssessmentReportData, Student } from '../../types';
import { audio } from '../../lib/audio';
import { PHRASES } from '../../lib/narration';
import AssessmentReportView from '../../components/reports/AssessmentReportView';
// @ts-ignore: Vite handles CSS side-effect imports
import '../student/student.css';

export default function AssessmentCompletePage() {
  const { assessmentId } = useParams();
  const nav = useNavigate();
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [report, setReport] = useState<AssessmentReportData | null>(null);
  const playedRef = useRef(false);

  const load = async () => {
    if (!assessmentId) return;
    const a = await window.manovikas.assessments.get(assessmentId);
    setAssessment(a);
    if (a) {
      setStudent(await window.manovikas.students.get(a.student_id));
      try {
        setReport(await window.manovikas.assessments.getReport(a.id));
      } catch (e) {
        console.error(e);
      }
    }
  };

  useEffect(() => {
    void load(); /* eslint-disable-next-line */
  }, [assessmentId]);

  useEffect(() => {
    audio.cancelSpeech();
    audio.stopMusic();
  }, []);
  const [details, show] = useState(false);
  const { settings } = useApp();
  const ml = settings.language !== 'en';
  if (!details)
    return (
      <main className="mv">
        <header className="mv-bar">
          <Brand />
        </header>
        <section className="mv-end">
          <h1>{ml ? 'കഴിഞ്ഞു!' : 'All done!'}</h1>
          <button className="mv-btn" onClick={() => show(true)}>
            <Icon name="teacher" />
            {ml ? 'ടീച്ചർ' : 'Teacher'}
          </button>
        </section>
      </main>
    );
  const openReport = async () => {
    if (!assessment) return;
    const p = await window.manovikas.reports.generateDocx(assessment.id);
    await window.manovikas.openPath(p);
  };

  if (!assessment)
    return (
      <div className="student-screen">
        <div className="student-center-card card">Loading…</div>
      </div>
    );

  return (
    <div className="student-screen completion-screen">
      <div className="completion-wrap">
        <div className="completion-banner card">
          <div
            className="row wrap"
            style={{ justifyContent: 'center', marginTop: 16 }}
          >
            <button className="btn btn-primary btn-xl" onClick={openReport}>
              📄 Open DOCX report
            </button>
            <button
              className="btn btn-secondary btn-lg"
              onClick={() => nav(`/students/${assessment.student_id}`)}
            >
              Student profile
            </button>
            <button className="btn btn-ghost" onClick={() => nav('/')}>
              Back to teacher dashboard
            </button>
          </div>
        </div>

        <div className="card completion-report">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0, color: '#2F5F5B' }}>Assessment report</h2>
            <span className="badge badge-success">Saved automatically</span>
          </div>
          {report ? (
            <AssessmentReportView data={report} compact />
          ) : (
            <p className="muted">
              The report is being prepared. You can open the DOCX above.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
