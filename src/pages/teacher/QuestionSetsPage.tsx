import {useNavigate} from 'react-router-dom';
import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import type { Activity, QuestionSet } from '../../types';

export default function QuestionSetsPage() {
  const nav = useNavigate();
  const [sets, setSets] = useState<QuestionSet[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<QuestionSet | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [filterCat, setFilterCat] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const [s, a] = await Promise.all([window.manovikas.questionSets.list(), window.manovikas.activities.list({})]);
    setSets(s); setActivities(a);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setName(''); setDescription(''); setItems([]); setError(''); setShow(true); };
  const openEdit = async (id: string) => {
    const s = await window.manovikas.questionSets.get(id);
    setEditing(s); setName(s.name); setDescription(s.description || ''); setItems((s.items || []).map((it: any) => ({ activity_id: it.activity_id, instructions_override: it.instructions_override || '' })));
    setError(''); setShow(true);
  };
  const addActivity = (a: Activity) => setItems(prev => [...prev, { activity_id: a.id, instructions_override: '' }]);
  const move = (idx: number, dir: -1 | 1) => setItems(prev => { const n=[...prev]; const j=idx+dir; if(j<0||j>=n.length) return n; [n[idx],n[j]]=[n[j],n[idx]]; return n; });
  const remove = (idx: number) => setItems(prev => prev.filter((_,i)=>i!==idx));

  const save = async () => {
    if (!name.trim()) { setError('Please enter a question set name.'); return; }
    if (items.length === 0) { setError('Add at least one activity to the question set.'); return; }
    const payload = { id: editing?.id, name: name.trim(), description, items };
    if (editing) await window.manovikas.questionSets.update(payload);
    else await window.manovikas.questionSets.create(payload);
    setShow(false); load();
  };
  const del = async (id: string) => { if (!confirm('Delete this question set?')) return; await window.manovikas.questionSets.delete(id); load(); };

  const categories = Array.from(new Set(activities.map(a => a.category)));
  const filtered = activities.filter(a => !filterCat || a.category === filterCat);

  return (
    <div>
      <PageHeader title="Question Sets" subtitle="Create reusable sets of activities for assessments. Teachers can reuse the same set later." action={<button className="btn btn-primary btn-lg" onClick={openNew}>+ Create Question Set</button>} />

      {sets.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🧩</div>
          <h3>No question sets yet</h3>
          <p>Create a question set by choosing activities from the library. A default size of about 10 activities is suggested, but you can choose any number.</p>
          <button className="btn btn-primary" onClick={openNew}>Create Question Set</button>
        </div>
      ) : (
        <div className="grid-3">
          {sets.map(s => (
            <div key={s.id} className="card card-pad" style={{ display:'flex', flexDirection:'column', gap: 10 }}>
              <div className="badge" style={{ alignSelf:'flex-start' }}>{s.item_count || 0} activities</div>
              <div style={{ fontSize: 22, fontWeight: 800, color:'#2F5654' }}>{s.name}</div>
              <div className="muted" style={{ minHeight: 40 }}>{s.description || 'No description'}</div>
              <div className="row wrap" style={{ marginTop:'auto' }}>
                <button className="btn btn-primary" disabled={!s.item_count} onClick={() => nav('/assessment-setup?setId=' + encodeURIComponent(s.id))}>Start</button>
                <button className="btn btn-secondary" style={{ padding:'8px 12px' }} onClick={() => openEdit(s.id)}>Edit</button>
                <button className="btn btn-ghost" style={{ padding:'8px 12px' }} onClick={() => del(s.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {show && (
        <Modal title={editing ? 'Edit Question Set' : 'Create Question Set'} onClose={() => setShow(false)} wide footer={<>
          <button className="btn btn-ghost" onClick={() => setShow(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>Save Question Set</button>
        </>}>
          <div className="grid-2">
            <div className="field">
              <label>Question set name *</label>
              <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Basic Computer Skills - Set A" />
            </div>
            <div className="field">
              <label>Description</label>
              <input className="input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional description" />
            </div>
          </div>

          <div className="grid-2" style={{ alignItems:'start' }}>
            <div className="card" style={{ padding: 16, border:'1px solid #EAE3D9' }}>
              <div className="row-between" style={{ marginBottom: 10 }}>
                <h3 style={{ margin:0, color:'#2F5F5B' }}>Add from Activity Library</h3>
                <select className="select" style={{ width: 220 }} value={filterCat} onChange={e => setFilterCat(e.target.value)}>
                  <option value="">All categories</option>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div style={{ maxHeight: 360, overflow:'auto', display:'flex', flexDirection:'column', gap: 8 }}>
                {filtered.map(a => (
                  <div key={a.id} className="row-between" style={{ padding:'10px 10px', border:'1px solid #EFEAE3', borderRadius: 12, background:'#FCFAF7' }}>
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontWeight: 700, color:'#355251', fontSize: 14 }}>{a.title}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{a.category}</div>
                    </div>
                    <button className="btn btn-secondary" style={{ padding:'8px 10px' }} onClick={() => addActivity(a)}>Add</button>
                  </div>
                ))}
              </div>
            </div>

            <div className="card" style={{ padding: 16, border:'1px solid #EAE3D9' }}>
              <div className="row-between" style={{ marginBottom: 10 }}>
                <h3 style={{ margin:0, color:'#2F5F5B' }}>Selected Activities ({items.length})</h3>
                <span className="muted" style={{ fontSize: 13 }}>Suggested: ~10</span>
              </div>
              {items.length === 0 ? (
                <div className="empty-state" style={{ padding: 20 }}><p style={{ margin:0 }}>No activities added yet.</p></div>
              ) : (
                <div style={{ maxHeight: 360, overflow:'auto', display:'flex', flexDirection:'column', gap: 8 }}>
                  {items.map((it, idx) => {
                    const a = activities.find(x => x.id === it.activity_id);
                    return (
                      <div key={idx} style={{ padding:'10px', border:'1px solid #EFEAE3', borderRadius: 12, background:'white' }}>
                        <div className="row-between" style={{ gap: 8 }}>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontWeight: 800, fontSize: 13, color:'#6A8A88' }}>#{idx + 1}</div>
                            <div style={{ fontWeight: 700, color:'#355251' }}>{a?.title || 'Activity'}</div>
                            <div className="muted" style={{ fontSize: 12 }}>{a?.category}</div>
                          </div>
                          <div className="row" style={{ gap: 6 }}>
                            <button className="btn btn-ghost btn-icon" onClick={() => move(idx, -1)} title="Move up">↑</button>
                            <button className="btn btn-ghost btn-icon" onClick={() => move(idx, 1)} title="Move down">↓</button>
                            <button className="btn btn-ghost btn-icon" onClick={() => remove(idx)} title="Remove">✕</button>
                          </div>
                        </div>
                        <input className="input" style={{ marginTop: 8 }} placeholder="Optional instruction override for this assessment" value={it.instructions_override || ''} onChange={e => {
                          const v = e.target.value; setItems(prev => prev.map((p,i)=> i===idx ? { ...p, instructions_override: v } : p));
                        }} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          {error && <div className="notice notice-danger" style={{ marginTop: 12 }}>{error}</div>}
        </Modal>
      )}
    </div>
  );
}
