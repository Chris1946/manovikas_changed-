import React, { useEffect, useState } from 'react';
import { handbookDraft } from '../../learning-engine/curriculum/handbook';
import type { ObjectiveHistory } from '../../types';
import { fmtDate } from '../../lib/format';

const book=handbookDraft();

export default function ObjectiveProgress({ studentId }: {studentId:string}) {
  const [id,choose]=useState('');
  const [history,show]=useState<ObjectiveHistory>();
  const [error,warn]=useState(false);
  useEffect(()=>{
    if(!id) return;
    let stale=false;
    window.manovikas.adaptive.getObjectiveHistory(studentId,id,20)
      .then((h:ObjectiveHistory)=>{if(!stale) show(h)})
      .catch(()=>{if(!stale) warn(true)});
    return ()=>{stale=true};
  },[studentId,id]);
  return <details className="card card-pad" style={{marginBottom:20}}>
    <summary style={{cursor:'pointer',fontWeight:700}}>Learning objective progress</summary>
    <p>Only verified links can contribute evidence. Draft activities stay in the curriculum guide.</p>
    <select className="select" aria-label="Learning objective" value={id} onChange={e=>{warn(false);show(undefined);choose(e.target.value)}}>
      <option value="">Choose an objective</option>
      {book.modules.map(m=><optgroup key={m.moduleId} label={m.nameEn}>
        {book.objectives.filter(o=>o.moduleId===m.moduleId).map(o=><option key={o.id} value={o.id}>{o.titleEn} · {o.id}</option>)}
      </optgroup>)}
    </select>
    {error && <p role="alert">Could not load progress.</p>}
    {history && history.studentId===studentId && history.objectiveId===id && <>
      <p role="status">{history.baseline ? 'Baseline · '+history.baseline.band+' · '+history.baseline.sampleSize+' samples' : 'No verified baseline yet.'}</p>
      {history.performanceRecords.length>0 && <div className="table-wrap"><table className="table">
        <thead><tr><th>Date</th><th>Attempt</th><th>Outcome</th><th>Assistance</th></tr></thead>
        <tbody>{history.performanceRecords.map(r=><tr key={r.id}><td>{fmtDate(r.recordedAt)}</td><td>{r.attemptNumber}</td><td>{r.outcome}</td><td>{r.assistanceType.replaceAll('_',' ')}</td></tr>)}</tbody>
      </table></div>}
    </>}
  </details>
}
