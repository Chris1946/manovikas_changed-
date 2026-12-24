import React, { useEffect, useRef, useState } from 'react';
import ActivityRenderer, { type ActivityRendererHandle, type ActivityResult } from '../../components/activities/ActivityRenderer';
import type { Activity, AssessmentQuestion } from '../../types';
import { Icon } from '../student/Focus';
import { audio } from '../../lib/audio';
import { PHRASES, roundNarration, clipBaseFor } from '../../lib/narration';
import { useApp } from '../../state/AppContext';

/** Isolated teacher rehearsal. No student, session, tracking or graded writes. */
export default function PracticePreview({activity:a,close}:{activity:Activity;close:()=>void}) {
  const {settings}=useApp();
  const modal=useRef<HTMLDialogElement>(null);
  const ref=useRef<ActivityRendererHandle>(null);
  const [result,show]=useState<ActivityResult>();
  const q:AssessmentQuestion={id:'preview-'+a.id,assessment_id:'',activity_id:a.id,question_number:1,
    folder_path:'',status:'pending', total_active_ms:0,activity_category:a.category,activity_title:a.title,
    activity_instructions:a.instructions||'',activity_instructions_ml:a.instructions_ml,config:a.config};
  const line=roundNarration(q);
  const lang=settings.language;
  const ml=lang!=='en';
  useEffect(()=>{
    const el=modal.current;
    el?.showModal();
    return ()=>{audio.cancelSpeech();el?.close()};
  },[]);
  const feedback=result?.is_correct===true?PHRASES.greatJob:result?.is_correct===false?PHRASES.tryAgain:undefined;
  return <dialog ref={modal} className="teacher-preview" aria-label="Activity preview" onCancel={close}>
    <div className="mv">
      <div className="row-between"><strong>Preview · No results saved</strong><button className="mv-btn" onClick={close}>Close</button></div>
      <div className="mv-stage">
        <h2 className="mv-prompt" lang={ml?'ml':'en'}>{ml && line.ml || line.en || a.title}</h2>
        <div className="play-workspace" inert={!!result}>
          <ActivityRenderer question={q} ref={ref} focusLanguage={lang} disabled={!!result} onInteraction={()=>audio.cancelSpeech()} onRoundComplete={show}/>
        </div>
        {result && <strong role="status">{feedback ? (ml?feedback.ml:feedback.en) : 'Ungraded activity'}</strong>}
        <div className="mv-actions">
          {settings.voiceNarration && <button className="mv-btn" onClick={()=>void audio.narrate(line,ml?'ml':'en',clipBaseFor(a.id))}><Icon name="sound"/>Listen</button>}
          <button className="mv-btn primary" onClick={()=>{audio.cancelSpeech();ref.current?.reset();show(undefined)}}><Icon name="again"/>Reset</button>
        </div>
      </div>
    </div>
  </dialog>
}
