import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import AssessmentReportView from '../../components/reports/AssessmentReportView';
import { useApp } from '../../state/AppContext';
import { audio } from '../../lib/audio';
import type { Assessment } from '../../types';
import { fmtDate, fmtDuration } from '../../lib/format';

export default function Dashboard() {
  const nav = useNavigate();
  const { settings } = useApp();
  const [counts, setCounts] = useState({ students: 0, activities: 0, sets: 0 });
  const [recent, setRecent] = useState<Assessment[]>([]);
  const [openReport, setOpenReport] = useState<Assessment | null>(null);

  const loadReports = async () => {
    try {
      const list = await window.manovikas.assessments.listRecent(8);
      setRecent(list || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    audio.stopMusic();
    (async () => {
      const [students, activities, sets] = await Promise.all([
        window.manovikas.students.list({}),
        window.manovikas.activities.list({}),
        window.manovikas.questionSets.list(),
      ]);
      if (activities.length === 0) {
        await window.manovikas.activities.seedDefaults();
        const a2 = await window.manovikas.activities.list({});
        setCounts({ students: students.length, activities: a2.length, sets: sets.length });
      } else {
        setCounts({ students: students.length, activities: activities.length, sets: sets.length });
      }
      await loadReports();
    })();
    const timer = window.setInterval(loadReports, 12000);
    return () => window.clearInterval(timer);
  }, []);

  const cards = [
    { title: 'Students', icon: '01', to: '/students', stat: counts.students+' profiles' },
    { title: 'Curriculum', icon: '02', to: '/curriculum', stat: '9 modules · 27 activities' },
    { title: 'Activity library', icon: '03', to: '/activities', stat: counts.activities+' activities' },
    { title: 'Question sets', icon: '04', to: '/question-sets', stat: counts.sets+' sets' },
  ];

  const inProgress = recent.filter(a => a.status !== 'completed');
  const completed = recent.filter(a => a.status === 'completed');

  return (
    <div>
      <PageHeader
        title={`Welcome, ${settings.teacherName || 'Teacher'}`}
        subtitle="Plan a lesson or continue a session." action={<div className="row wrap"><button className="btn btn-primary btn-lg" onClick={()=>nav('/learn')}>Start Learning</button><button className="btn btn-secondary btn-lg" onClick={()=>nav('/assessment-setup')}>Start assessment →</button></div>}
      />

      <div className="grid-4">
        {cards.map((c) => (
          <button key={c.title} className="dash-card card" onClick={() => nav(c.to)} style={{ textAlign: 'left' }}>
            <div className="workspace-number">{c.icon}</div>
            <div className="dash-card-body">
              <div className="dash-card-title">{c.title}</div>
              
              <div className="dash-card-stat">{c.stat}</div>
            </div>
          </button>
        ))}
      </div>

      <section className="dash-reports">
        <div className="dash-reports-head">
          <div>
            <h2 className="dash-reports-title">Assessment reports</h2>
            <p className="dash-reports-sub">
              Select a session to review attempts and observations.
            </p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <span className="dash-live-dot" />
            <span className="dash-live-label">{inProgress.length} in progress</span>
            <button className="btn btn-secondary" style={{ padding: '8px 12px' }} onClick={loadReports}>↻ Refresh</button>
            <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => nav('/reports')}>All reports</button>
          </div>
        </div>

        {recent.length === 0 ? (
          <div className="card card-pad dash-reports-empty">
            <div className="dash-empty-icon">📊</div>
            <div>
              <strong>No assessment reports yet.</strong>
              <div className="muted">Start an assessment and every level will be recorded automatically.</div>
            </div>
            <button className="btn btn-primary" onClick={() => nav('/assessment-setup')}>Start an assessment</button>
          </div>
        ) : (
          <div className="dash-report-grid">
            {[...inProgress, ...completed].slice(0, 8).map((a) => {
              const qc = a.question_count || 0;
              const done = a.completed_count || 0;
              const pct = qc ? Math.round((done / qc) * 100) : 0;
              const accuracy = a.graded_count ? Math.round(((a.correct_count || 0) / a.graded_count) * 100) : null;
              return (
                <button key={a.id} className="dash-report-card card" onClick={() => setOpenReport(a)}>
                  <div className="dash-report-top">
                    <div className="dash-report-avatar">🧒</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="dash-report-name">{a.student_name || 'Student'}</div>
                      <div className="dash-report-meta">{a.question_set_name || 'Question set'}</div>
                    </div>
                    <span className={`report-pill ${a.status === 'completed' ? 'ok' : 'warn'}`}>
                      {a.status === 'completed' ? 'Completed' : 'In progress'}
                    </span>
                  </div>
                  <div className="dash-report-bar"><span style={{ width: `${pct}%` }} /></div>
                  <div className="dash-report-stats">
                    <span><strong>{done}/{qc}</strong> activities</span>
                    <span><strong>{accuracy === null ? '—' : `${accuracy}%`}</strong> correct (graded)</span>
                    <span><strong>{fmtDuration(a.total_active_ms || 0)}</strong> time</span>
                  </div>
                  <div className="dash-report-foot">
                    <span>{fmtDate(a.started_at || a.created_at)}</span>
                    <span>View report →</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {openReport && (
        <Modal title={`Report • ${openReport.student_name || 'Student'} • ${openReport.id}`} onClose={() => setOpenReport(null)} wide>
          <AssessmentReportView assessmentId={openReport.id} compact />
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
            <button className="btn btn-ghost" onClick={() => nav('/reports')}>Open Reports page</button>
            <button className="btn btn-secondary" onClick={() => nav(`/students/${openReport.student_id}`)}>Student profile</button>
          </div>
        </Modal>
      )}

      <style>{`
        .dash-card { padding: 20px; border: 1px solid var(--border); display: flex; flex-direction: column; gap: 14px; min-height: 170px; transition: transform var(--transition), box-shadow var(--transition), border-color var(--transition); cursor: pointer; }
        .dash-card:hover { transform: translateY(-3px); box-shadow: var(--shadow); border-color: #D7E8E4; }
        .dash-card-icon { width: 58px; height: 58px; border-radius: 18px; display:flex; align-items:center; justify-content:center; font-size: 28px; }
        .dash-card-title { font-size: 20px; font-weight: 800; color: #2F5654; margin-bottom: 4px; }
        .dash-card-desc { color: #6A7A79; font-size: 14px; line-height: 1.5; min-height: 42px; }
        .dash-card-stat { margin-top: 10px; font-size: 13px; font-weight: 800; color: #5E8E88; }

        .dash-reports { margin-top: 28px; }
        .dash-reports-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 14px; }
        .dash-reports-title { margin: 0; font-size: 24px; color: #2c5753; }
        .dash-reports-sub { margin: 4px 0 0; color: #7a8d8a; font-size: 14px; }
        .dash-live-dot { width: 9px; height: 9px; border-radius: 50%; background: #5cbf8a; box-shadow: 0 0 0 4px rgba(92,191,138,0.18); animation: livePulse 2s infinite; }
        .dash-live-label { font-size: 13px; font-weight: 800; color: #4f8f70; margin-right: 6px; }
        .dash-reports-empty { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
        .dash-empty-icon { font-size: 36px; }
        .dash-report-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
        .dash-report-card { padding: 16px; text-align: left; display: flex; flex-direction: column; gap: 12px; transition: transform var(--transition), box-shadow var(--transition); }
        .dash-report-card:hover { transform: translateY(-2px); box-shadow: var(--shadow); }
        .dash-report-top { display: flex; align-items: center; gap: 10px; }
        .dash-report-avatar { width: 40px; height: 40px; border-radius: 12px; background: #F1F8F5; display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; }
        .dash-report-name { font-weight: 800; color: #2F5654; font-size: 16px; }
        .dash-report-meta { font-size: 11px; color: #92a5a2; font-weight: 700; }
        .dash-report-bar { height: 9px; border-radius: 999px; background: #EEF3F1; overflow: hidden; }
        .dash-report-bar span { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #7BC7B5, #4F9D94); transition: width 400ms ease; }
        .dash-report-stats { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #7d918e; font-weight: 700; }
        .dash-report-stats strong { color: #2F5F5B; }
        .dash-report-foot { display: flex; justify-content: space-between; font-size: 11px; color: #9aa9a6; border-top: 1px dashed #edf2f0; padding-top: 9px; }
        @keyframes livePulse { 0%,100% { opacity: 1; } 50% { opacity: .4; } }
      `}</style>
    </div>
  );
}
