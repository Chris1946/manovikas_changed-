import { Brand, Icon } from './Focus';
import { useApp } from '../../state/AppContext';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Assessment } from '../../types';
import { audio } from '../../lib/audio';
import '../student/student.css';

export default function StudentWelcomePage() {
  const { assessmentId } = useParams();
  const nav = useNavigate();
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    (async () => {
      if (!assessmentId) return;
      const a = await window.manovikas.assessments.get(assessmentId);
      setAssessment(a);
    })();
  }, [assessmentId]);

  const begin = async () => {
    if (!assessment || startedRef.current) return;
    startedRef.current = true;

    try {
      // Start the assessment timer once, when the session actually begins.
      if (!assessment.started_at) {
        await window.manovikas.assessments.updateStatus({
          id: assessment.id,
          status: 'in_progress',
          started_at: new Date().toISOString(),
        });
      } else if (assessment.status !== 'in_progress') {
        await window.manovikas.assessments.updateStatus({
          id: assessment.id,
          status: 'in_progress',
        });
      }
    } catch (e) {
      console.error('Failed to mark assessment started', e);
      // Still continue to the activity runner; per-question timing is recorded separately.
    }
    nav(`/student/run/${assessment.id}`);
  };

  const { settings } = useApp();
  const ml = settings.language !== 'en';
  if (!assessment) return <div className="mv" />;
  return (
    <main className="mv">
      <header className="mv-bar">
        <Brand />
        <div />
        <div className="mv-tools">
          <button
            className="mv-btn icon"
            aria-label="Teacher tools"
            onClick={() => nav(`/students/${assessment.student_id}`)}
          >
            <Icon name="teacher" />
          </button>
        </div>
      </header>
      <section className="mv-end">
        <h1>{ml ? 'നമുക്ക് തുടങ്ങാം?' : 'Ready to start?'}</h1>
        <button
          className="mv-btn primary"
          onClick={() => {
            void audio.unlock();
            void begin();
          }}
        >
          <Icon name="play" />
          {ml ? 'തുടങ്ങാം' : 'Start'}
        </button>
      </section>
    </main>
  );
}
